import type {
  BookableSlot,
  Department,
  DoctorAvailabilityRule,
  Hospital,
  RankedHospital,
  RedFlagCondition,
  RedFlagRule,
  SymptomQuestion,
  SymptomSpecialtyMapping,
} from '../types';

export type AnswerMap = Record<string, string | number | string[]>;

/**
 * Computes great-circle distance in kilometers between two WGS84 coordinates.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Evaluates whether a conditional symptom question should be shown for the current answers.
 */
export function shouldShowQuestion(question: SymptomQuestion, answers: AnswerMap): boolean {
  if (!question.showIf) return true;
  const current = answers[question.showIf.questionKey];
  if (current === undefined || current === null) return false;
  if (question.showIf.equals !== undefined) {
    return String(current) === question.showIf.equals;
  }
  if (question.showIf.gte !== undefined) {
    return Number(current) >= question.showIf.gte;
  }
  if (question.showIf.includes !== undefined) {
    return Array.isArray(current) && current.includes(question.showIf.includes);
  }
  return true;
}

function matchesCondition(cond: RedFlagCondition, answers: AnswerMap): boolean {
  const val = answers[cond.questionKey];
  if (val === undefined || val === null) return false;

  switch (cond.operator) {
    case 'eq':
      return String(val) === String(cond.value);
    case 'gte':
      return Number(val) >= Number(cond.value);
    case 'includes':
      if (Array.isArray(val)) {
        return val.includes(String(cond.value));
      }
      return String(val).includes(String(cond.value));
    case 'in':
      if (Array.isArray(cond.value)) {
        if (Array.isArray(val)) {
          return val.some((v) => (cond.value as string[]).includes(String(v)));
        }
        return (cond.value as string[]).includes(String(val));
      }
      return false;
    default:
      return false;
  }
}

/**
 * Evaluates hospital-configurable emergency red-flag rules against symptom answers.
 * Returns the highest-severity triggered rule, or null if no red flags matched.
 */
export function evaluateRedFlags(
  categoryKey: string,
  problemCode: string,
  answers: AnswerMap,
  rules: RedFlagRule[]
): RedFlagRule | null {
  const activeRules = rules.filter((r) => {
    if (!r.isActive) return false;
    if (r.categoryKey && r.categoryKey !== categoryKey) return false;
    if (r.problemCode && r.problemCode !== problemCode) return false;
    return true;
  });

  const matched: RedFlagRule[] = [];
  for (const rule of activeRules) {
    if (!rule.conditions || rule.conditions.length === 0) continue;
    const isHit =
      rule.matchMode === 'all'
        ? rule.conditions.every((c) => matchesCondition(c, answers))
        : rule.conditions.some((c) => matchesCondition(c, answers));
    if (isHit) {
      matched.push(rule);
    }
  }

  if (matched.length === 0) return null;
  matched.sort((a, b) => (a.severity === 'critical' ? -1 : b.severity === 'critical' ? 1 : 0));
  return matched[0];
}

/**
 * Maps a reported problem and severity into ranked recommended departments with non-diagnostic rationales.
 */
export function computeRecommendedDepartments(
  problemCode: string,
  answers: AnswerMap,
  mappings: SymptomSpecialtyMapping[],
  departments: Department[]
): Array<{
  departmentId: string;
  name: string;
  slug: string;
  weight: number;
  rationale: string;
}> {
  const deptById = new Map(departments.map((d) => [d.id, d]));
  const matching = mappings.filter((m) => m.problemCode === problemCode);
  const severity = Number(answers.severity ?? 5);

  const scored = matching
    .map((m) => {
      const dept = deptById.get(m.departmentId);
      if (!dept) return null;
      const adjustedWeight =
        dept.slug === 'emergency-critical-care' && severity >= 8
          ? m.weight + 0.25
          : m.weight;
      return {
        departmentId: dept.id,
        name: dept.name,
        slug: dept.slug,
        weight: Math.round(adjustedWeight * 100) / 100,
        rationale: m.rationaleTemplate,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.weight - a.weight);

  return scored;
}

export interface HospitalRankingInput {
  patientLat?: number | null;
  patientLng?: number | null;
  city?: string | null;
  recommendedDepartmentSlugs?: string[];
  severity?: number;
  needsEmergencyFacilities?: boolean;
  maxDistanceKm?: number | null;
  maxFee?: number | null;
  minRating?: number | null;
  open24x7Only?: boolean;
  insurance?: string | null;
  departmentSlug?: string | null;
}

/**
 * Transparent weighted rule-based hospital recommendation engine.
 * Weights:
 * - Specialty Match: up to 40 pts
 * - Distance Proximity: up to 30 pts
 * - Doctor Availability (next 7 days): up to 18 pts
 * - Emergency / ICU / Ambulance Readiness: up to 12 pts
 */
export function rankHospitals(
  hospitals: Hospital[],
  input: HospitalRankingInput
): RankedHospital[] {
  const targetSlugs = new Set<string>(
    input.departmentSlug
      ? [input.departmentSlug]
      : input.recommendedDepartmentSlugs ?? []
  );

  const hasCoords =
    typeof input.patientLat === 'number' &&
    typeof input.patientLng === 'number' &&
    !Number.isNaN(input.patientLat) &&
    !Number.isNaN(input.patientLng);

  const urgentNeed =
    Boolean(input.needsEmergencyFacilities) || (input.severity !== undefined && input.severity >= 7);

  const ranked: RankedHospital[] = [];

  for (const h of hospitals) {
    if (h.approvalStatus !== 'approved') continue;

    // Optional city filter (used when location permission is denied or city explicitly picked)
    if (
      input.city &&
      input.city.trim().length > 0 &&
      input.city.toLowerCase() !== 'all' &&
      h.city.toLowerCase() !== input.city.trim().toLowerCase()
    ) {
      continue;
    }

    const distanceKm = hasCoords
      ? haversineDistanceKm(input.patientLat!, input.patientLng!, h.latitude, h.longitude)
      : null;

    if (
      input.maxDistanceKm !== null &&
      input.maxDistanceKm !== undefined &&
      distanceKm !== null &&
      distanceKm > input.maxDistanceKm
    ) {
      continue;
    }

    if (input.maxFee !== null && input.maxFee !== undefined) {
      const minFee = h.minFee ?? 0;
      if (minFee > input.maxFee) continue;
    }

    if (input.minRating !== null && input.minRating !== undefined && h.rating < input.minRating) {
      continue;
    }

    if (input.open24x7Only && !h.isOpen24x7) {
      continue;
    }

    if (
      input.insurance &&
      input.insurance.trim().length > 0 &&
      input.insurance.toLowerCase() !== 'all'
    ) {
      const hasInsurance = h.acceptedInsurance.some(
        (ins) => ins.toLowerCase() === input.insurance!.trim().toLowerCase()
      );
      if (!hasInsurance) continue;
    }

    const hospitalDepts = h.departments ?? [];
    const matchedDepts = hospitalDepts.filter((d) => targetSlugs.has(d.slug));

    // If an explicit single department filter is selected, require a match
    if (input.departmentSlug && matchedDepts.length === 0) {
      continue;
    }

    // 1. Specialty score (0–40)
    let specialtyScore = 20; // baseline when browsing without assessment
    if (targetSlugs.size > 0) {
      const ratio = matchedDepts.length / Math.min(targetSlugs.size, 2);
      specialtyScore = Math.min(40, Math.round(ratio * 40));
    }

    // 2. Distance score (0–30)
    let distanceScore = 15; // neutral when city-only
    if (distanceKm !== null) {
      if (distanceKm <= 2) distanceScore = 30;
      else if (distanceKm <= 5) distanceScore = 26;
      else if (distanceKm <= 10) distanceScore = 21;
      else if (distanceKm <= 20) distanceScore = 14;
      else if (distanceKm <= 35) distanceScore = 8;
      else distanceScore = 3;
    }

    // 3. Doctor availability in next 7 days (0–18)
    const availDoctors = h.availableDoctorsCount ?? (h.doctors?.length ?? 0);
    let availabilityScore = 0;
    if (h.nextAvailableSlot) {
      availabilityScore += 10;
    }
    availabilityScore += Math.min(8, availDoctors * 3);

    // 4. Emergency / ICU / Ambulance flags (0–12)
    let emergencyScore = 0;
    if (urgentNeed) {
      if (h.hasEmergency) emergencyScore += 5;
      if (h.hasIcu) emergencyScore += 4;
      if (h.hasAmbulance) emergencyScore += 3;
    } else {
      if (h.hasEmergency) emergencyScore += 4;
      if (h.isOpen24x7) emergencyScore += 4;
      if (h.rating >= 4.5) emergencyScore += 4;
    }

    const totalScore = Math.min(
      100,
      specialtyScore + distanceScore + availabilityScore + emergencyScore
    );

    const reasons: string[] = [];
    if (matchedDepts.length > 0) {
      reasons.push(
        `Has ${matchedDepts.map((d) => d.name).join(' & ')} specialist${matchedDepts.length > 1 ? 's' : ''}`
      );
    }
    if (distanceKm !== null) {
      reasons.push(`${distanceKm} km from your location`);
    } else {
      reasons.push(`Located in ${h.city}`);
    }
    if (h.nextAvailableSlot) {
      reasons.push(
        `Next slot ${h.nextAvailableSlot.date} at ${h.nextAvailableSlot.time}`
      );
    } else if (availDoctors > 0) {
      reasons.push(`${availDoctors} specialist${availDoctors > 1 ? 's' : ''} available`);
    }
    if (urgentNeed && h.hasEmergency && h.hasIcu) {
      reasons.push('24x7 Emergency & ICU ready');
    } else if (h.hasAmbulance) {
      reasons.push('On-site ambulance dispatch available');
    }

    ranked.push({
      ...h,
      distanceKm,
      recommendationScore: totalScore,
      matchedDepartments: matchedDepts.map((d) => d.name),
      reasons,
    });
  }

  return ranked.sort((a, b) => {
    if (b.recommendationScore !== a.recommendationScore) {
      return b.recommendationScore - a.recommendationScore;
    }
    if (a.distanceKm !== null && b.distanceKm !== null) {
      return a.distanceKm - b.distanceKm;
    }
    return b.rating - a.rating;
  });
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function formatMinutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Generates concrete bookable appointment slots over `days` starting from `fromDateStr` (YYYY-MM-DD),
 * flagging slots that conflict with active appointments.
 */
export function generateDoctorSlots(
  rules: DoctorAvailabilityRule[],
  bookedKeys: Set<string>, // `${date}|${startTime}`
  fromDateStr: string,
  days = 7
): BookableSlot[] {
  const slots: BookableSlot[] = [];
  const [year, month, day] = fromDateStr.split('-').map(Number);
  const baseDate = new Date(Date.UTC(year, month - 1, day));

  for (let offset = 0; offset < days; offset++) {
    const current = new Date(baseDate.getTime() + offset * 86400000);
    const dow = current.getUTCDay();
    const dateStr = current.toISOString().slice(0, 10);

    const dayRules = rules.filter((r) => r.isAvailable && r.dayOfWeek === dow);
    for (const rule of dayRules) {
      const startMins = parseTimeToMinutes(rule.startTime);
      const endMins = parseTimeToMinutes(rule.endTime);
      const step = Math.max(15, rule.slotDurationMinutes || 30);

      for (let t = startMins; t + step <= endMins; t += step) {
        const startTime = formatMinutesToTime(t);
        const endTime = formatMinutesToTime(t + step);
        slots.push({
          date: dateStr,
          startTime,
          endTime,
          isBooked: bookedKeys.has(`${dateStr}|${startTime}`),
        });
      }
    }
  }

  return slots;
}
