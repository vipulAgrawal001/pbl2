import { getDb } from './db.ts';
import { hashPassword } from './auth.ts';
import type { SymptomQuestion } from '../types/index.ts';

// Deterministic UUIDs so re-running seed is 100% idempotent
export const IDS = {
  hospitals: {
    metro: '11111111-1111-4111-8111-111111111101',
    cityUrban: '11111111-1111-4111-8111-111111111102',
    stJude: '11111111-1111-4111-8111-111111111103',
    horizon: '11111111-1111-4111-8111-111111111104',
    greenleaf: '11111111-1111-4111-8111-111111111105',
  },
  departments: {
    cardiology: '22222222-2222-4222-8222-222222222201',
    neurology: '22222222-2222-4222-8222-222222222202',
    gastroenterology: '22222222-2222-4222-8222-222222222203',
    dermatology: '22222222-2222-4222-8222-222222222204',
    pulmonology: '22222222-2222-4222-8222-222222222205',
    generalMedicine: '22222222-2222-4222-8222-222222222206',
    emergency: '22222222-2222-4222-8222-222222222207',
  },
  profiles: {
    patient: '33333333-3333-4333-8333-333333333301',
    doctor: '33333333-3333-4333-8333-333333333302',
    hospitalAdmin: '33333333-3333-4333-8333-333333333303',
    superAdmin: '33333333-3333-4333-8333-333333333304',
  },
  doctors: {
    priyaSharma: '44444444-4444-4444-8444-444444444401',
    arisThorne: '44444444-4444-4444-8444-444444444402',
    sarahJenkins: '44444444-4444-4444-8444-444444444403',
    arthurMiller: '44444444-4444-4444-8444-444444444404',
    meeraNair: '44444444-4444-4444-8444-444444444405',
    rohanDesai: '44444444-4444-4444-8444-444444444406',
    ananyaRao: '44444444-4444-4444-8444-444444444407',
    vikramMenon: '44444444-4444-4444-8444-444444444408',
  },
};

export const IMG_PATHS = {
  metroHospital: '/src/assets/images/hospital_metro_cardiac_1795758468603.jpg',
  cityUrbanHospital: '/src/assets/images/hospital_civic_neuro_1795758480919.jpg',
  docCardio: '/src/assets/images/doctor_female_cardio_1795758470585.jpg',
  docNeuro: '/src/assets/images/doctor_male_neuro_1795758469398.jpg',
  docGastro: '/src/assets/images/doctor_female_gastro_1795758474061.jpg',
  docPulmo: '/src/assets/images/doctor_male_pulmo_1795758471838.jpg',
};

export function seedDatabase(): void {
  const db = getDb();

  // Check if hospitals already seeded
  const existing = db.prepare('SELECT COUNT(*) as c FROM hospitals').get() as { c: number };
  if (existing.c > 0) {
    return;
  }

  // 1. Seed Sample Hospitals (clearly labeled is_sample_data = 1)
  const insertHospital = db.prepare(`
    INSERT INTO hospitals (
      id, name, slug, description, address, city, state, postal_code,
      latitude, longitude, phone, emergency_phone, email, image_url,
      rating, review_count, has_emergency, has_icu, has_ambulance, is_open_24x7,
      accepted_insurance, facilities, approval_status, is_sample_data
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const hospitals = [
    [
      IDS.hospitals.metro,
      'Metropolitan Multi-Specialty Hospital',
      'metropolitan-multi-specialty',
      'Tertiary cardiac, neurological, and emergency care center with 24x7 catheterization labs, neuro-ICU, and hospital-operated ALS ambulance fleet.',
      '42 Residency Road, Central Business District',
      'Bengaluru',
      'Karnataka',
      '560025',
      12.9718,
      77.6054,
      '+91-80-4120-2000',
      '+91-80-4120-2911',
      'desk@metropolitan-sample.org',
      IMG_PATHS.metroHospital,
      4.8,
      412,
      1,
      1,
      1,
      1,
      JSON.stringify(['Star Health', 'HDFC ERGO', 'ICICI Lombard', 'Niva Bupa']),
      JSON.stringify(['24x7 Emergency & Trauma', 'Cardiac Cath Lab', '3T MRI & CT Scan', 'Neuro ICU', 'On-Site Pharmacy', 'ALS Ambulance Fleet']),
      'approved',
    ],
    [
      IDS.hospitals.cityUrban,
      'City Urban Medical Center',
      'city-urban-medical-center',
      'Full-service urban emergency, respiratory, and internal medicine hospital equipped with rapid triage bays, ventilator ICU, and 24-hour diagnostics.',
      '188 Indiranagar 100 Feet Road',
      'Bengaluru',
      'Karnataka',
      '560038',
      12.9784,
      77.6408,
      '+91-80-4288-3100',
      '+91-80-4288-3911',
      'emergency@cityurban-sample.org',
      IMG_PATHS.cityUrbanHospital,
      4.6,
      289,
      1,
      1,
      1,
      1,
      JSON.stringify(['Star Health', 'ICICI Lombard', 'Care Health', 'Bajaj Allianz']),
      JSON.stringify(['Level-1 Trauma Bay', 'Pulmonary Function Lab', 'Medical ICU', '24x7 Blood Bank', 'BLS & ICU Ambulances']),
      'approved',
    ],
    [
      IDS.hospitals.stJude,
      'St. Jude Digestive & Specialist Institute',
      'st-jude-specialist-institute',
      'Dedicated gastroenterology, internal medicine, and dermatology center featuring modern endoscopy suites and streamlined outpatient care.',
      '75 Koramangala 4th Block, 80 Feet Road',
      'Bengaluru',
      'Karnataka',
      '560034',
      12.9352,
      77.6245,
      '+91-80-4550-7200',
      '+91-80-4550-7211',
      'appointments@stjude-sample.org',
      IMG_PATHS.metroHospital,
      4.7,
      196,
      1,
      1,
      0,
      1,
      JSON.stringify(['HDFC ERGO', 'Niva Bupa', 'Care Health']),
      JSON.stringify(['Advanced Endoscopy Suite', 'Day-Care Procedures', 'Dermatology Laser Unit', 'High-Dependency Unit', 'Diagnostic Lab']),
      'approved',
    ],
    [
      IDS.hospitals.horizon,
      'Horizon Cardiac & Respiratory Care',
      'horizon-cardiac-respiratory',
      'Focused heart and lung hospital providing preventive cardiology, sleep & respiratory clinics, emergency stabilization, and ambulance support.',
      '14 Jayanagar 3rd Block, South End Circle',
      'Bengaluru',
      'Karnataka',
      '560011',
      12.9308,
      77.5838,
      '+91-80-4611-8800',
      '+91-80-4611-8899',
      'care@horizon-sample.org',
      IMG_PATHS.cityUrbanHospital,
      4.5,
      164,
      1,
      1,
      1,
      1,
      JSON.stringify(['Star Health', 'Bajaj Allianz', 'Niva Bupa']),
      JSON.stringify(['24x7 Chest Pain Clinic', 'Echocardiography', 'Bronchoscopy Suite', 'CCU / ICU', 'ALS Ambulance']),
      'approved',
    ],
    [
      IDS.hospitals.greenleaf,
      'Greenleaf Outpatient & Dermatology Center',
      'greenleaf-outpatient-center',
      'Accessible neighborhood specialist clinic for dermatology, general medicine, and preventive consultations with transparent consultation fees.',
      '29 Malleshwaram 8th Cross',
      'Bengaluru',
      'Karnataka',
      '560003',
      13.0031,
      77.5692,
      '+91-80-4309-1400',
      '+91-80-4309-1400',
      'hello@greenleaf-sample.org',
      IMG_PATHS.metroHospital,
      4.4,
      118,
      0,
      0,
      0,
      0,
      JSON.stringify(['Star Health', 'HDFC ERGO']),
      JSON.stringify(['Digital Dermoscopy', 'Pathology Collection', 'Walk-In General OPD', 'Pharmacy']),
      'approved',
    ],
  ];

  for (const row of hospitals) {
    insertHospital.run(...row);
  }

  // 2. Seed Departments
  const insertDept = db.prepare(`
    INSERT INTO departments (id, name, slug, category_key, description, icon_name)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const departments = [
    [IDS.departments.cardiology, 'Cardiology', 'cardiology', 'heart_chest', 'Heart rhythm, blood pressure, chest discomfort, and vascular care.', 'HeartPulse'],
    [IDS.departments.neurology, 'Neurology', 'neurology', 'head_neuro', 'Migraines, headaches, dizziness, nerve symptoms, and neurological evaluations.', 'Brain'],
    [IDS.departments.gastroenterology, 'Gastroenterology', 'gastroenterology', 'stomach_digestive', 'Abdominal pain, acidity, liver health, and digestive tract care.', 'Activity'],
    [IDS.departments.dermatology, 'Dermatology', 'dermatology', 'skin_hair', 'Skin rashes, allergies, chronic dermatological care, and hair concerns.', 'Sparkles'],
    [IDS.departments.pulmonology, 'Pulmonology', 'pulmonology', 'general_respiratory', 'Breathing difficulty, persistent cough, asthma, and respiratory infections.', 'Wind'],
    [IDS.departments.generalMedicine, 'General Medicine', 'general-medicine', 'general_respiratory', 'Fevers, fatigue, multi-system symptoms, and primary internal medicine.', 'Stethoscope'],
    [IDS.departments.emergency, 'Emergency & Critical Care', 'emergency-critical-care', 'heart_chest', 'Immediate stabilization for acute, high-severity, or urgent conditions.', 'Siren'],
  ];

  for (const d of departments) {
    insertDept.run(...d);
  }

  // 3. Hospital <-> Departments join
  const insertHospDept = db.prepare(`
    INSERT INTO hospital_departments (id, hospital_id, department_id, is_active) VALUES (?, ?, ?, 1)
  `);
  const hospDeptPairs: Array<[string, string]> = [
    [IDS.hospitals.metro, IDS.departments.cardiology],
    [IDS.hospitals.metro, IDS.departments.neurology],
    [IDS.hospitals.metro, IDS.departments.generalMedicine],
    [IDS.hospitals.metro, IDS.departments.emergency],
    [IDS.hospitals.cityUrban, IDS.departments.pulmonology],
    [IDS.hospitals.cityUrban, IDS.departments.neurology],
    [IDS.hospitals.cityUrban, IDS.departments.generalMedicine],
    [IDS.hospitals.cityUrban, IDS.departments.emergency],
    [IDS.hospitals.stJude, IDS.departments.gastroenterology],
    [IDS.hospitals.stJude, IDS.departments.dermatology],
    [IDS.hospitals.stJude, IDS.departments.generalMedicine],
    [IDS.hospitals.horizon, IDS.departments.cardiology],
    [IDS.hospitals.horizon, IDS.departments.pulmonology],
    [IDS.hospitals.horizon, IDS.departments.emergency],
    [IDS.hospitals.greenleaf, IDS.departments.dermatology],
    [IDS.hospitals.greenleaf, IDS.departments.generalMedicine],
    [IDS.hospitals.greenleaf, IDS.departments.gastroenterology],
  ];
  hospDeptPairs.forEach(([hId, dId], idx) => {
    insertHospDept.run(`55555555-5555-4555-8555-5555555555${String(idx + 1).padStart(2, '0')}`, hId, dId);
  });

  // 4. Seed Sample Profiles (Patient, Doctor, Hospital Admin, Super Admin)
  const insertProfile = db.prepare(`
    INSERT INTO profiles (
      id, role, hospital_id, full_name, email, password_hash, phone,
      date_of_birth, gender, emergency_contact, saved_address, email_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insertProfile.run(
    IDS.profiles.patient,
    'patient',
    null,
    'Aarav Kulkarni',
    'patient@smartcare.demo',
    hashPassword('Patient123!'),
    '+91-98450-11223',
    '1992-05-14',
    'Male',
    'Priya Kulkarni (+91-98450-44556)',
    '14 Lavelle Road, Bengaluru 560001'
  );
  insertProfile.run(
    IDS.profiles.doctor,
    'doctor',
    IDS.hospitals.metro,
    'Dr. Priya Sharma',
    'doctor@smartcare.demo',
    hashPassword('Doctor123!'),
    '+91-98450-22334',
    '1980-08-22',
    'Female',
    null,
    'Metropolitan Multi-Specialty Hospital, Bengaluru'
  );
  insertProfile.run(
    IDS.profiles.hospitalAdmin,
    'hospital_admin',
    IDS.hospitals.metro,
    'Nikhil Verma (Hospital Admin)',
    'admin@smartcare.demo',
    hashPassword('Admin123!'),
    '+91-80-4120-2001',
    null,
    null,
    null,
    'Metropolitan Multi-Specialty Hospital, Bengaluru'
  );
  insertProfile.run(
    IDS.profiles.superAdmin,
    'super_admin',
    null,
    'Kavita Rao (Platform Admin)',
    'superadmin@smartcare.demo',
    hashPassword('Super123!'),
    '+91-80-4000-1100',
    null,
    null,
    null,
    'SmartCare Operations Center, Bengaluru'
  );

  // 5. Seed Sample Doctors (8 doctors across 5 hospitals)
  const insertDoctor = db.prepare(`
    INSERT INTO doctors (
      id, profile_id, hospital_id, department_id, full_name, photo_url,
      specialization, qualifications, experience_years, consultation_fee, bio, languages, is_active, is_sample_data
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
  `);

  const doctors = [
    [
      IDS.doctors.priyaSharma,
      IDS.profiles.doctor,
      IDS.hospitals.metro,
      IDS.departments.cardiology,
      'Dr. Priya Sharma',
      IMG_PATHS.docCardio,
      'Interventional & Preventive Cardiology',
      'MD, DM (Cardiology), FACC',
      16,
      1200,
      'Senior cardiologist specializing in chest discomfort evaluation, hypertension management, non-invasive cardiac imaging, and preventive heart care.',
      JSON.stringify(['English', 'Hindi', 'Kannada']),
    ],
    [
      IDS.doctors.arisThorne,
      null,
      IDS.hospitals.metro,
      IDS.departments.neurology,
      'Dr. Aris Thorne',
      IMG_PATHS.docNeuro,
      'Clinical Neurology & Headache Medicine',
      'MD, DM (Neurology)',
      14,
      1100,
      'Neurologist focused on chronic migraines, vertigo, peripheral neuropathy, and acute stroke prevention with evidence-based diagnostic protocols.',
      JSON.stringify(['English', 'Hindi']),
    ],
    [
      IDS.doctors.sarahJenkins,
      null,
      IDS.hospitals.stJude,
      IDS.departments.gastroenterology,
      'Dr. Sarah Jenkins',
      IMG_PATHS.docGastro,
      'Medical Gastroenterology & Hepatology',
      'MD, DNB (Gastroenterology)',
      11,
      900,
      'Specialist in acid reflux, irritable bowel disorders, diagnostic endoscopy, and liver wellness with a patient-first consultative approach.',
      JSON.stringify(['English', 'Tamil']),
    ],
    [
      IDS.doctors.arthurMiller,
      null,
      IDS.hospitals.cityUrban,
      IDS.departments.pulmonology,
      'Dr. Arthur Miller',
      IMG_PATHS.docPulmo,
      'Pulmonology & Critical Care Medicine',
      'MD (Pulmonary Medicine), FCCP',
      19,
      1000,
      'Experienced pulmonologist treating asthma, COPD, persistent cough, respiratory infections, and post-acute pulmonary recovery.',
      JSON.stringify(['English', 'Hindi']),
    ],
    [
      IDS.doctors.meeraNair,
      null,
      IDS.hospitals.greenleaf,
      IDS.departments.dermatology,
      'Dr. Meera Nair',
      IMG_PATHS.docCardio,
      'Clinical Dermatology & Trichology',
      'MD (Dermatology, Venereology & Leprology)',
      9,
      650,
      'Board-certified dermatologist managing allergic rashes, eczema, acne, autoimmune skin conditions, and clinical hair loss evaluations.',
      JSON.stringify(['English', 'Malayalam', 'Kannada']),
    ],
    [
      IDS.doctors.rohanDesai,
      null,
      IDS.hospitals.horizon,
      IDS.departments.cardiology,
      'Dr. Rohan Desai',
      IMG_PATHS.docNeuro,
      'Non-Invasive Cardiology & Heart Failure',
      'MD, DM (Cardiology)',
      12,
      950,
      'Focuses on palpitations, arrhythmia screening, echocardiographic diagnostics, and long-term cardiac rehabilitation.',
      JSON.stringify(['English', 'Hindi', 'Gujarati']),
    ],
    [
      IDS.doctors.ananyaRao,
      null,
      IDS.hospitals.cityUrban,
      IDS.departments.generalMedicine,
      'Dr. Ananya Rao',
      IMG_PATHS.docGastro,
      'Internal Medicine & Acute Fever Care',
      'MD (Internal Medicine)',
      10,
      700,
      'Primary internal medicine specialist evaluating viral fevers, unexplained fatigue, metabolic conditions, and multi-symptom presentations.',
      JSON.stringify(['English', 'Kannada', 'Telugu']),
    ],
    [
      IDS.doctors.vikramMenon,
      null,
      IDS.hospitals.stJude,
      IDS.departments.dermatology,
      'Dr. Vikram Menon',
      IMG_PATHS.docPulmo,
      'Dermatology & Allergy Immunology',
      'MD (Dermatology)',
      13,
      800,
      'Specialist in contact dermatitis, chronic urticaria, pediatric skin care, and targeted allergy testing.',
      JSON.stringify(['English', 'Hindi', 'Malayalam']),
    ],
  ];

  for (const doc of doctors) {
    insertDoctor.run(...doc);
  }

  // 6. Doctor availability (Mon–Sat morning & afternoon blocks so every day has real live slots)
  const insertAvail = db.prepare(`
    INSERT INTO doctor_availability (id, doctor_id, day_of_week, start_time, end_time, slot_duration_minutes, is_available)
    VALUES (?, ?, ?, ?, ?, ?, 1)
  `);
  let availSeq = 1;
  for (const docId of Object.values(IDS.doctors)) {
    for (let dow = 0; dow <= 6; dow++) {
      // Morning block
      insertAvail.run(
        `66666666-6666-4666-8666-${String(availSeq++).padStart(12, '0')}`,
        docId,
        dow,
        '09:30',
        '12:30',
        30
      );
      // Afternoon block (Mon–Sat)
      if (dow !== 0) {
        insertAvail.run(
          `66666666-6666-4666-8666-${String(availSeq++).padStart(12, '0')}`,
          docId,
          dow,
          '15:00',
          '18:00',
          30
        );
      }
    }
  }

  // 7. Seed Symptoms (5 Categories x 3 specific problems each = 15 problems)
  const insertSymptom = db.prepare(`
    INSERT INTO symptoms (id, category_key, problem_code, title, description, question_flow)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const commonDurationQ: SymptomQuestion = {
    key: 'duration',
    prompt: 'How long have you been experiencing this symptom?',
    type: 'single_choice',
    required: true,
    options: [
      { value: 'sudden_hours', label: 'Started suddenly (under 6 hours)', hint: 'Rapid onset today' },
      { value: '1_3_days', label: '1 to 3 days', hint: 'Recent onset' },
      { value: '4_14_days', label: '4 days to 2 weeks', hint: 'Persistent' },
      { value: 'chronic', label: 'More than 2 weeks or recurring', hint: 'Ongoing pattern' },
    ],
  };

  const commonSeverityQ: SymptomQuestion = {
    key: 'severity',
    prompt: 'How would you rate the intensity right now?',
    helpText: '1 means mild and manageable; 10 means severe or overwhelming.',
    type: 'slider',
    required: true,
    min: 1,
    max: 10,
    minLabel: 'Mild (1)',
    maxLabel: 'Severe (10)',
  };

  const previousEpisodesQ: SymptomQuestion = {
    key: 'previous_episodes',
    prompt: 'Have you had similar episodes or a related medical condition before?',
    type: 'single_choice',
    required: true,
    options: [
      { value: 'first_time', label: 'No, this is the first time' },
      { value: 'occasional', label: 'Yes, occasionally in the past' },
      { value: 'known_condition', label: 'Yes, I have an existing diagnosed condition' },
    ],
  };

  const symptomsList: Array<[string, string, string, string, string, SymptomQuestion[]]> = [
    // Category 1: Head & Neurological
    [
      '77777777-7777-4777-8777-777777777701',
      'head_neuro',
      'persistent_headache',
      'Headache or Migraine',
      'Throbbing pain, pressure, tension headaches, or light sensitivity.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Are you noticing any of these accompanying symptoms?',
          helpText: 'Select all that apply, or choose "None of these".',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'nausea', label: 'Nausea or sensitivity to light/sound' },
            { value: 'dizziness', label: 'Dizziness or balance trouble' },
            { value: 'sudden_weakness', label: 'Sudden weakness, numbness, or facial droop' },
            { value: 'speech_difficulty', label: 'Slurred speech or sudden confusion' },
            { value: 'none', label: 'None of these' },
          ],
        },
        {
          key: 'head_trauma',
          prompt: 'Did this follow a recent head injury or fall?',
          type: 'single_choice',
          showIf: { questionKey: 'severity', gte: 5 },
          options: [
            { value: 'no', label: 'No recent injury' },
            { value: 'yes_mild', label: 'Minor bump without loss of consciousness' },
            { value: 'yes_severe', label: 'Significant head injury or fainting' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    [
      '77777777-7777-4777-8777-777777777702',
      'head_neuro',
      'dizziness_vertigo',
      'Dizziness, Vertigo or Balance Issues',
      'Room spinning sensation, lightheadedness, or unsteadiness when standing.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Which other symptoms are present?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'ear_ringing', label: 'Ringing in ears or ear fullness' },
            { value: 'nausea', label: 'Nausea when turning your head' },
            { value: 'loss_of_consciousness', label: 'Fainting or loss of consciousness' },
            { value: 'speech_difficulty', label: 'Difficulty speaking or double vision' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    [
      '77777777-7777-4777-8777-777777777703',
      'head_neuro',
      'tingling_numbness',
      'Numbness or Tingling Sensations',
      'Pins-and-needles in hands, feet, or localized nerve discomfort.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Are any of the following happening right now?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'gradual_hands_feet', label: 'Gradual tingling in fingers or toes' },
            { value: 'neck_back_pain', label: 'Radiating neck or lower back pain' },
            { value: 'sudden_weakness', label: 'Sudden one-sided weakness or arm drop' },
            { value: 'speech_difficulty', label: 'Slurred speech or confusion' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    // Category 2: Heart & Chest
    [
      '77777777-7777-4777-8777-777777777704',
      'heart_chest',
      'chest_pain',
      'Chest Pain or Tightness',
      'Pressure, ache, burning, or tightness anywhere across the chest.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Are you experiencing any of these warning signs with the chest discomfort?',
          helpText: 'Answer honestly so we can prioritize urgent help if needed.',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'shortness_of_breath', label: 'Shortness of breath or trouble catching breath' },
            { value: 'sweating_arm_pain', label: 'Cold sweats, jaw pain, or pain spreading to left arm' },
            { value: 'loss_of_consciousness', label: 'Feeling faint or passing out' },
            { value: 'after_meals', label: 'Occurs mostly after heavy or spicy meals' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    [
      '77777777-7777-4777-8777-777777777705',
      'heart_chest',
      'palpitations',
      'Rapid Heartbeat or Palpitations',
      'Fluttering, racing pulse, or skipped heartbeats at rest or exertion.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Do you notice any accompanying symptoms?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'shortness_of_breath', label: 'Shortness of breath or chest tightness' },
            { value: 'loss_of_consciousness', label: 'Fainting or near-fainting' },
            { value: 'caffeine_stress', label: 'Triggered after caffeine, dehydration, or stress' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    [
      '77777777-7777-4777-8777-777777777706',
      'heart_chest',
      'blood_pressure_check',
      'High Blood Pressure Symptoms',
      'Elevated home BP readings, exertion fatigue, or routine cardiac review.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Are any of these present right now?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'shortness_of_breath', label: 'Chest pain or difficulty breathing' },
            { value: 'speech_difficulty', label: 'Sudden vision change or speech difficulty' },
            { value: 'mild_headache', label: 'Mild morning headache' },
            { value: 'none', label: 'No acute symptoms (routine follow-up)' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    // Category 3: Stomach & Digestive
    [
      '77777777-7777-4777-8777-777777777707',
      'stomach_digestive',
      'abdominal_pain',
      'Abdominal Pain or Cramping',
      'Stomach ache, bloating, sharp side discomfort, or persistent indigestion.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Select any accompanying digestive symptoms:',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'nausea_vomiting', label: 'Nausea, vomiting, or reduced appetite' },
            { value: 'acidity', label: 'Heartburn or acid reflux after meals' },
            { value: 'severe_bleeding', label: 'Vomiting blood or severe bleeding' },
            { value: 'fever', label: 'High fever with sharp lower-right pain' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    [
      '77777777-7777-4777-8777-777777777708',
      'stomach_digestive',
      'acidity_reflux',
      'Chronic Acidity, Bloating or GERD',
      'Recurring heartburn, sour taste, or upper stomach fullness.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Any other symptoms alongside reflux?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'difficulty_swallowing', label: 'Difficulty swallowing food' },
            { value: 'night_reflux', label: 'Worse when lying down at night' },
            { value: 'severe_bleeding', label: 'Black stools or vomiting blood' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    [
      '77777777-7777-4777-8777-777777777709',
      'stomach_digestive',
      'nausea_diarrhea',
      'Persistent Nausea or Upset Stomach',
      'Loose stools, dehydration concerns, or food-related stomach upset.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Are you noticing any of these?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'dehydration', label: 'Dry mouth or inability to keep fluids down' },
            { value: 'mild_fever', label: 'Mild fever or body ache' },
            { value: 'severe_bleeding', label: 'Blood in stool or severe bleeding' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    // Category 4: Skin & Hair
    [
      '77777777-7777-4777-8777-777777777710',
      'skin_hair',
      'skin_rash_allergy',
      'Skin Rash, Itching or Hives',
      'Redness, itchy patches, dry flaking, or allergic skin flare-ups.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Are any of these accompanying the skin reaction?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'localized_itch', label: 'Localized itching or dry patches' },
            { value: 'new_product', label: 'Started after new medication, food, or cosmetic' },
            { value: 'shortness_of_breath', label: 'Swelling of lips/tongue or trouble breathing' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    [
      '77777777-7777-4777-8777-777777777711',
      'skin_hair',
      'acne_eczema',
      'Acne, Eczema or Chronic Skin Care',
      'Recurring breakouts, inflamed skin, psoriasis, or pigmentation.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Which best describes your skin concern?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'dry_flaky', label: 'Dry, flaky, or cracked patches' },
            { value: 'painful_bumps', label: 'Painful or cystic breakouts' },
            { value: 'spreading_warmth', label: 'Rapidly spreading redness with fever' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    [
      '77777777-7777-4777-8777-777777777712',
      'skin_hair',
      'hair_loss_scalp',
      'Hair Thinning or Scalp Irritation',
      'Sudden shedding, scalp itching, dandruff, or patchy hair loss.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Are any of these also present?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'scalp_flaking', label: 'Scalp itching or flaking' },
            { value: 'fatigue', label: 'Unusual fatigue or recent stress/illness' },
            { value: 'patchy_loss', label: 'Sudden circular patches of hair loss' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    // Category 5: General & Respiratory
    [
      '77777777-7777-4777-8777-777777777713',
      'general_respiratory',
      'cough_breathing',
      'Persistent Cough or Shortness of Breath',
      'Wheezing, dry or productive cough, asthma flare, or chest congestion.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Are you experiencing any of the following?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'wheezing', label: 'Wheezing or tight chest at night' },
            { value: 'fever', label: 'Fever or chills' },
            { value: 'severe_breathing_rest', label: 'Struggling to breathe even while resting' },
            { value: 'shortness_of_breath', label: 'Shortness of breath with chest pain' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    [
      '77777777-7777-4777-8777-777777777714',
      'general_respiratory',
      'fever_fatigue',
      'Fever, Body Ache or Unexplained Fatigue',
      'Elevated temperature, chills, weakness, or multi-day viral illness.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Select any other symptoms you are noticing:',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'sore_throat', label: 'Sore throat or nasal congestion' },
            { value: 'body_ache', label: 'Joint pain or generalized body ache' },
            { value: 'loss_of_consciousness', label: 'Confusion, stiff neck, or fainting' },
            { value: 'severe_bleeding', label: 'Unusual bleeding or bruising' },
            { value: 'none', label: 'None of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
    [
      '77777777-7777-4777-8777-777777777715',
      'general_respiratory',
      'injury_bleeding',
      'Acute Injury, Wound or General Checkup',
      'Recent sprain, minor wound care, or preventive health consultation.',
      [
        commonDurationQ,
        commonSeverityQ,
        {
          key: 'associated',
          prompt: 'Are any urgent signs present?',
          type: 'multi_choice',
          required: true,
          options: [
            { value: 'swelling', label: 'Localized swelling or soreness' },
            { value: 'severe_bleeding', label: 'Severe or uncontrolled bleeding' },
            { value: 'loss_of_consciousness', label: 'Fainting or severe dizziness' },
            { value: 'none', label: 'Routine checkup / none of these' },
          ],
        },
        previousEpisodesQ,
      ],
    ],
  ];

  for (const [id, cat, code, title, desc, flow] of symptomsList) {
    insertSymptom.run(id, cat, code, title, desc, JSON.stringify(flow));
  }

  // 8. Symptom -> Specialty Mappings
  const insertMap = db.prepare(`
    INSERT INTO symptom_specialty_map (id, problem_code, department_id, weight, rationale_template)
    VALUES (?, ?, ?, ?, ?)
  `);
  const mappings: Array<[string, string, number, string]> = [
    ['persistent_headache', IDS.departments.neurology, 0.96, 'Neurology specialists evaluate recurring headaches, migraines, and neurological patterns.'],
    ['persistent_headache', IDS.departments.generalMedicine, 0.65, 'General Medicine can perform an initial assessment and blood pressure screening.'],
    ['dizziness_vertigo', IDS.departments.neurology, 0.92, 'Neurology assesses vertigo, balance pathways, and nerve-related dizziness.'],
    ['dizziness_vertigo', IDS.departments.generalMedicine, 0.72, 'General Medicine checks hydration, blood pressure, and systemic causes.'],
    ['tingling_numbness', IDS.departments.neurology, 0.95, 'Neurology evaluates peripheral nerve function and sensory symptoms.'],
    ['chest_pain', IDS.departments.cardiology, 0.98, 'Cardiology evaluates chest discomfort, cardiac risk factors, and ECG/echo testing.'],
    ['chest_pain', IDS.departments.emergency, 0.80, 'Emergency & Critical Care provides rapid cardiac evaluation when symptoms are intense.'],
    ['palpitations', IDS.departments.cardiology, 0.96, 'Cardiology investigates heart rhythm patterns and palpitations.'],
    ['blood_pressure_check', IDS.departments.cardiology, 0.90, 'Cardiology specializes in complex hypertension and vascular health.'],
    ['blood_pressure_check', IDS.departments.generalMedicine, 0.85, 'General Medicine manages routine blood pressure monitoring and primary care.'],
    ['abdominal_pain', IDS.departments.gastroenterology, 0.95, 'Gastroenterology specializes in abdominal pain and digestive tract evaluation.'],
    ['abdominal_pain', IDS.departments.generalMedicine, 0.70, 'General Medicine offers broad initial abdominal evaluation.'],
    ['acidity_reflux', IDS.departments.gastroenterology, 0.96, 'Gastroenterology treats chronic GERD, reflux, and upper GI concerns.'],
    ['nausea_diarrhea', IDS.departments.gastroenterology, 0.88, 'Gastroenterology manages persistent digestive upset and GI infections.'],
    ['nausea_diarrhea', IDS.departments.generalMedicine, 0.82, 'General Medicine treats acute viral stomach upset and hydration needs.'],
    ['skin_rash_allergy', IDS.departments.dermatology, 0.97, 'Dermatology diagnoses and manages rashes, hives, and allergic skin reactions.'],
    ['acne_eczema', IDS.departments.dermatology, 0.98, 'Dermatology provides targeted care for eczema, acne, and chronic skin conditions.'],
    ['hair_loss_scalp', IDS.departments.dermatology, 0.94, 'Dermatology & trichology evaluate scalp conditions and hair thinning.'],
    ['cough_breathing', IDS.departments.pulmonology, 0.96, 'Pulmonology evaluates persistent cough, wheezing, asthma, and lung health.'],
    ['cough_breathing', IDS.departments.generalMedicine, 0.75, 'General Medicine manages common respiratory infections and initial checks.'],
    ['fever_fatigue', IDS.departments.generalMedicine, 0.95, 'General Medicine evaluates fevers, infections, and multi-system fatigue.'],
    ['fever_fatigue', IDS.departments.pulmonology, 0.60, 'Pulmonology helps when fever is accompanied by lower respiratory symptoms.'],
    ['injury_bleeding', IDS.departments.generalMedicine, 0.85, 'General Medicine handles minor wounds, checkups, and primary triage.'],
    ['injury_bleeding', IDS.departments.emergency, 0.80, 'Emergency Care handles acute injuries requiring immediate attention.'],
  ];

  mappings.forEach(([problemCode, deptId, weight, rationale], idx) => {
    insertMap.run(
      `88888888-8888-4888-8888-${String(idx + 1).padStart(12, '0')}`,
      problemCode,
      deptId,
      weight,
      rationale
    );
  });

  // 9. Hospital-Approved Configurable Red-Flag Rules
  const insertRedFlag = db.prepare(`
    INSERT INTO red_flag_rules (
      id, name, category_key, problem_code, match_mode, condition_expression, warning_message, severity, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const redFlags = [
    [
      '99999999-9999-4999-8999-999999999901',
      'Chest Pain with Breathlessness or Radiating Pain',
      'heart_chest',
      null,
      'any',
      JSON.stringify([
        { questionKey: 'associated', operator: 'includes', value: 'shortness_of_breath' },
        { questionKey: 'associated', operator: 'includes', value: 'sweating_arm_pain' },
      ]),
      'Chest discomfort paired with shortness of breath, sweating, or radiating arm/jaw pain requires immediate emergency hospital evaluation. Do not wait for a routine outpatient appointment.',
      'critical',
    ],
    [
      '99999999-9999-4999-8999-999999999902',
      'Sudden Weakness, Facial Droop, or Speech Difficulty',
      null,
      null,
      'any',
      JSON.stringify([
        { questionKey: 'associated', operator: 'includes', value: 'sudden_weakness' },
        { questionKey: 'associated', operator: 'includes', value: 'speech_difficulty' },
      ]),
      'Sudden weakness, numbness, facial droop, or difficulty speaking are urgent neurological warning signs. Please seek emergency medical care immediately.',
      'critical',
    ],
    [
      '99999999-9999-4999-8999-999999999903',
      'Severe Bleeding',
      null,
      null,
      'any',
      JSON.stringify([
        { questionKey: 'associated', operator: 'includes', value: 'severe_bleeding' },
      ]),
      'Severe or uncontrolled bleeding requires urgent emergency care. Call emergency services or request an ambulance right away.',
      'critical',
    ],
    [
      '99999999-9999-4999-8999-999999999904',
      'Loss of Consciousness or Severe Head Trauma',
      null,
      null,
      'any',
      JSON.stringify([
        { questionKey: 'associated', operator: 'includes', value: 'loss_of_consciousness' },
        { questionKey: 'head_trauma', operator: 'eq', value: 'yes_severe' },
      ]),
      'Fainting, loss of consciousness, or significant head trauma needs immediate emergency evaluation.',
      'critical',
    ],
    [
      '99999999-9999-4999-8999-999999999905',
      'Severe Breathing Difficulty / Anaphylaxis Warning',
      null,
      null,
      'any',
      JSON.stringify([
        { questionKey: 'associated', operator: 'includes', value: 'severe_breathing_rest' },
      ]),
      'Severe difficulty breathing at rest requires emergency medical support right away.',
      'critical',
    ],
    [
      '99999999-9999-4999-8999-999999999906',
      'Allergic Airway Swelling',
      'skin_hair',
      'skin_rash_allergy',
      'any',
      JSON.stringify([
        { questionKey: 'associated', operator: 'includes', value: 'shortness_of_breath' },
      ]),
      'A skin reaction accompanied by lip/tongue swelling or breathing trouble may indicate a severe allergic reaction. Seek emergency help immediately.',
      'critical',
    ],
  ];

  for (const rf of redFlags) {
    insertRedFlag.run(...rf);
  }

  // 10. Sample Ambulance Fleet (hospital-entered units, clearly labeled sample data)
  const insertAmb = db.prepare(`
    INSERT INTO ambulances (id, hospital_id, vehicle_number, ambulance_type, driver_name, driver_phone, status, is_sample_data)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertAmb.run('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', IDS.hospitals.metro, 'KA-01-EM-4410', 'ALS', 'Rajesh Gowda', '+91-98450-90001', 'available');
  insertAmb.run('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', IDS.hospitals.metro, 'KA-01-EM-4412', 'ICU', 'Suresh Babu', '+91-98450-90002', 'available');
  insertAmb.run('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03', IDS.hospitals.cityUrban, 'KA-03-EM-7721', 'ALS', 'Manjunath K.', '+91-98450-90003', 'available');
  insertAmb.run('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa04', IDS.hospitals.horizon, 'KA-05-EM-3189', 'BLS', 'Deepak Rao', '+91-98450-90004', 'available');

  // 11. Global Platform Settings
  db.prepare(`
    INSERT INTO hospital_settings (
      id, hospital_id, emergency_helpline, cancellation_window_hours, booking_policy_text, support_email, support_phone
    ) VALUES (?, NULL, ?, 4, ?, ?, ?)
  `).run(
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01',
    process.env.EMERGENCY_NUMBER || '112',
    'Patients may cancel or reschedule appointments up to 4 hours prior to the consultation slot at no charge.',
    'support@smartcare-health.org',
    '+91-80-4000-1100'
  );

  // 12. Seed 1 Sample Completed Assessment, 2 Sample Appointments, and 1 Sample Ambulance Request
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000 * 3).toISOString().slice(0, 10);

  const sampleSessionId = 'cccccccc-cccc-4ccc-8ccc-cccccccccc01';
  db.prepare(`
    INSERT INTO assessment_sessions (
      id, patient_id, category_key, problem_code, status, recommended_departments, patient_lat, patient_lng, patient_city
    ) VALUES (?, ?, 'heart_chest', 'blood_pressure_check', 'completed', ?, 12.9716, 77.5946, 'Bengaluru')
  `).run(
    sampleSessionId,
    IDS.profiles.patient,
    JSON.stringify([
      {
        departmentId: IDS.departments.cardiology,
        name: 'Cardiology',
        slug: 'cardiology',
        weight: 0.9,
        rationale: 'Cardiology specializes in complex hypertension and vascular health.',
      },
    ])
  );
  db.prepare(`
    INSERT INTO assessment_responses (id, session_id, question_key, answer_value) VALUES (?, ?, 'duration', '"4_14_days"')
  `).run('cccccccc-cccc-4ccc-8ccc-cccccccccc11', sampleSessionId);
  db.prepare(`
    INSERT INTO assessment_responses (id, session_id, question_key, answer_value) VALUES (?, ?, 'severity', '4')
  `).run('cccccccc-cccc-4ccc-8ccc-cccccccccc12', sampleSessionId);

  db.prepare(`
    INSERT INTO appointments (
      id, booking_code, patient_id, doctor_id, hospital_id, assessment_session_id,
      appointment_date, start_time, end_time, status, patient_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'dddddddd-dddd-4ddd-8ddd-dddddddddd01',
    'APT-SC-2041',
    IDS.profiles.patient,
    IDS.doctors.priyaSharma,
    IDS.hospitals.metro,
    sampleSessionId,
    tomorrow,
    '10:00',
    '10:30',
    'confirmed',
    'Home BP readings averaging 142/90 over the last week.'
  );

  db.prepare(`
    INSERT INTO appointments (
      id, booking_code, patient_id, doctor_id, hospital_id, assessment_session_id,
      appointment_date, start_time, end_time, status, patient_notes
    ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)
  `).run(
    'dddddddd-dddd-4ddd-8ddd-dddddddddd02',
    'APT-SC-1988',
    IDS.profiles.patient,
    IDS.doctors.arisThorne,
    IDS.hospitals.metro,
    yesterday,
    '11:00',
    '11:30',
    'completed',
    'Routine migraine follow-up.'
  );

  db.prepare(`
    INSERT INTO ambulance_requests (
      id, request_code, patient_id, hospital_id, ambulance_id,
      patient_name, patient_phone, phone_verified, pickup_address, pickup_lat, pickup_lng,
      emergency_type, patient_count, notes, status,
      assigned_driver_name, assigned_driver_phone, assigned_vehicle_number, assigned_ambulance_type,
      status_history
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 12.9716, 77.5946, ?, 1, ?, 'completed', ?, ?, ?, 'ALS', ?)
  `).run(
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01',
    'AMB-SC-8821',
    IDS.profiles.patient,
    IDS.hospitals.metro,
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
    'Aarav Kulkarni',
    '+91-98450-11223',
    '14 Lavelle Road, Bengaluru 560001',
    'Severe Dizziness / Dehydration',
    'Sample completed ambulance dispatch record.',
    'Rajesh Gowda',
    '+91-98450-90001',
    'KA-01-EM-4410',
    JSON.stringify([
      { status: 'requested', timestamp: new Date(Date.now() - 86400000 * 5).toISOString(), note: 'Request logged' },
      { status: 'accepted', timestamp: new Date(Date.now() - 86400000 * 5 + 120000).toISOString(), note: 'Accepted by Metropolitan Dispatch' },
      { status: 'dispatched', timestamp: new Date(Date.now() - 86400000 * 5 + 240000).toISOString(), note: 'Assigned KA-01-EM-4410 (Rajesh Gowda)' },
      { status: 'arrived', timestamp: new Date(Date.now() - 86400000 * 5 + 900000).toISOString(), note: 'Arrived at pickup' },
      { status: 'completed', timestamp: new Date(Date.now() - 86400000 * 5 + 1800000).toISOString(), note: 'Patient admitted safely' },
    ])
  );
}
