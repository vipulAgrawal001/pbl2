export type UserRole = 'patient' | 'doctor' | 'hospital_admin' | 'super_admin';

export interface UserProfile {
  id: string;
  role: UserRole;
  hospitalId: string | null;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string | null;
  gender: string | null;
  emergencyContact: string | null;
  savedAddress: string | null;
  emailVerified: boolean;
  createdAt: string;
}

export interface Department {
  id: string;
  name: string;
  slug: string;
  categoryKey: string;
  description: string;
  iconName: string;
}

export interface DoctorAvailabilityRule {
  id: string;
  doctorId: string;
  dayOfWeek: number; // 0 = Sun ... 6 = Sat
  startTime: string; // "09:00"
  endTime: string;   // "13:00"
  slotDurationMinutes: number;
  isAvailable: boolean;
}

export interface Doctor {
  id: string;
  profileId: string | null;
  hospitalId: string;
  hospitalName?: string;
  hospitalSlug?: string;
  hospitalAddress?: string;
  departmentId: string;
  departmentName?: string;
  departmentSlug?: string;
  fullName: string;
  photoUrl: string;
  specialization: string;
  qualifications: string;
  experienceYears: number;
  consultationFee: number;
  bio: string;
  languages: string[];
  isActive: boolean;
  isSampleData: boolean;
  nextAvailableSlot?: { date: string; time: string } | null;
  availabilityRules?: DoctorAvailabilityRule[];
}

export interface Hospital {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  phone: string;
  emergencyPhone: string;
  email: string;
  imageUrl: string;
  rating: number;
  reviewCount: number;
  hasEmergency: boolean;
  hasIcu: boolean;
  hasAmbulance: boolean;
  isOpen24x7: boolean;
  acceptedInsurance: string[];
  facilities: string[];
  approvalStatus: 'pending' | 'approved' | 'suspended';
  isSampleData: boolean;
  departments?: Department[];
  doctors?: Doctor[];
  minFee?: number;
  maxFee?: number;
  availableDoctorsCount?: number;
  nextAvailableSlot?: { date: string; time: string; doctorName: string } | null;
}

export interface RankedHospital extends Hospital {
  distanceKm: number | null;
  recommendationScore: number;
  matchedDepartments: string[];
  reasons: string[];
}

export interface SymptomQuestionOption {
  value: string;
  label: string;
  hint?: string;
}

export interface SymptomQuestion {
  key: string;
  prompt: string;
  helpText?: string;
  type: 'single_choice' | 'multi_choice' | 'slider';
  required?: boolean;
  min?: number;
  max?: number;
  minLabel?: string;
  maxLabel?: string;
  options?: SymptomQuestionOption[];
  showIf?: {
    questionKey: string;
    equals?: string;
    gte?: number;
    includes?: string;
  };
}

export interface SymptomProblem {
  id: string;
  categoryKey: string;
  problemCode: string;
  title: string;
  description: string;
  questionFlow: SymptomQuestion[];
}

export interface SymptomCategory {
  key: string;
  title: string;
  shortDescription: string;
  commonSymptoms: string[];
  icon: string;
  problems: SymptomProblem[];
}

export interface RedFlagCondition {
  questionKey: string;
  operator: 'eq' | 'gte' | 'includes' | 'in';
  value: string | number | string[];
}

export interface RedFlagRule {
  id: string;
  name: string;
  categoryKey: string | null;
  problemCode: string | null;
  matchMode: 'all' | 'any';
  conditions: RedFlagCondition[];
  warningMessage: string;
  severity: 'critical' | 'urgent';
  isActive: boolean;
}

export interface SymptomSpecialtyMapping {
  id: string;
  problemCode: string;
  departmentId: string;
  departmentName?: string;
  departmentSlug?: string;
  weight: number;
  rationaleTemplate: string;
}

export interface AssessmentSession {
  id: string;
  patientId: string | null;
  categoryKey: string;
  problemCode: string;
  problemTitle?: string;
  status: 'in_progress' | 'completed' | 'emergency_triggered';
  triggeredRedFlagId: string | null;
  triggeredRedFlag?: RedFlagRule | null;
  recommendedDepartments: Array<{
    departmentId: string;
    name: string;
    slug: string;
    weight: number;
    rationale: string;
  }>;
  answers: Record<string, string | number | string[]>;
  patientLat: number | null;
  patientLng: number | null;
  patientCity: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BookableSlot {
  date: string;
  startTime: string;
  endTime: string;
  isBooked: boolean;
}

export interface Appointment {
  id: string;
  bookingCode: string;
  patientId: string;
  patientName?: string;
  patientPhone?: string;
  patientEmail?: string;
  doctorId: string;
  doctorName?: string;
  doctorSpecialization?: string;
  doctorPhotoUrl?: string;
  consultationFee?: number;
  hospitalId: string;
  hospitalName?: string;
  hospitalAddress?: string;
  hospitalPhone?: string;
  hospitalLat?: number;
  hospitalLng?: number;
  assessmentSessionId: string | null;
  assessmentSummary?: {
    categoryKey: string;
    problemCode: string;
    answers: Record<string, string | number | string[]>;
  } | null;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rejected';
  patientNotes: string | null;
  cancellationReason: string | null;
  createdAt: string;
}

export type AmbulanceStatus =
  | 'requested'
  | 'accepted'
  | 'dispatched'
  | 'arrived'
  | 'completed'
  | 'cancelled';

export interface AmbulanceUnit {
  id: string;
  hospitalId: string;
  vehicleNumber: string;
  ambulanceType: 'BLS' | 'ALS' | 'ICU';
  driverName: string;
  driverPhone: string;
  status: 'available' | 'dispatched' | 'maintenance';
  isSampleData: boolean;
}

export interface AmbulanceRequest {
  id: string;
  requestCode: string;
  patientId: string | null;
  hospitalId: string;
  hospitalName?: string;
  hospitalPhone?: string;
  hospitalEmergencyPhone?: string;
  hospitalAddress?: string;
  ambulanceId: string | null;
  patientName: string;
  patientPhone: string;
  phoneVerified: boolean;
  pickupAddress: string;
  pickupLat: number | null;
  pickupLng: number | null;
  emergencyType: string;
  patientCount: number;
  notes: string | null;
  status: AmbulanceStatus;
  assignedDriverName: string | null;
  assignedDriverPhone: string | null;
  assignedVehicleNumber: string | null;
  assignedAmbulanceType: string | null;
  statusHistory: Array<{ status: AmbulanceStatus; timestamp: string; note?: string }>;
  createdAt: string;
  updatedAt: string;
}

export interface HospitalSettings {
  id: string;
  hospitalId: string | null;
  emergencyHelpline: string;
  cancellationWindowHours: number;
  bookingPolicyText: string;
  supportEmail: string;
  supportPhone: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName?: string;
  actorRole: UserRole;
  hospitalId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}
