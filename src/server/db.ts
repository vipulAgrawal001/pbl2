import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (_db) return _db;

  const dbPath = path.resolve(process.cwd(), process.env.DB_PATH || './data/smartcare.db');
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');

  initSchema(db);
  _db = db;
  return db;
}

export function withTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn(db);
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback failure if already rolled back
    }
    throw err;
  }
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hospitals (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT '',
      postal_code TEXT NOT NULL DEFAULT '',
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      phone TEXT NOT NULL,
      emergency_phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      rating REAL NOT NULL DEFAULT 4.5,
      review_count INTEGER NOT NULL DEFAULT 0,
      has_emergency INTEGER NOT NULL DEFAULT 1,
      has_icu INTEGER NOT NULL DEFAULT 1,
      has_ambulance INTEGER NOT NULL DEFAULT 1,
      is_open_24x7 INTEGER NOT NULL DEFAULT 1,
      accepted_insurance TEXT NOT NULL DEFAULT '[]',
      facilities TEXT NOT NULL DEFAULT '[]',
      approval_status TEXT NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('pending','approved','suspended')),
      is_sample_data INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient','doctor','hospital_admin','super_admin')),
      hospital_id TEXT REFERENCES hospitals(id) ON DELETE SET NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      date_of_birth TEXT,
      gender TEXT,
      emergency_contact TEXT,
      saved_address TEXT,
      email_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      category_key TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon_name TEXT NOT NULL DEFAULT 'Stethoscope',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hospital_departments (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(hospital_id, department_id)
    );

    CREATE TABLE IF NOT EXISTS doctors (
      id TEXT PRIMARY KEY,
      profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
      full_name TEXT NOT NULL,
      photo_url TEXT NOT NULL DEFAULT '',
      specialization TEXT NOT NULL,
      qualifications TEXT NOT NULL,
      experience_years INTEGER NOT NULL DEFAULT 5,
      consultation_fee INTEGER NOT NULL DEFAULT 600,
      bio TEXT NOT NULL DEFAULT '',
      languages TEXT NOT NULL DEFAULT '["English"]',
      is_active INTEGER NOT NULL DEFAULT 1,
      is_sample_data INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS doctor_availability (
      id TEXT PRIMARY KEY,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
      day_of_week INTEGER NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      slot_duration_minutes INTEGER NOT NULL DEFAULT 30,
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS symptoms (
      id TEXT PRIMARY KEY,
      category_key TEXT NOT NULL,
      problem_code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      question_flow TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS symptom_specialty_map (
      id TEXT PRIMARY KEY,
      problem_code TEXT NOT NULL REFERENCES symptoms(problem_code) ON DELETE CASCADE,
      department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      weight REAL NOT NULL DEFAULT 1.0,
      rationale_template TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(problem_code, department_id)
    );

    CREATE TABLE IF NOT EXISTS red_flag_rules (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category_key TEXT,
      problem_code TEXT,
      match_mode TEXT NOT NULL DEFAULT 'all' CHECK (match_mode IN ('all','any')),
      condition_expression TEXT NOT NULL DEFAULT '[]',
      warning_message TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'critical' CHECK (severity IN ('critical','urgent')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assessment_sessions (
      id TEXT PRIMARY KEY,
      patient_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      category_key TEXT NOT NULL,
      problem_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed','emergency_triggered')),
      triggered_red_flag_id TEXT REFERENCES red_flag_rules(id) ON DELETE SET NULL,
      recommended_departments TEXT NOT NULL DEFAULT '[]',
      patient_lat REAL,
      patient_lng REAL,
      patient_city TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assessment_responses (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES assessment_sessions(id) ON DELETE CASCADE,
      question_key TEXT NOT NULL,
      answer_value TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(session_id, question_key)
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      booking_code TEXT NOT NULL UNIQUE,
      patient_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      doctor_id TEXT NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
      assessment_session_id TEXT REFERENCES assessment_sessions(id) ON DELETE SET NULL,
      appointment_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending','confirmed','completed','cancelled','rejected')),
      patient_notes TEXT,
      cancellation_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Database-level constraint preventing overlapping/double-booked active doctor slots
    CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_doctor_slot
      ON appointments(doctor_id, appointment_date, start_time)
      WHERE status NOT IN ('cancelled', 'rejected');

    CREATE TABLE IF NOT EXISTS ambulances (
      id TEXT PRIMARY KEY,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
      vehicle_number TEXT NOT NULL UNIQUE,
      ambulance_type TEXT NOT NULL DEFAULT 'ALS' CHECK (ambulance_type IN ('BLS','ALS','ICU')),
      driver_name TEXT NOT NULL,
      driver_phone TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','dispatched','maintenance')),
      is_sample_data INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ambulance_requests (
      id TEXT PRIMARY KEY,
      request_code TEXT NOT NULL UNIQUE,
      patient_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      hospital_id TEXT NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
      ambulance_id TEXT REFERENCES ambulances(id) ON DELETE SET NULL,
      patient_name TEXT NOT NULL,
      patient_phone TEXT NOT NULL,
      phone_verified INTEGER NOT NULL DEFAULT 1,
      pickup_address TEXT NOT NULL,
      pickup_lat REAL,
      pickup_lng REAL,
      emergency_type TEXT NOT NULL,
      patient_count INTEGER NOT NULL DEFAULT 1,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','accepted','dispatched','arrived','completed','cancelled')),
      assigned_driver_name TEXT,
      assigned_driver_phone TEXT,
      assigned_vehicle_number TEXT,
      assigned_ambulance_type TEXT,
      status_history TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hospital_settings (
      id TEXT PRIMARY KEY,
      hospital_id TEXT REFERENCES hospitals(id) ON DELETE CASCADE,
      emergency_helpline TEXT NOT NULL DEFAULT '112',
      cancellation_window_hours INTEGER NOT NULL DEFAULT 4,
      booking_policy_text TEXT NOT NULL DEFAULT 'Appointments may be cancelled or rescheduled up to 4 hours before the scheduled slot.',
      support_email TEXT NOT NULL DEFAULT 'care@smartcare-health.org',
      support_phone TEXT NOT NULL DEFAULT '+91-80-4000-1100',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      actor_role TEXT NOT NULL,
      hospital_id TEXT REFERENCES hospitals(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_inquiries (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Performance indexes
    CREATE INDEX IF NOT EXISTS idx_hospitals_city ON hospitals(city);
    CREATE INDEX IF NOT EXISTS idx_doctors_hospital ON doctors(hospital_id);
    CREATE INDEX IF NOT EXISTS idx_doctors_department ON doctors(department_id);
    CREATE INDEX IF NOT EXISTS idx_availability_doctor ON doctor_availability(doctor_id, day_of_week);
    CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);
    CREATE INDEX IF NOT EXISTS idx_appointments_hospital_date ON appointments(hospital_id, appointment_date);
    CREATE INDEX IF NOT EXISTS idx_ambulance_req_hospital ON ambulance_requests(hospital_id, status);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
  `);
}
