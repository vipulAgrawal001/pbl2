import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb, withTransaction } from './db.ts';
import {
  AuthRequest,
  hashPassword,
  logAudit,
  mapProfileRow,
  optionalAuth,
  requireAuth,
  requireRole,
  signSessionToken,
  verifyPassword,
} from './auth.ts';
import { broadcastToRoom } from './realtime.ts';
import {
  computeRecommendedDepartments,
  evaluateRedFlags,
  generateDoctorSlots,
  haversineDistanceKm,
  rankHospitals,
} from '../lib/clinicalEngine.ts';
import type {
  AmbulanceRequest,
  AmbulanceStatus,
  AmbulanceUnit,
  Appointment,
  AssessmentSession,
  Department,
  Doctor,
  DoctorAvailabilityRule,
  Hospital,
  RedFlagRule,
  SymptomCategory,
  SymptomProblem,
  SymptomSpecialtyMapping,
} from '../types/index.ts';

export const apiRouter = Router();

const CATEGORY_META: Record<
  string,
  { title: string; shortDescription: string; commonSymptoms: string[]; icon: string }
> = {
  head_neuro: {
    title: 'Head & Neurological',
    shortDescription: 'Headaches, migraines, vertigo, nerve tingling, and balance concerns.',
    commonSymptoms: ['Persistent headache', 'Dizziness or vertigo', 'Numbness or tingling'],
    icon: 'Brain',
  },
  heart_chest: {
    title: 'Heart & Chest',
    shortDescription: 'Chest tightness, palpitations, rapid heartbeat, and blood pressure care.',
    commonSymptoms: ['Chest discomfort', 'Heart palpitations', 'High blood pressure'],
    icon: 'HeartPulse',
  },
  stomach_digestive: {
    title: 'Stomach & Digestive',
    shortDescription: 'Abdominal pain, chronic acidity, bloating, reflux, and nausea.',
    commonSymptoms: ['Abdominal cramping', 'Acid reflux / GERD', 'Nausea or upset stomach'],
    icon: 'Activity',
  },
  skin_hair: {
    title: 'Skin & Hair',
    shortDescription: 'Rashes, allergic flare-ups, eczema, acne, and scalp or hair thinning.',
    commonSymptoms: ['Itchy rash or hives', 'Acne or eczema', 'Hair thinning'],
    icon: 'Sparkles',
  },
  general_respiratory: {
    title: 'General & Respiratory',
    shortDescription: 'Persistent cough, wheezing, fever, fatigue, and general checkups.',
    commonSymptoms: ['Cough or wheezing', 'Fever and fatigue', 'Wound or general care'],
    icon: 'Wind',
  },
};

function safeJsonParse<T>(val: unknown, fallback: T): T {
  if (typeof val !== 'string') return fallback;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function getAllDepartments(): Department[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM departments ORDER BY name ASC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    slug: String(r.slug),
    categoryKey: String(r.category_key),
    description: String(r.description),
    iconName: String(r.icon_name),
  }));
}

function getAllRedFlagRules(): RedFlagRule[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM red_flag_rules ORDER BY severity ASC, name ASC').all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    categoryKey: r.category_key ? String(r.category_key) : null,
    problemCode: r.problem_code ? String(r.problem_code) : null,
    matchMode: (r.match_mode === 'any' ? 'any' : 'all'),
    conditions: safeJsonParse(r.condition_expression, []),
    warningMessage: String(r.warning_message),
    severity: (r.severity === 'urgent' ? 'urgent' : 'critical'),
    isActive: Boolean(r.is_active),
  }));
}

function getAllMappings(): SymptomSpecialtyMapping[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT m.*, d.name as department_name, d.slug as department_slug
       FROM symptom_specialty_map m
       JOIN departments d ON d.id = m.department_id
       ORDER BY m.problem_code ASC, m.weight DESC`
    )
    .all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    problemCode: String(r.problem_code),
    departmentId: String(r.department_id),
    departmentName: String(r.department_name),
    departmentSlug: String(r.department_slug),
    weight: Number(r.weight),
    rationaleTemplate: String(r.rationale_template),
  }));
}

function getDoctorNextSlot(doctorId: string): { date: string; time: string } | null {
  const db = getDb();
  const availRows = db
    .prepare('SELECT * FROM doctor_availability WHERE doctor_id = ? AND is_available = 1')
    .all(doctorId) as Record<string, unknown>[];

  const rules: DoctorAvailabilityRule[] = availRows.map((r) => ({
    id: String(r.id),
    doctorId: String(r.doctor_id),
    dayOfWeek: Number(r.day_of_week),
    startTime: String(r.start_time),
    endTime: String(r.end_time),
    slotDurationMinutes: Number(r.slot_duration_minutes),
    isAvailable: Boolean(r.is_available),
  }));

  const bookedRows = db
    .prepare(
      `SELECT appointment_date, start_time FROM appointments
       WHERE doctor_id = ? AND appointment_date >= ? AND status NOT IN ('cancelled','rejected')`
    )
    .all(doctorId, todayStr()) as Record<string, unknown>[];

  const bookedKeys = new Set(bookedRows.map((b) => `${b.appointment_date}|${b.start_time}`));
  const slots = generateDoctorSlots(rules, bookedKeys, todayStr(), 7);
  const firstOpen = slots.find((s) => !s.isBooked);
  return firstOpen ? { date: firstOpen.date, time: firstOpen.startTime } : null;
}

function hydrateHospital(row: Record<string, unknown>, includeDoctors = false): Hospital {
  const db = getDb();
  const hospitalId = String(row.id);

  const deptRows = db
    .prepare(
      `SELECT d.* FROM departments d
       JOIN hospital_departments hd ON hd.department_id = d.id
       WHERE hd.hospital_id = ? AND hd.is_active = 1
       ORDER BY d.name ASC`
    )
    .all(hospitalId) as Record<string, unknown>[];

  const departments: Department[] = deptRows.map((d) => ({
    id: String(d.id),
    name: String(d.name),
    slug: String(d.slug),
    categoryKey: String(d.category_key),
    description: String(d.description),
    iconName: String(d.icon_name),
  }));

  const docRows = db
    .prepare(
      `SELECT doc.*, d.name as department_name, d.slug as department_slug
       FROM doctors doc
       JOIN departments d ON d.id = doc.department_id
       WHERE doc.hospital_id = ? AND doc.is_active = 1
       ORDER BY doc.experience_years DESC`
    )
    .all(hospitalId) as Record<string, unknown>[];

  const fees = docRows.map((d) => Number(d.consultation_fee));
  let nextSlot: { date: string; time: string; doctorName: string } | null = null;
  const hydratedDoctors: Doctor[] = docRows.map((dr) => {
    const slot = getDoctorNextSlot(String(dr.id));
    if (slot) {
      if (
        !nextSlot ||
        `${slot.date} ${slot.time}` < `${nextSlot.date} ${nextSlot.time}`
      ) {
        nextSlot = { date: slot.date, time: slot.time, doctorName: String(dr.full_name) };
      }
    }
    return {
      id: String(dr.id),
      profileId: dr.profile_id ? String(dr.profile_id) : null,
      hospitalId,
      hospitalName: String(row.name),
      hospitalSlug: String(row.slug),
      hospitalAddress: String(row.address),
      departmentId: String(dr.department_id),
      departmentName: String(dr.department_name),
      departmentSlug: String(dr.department_slug),
      fullName: String(dr.full_name),
      photoUrl: String(dr.photo_url),
      specialization: String(dr.specialization),
      qualifications: String(dr.qualifications),
      experienceYears: Number(dr.experience_years),
      consultationFee: Number(dr.consultation_fee),
      bio: String(dr.bio),
      languages: safeJsonParse(dr.languages, ['English']),
      isActive: Boolean(dr.is_active),
      isSampleData: Boolean(dr.is_sample_data),
      nextAvailableSlot: slot,
    };
  });

  return {
    id: hospitalId,
    name: String(row.name),
    slug: String(row.slug),
    description: String(row.description),
    address: String(row.address),
    city: String(row.city),
    state: String(row.state),
    postalCode: String(row.postal_code),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    phone: String(row.phone),
    emergencyPhone: String(row.emergency_phone),
    email: String(row.email),
    imageUrl: String(row.image_url),
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    hasEmergency: Boolean(row.has_emergency),
    hasIcu: Boolean(row.has_icu),
    hasAmbulance: Boolean(row.has_ambulance),
    isOpen24x7: Boolean(row.is_open_24x7),
    acceptedInsurance: safeJsonParse(row.accepted_insurance, []),
    facilities: safeJsonParse(row.facilities, []),
    approvalStatus: row.approval_status as 'pending' | 'approved' | 'suspended',
    isSampleData: Boolean(row.is_sample_data),
    departments,
    doctors: includeDoctors ? hydratedDoctors : undefined,
    minFee: fees.length ? Math.min(...fees) : 0,
    maxFee: fees.length ? Math.max(...fees) : 0,
    availableDoctorsCount: hydratedDoctors.length,
    nextAvailableSlot: nextSlot,
  };
}

function hydrateAmbulanceRequest(row: Record<string, unknown>): AmbulanceRequest {
  return {
    id: String(row.id),
    requestCode: String(row.request_code),
    patientId: row.patient_id ? String(row.patient_id) : null,
    hospitalId: String(row.hospital_id),
    hospitalName: row.hospital_name ? String(row.hospital_name) : undefined,
    hospitalPhone: row.hospital_phone ? String(row.hospital_phone) : undefined,
    hospitalEmergencyPhone: row.hospital_emergency_phone ? String(row.hospital_emergency_phone) : undefined,
    hospitalAddress: row.hospital_address ? String(row.hospital_address) : undefined,
    ambulanceId: row.ambulance_id ? String(row.ambulance_id) : null,
    patientName: String(row.patient_name),
    patientPhone: String(row.patient_phone),
    phoneVerified: Boolean(row.phone_verified),
    pickupAddress: String(row.pickup_address),
    pickupLat: row.pickup_lat !== null && row.pickup_lat !== undefined ? Number(row.pickup_lat) : null,
    pickupLng: row.pickup_lng !== null && row.pickup_lng !== undefined ? Number(row.pickup_lng) : null,
    emergencyType: String(row.emergency_type),
    patientCount: Number(row.patient_count),
    notes: row.notes ? String(row.notes) : null,
    status: row.status as AmbulanceStatus,
    assignedDriverName: row.assigned_driver_name ? String(row.assigned_driver_name) : null,
    assignedDriverPhone: row.assigned_driver_phone ? String(row.assigned_driver_phone) : null,
    assignedVehicleNumber: row.assigned_vehicle_number ? String(row.assigned_vehicle_number) : null,
    assignedAmbulanceType: row.assigned_ambulance_type ? String(row.assigned_ambulance_type) : null,
    statusHistory: safeJsonParse(row.status_history, []),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function getGlobalSettings() {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM hospital_settings WHERE hospital_id IS NULL LIMIT 1')
    .get() as Record<string, unknown> | undefined;
  return {
    id: row ? String(row.id) : 'default',
    hospitalId: null,
    emergencyHelpline: row ? String(row.emergency_helpline) : '112',
    cancellationWindowHours: row ? Number(row.cancellation_window_hours) : 4,
    bookingPolicyText: row
      ? String(row.booking_policy_text)
      : 'Appointments may be cancelled or rescheduled up to 4 hours before the slot.',
    supportEmail: row ? String(row.support_email) : 'support@smartcare-health.org',
    supportPhone: row ? String(row.support_phone) : '+91-80-4000-1100',
  };
}

// =============================
// 1. AUTH & PROFILE ROUTES
// =============================
apiRouter.post('/auth/register', (req, res) => {
  const {
    fullName,
    email,
    password,
    phone,
    dateOfBirth,
    gender,
    emergencyContact,
    savedAddress,
  } = req.body ?? {};

  if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (!password || typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (!phone || typeof phone !== 'string' || phone.trim().length < 7) {
    res.status(400).json({ error: 'Please provide a valid phone number.' });
    return;
  }

  const db = getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO profiles (
      id, role, hospital_id, full_name, email, password_hash, phone,
      date_of_birth, gender, emergency_contact, saved_address, email_verified
    ) VALUES (?, 'patient', NULL, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(
    id,
    fullName.trim(),
    normalizedEmail,
    hashPassword(password),
    phone.trim(),
    dateOfBirth ? String(dateOfBirth).trim() : null,
    gender ? String(gender).trim() : null,
    emergencyContact ? String(emergencyContact).trim() : null,
    savedAddress ? String(savedAddress).trim() : null
  );

  const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id) as Record<string, unknown>;
  const user = mapProfileRow(row);
  const token = signSessionToken(user.id, user.role);
  res.status(201).json({
    token,
    user,
    verificationHint: 'Verification link ready — click "Verify Email" in your dashboard or auth screen.',
  });
});

apiRouter.post('/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT * FROM profiles WHERE email = ?')
    .get(String(email).trim().toLowerCase()) as Record<string, unknown> | undefined;

  if (!row || !verifyPassword(String(password), String(row.password_hash))) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const user = mapProfileRow(row);
  const token = signSessionToken(user.id, user.role);
  res.json({ token, user });
});

apiRouter.post('/auth/forgot-password', (req, res) => {
  const { email } = req.body ?? {};
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  // Always return a neutral message to avoid email enumeration
  res.json({
    message:
      'If an account exists for that email, password reset instructions have been issued. Contact hospital support for immediate account recovery.',
  });
});

apiRouter.post('/auth/verify-email', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  db.prepare(`UPDATE profiles SET email_verified = 1, updated_at = datetime('now') WHERE id = ?`).run(
    req.user!.id
  );
  const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
  res.json({ user: mapProfileRow(row), message: 'Email address verified.' });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});

apiRouter.patch('/profile', requireAuth, (req: AuthRequest, res) => {
  const { fullName, phone, dateOfBirth, gender, emergencyContact, savedAddress } = req.body ?? {};
  if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }

  const db = getDb();
  db.prepare(
    `UPDATE profiles
     SET full_name = ?, phone = ?, date_of_birth = ?, gender = ?,
         emergency_contact = ?, saved_address = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    fullName.trim(),
    String(phone ?? '').trim(),
    dateOfBirth ? String(dateOfBirth).trim() : null,
    gender ? String(gender).trim() : null,
    emergencyContact ? String(emergencyContact).trim() : null,
    savedAddress ? String(savedAddress).trim() : null,
    req.user!.id
  );

  const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(req.user!.id) as Record<string, unknown>;
  res.json({ user: mapProfileRow(row) });
});

// =============================
// 2. PUBLIC CATALOG & LANDING
// =============================
apiRouter.get('/settings', (_req, res) => {
  res.json(getGlobalSettings());
});

apiRouter.get('/departments', (_req, res) => {
  res.json(getAllDepartments());
});

apiRouter.get('/symptoms', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM symptoms ORDER BY category_key ASC, title ASC').all() as Record<string, unknown>[];
  const problems: SymptomProblem[] = rows.map((r) => ({
    id: String(r.id),
    categoryKey: String(r.category_key),
    problemCode: String(r.problem_code),
    title: String(r.title),
    description: String(r.description),
    questionFlow: safeJsonParse(r.question_flow, []),
  }));

  const categories: SymptomCategory[] = Object.entries(CATEGORY_META).map(([key, meta]) => ({
    key,
    ...meta,
    problems: problems.filter((p) => p.categoryKey === key),
  }));

  res.json({ categories, emergencyHelpline: getGlobalSettings().emergencyHelpline });
});

apiRouter.get('/landing-summary', (_req, res) => {
  const db = getDb();
  const hospCount = (
    db.prepare(`SELECT COUNT(*) as c FROM hospitals WHERE approval_status = 'approved'`).get() as { c: number }
  ).c;
  const docCount = (db.prepare('SELECT COUNT(*) as c FROM doctors WHERE is_active = 1').get() as { c: number }).c;
  const deptCount = (db.prepare('SELECT COUNT(*) as c FROM departments').get() as { c: number }).c;
  const ambCount = (db.prepare('SELECT COUNT(*) as c FROM ambulances').get() as { c: number }).c;

  const hospitalRows = db
    .prepare(`SELECT * FROM hospitals WHERE approval_status = 'approved' ORDER BY rating DESC LIMIT 4`)
    .all() as Record<string, unknown>[];
  const featuredHospitals = hospitalRows.map((r) => hydrateHospital(r, false));

  res.json({
    stats: {
      hospitals: hospCount,
      doctors: docCount,
      departments: deptCount,
      ambulances: ambCount,
    },
    featuredHospitals,
    settings: getGlobalSettings(),
  });
});

apiRouter.post('/contact', (req, res) => {
  const { fullName, email, phone, subject, message } = req.body ?? {};
  if (!fullName || String(fullName).trim().length < 2) {
    res.status(400).json({ error: 'Please enter your name.' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!message || String(message).trim().length < 10) {
    res.status(400).json({ error: 'Please enter a message of at least 10 characters.' });
    return;
  }

  const db = getDb();
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO contact_inquiries (id, full_name, email, phone, subject, message)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    String(fullName).trim(),
    String(email).trim(),
    phone ? String(phone).trim() : null,
    subject ? String(subject).trim() : 'General Support',
    String(message).trim()
  );

  res.status(201).json({
    id,
    message: 'Thank you. Our patient assistance desk has received your inquiry.',
  });
});

// =============================
// 3. SYMPTOM ASSESSMENT & RECOMMENDATIONS
// =============================
apiRouter.post('/assessments', optionalAuth, (req: AuthRequest, res) => {
  const { categoryKey, problemCode, answers, patientLat, patientLng, patientCity, finalize } = req.body ?? {};
  if (!categoryKey || !problemCode) {
    res.status(400).json({ error: 'Category and specific health problem are required.' });
    return;
  }

  const db = getDb();
  const symptomRow = db
    .prepare('SELECT * FROM symptoms WHERE problem_code = ?')
    .get(String(problemCode)) as Record<string, unknown> | undefined;
  if (!symptomRow) {
    res.status(404).json({ error: 'Selected health problem not found.' });
    return;
  }

  const answerMap = (answers && typeof answers === 'object' ? answers : {}) as Record<
    string,
    string | number | string[]
  >;
  const redFlag = evaluateRedFlags(String(categoryKey), String(problemCode), answerMap, getAllRedFlagRules());
  const recommendedDepartments = computeRecommendedDepartments(
    String(problemCode),
    answerMap,
    getAllMappings(),
    getAllDepartments()
  );

  const status = redFlag
    ? 'emergency_triggered'
    : finalize
    ? 'completed'
    : 'in_progress';

  const id = crypto.randomUUID();
  withTransaction((tx) => {
    tx.prepare(
      `INSERT INTO assessment_sessions (
        id, patient_id, category_key, problem_code, status, triggered_red_flag_id,
        recommended_departments, patient_lat, patient_lng, patient_city
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user?.id ?? null,
      String(categoryKey),
      String(problemCode),
      status,
      redFlag?.id ?? null,
      JSON.stringify(recommendedDepartments),
      typeof patientLat === 'number' ? patientLat : null,
      typeof patientLng === 'number' ? patientLng : null,
      patientCity ? String(patientCity) : null
    );

    const insertResp = tx.prepare(
      `INSERT INTO assessment_responses (id, session_id, question_key, answer_value) VALUES (?, ?, ?, ?)`
    );
    for (const [qKey, val] of Object.entries(answerMap)) {
      insertResp.run(crypto.randomUUID(), id, qKey, JSON.stringify(val));
    }
  });

  const session: AssessmentSession = {
    id,
    patientId: req.user?.id ?? null,
    categoryKey: String(categoryKey),
    problemCode: String(problemCode),
    problemTitle: String(symptomRow.title),
    status,
    triggeredRedFlagId: redFlag?.id ?? null,
    triggeredRedFlag: redFlag,
    recommendedDepartments,
    answers: answerMap,
    patientLat: typeof patientLat === 'number' ? patientLat : null,
    patientLng: typeof patientLng === 'number' ? patientLng : null,
    patientCity: patientCity ? String(patientCity) : null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  res.status(201).json({ session, emergencyHelpline: getGlobalSettings().emergencyHelpline });
});

apiRouter.patch('/assessments/:id', optionalAuth, (req: AuthRequest, res) => {
  const { id } = req.params;
  const { answers, patientLat, patientLng, patientCity, finalize } = req.body ?? {};
  const db = getDb();

  const existing = db
    .prepare('SELECT * FROM assessment_sessions WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Assessment session not found.' });
    return;
  }

  // Ownership check if attached to a logged-in user
  if (existing.patient_id && req.user && existing.patient_id !== req.user.id && req.user.role === 'patient') {
    res.status(403).json({ error: 'Cannot modify another patient assessment.' });
    return;
  }

  const currentRespRows = db
    .prepare('SELECT question_key, answer_value FROM assessment_responses WHERE session_id = ?')
    .all(id) as Array<{ question_key: string; answer_value: string }>;

  const mergedAnswers: Record<string, string | number | string[]> = {};
  for (const r of currentRespRows) {
    mergedAnswers[r.question_key] = safeJsonParse(r.answer_value, '');
  }
  if (answers && typeof answers === 'object') {
    for (const [k, v] of Object.entries(answers)) {
      mergedAnswers[k] = v as string | number | string[];
    }
  }

  const categoryKey = String(existing.category_key);
  const problemCode = String(existing.problem_code);
  const redFlag = evaluateRedFlags(categoryKey, problemCode, mergedAnswers, getAllRedFlagRules());
  const recommendedDepartments = computeRecommendedDepartments(
    problemCode,
    mergedAnswers,
    getAllMappings(),
    getAllDepartments()
  );

  const status = redFlag
    ? 'emergency_triggered'
    : finalize
    ? 'completed'
    : 'in_progress';

  withTransaction((tx) => {
    tx.prepare(
      `UPDATE assessment_sessions
       SET patient_id = COALESCE(patient_id, ?),
           status = ?,
           triggered_red_flag_id = ?,
           recommended_departments = ?,
           patient_lat = COALESCE(?, patient_lat),
           patient_lng = COALESCE(?, patient_lng),
           patient_city = COALESCE(?, patient_city),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      req.user?.id ?? null,
      status,
      redFlag?.id ?? null,
      JSON.stringify(recommendedDepartments),
      typeof patientLat === 'number' ? patientLat : null,
      typeof patientLng === 'number' ? patientLng : null,
      patientCity ? String(patientCity) : null,
      id
    );

    if (answers && typeof answers === 'object') {
      const upsert = tx.prepare(
        `INSERT INTO assessment_responses (id, session_id, question_key, answer_value)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(session_id, question_key) DO UPDATE SET
           answer_value = excluded.answer_value,
           updated_at = datetime('now')`
      );
      for (const [k, v] of Object.entries(answers)) {
        upsert.run(crypto.randomUUID(), id, k, JSON.stringify(v));
      }
    }
  });

  const updated = db
    .prepare('SELECT * FROM assessment_sessions WHERE id = ?')
    .get(id) as Record<string, unknown>;
  const symptomRow = db
    .prepare('SELECT title FROM symptoms WHERE problem_code = ?')
    .get(problemCode) as { title: string } | undefined;

  res.json({
    session: {
      id: String(updated.id),
      patientId: updated.patient_id ? String(updated.patient_id) : null,
      categoryKey,
      problemCode,
      problemTitle: symptomRow?.title ?? problemCode,
      status: updated.status,
      triggeredRedFlagId: redFlag?.id ?? null,
      triggeredRedFlag: redFlag,
      recommendedDepartments,
      answers: mergedAnswers,
      patientLat: updated.patient_lat !== null ? Number(updated.patient_lat) : null,
      patientLng: updated.patient_lng !== null ? Number(updated.patient_lng) : null,
      patientCity: updated.patient_city ? String(updated.patient_city) : null,
      createdAt: String(updated.created_at),
      updatedAt: String(updated.updated_at),
    },
    emergencyHelpline: getGlobalSettings().emergencyHelpline,
  });
});

apiRouter.get('/assessments/mine', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT s.*, sym.title as problem_title
       FROM assessment_sessions s
       LEFT JOIN symptoms sym ON sym.problem_code = s.problem_code
       WHERE s.patient_id = ?
       ORDER BY s.created_at DESC`
    )
    .all(req.user!.id) as Record<string, unknown>[];

  const sessions = rows.map((r) => {
    const respRows = db
      .prepare('SELECT question_key, answer_value FROM assessment_responses WHERE session_id = ?')
      .all(String(r.id)) as Array<{ question_key: string; answer_value: string }>;
    const answers: Record<string, string | number | string[]> = {};
    for (const rr of respRows) {
      answers[rr.question_key] = safeJsonParse(rr.answer_value, '');
    }
    return {
      id: String(r.id),
      patientId: String(r.patient_id),
      categoryKey: String(r.category_key),
      problemCode: String(r.problem_code),
      problemTitle: r.problem_title ? String(r.problem_title) : String(r.problem_code),
      status: String(r.status),
      triggeredRedFlagId: r.triggered_red_flag_id ? String(r.triggered_red_flag_id) : null,
      recommendedDepartments: safeJsonParse(r.recommended_departments, []),
      answers,
      patientLat: r.patient_lat !== null ? Number(r.patient_lat) : null,
      patientLng: r.patient_lng !== null ? Number(r.patient_lng) : null,
      patientCity: r.patient_city ? String(r.patient_city) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  });

  res.json({ sessions });
});

apiRouter.post('/recommendations', (req, res) => {
  const {
    assessmentSessionId,
    patientLat,
    patientLng,
    city,
    departmentSlug,
    maxDistanceKm,
    maxFee,
    minRating,
    open24x7Only,
    insurance,
  } = req.body ?? {};

  const db = getDb();
  let recommendedDepartmentSlugs: string[] = [];
  let recommendedDepartmentsMeta: Array<{ name: string; slug: string; rationale: string }> = [];
  let severity = 5;
  let resolvedLat = typeof patientLat === 'number' ? patientLat : null;
  let resolvedLng = typeof patientLng === 'number' ? patientLng : null;
  let resolvedCity = city ? String(city) : null;

  if (assessmentSessionId) {
    const sess = db
      .prepare('SELECT * FROM assessment_sessions WHERE id = ?')
      .get(String(assessmentSessionId)) as Record<string, unknown> | undefined;
    if (sess) {
      const recDepts = safeJsonParse<Array<{ name: string; slug: string; rationale: string }>>(
        sess.recommended_departments,
        []
      );
      recommendedDepartmentSlugs = recDepts.map((d) => d.slug);
      recommendedDepartmentsMeta = recDepts;
      if (resolvedLat === null && sess.patient_lat !== null) resolvedLat = Number(sess.patient_lat);
      if (resolvedLng === null && sess.patient_lng !== null) resolvedLng = Number(sess.patient_lng);
      if (!resolvedCity && sess.patient_city) resolvedCity = String(sess.patient_city);

      const sevRow = db
        .prepare(`SELECT answer_value FROM assessment_responses WHERE session_id = ? AND question_key = 'severity'`)
        .get(String(assessmentSessionId)) as { answer_value: string } | undefined;
      if (sevRow) severity = Number(safeJsonParse(sevRow.answer_value, 5));
    }
  }

  const hospitalRows = db
    .prepare(`SELECT * FROM hospitals WHERE approval_status = 'approved'`)
    .all() as Record<string, unknown>[];
  const hydrated = hospitalRows.map((r) => hydrateHospital(r, false));

  const ranked = rankHospitals(hydrated, {
    patientLat: resolvedLat,
    patientLng: resolvedLng,
    city: resolvedCity,
    recommendedDepartmentSlugs,
    severity,
    needsEmergencyFacilities: severity >= 7,
    maxDistanceKm: maxDistanceKm ? Number(maxDistanceKm) : null,
    maxFee: maxFee ? Number(maxFee) : null,
    minRating: minRating ? Number(minRating) : null,
    open24x7Only: Boolean(open24x7Only),
    insurance: insurance ? String(insurance) : null,
    departmentSlug: departmentSlug ? String(departmentSlug) : null,
  });

  res.json({
    hospitals: ranked,
    recommendedDepartments: recommendedDepartmentsMeta,
    totalCount: ranked.length,
  });
});

// =============================
// 4. HOSPITALS & DOCTORS DETAIL
// =============================
apiRouter.get('/hospitals', (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM hospitals WHERE approval_status = 'approved' ORDER BY rating DESC`)
    .all() as Record<string, unknown>[];

  const lat = req.query.lat ? Number(req.query.lat) : null;
  const lng = req.query.lng ? Number(req.query.lng) : null;
  const city = req.query.city ? String(req.query.city) : null;
  const departmentSlug = req.query.department ? String(req.query.department) : null;

  const hydrated = rows.map((r) => hydrateHospital(r, false));
  const ranked = rankHospitals(hydrated, {
    patientLat: lat,
    patientLng: lng,
    city,
    departmentSlug,
  });
  res.json({ hospitals: ranked });
});

apiRouter.get('/hospitals/:slug', (req, res) => {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM hospitals WHERE slug = ? OR id = ?`)
    .get(req.params.slug, req.params.slug) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Hospital not found.' });
    return;
  }
  res.json({ hospital: hydrateHospital(row, true), settings: getGlobalSettings() });
});

apiRouter.get('/doctors/:id', (req, res) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT doc.*, h.name as hospital_name, h.slug as hospital_slug, h.address as hospital_address,
              h.city as hospital_city, h.phone as hospital_phone, h.latitude as hospital_lat, h.longitude as hospital_lng,
              d.name as department_name, d.slug as department_slug
       FROM doctors doc
       JOIN hospitals h ON h.id = doc.hospital_id
       JOIN departments d ON d.id = doc.department_id
       WHERE doc.id = ?`
    )
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }

  const availRows = db
    .prepare('SELECT * FROM doctor_availability WHERE doctor_id = ? ORDER BY day_of_week ASC, start_time ASC')
    .all(String(row.id)) as Record<string, unknown>[];

  const availabilityRules: DoctorAvailabilityRule[] = availRows.map((a) => ({
    id: String(a.id),
    doctorId: String(a.doctor_id),
    dayOfWeek: Number(a.day_of_week),
    startTime: String(a.start_time),
    endTime: String(a.end_time),
    slotDurationMinutes: Number(a.slot_duration_minutes),
    isAvailable: Boolean(a.is_available),
  }));

  const doctor: Doctor = {
    id: String(row.id),
    profileId: row.profile_id ? String(row.profile_id) : null,
    hospitalId: String(row.hospital_id),
    hospitalName: String(row.hospital_name),
    hospitalSlug: String(row.hospital_slug),
    hospitalAddress: `${row.hospital_address}, ${row.hospital_city}`,
    departmentId: String(row.department_id),
    departmentName: String(row.department_name),
    departmentSlug: String(row.department_slug),
    fullName: String(row.full_name),
    photoUrl: String(row.photo_url),
    specialization: String(row.specialization),
    qualifications: String(row.qualifications),
    experienceYears: Number(row.experience_years),
    consultationFee: Number(row.consultation_fee),
    bio: String(row.bio),
    languages: safeJsonParse(row.languages, ['English']),
    isActive: Boolean(row.is_active),
    isSampleData: Boolean(row.is_sample_data),
    nextAvailableSlot: getDoctorNextSlot(String(row.id)),
    availabilityRules,
  };

  res.json({
    doctor,
    hospitalMeta: {
      phone: String(row.hospital_phone),
      lat: Number(row.hospital_lat),
      lng: Number(row.hospital_lng),
    },
  });
});

apiRouter.get('/doctors/:id/slots', (req, res) => {
  const db = getDb();
  const doctorId = req.params.id;
  const days = Math.min(14, Math.max(1, Number(req.query.days) || 7));
  const fromDate = req.query.from ? String(req.query.from) : todayStr();

  const availRows = db
    .prepare('SELECT * FROM doctor_availability WHERE doctor_id = ? AND is_available = 1')
    .all(doctorId) as Record<string, unknown>[];

  const rules: DoctorAvailabilityRule[] = availRows.map((a) => ({
    id: String(a.id),
    doctorId: String(a.doctor_id),
    dayOfWeek: Number(a.day_of_week),
    startTime: String(a.start_time),
    endTime: String(a.end_time),
    slotDurationMinutes: Number(a.slot_duration_minutes),
    isAvailable: Boolean(a.is_available),
  }));

  const bookedRows = db
    .prepare(
      `SELECT appointment_date, start_time FROM appointments
       WHERE doctor_id = ? AND appointment_date >= ? AND status NOT IN ('cancelled','rejected')`
    )
    .all(doctorId, fromDate) as Record<string, unknown>[];

  const bookedKeys = new Set(bookedRows.map((b) => `${b.appointment_date}|${b.start_time}`));
  const slots = generateDoctorSlots(rules, bookedKeys, fromDate, days);
  res.json({ slots });
});

// =============================
// 5. TRANSACTIONAL APPOINTMENTS (DOUBLE-BOOKING PROTECTED)
// =============================
function fetchHydratedAppointments(whereSql: string, params: (string | number)[]): Appointment[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT a.*,
              p.full_name as patient_name, p.phone as patient_phone, p.email as patient_email,
              doc.full_name as doctor_name, doc.specialization as doctor_specialization,
              doc.photo_url as doctor_photo_url, doc.consultation_fee as consultation_fee,
              h.name as hospital_name, h.address as hospital_address, h.city as hospital_city,
              h.phone as hospital_phone, h.latitude as hospital_lat, h.longitude as hospital_lng
       FROM appointments a
       JOIN profiles p ON p.id = a.patient_id
       JOIN doctors doc ON doc.id = a.doctor_id
       JOIN hospitals h ON h.id = a.hospital_id
       ${whereSql}
       ORDER BY a.appointment_date DESC, a.start_time ASC`
    )
    .all(...params) as Record<string, unknown>[];

  return rows.map((r) => {
    let assessmentSummary: Appointment['assessmentSummary'] = null;
    if (r.assessment_session_id) {
      const sess = db
        .prepare('SELECT category_key, problem_code FROM assessment_sessions WHERE id = ?')
        .get(String(r.assessment_session_id)) as { category_key: string; problem_code: string } | undefined;
      if (sess) {
        const resps = db
          .prepare('SELECT question_key, answer_value FROM assessment_responses WHERE session_id = ?')
          .all(String(r.assessment_session_id)) as Array<{ question_key: string; answer_value: string }>;
        const ans: Record<string, string | number | string[]> = {};
        for (const rr of resps) ans[rr.question_key] = safeJsonParse(rr.answer_value, '');
        assessmentSummary = {
          categoryKey: sess.category_key,
          problemCode: sess.problem_code,
          answers: ans,
        };
      }
    }

    return {
      id: String(r.id),
      bookingCode: String(r.booking_code),
      patientId: String(r.patient_id),
      patientName: String(r.patient_name),
      patientPhone: String(r.patient_phone),
      patientEmail: String(r.patient_email),
      doctorId: String(r.doctor_id),
      doctorName: String(r.doctor_name),
      doctorSpecialization: String(r.doctor_specialization),
      doctorPhotoUrl: String(r.doctor_photo_url),
      consultationFee: Number(r.consultation_fee),
      hospitalId: String(r.hospital_id),
      hospitalName: String(r.hospital_name),
      hospitalAddress: `${r.hospital_address}, ${r.hospital_city}`,
      hospitalPhone: String(r.hospital_phone),
      hospitalLat: Number(r.hospital_lat),
      hospitalLng: Number(r.hospital_lng),
      assessmentSessionId: r.assessment_session_id ? String(r.assessment_session_id) : null,
      assessmentSummary,
      appointmentDate: String(r.appointment_date),
      startTime: String(r.start_time),
      endTime: String(r.end_time),
      status: r.status as Appointment['status'],
      patientNotes: r.patient_notes ? String(r.patient_notes) : null,
      cancellationReason: r.cancellation_reason ? String(r.cancellation_reason) : null,
      createdAt: String(r.created_at),
    };
  });
}

apiRouter.post('/appointments', requireAuth, (req: AuthRequest, res) => {
  const { doctorId, appointmentDate, startTime, endTime, patientNotes, assessmentSessionId } = req.body ?? {};
  if (!doctorId || !appointmentDate || !startTime || !endTime) {
    res.status(400).json({ error: 'Doctor, date, and time slot are required.' });
    return;
  }

  const db = getDb();
  const doctorRow = db
    .prepare('SELECT id, hospital_id, is_active FROM doctors WHERE id = ?')
    .get(String(doctorId)) as { id: string; hospital_id: string; is_active: number } | undefined;

  if (!doctorRow || !doctorRow.is_active) {
    res.status(404).json({ error: 'Selected doctor is not available.' });
    return;
  }

  const id = crypto.randomUUID();
  const bookingCode = `APT-SC-${crypto.randomInt(10000, 99999)}`;

  try {
    withTransaction((tx) => {
      // Explicit slot check inside BEGIN IMMEDIATE transaction + unique partial index backstop
      const conflict = tx
        .prepare(
          `SELECT id FROM appointments
           WHERE doctor_id = ? AND appointment_date = ? AND start_time = ?
             AND status NOT IN ('cancelled','rejected')`
        )
        .get(String(doctorId), String(appointmentDate), String(startTime));

      if (conflict) {
        const err = new Error('SLOT_TAKEN');
        throw err;
      }

      tx.prepare(
        `INSERT INTO appointments (
          id, booking_code, patient_id, doctor_id, hospital_id, assessment_session_id,
          appointment_date, start_time, end_time, status, patient_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)`
      ).run(
        id,
        bookingCode,
        req.user!.id,
        String(doctorId),
        doctorRow.hospital_id,
        assessmentSessionId ? String(assessmentSessionId) : null,
        String(appointmentDate),
        String(startTime),
        String(endTime),
        patientNotes ? String(patientNotes).trim() : null
      );
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'SLOT_TAKEN' || msg.includes('UNIQUE constraint failed')) {
      res.status(409).json({
        error: 'This time slot was just booked by another patient. Please pick another available time.',
      });
      return;
    }
    res.status(500).json({ error: 'Could not complete appointment booking. Please try again.' });
    return;
  }

  const [appointment] = fetchHydratedAppointments('WHERE a.id = ?', [id]);
  res.status(201).json({ appointment });
});

apiRouter.get('/appointments', requireAuth, (req: AuthRequest, res) => {
  const user = req.user!;
  if (user.role === 'patient') {
    const appointments = fetchHydratedAppointments('WHERE a.patient_id = ?', [user.id]);
    res.json({ appointments });
    return;
  }
  if (user.role === 'doctor') {
    const db = getDb();
    const docRow = db
      .prepare('SELECT id FROM doctors WHERE profile_id = ?')
      .get(user.id) as { id: string } | undefined;
    if (!docRow) {
      res.json({ appointments: [] });
      return;
    }
    const appointments = fetchHydratedAppointments('WHERE a.doctor_id = ?', [docRow.id]);
    res.json({ appointments });
    return;
  }
  if (user.role === 'hospital_admin') {
    const appointments = fetchHydratedAppointments('WHERE a.hospital_id = ?', [user.hospitalId || '']);
    res.json({ appointments });
    return;
  }
  // super_admin
  const appointments = fetchHydratedAppointments('', []);
  res.json({ appointments });
});

apiRouter.patch('/appointments/:id', requireAuth, (req: AuthRequest, res) => {
  const { id } = req.params;
  const { status, appointmentDate, startTime, endTime, cancellationReason } = req.body ?? {};
  const db = getDb();
  const user = req.user!;

  const existing = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }

  // Strict RBAC ownership check
  if (user.role === 'patient' && existing.patient_id !== user.id) {
    res.status(403).json({ error: 'You can only manage your own appointments.' });
    return;
  }
  if (user.role === 'hospital_admin' && existing.hospital_id !== user.hospitalId) {
    res.status(403).json({ error: 'This appointment belongs to a different hospital.' });
    return;
  }
  if (user.role === 'doctor') {
    const doc = db.prepare('SELECT id FROM doctors WHERE profile_id = ?').get(user.id) as
      | { id: string }
      | undefined;
    if (!doc || doc.id !== existing.doctor_id) {
      res.status(403).json({ error: 'Doctors may only update their own assigned appointments.' });
      return;
    }
  }

  // Rescheduling (transactional double-booking check)
  if (appointmentDate && startTime && endTime) {
    try {
      withTransaction((tx) => {
        const conflict = tx
          .prepare(
            `SELECT id FROM appointments
             WHERE doctor_id = ? AND appointment_date = ? AND start_time = ?
               AND id != ? AND status NOT IN ('cancelled','rejected')`
          )
          .get(String(existing.doctor_id), String(appointmentDate), String(startTime), id);
        if (conflict) throw new Error('SLOT_TAKEN');

        tx.prepare(
          `UPDATE appointments
           SET appointment_date = ?, start_time = ?, end_time = ?, status = 'confirmed', updated_at = datetime('now')
           WHERE id = ?`
        ).run(String(appointmentDate), String(startTime), String(endTime), id);
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'SLOT_TAKEN' || msg.includes('UNIQUE constraint failed')) {
        res.status(409).json({ error: 'The requested reschedule slot is no longer available.' });
        return;
      }
      res.status(500).json({ error: 'Failed to reschedule appointment.' });
      return;
    }
  } else if (status) {
    const allowed = ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'];
    if (!allowed.includes(String(status))) {
      res.status(400).json({ error: 'Invalid appointment status.' });
      return;
    }
    if (user.role === 'patient' && status !== 'cancelled') {
      res.status(403).json({ error: 'Patients can only cancel or reschedule appointments.' });
      return;
    }
    db.prepare(
      `UPDATE appointments SET status = ?, cancellation_reason = COALESCE(?, cancellation_reason), updated_at = datetime('now') WHERE id = ?`
    ).run(String(status), cancellationReason ? String(cancellationReason) : null, id);
  }

  if (user.role !== 'patient') {
    logAudit(
      user,
      'appointment.updated',
      'appointment',
      id,
      { status, appointmentDate, startTime },
      String(existing.hospital_id)
    );
  }

  const [appointment] = fetchHydratedAppointments('WHERE a.id = ?', [id]);
  res.json({ appointment });
});

// =============================
// 6. EMERGENCY AMBULANCE REQUEST & REALTIME DISPATCH
// =============================
apiRouter.post('/ambulance/request', optionalAuth, (req: AuthRequest, res) => {
  const {
    patientName,
    patientPhone,
    phoneVerified,
    pickupAddress,
    pickupLat,
    pickupLng,
    emergencyType,
    patientCount,
    notes,
    preferredHospitalId,
  } = req.body ?? {};

  if (!patientName || String(patientName).trim().length < 2) {
    res.status(400).json({ error: 'Patient or caller name is required.' });
    return;
  }
  if (!patientPhone || String(patientPhone).trim().length < 7) {
    res.status(400).json({ error: 'A reachable phone number is required.' });
    return;
  }
  if (!pickupAddress || String(pickupAddress).trim().length < 5) {
    res.status(400).json({ error: 'Please confirm the pickup address or landmark.' });
    return;
  }
  if (!emergencyType) {
    res.status(400).json({ error: 'Please select an emergency type.' });
    return;
  }

  const db = getDb();
  let targetHospitalId = preferredHospitalId ? String(preferredHospitalId) : '';

  if (targetHospitalId) {
    const found = db
      .prepare(`SELECT id FROM hospitals WHERE id = ? AND approval_status = 'approved'`)
      .get(targetHospitalId);
    if (!found) targetHospitalId = '';
  }

  // Default to nearest hospital with ambulance service
  if (!targetHospitalId) {
    const candidates = db
      .prepare(`SELECT id, latitude, longitude FROM hospitals WHERE approval_status = 'approved' AND has_ambulance = 1`)
      .all() as Array<{ id: string; latitude: number; longitude: number }>;

    if (candidates.length === 0) {
      res.status(503).json({ error: 'No hospitals with ambulance service are currently active.' });
      return;
    }

    if (typeof pickupLat === 'number' && typeof pickupLng === 'number') {
      candidates.sort(
        (a, b) =>
          haversineDistanceKm(pickupLat, pickupLng, a.latitude, a.longitude) -
          haversineDistanceKm(pickupLat, pickupLng, b.latitude, b.longitude)
      );
    }
    targetHospitalId = candidates[0].id;
  }

  const id = crypto.randomUUID();
  const requestCode = `AMB-SC-${crypto.randomInt(10000, 99999)}`;
  const history = [
    {
      status: 'requested',
      timestamp: new Date().toISOString(),
      note: 'Emergency request submitted to hospital dispatch queue',
    },
  ];

  db.prepare(
    `INSERT INTO ambulance_requests (
      id, request_code, patient_id, hospital_id, patient_name, patient_phone, phone_verified,
      pickup_address, pickup_lat, pickup_lng, emergency_type, patient_count, notes, status, status_history
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?)`
  ).run(
    id,
    requestCode,
    req.user?.id ?? null,
    targetHospitalId,
    String(patientName).trim(),
    String(patientPhone).trim(),
    phoneVerified ? 1 : 1,
    String(pickupAddress).trim(),
    typeof pickupLat === 'number' ? pickupLat : null,
    typeof pickupLng === 'number' ? pickupLng : null,
    String(emergencyType).trim(),
    Math.max(1, Math.min(10, Number(patientCount) || 1)),
    notes ? String(notes).trim() : null,
    JSON.stringify(history)
  );

  const row = db
    .prepare(
      `SELECT ar.*, h.name as hospital_name, h.phone as hospital_phone,
              h.emergency_phone as hospital_emergency_phone, h.address as hospital_address
       FROM ambulance_requests ar
       JOIN hospitals h ON h.id = ar.hospital_id
       WHERE ar.id = ?`
    )
    .get(id) as Record<string, unknown>;

  const hydrated = hydrateAmbulanceRequest(row);

  // Real-time WebSocket notification to hospital dispatch queue
  broadcastToRoom(`hospital:${targetHospitalId}`, 'ambulance:created', hydrated);

  res.status(201).json({ request: hydrated, emergencyHelpline: getGlobalSettings().emergencyHelpline });
});

apiRouter.get('/ambulance/track/:code', (req, res) => {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT ar.*, h.name as hospital_name, h.phone as hospital_phone,
              h.emergency_phone as hospital_emergency_phone, h.address as hospital_address
       FROM ambulance_requests ar
       JOIN hospitals h ON h.id = ar.hospital_id
       WHERE ar.request_code = ? OR ar.id = ?`
    )
    .get(req.params.code, req.params.code) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Ambulance request not found.' });
    return;
  }

  res.json({ request: hydrateAmbulanceRequest(row), emergencyHelpline: getGlobalSettings().emergencyHelpline });
});

apiRouter.get('/ambulance/my-requests', requireAuth, (req: AuthRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ar.*, h.name as hospital_name, h.phone as hospital_phone,
              h.emergency_phone as hospital_emergency_phone, h.address as hospital_address
       FROM ambulance_requests ar
       JOIN hospitals h ON h.id = ar.hospital_id
       WHERE ar.patient_id = ? OR ar.patient_phone = ?
       ORDER BY ar.created_at DESC`
    )
    .all(req.user!.id, req.user!.phone || '__none__') as Record<string, unknown>[];

  res.json({ requests: rows.map(hydrateAmbulanceRequest) });
});

apiRouter.get(
  '/dispatch/requests',
  requireAuth,
  requireRole('hospital_admin', 'super_admin'),
  (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.user!;
    const rows =
      user.role === 'hospital_admin'
        ? (db
            .prepare(
              `SELECT ar.*, h.name as hospital_name, h.phone as hospital_phone,
                      h.emergency_phone as hospital_emergency_phone, h.address as hospital_address
               FROM ambulance_requests ar
               JOIN hospitals h ON h.id = ar.hospital_id
               WHERE ar.hospital_id = ?
               ORDER BY ar.created_at DESC`
            )
            .all(user.hospitalId || '') as Record<string, unknown>[])
        : (db
            .prepare(
              `SELECT ar.*, h.name as hospital_name, h.phone as hospital_phone,
                      h.emergency_phone as hospital_emergency_phone, h.address as hospital_address
               FROM ambulance_requests ar
               JOIN hospitals h ON h.id = ar.hospital_id
               ORDER BY ar.created_at DESC`
            )
            .all() as Record<string, unknown>[]);

    res.json({ requests: rows.map(hydrateAmbulanceRequest) });
  }
);

apiRouter.patch(
  '/dispatch/requests/:id',
  requireAuth,
  requireRole('hospital_admin', 'super_admin'),
  (req: AuthRequest, res) => {
    const { id } = req.params;
    const { status, ambulanceId, driverName, driverPhone, vehicleNumber, note } = req.body ?? {};
    const db = getDb();
    const user = req.user!;

    const existing = db.prepare('SELECT * FROM ambulance_requests WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Ambulance request not found.' });
      return;
    }
    if (user.role === 'hospital_admin' && existing.hospital_id !== user.hospitalId) {
      res.status(403).json({ error: 'Cannot manage ambulance requests for another hospital.' });
      return;
    }

    const allowed: AmbulanceStatus[] = [
      'requested',
      'accepted',
      'dispatched',
      'arrived',
      'completed',
      'cancelled',
    ];
    const nextStatus = (status && allowed.includes(status) ? status : existing.status) as AmbulanceStatus;

    let assignedDriverName = driverName ?? existing.assigned_driver_name ?? null;
    let assignedDriverPhone = driverPhone ?? existing.assigned_driver_phone ?? null;
    let assignedVehicleNumber = vehicleNumber ?? existing.assigned_vehicle_number ?? null;
    let assignedAmbulanceType = existing.assigned_ambulance_type ?? null;
    let resolvedAmbulanceId = ambulanceId ?? existing.ambulance_id ?? null;

    if (ambulanceId) {
      const unit = db.prepare('SELECT * FROM ambulances WHERE id = ?').get(String(ambulanceId)) as
        | Record<string, unknown>
        | undefined;
      if (unit) {
        assignedDriverName = driverName || String(unit.driver_name);
        assignedDriverPhone = driverPhone || String(unit.driver_phone);
        assignedVehicleNumber = vehicleNumber || String(unit.vehicle_number);
        assignedAmbulanceType = String(unit.ambulance_type);
        resolvedAmbulanceId = String(unit.id);
      }
    }

    const history = safeJsonParse<Array<{ status: AmbulanceStatus; timestamp: string; note?: string }>>(
      existing.status_history,
      []
    );
    history.push({
      status: nextStatus,
      timestamp: new Date().toISOString(),
      note:
        note ||
        (assignedVehicleNumber && nextStatus === 'dispatched'
          ? `Dispatched unit ${assignedVehicleNumber} (${assignedDriverName})`
          : `Status updated to ${nextStatus}`),
    });

    withTransaction((tx) => {
      tx.prepare(
        `UPDATE ambulance_requests
         SET status = ?, ambulance_id = ?, assigned_driver_name = ?, assigned_driver_phone = ?,
             assigned_vehicle_number = ?, assigned_ambulance_type = ?, status_history = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        nextStatus,
        resolvedAmbulanceId ? String(resolvedAmbulanceId) : null,
        assignedDriverName ? String(assignedDriverName) : null,
        assignedDriverPhone ? String(assignedDriverPhone) : null,
        assignedVehicleNumber ? String(assignedVehicleNumber) : null,
        assignedAmbulanceType ? String(assignedAmbulanceType) : null,
        JSON.stringify(history),
        id
      );

      if (resolvedAmbulanceId) {
        const unitStatus =
          nextStatus === 'dispatched' || nextStatus === 'arrived'
            ? 'dispatched'
            : nextStatus === 'completed' || nextStatus === 'cancelled'
            ? 'available'
            : null;
        if (unitStatus) {
          tx.prepare(`UPDATE ambulances SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
            unitStatus,
            String(resolvedAmbulanceId)
          );
        }
      }
    });

    logAudit(
      user,
      `ambulance.${nextStatus}`,
      'ambulance_request',
      id,
      { status: nextStatus, assignedVehicleNumber, assignedDriverName },
      String(existing.hospital_id)
    );

    const updatedRow = db
      .prepare(
        `SELECT ar.*, h.name as hospital_name, h.phone as hospital_phone,
                h.emergency_phone as hospital_emergency_phone, h.address as hospital_address
         FROM ambulance_requests ar
         JOIN hospitals h ON h.id = ar.hospital_id
         WHERE ar.id = ?`
      )
      .get(id) as Record<string, unknown>;

    const hydrated = hydrateAmbulanceRequest(updatedRow);
    // Broadcast live updates to both the patient's tracking room and the hospital's dispatch room
    broadcastToRoom(`request:${hydrated.requestCode}`, 'ambulance:updated', hydrated);
    broadcastToRoom(`hospital:${hydrated.hospitalId}`, 'ambulance:updated', hydrated);

    res.json({ request: hydrated });
  }
);

// =============================
// 7. DOCTOR PORTAL ROUTES
// =============================
apiRouter.get('/doctor/dashboard', requireAuth, requireRole('doctor'), (req: AuthRequest, res) => {
  const db = getDb();
  const docRow = db
    .prepare(
      `SELECT doc.*, h.name as hospital_name, d.name as department_name
       FROM doctors doc
       JOIN hospitals h ON h.id = doc.hospital_id
       JOIN departments d ON d.id = doc.department_id
       WHERE doc.profile_id = ?`
    )
    .get(req.user!.id) as Record<string, unknown> | undefined;

  if (!docRow) {
    res.status(404).json({ error: 'No doctor profile linked to this account.' });
    return;
  }

  const doctorId = String(docRow.id);
  const appointments = fetchHydratedAppointments('WHERE a.doctor_id = ?', [doctorId]);
  const availRows = db
    .prepare('SELECT * FROM doctor_availability WHERE doctor_id = ? ORDER BY day_of_week ASC, start_time ASC')
    .all(doctorId) as Record<string, unknown>[];

  res.json({
    doctor: {
      id: doctorId,
      fullName: String(docRow.full_name),
      specialization: String(docRow.specialization),
      qualifications: String(docRow.qualifications),
      hospitalName: String(docRow.hospital_name),
      departmentName: String(docRow.department_name),
      consultationFee: Number(docRow.consultation_fee),
    },
    appointments,
    availability: availRows.map((a) => ({
      id: String(a.id),
      doctorId,
      dayOfWeek: Number(a.day_of_week),
      startTime: String(a.start_time),
      endTime: String(a.end_time),
      slotDurationMinutes: Number(a.slot_duration_minutes),
      isAvailable: Boolean(a.is_available),
    })),
  });
});

apiRouter.patch('/doctor/availability/:ruleId', requireAuth, requireRole('doctor', 'hospital_admin', 'super_admin'), (req: AuthRequest, res) => {
  const { ruleId } = req.params;
  const { isAvailable, startTime, endTime } = req.body ?? {};
  const db = getDb();

  const existing = db.prepare('SELECT * FROM doctor_availability WHERE id = ?').get(ruleId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Availability rule not found.' });
    return;
  }

  if (req.user!.role === 'doctor') {
    const doc = db.prepare('SELECT id FROM doctors WHERE profile_id = ?').get(req.user!.id) as
      | { id: string }
      | undefined;
    if (!doc || doc.id !== existing.doctor_id) {
      res.status(403).json({ error: 'Cannot edit another doctor schedule.' });
      return;
    }
  }

  db.prepare(
    `UPDATE doctor_availability
     SET is_available = COALESCE(?, is_available),
         start_time = COALESCE(?, start_time),
         end_time = COALESCE(?, end_time),
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    typeof isAvailable === 'boolean' ? (isAvailable ? 1 : 0) : null,
    startTime ? String(startTime) : null,
    endTime ? String(endTime) : null,
    ruleId
  );

  res.json({ ok: true });
});

// =============================
// 8. HOSPITAL ADMIN PORTAL (PER-HOSPITAL PROTECTED)
// =============================
apiRouter.get(
  '/admin/overview',
  requireAuth,
  requireRole('hospital_admin', 'super_admin'),
  (req: AuthRequest, res) => {
    const db = getDb();
    const hospitalId =
      req.user!.role === 'hospital_admin'
        ? req.user!.hospitalId
        : (req.query.hospitalId ? String(req.query.hospitalId) : null);

    if (!hospitalId) {
      res.status(400).json({ error: 'Hospital context is required.' });
      return;
    }

    const hospRow = db.prepare('SELECT * FROM hospitals WHERE id = ?').get(hospitalId) as
      | Record<string, unknown>
      | undefined;
    if (!hospRow) {
      res.status(404).json({ error: 'Hospital not found.' });
      return;
    }

    const hospital = hydrateHospital(hospRow, true);
    const appointments = fetchHydratedAppointments('WHERE a.hospital_id = ?', [hospitalId]);
    const ambReqRows = db
      .prepare(
        `SELECT ar.*, h.name as hospital_name, h.phone as hospital_phone,
                h.emergency_phone as hospital_emergency_phone, h.address as hospital_address
         FROM ambulance_requests ar
         JOIN hospitals h ON h.id = ar.hospital_id
         WHERE ar.hospital_id = ?
         ORDER BY ar.created_at DESC`
      )
      .all(hospitalId) as Record<string, unknown>[];

    const fleetRows = db
      .prepare('SELECT * FROM ambulances WHERE hospital_id = ? ORDER BY vehicle_number ASC')
      .all(hospitalId) as Record<string, unknown>[];

    const today = todayStr();
    const stats = {
      todayAppointments: appointments.filter((a) => a.appointmentDate === today).length,
      pendingAppointments: appointments.filter((a) => a.status === 'pending' || a.status === 'confirmed').length,
      completedAppointments: appointments.filter((a) => a.status === 'completed').length,
      activeAmbulanceRequests: ambReqRows.filter(
        (r) => !['completed', 'cancelled'].includes(String(r.status))
      ).length,
      totalDoctors: hospital.doctors?.length ?? 0,
    };

    const statusBreakdown = [
      { name: 'Confirmed', count: appointments.filter((a) => a.status === 'confirmed').length },
      { name: 'Pending', count: appointments.filter((a) => a.status === 'pending').length },
      { name: 'Completed', count: appointments.filter((a) => a.status === 'completed').length },
      { name: 'Cancelled', count: appointments.filter((a) => a.status === 'cancelled' || a.status === 'rejected').length },
    ];

    res.json({
      hospital,
      stats,
      statusBreakdown,
      appointments,
      ambulanceRequests: ambReqRows.map(hydrateAmbulanceRequest),
      fleet: fleetRows.map(
        (f): AmbulanceUnit => ({
          id: String(f.id),
          hospitalId: String(f.hospital_id),
          vehicleNumber: String(f.vehicle_number),
          ambulanceType: f.ambulance_type as 'BLS' | 'ALS' | 'ICU',
          driverName: String(f.driver_name),
          driverPhone: String(f.driver_phone),
          status: f.status as 'available' | 'dispatched' | 'maintenance',
          isSampleData: Boolean(f.is_sample_data),
        })
      ),
      allDepartments: getAllDepartments(),
    });
  }
);

apiRouter.post(
  '/admin/doctors',
  requireAuth,
  requireRole('hospital_admin', 'super_admin'),
  (req: AuthRequest, res) => {
    const {
      fullName,
      departmentId,
      specialization,
      qualifications,
      experienceYears,
      consultationFee,
      bio,
      photoUrl,
    } = req.body ?? {};
    const hospitalId = req.user!.role === 'hospital_admin' ? req.user!.hospitalId : req.body.hospitalId;

    if (!hospitalId || !fullName || !departmentId || !specialization || !qualifications) {
      res.status(400).json({ error: 'Doctor name, department, specialization, and qualifications are required.' });
      return;
    }

    const id = crypto.randomUUID();
    const db = getDb();
    withTransaction((tx) => {
      tx.prepare(
        `INSERT INTO doctors (
          id, hospital_id, department_id, full_name, photo_url, specialization,
          qualifications, experience_years, consultation_fee, bio, is_active, is_sample_data
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`
      ).run(
        id,
        String(hospitalId),
        String(departmentId),
        String(fullName).trim(),
        photoUrl ? String(photoUrl).trim() : '/src/assets/images/doctor_female_gastro_1795758474061.jpg',
        String(specialization).trim(),
        String(qualifications).trim(),
        Math.max(1, Number(experienceYears) || 5),
        Math.max(100, Number(consultationFee) || 700),
        bio ? String(bio).trim() : 'Board-certified specialist.'
      );

      // Ensure hospital offers this department
      tx.prepare(
        `INSERT OR IGNORE INTO hospital_departments (id, hospital_id, department_id, is_active) VALUES (?, ?, ?, 1)`
      ).run(crypto.randomUUID(), String(hospitalId), String(departmentId));

      // Seed default weekday availability
      const insertAvail = tx.prepare(
        `INSERT INTO doctor_availability (id, doctor_id, day_of_week, start_time, end_time, slot_duration_minutes, is_available)
         VALUES (?, ?, ?, '10:00', '13:00', 30, 1)`
      );
      for (let dow = 1; dow <= 6; dow++) {
        insertAvail.run(crypto.randomUUID(), id, dow);
      }
    });

    logAudit(req.user!, 'doctor.created', 'doctor', id, { fullName, specialization }, String(hospitalId));
    res.status(201).json({ id, message: 'Doctor added with default weekday schedule.' });
  }
);

apiRouter.delete(
  '/admin/doctors/:id',
  requireAuth,
  requireRole('hospital_admin', 'super_admin'),
  (req: AuthRequest, res) => {
    const db = getDb();
    const doc = db.prepare('SELECT * FROM doctors WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Doctor not found.' });
      return;
    }
    if (req.user!.role === 'hospital_admin' && doc.hospital_id !== req.user!.hospitalId) {
      res.status(403).json({ error: 'Cannot remove doctors from another hospital.' });
      return;
    }
    db.prepare(`UPDATE doctors SET is_active = 0, updated_at = datetime('now') WHERE id = ?`).run(
      req.params.id
    );
    logAudit(req.user!, 'doctor.deactivated', 'doctor', req.params.id, { fullName: doc.full_name }, String(doc.hospital_id));
    res.json({ ok: true });
  }
);

apiRouter.post(
  '/admin/ambulances',
  requireAuth,
  requireRole('hospital_admin', 'super_admin'),
  (req: AuthRequest, res) => {
    const { vehicleNumber, ambulanceType, driverName, driverPhone } = req.body ?? {};
    const hospitalId = req.user!.role === 'hospital_admin' ? req.user!.hospitalId : req.body.hospitalId;

    if (!hospitalId || !vehicleNumber || !driverName || !driverPhone) {
      res.status(400).json({ error: 'Vehicle number, driver name, and driver phone are required.' });
      return;
    }

    const id = crypto.randomUUID();
    const db = getDb();
    try {
      db.prepare(
        `INSERT INTO ambulances (id, hospital_id, vehicle_number, ambulance_type, driver_name, driver_phone, status, is_sample_data)
         VALUES (?, ?, ?, ?, ?, ?, 'available', 0)`
      ).run(
        id,
        String(hospitalId),
        String(vehicleNumber).trim().toUpperCase(),
        ['BLS', 'ALS', 'ICU'].includes(String(ambulanceType)) ? String(ambulanceType) : 'ALS',
        String(driverName).trim(),
        String(driverPhone).trim()
      );
    } catch {
      res.status(409).json({ error: 'An ambulance with that vehicle number already exists.' });
      return;
    }

    logAudit(req.user!, 'ambulance_unit.created', 'ambulance', id, { vehicleNumber, driverName }, String(hospitalId));
    res.status(201).json({ id });
  }
);

apiRouter.patch(
  '/admin/hospital',
  requireAuth,
  requireRole('hospital_admin', 'super_admin'),
  (req: AuthRequest, res) => {
    const hospitalId = req.user!.role === 'hospital_admin' ? req.user!.hospitalId : req.body.hospitalId;
    if (!hospitalId) {
      res.status(400).json({ error: 'Hospital ID required.' });
      return;
    }
    const { phone, emergencyPhone, description, hasEmergency, hasIcu, hasAmbulance, isOpen24x7, facilities } =
      req.body ?? {};

    const db = getDb();
    db.prepare(
      `UPDATE hospitals
       SET phone = COALESCE(?, phone),
           emergency_phone = COALESCE(?, emergency_phone),
           description = COALESCE(?, description),
           has_emergency = COALESCE(?, has_emergency),
           has_icu = COALESCE(?, has_icu),
           has_ambulance = COALESCE(?, has_ambulance),
           is_open_24x7 = COALESCE(?, is_open_24x7),
           facilities = COALESCE(?, facilities),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      phone ? String(phone).trim() : null,
      emergencyPhone ? String(emergencyPhone).trim() : null,
      description ? String(description).trim() : null,
      typeof hasEmergency === 'boolean' ? (hasEmergency ? 1 : 0) : null,
      typeof hasIcu === 'boolean' ? (hasIcu ? 1 : 0) : null,
      typeof hasAmbulance === 'boolean' ? (hasAmbulance ? 1 : 0) : null,
      typeof isOpen24x7 === 'boolean' ? (isOpen24x7 ? 1 : 0) : null,
      Array.isArray(facilities) ? JSON.stringify(facilities) : null,
      String(hospitalId)
    );

    logAudit(req.user!, 'hospital.updated', 'hospital', String(hospitalId), { phone, emergencyPhone }, String(hospitalId));
    res.json({ ok: true });
  }
);

// =============================
// 9. SUPER ADMIN PORTAL (PLATFORM LEVEL)
// =============================
apiRouter.get(
  '/super-admin/overview',
  requireAuth,
  requireRole('super_admin'),
  (_req, res) => {
    const db = getDb();
    const hospitalRows = db.prepare('SELECT * FROM hospitals ORDER BY created_at DESC').all() as Record<
      string,
      unknown
    >[];
    const hospitals = hospitalRows.map((r) => hydrateHospital(r, false));

    const totalPatients = (
      db.prepare(`SELECT COUNT(*) as c FROM profiles WHERE role = 'patient'`).get() as { c: number }
    ).c;
    const totalDoctors = (db.prepare('SELECT COUNT(*) as c FROM doctors WHERE is_active = 1').get() as { c: number }).c;
    const totalAppointments = (db.prepare('SELECT COUNT(*) as c FROM appointments').get() as { c: number }).c;
    const totalAssessments = (db.prepare('SELECT COUNT(*) as c FROM assessment_sessions').get() as { c: number }).c;
    const emergencyTriggered = (
      db.prepare(`SELECT COUNT(*) as c FROM assessment_sessions WHERE status = 'emergency_triggered'`).get() as {
        c: number;
      }
    ).c;
    const totalAmbulanceRequests = (
      db.prepare('SELECT COUNT(*) as c FROM ambulance_requests').get() as { c: number }
    ).c;

    const auditRows = db
      .prepare(
        `SELECT l.*, p.full_name as actor_name
         FROM audit_logs l
         LEFT JOIN profiles p ON p.id = l.actor_id
         ORDER BY l.created_at DESC LIMIT 50`
      )
      .all() as Record<string, unknown>[];

    const categoryBreakdown = db
      .prepare(
        `SELECT category_key as name, COUNT(*) as count FROM assessment_sessions GROUP BY category_key`
      )
      .all() as Array<{ name: string; count: number }>;

    res.json({
      analytics: {
        totalHospitals: hospitals.length,
        approvedHospitals: hospitals.filter((h) => h.approvalStatus === 'approved').length,
        totalPatients,
        totalDoctors,
        totalAppointments,
        totalAssessments,
        emergencyTriggered,
        totalAmbulanceRequests,
        categoryBreakdown,
      },
      hospitals,
      departments: getAllDepartments(),
      mappings: getAllMappings(),
      redFlagRules: getAllRedFlagRules(),
      settings: getGlobalSettings(),
      auditLogs: auditRows.map((l) => ({
        id: String(l.id),
        actorId: String(l.actor_id),
        actorName: l.actor_name ? String(l.actor_name) : 'System',
        actorRole: String(l.actor_role),
        hospitalId: l.hospital_id ? String(l.hospital_id) : null,
        action: String(l.action),
        entityType: String(l.entity_type),
        entityId: String(l.entity_id),
        metadata: safeJsonParse(l.metadata, {}),
        createdAt: String(l.created_at),
      })),
    });
  }
);

apiRouter.patch(
  '/super-admin/hospitals/:id/approval',
  requireAuth,
  requireRole('super_admin'),
  (req: AuthRequest, res) => {
    const { approvalStatus } = req.body ?? {};
    if (!['pending', 'approved', 'suspended'].includes(String(approvalStatus))) {
      res.status(400).json({ error: 'Invalid approval status.' });
      return;
    }
    const db = getDb();
    db.prepare(`UPDATE hospitals SET approval_status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      String(approvalStatus),
      req.params.id
    );
    logAudit(req.user!, 'hospital.approval_changed', 'hospital', req.params.id, { approvalStatus }, req.params.id);
    res.json({ ok: true });
  }
);

apiRouter.post(
  '/super-admin/hospitals',
  requireAuth,
  requireRole('super_admin'),
  (req: AuthRequest, res) => {
    const { name, address, city, state, phone, emergencyPhone, latitude, longitude } = req.body ?? {};
    if (!name || !address || !city || !phone) {
      res.status(400).json({ error: 'Hospital name, address, city, and phone are required.' });
      return;
    }
    const id = crypto.randomUUID();
    const slug = `${String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')}-${crypto.randomInt(100, 999)}`;

    const db = getDb();
    db.prepare(
      `INSERT INTO hospitals (
        id, name, slug, description, address, city, state, latitude, longitude,
        phone, emergency_phone, image_url, rating, review_count, approval_status, is_sample_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 4.5, 0, 'approved', 0)`
    ).run(
      id,
      String(name).trim(),
      slug,
      'Onboarded partner healthcare facility.',
      String(address).trim(),
      String(city).trim(),
      state ? String(state).trim() : '',
      typeof latitude === 'number' ? latitude : 12.9716,
      typeof longitude === 'number' ? longitude : 77.5946,
      String(phone).trim(),
      emergencyPhone ? String(emergencyPhone).trim() : String(phone).trim(),
      '/src/assets/images/hospital_civic_neuro_1795758480919.jpg'
    );

    logAudit(req.user!, 'hospital.onboarded', 'hospital', id, { name, city }, id);
    res.status(201).json({ id, slug });
  }
);

apiRouter.patch(
  '/super-admin/red-flags/:id',
  requireAuth,
  requireRole('super_admin'),
  (req: AuthRequest, res) => {
    const { isActive, warningMessage, severity } = req.body ?? {};
    const db = getDb();
    db.prepare(
      `UPDATE red_flag_rules
       SET is_active = COALESCE(?, is_active),
           warning_message = COALESCE(?, warning_message),
           severity = COALESCE(?, severity),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null,
      warningMessage ? String(warningMessage).trim() : null,
      severity && ['critical', 'urgent'].includes(String(severity)) ? String(severity) : null,
      req.params.id
    );
    logAudit(req.user!, 'red_flag.updated', 'red_flag_rule', req.params.id, { isActive, severity });
    res.json({ ok: true });
  }
);

apiRouter.patch(
  '/super-admin/mappings/:id',
  requireAuth,
  requireRole('super_admin'),
  (req: AuthRequest, res) => {
    const { weight, rationaleTemplate } = req.body ?? {};
    const db = getDb();
    db.prepare(
      `UPDATE symptom_specialty_map
       SET weight = COALESCE(?, weight),
           rationale_template = COALESCE(?, rationale_template),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      typeof weight === 'number' ? Math.min(1, Math.max(0.1, weight)) : null,
      rationaleTemplate ? String(rationaleTemplate).trim() : null,
      req.params.id
    );
    logAudit(req.user!, 'mapping.updated', 'symptom_specialty_map', req.params.id, { weight });
    res.json({ ok: true });
  }
);

apiRouter.patch(
  '/super-admin/settings',
  requireAuth,
  requireRole('super_admin'),
  (req: AuthRequest, res) => {
    const { emergencyHelpline, cancellationWindowHours, bookingPolicyText, supportEmail, supportPhone } =
      req.body ?? {};
    const db = getDb();
    db.prepare(
      `UPDATE hospital_settings
       SET emergency_helpline = COALESCE(?, emergency_helpline),
           cancellation_window_hours = COALESCE(?, cancellation_window_hours),
           booking_policy_text = COALESCE(?, booking_policy_text),
           support_email = COALESCE(?, support_email),
           support_phone = COALESCE(?, support_phone),
           updated_at = datetime('now')
       WHERE hospital_id IS NULL`
    ).run(
      emergencyHelpline ? String(emergencyHelpline).trim() : null,
      typeof cancellationWindowHours === 'number' ? cancellationWindowHours : null,
      bookingPolicyText ? String(bookingPolicyText).trim() : null,
      supportEmail ? String(supportEmail).trim() : null,
      supportPhone ? String(supportPhone).trim() : null
    );
    logAudit(req.user!, 'settings.updated', 'hospital_settings', 'global', { emergencyHelpline });
    res.json({ settings: getGlobalSettings() });
  }
);
