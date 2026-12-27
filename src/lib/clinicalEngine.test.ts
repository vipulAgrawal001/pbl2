import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRecommendedDepartments,
  evaluateRedFlags,
  generateDoctorSlots,
  haversineDistanceKm,
  rankHospitals,
  shouldShowQuestion,
} from './clinicalEngine';
import type { Department, DoctorAvailabilityRule, Hospital, RedFlagRule } from '../types';

test('haversineDistanceKm computes realistic city distances accurately', () => {
  // Bengaluru MG Road to Koramangala (~5 km)
  const km = haversineDistanceKm(12.9756, 77.6066, 12.9352, 77.6245);
  assert.ok(km > 4.0 && km < 6.0, `Expected ~4.9km, got ${km}`);
  assert.equal(haversineDistanceKm(12.97, 77.6, 12.97, 77.6), 0);
});

test('evaluateRedFlags triggers immediately for chest pain with shortness of breath', () => {
  const rules: RedFlagRule[] = [
    {
      id: 'rf-cardiac',
      name: 'Acute Chest Pain + Breathlessness',
      categoryKey: 'heart_chest',
      problemCode: 'chest_pain',
      matchMode: 'all',
      conditions: [
        { questionKey: 'associated', operator: 'includes', value: 'shortness_of_breath' },
        { questionKey: 'severity', operator: 'gte', value: 6 },
      ],
      warningMessage: 'Seek immediate emergency medical care.',
      severity: 'critical',
      isActive: true,
    },
  ];

  const triggered = evaluateRedFlags(
    'heart_chest',
    'chest_pain',
    { severity: 8, associated: ['shortness_of_breath', 'sweating'] },
    rules
  );
  assert.ok(triggered);
  assert.equal(triggered.id, 'rf-cardiac');

  const safe = evaluateRedFlags(
    'heart_chest',
    'chest_pain',
    { severity: 3, associated: ['mild_fatigue'] },
    rules
  );
  assert.equal(safe, null);
});

test('shouldShowQuestion handles conditional follow-up visibility', () => {
  assert.equal(
    shouldShowQuestion(
      {
        key: 'aura',
        prompt: 'Visual aura?',
        type: 'single_choice',
        showIf: { questionKey: 'severity', gte: 5 },
      },
      { severity: 7 }
    ),
    true
  );
  assert.equal(
    shouldShowQuestion(
      {
        key: 'aura',
        prompt: 'Visual aura?',
        type: 'single_choice',
        showIf: { questionKey: 'severity', gte: 5 },
      },
      { severity: 2 }
    ),
    false
  );
});

test('rankHospitals ranks closer specialty-matched hospitals with availability higher and explains why', () => {
  const cardio: Department = {
    id: 'd1',
    name: 'Cardiology',
    slug: 'cardiology',
    categoryKey: 'heart_chest',
    description: 'Heart care',
    iconName: 'Heart',
  };
  const derm: Department = {
    id: 'd2',
    name: 'Dermatology',
    slug: 'dermatology',
    categoryKey: 'skin_hair',
    description: 'Skin care',
    iconName: 'Sparkles',
  };

  const hospitals: Hospital[] = [
    {
      id: 'h1',
      name: 'Near Cardiac Hospital',
      slug: 'near-cardiac',
      description: 'Heart center',
      address: '1 Main Rd',
      city: 'Bengaluru',
      state: 'KA',
      postalCode: '560001',
      latitude: 12.976,
      longitude: 77.607,
      phone: '123',
      emergencyPhone: '112',
      email: 'a@b.com',
      imageUrl: '/img.jpg',
      rating: 4.8,
      reviewCount: 100,
      hasEmergency: true,
      hasIcu: true,
      hasAmbulance: true,
      isOpen24x7: true,
      acceptedInsurance: ['Star Health'],
      facilities: ['Cath Lab', 'ICU'],
      approvalStatus: 'approved',
      isSampleData: true,
      departments: [cardio],
      minFee: 800,
      maxFee: 1200,
      availableDoctorsCount: 3,
      nextAvailableSlot: { date: '2026-11-27', time: '09:30', doctorName: 'Dr. Sharma' },
    },
    {
      id: 'h2',
      name: 'Far Skin Clinic',
      slug: 'far-skin',
      description: 'Skin center',
      address: '99 Outskirts',
      city: 'Bengaluru',
      state: 'KA',
      postalCode: '560100',
      latitude: 13.15,
      longitude: 77.75,
      phone: '456',
      emergencyPhone: '112',
      email: 'c@d.com',
      imageUrl: '/img2.jpg',
      rating: 4.3,
      reviewCount: 40,
      hasEmergency: false,
      hasIcu: false,
      hasAmbulance: false,
      isOpen24x7: false,
      acceptedInsurance: [],
      facilities: ['OPD'],
      approvalStatus: 'approved',
      isSampleData: true,
      departments: [derm],
      minFee: 500,
      maxFee: 500,
      availableDoctorsCount: 1,
      nextAvailableSlot: null,
    },
  ];

  const results = rankHospitals(hospitals, {
    patientLat: 12.9756,
    patientLng: 77.6066,
    recommendedDepartmentSlugs: ['cardiology'],
    severity: 7,
  });

  assert.equal(results.length, 2);
  assert.equal(results[0].id, 'h1');
  assert.ok(results[0].recommendationScore > results[1].recommendationScore);
  assert.ok(results[0].reasons.some((r) => r.includes('Cardiology')));
  assert.ok(results[0].reasons.some((r) => r.includes('km from your location')));

  const depts = computeRecommendedDepartments(
    'chest_pain',
    { severity: 8 },
    [
      {
        id: 'm1',
        problemCode: 'chest_pain',
        departmentId: 'd1',
        weight: 0.95,
        rationaleTemplate: 'Evaluates cardiac symptoms',
      },
    ],
    [cardio]
  );
  assert.equal(depts[0].slug, 'cardiology');
});

test('generateDoctorSlots generates non-overlapping slots and flags booked slots', () => {
  const rules: DoctorAvailabilityRule[] = [
    {
      id: 'r1',
      doctorId: 'doc1',
      dayOfWeek: 5, // 2026-11-27 is a Friday (UTC day 5)
      startTime: '09:00',
      endTime: '10:30',
      slotDurationMinutes: 30,
      isAvailable: true,
    },
  ];
  const booked = new Set(['2026-11-27|09:30']);
  const slots = generateDoctorSlots(rules, booked, '2026-11-27', 1);

  assert.equal(slots.length, 3);
  assert.equal(slots[0].startTime, '09:00');
  assert.equal(slots[0].isBooked, false);
  assert.equal(slots[1].startTime, '09:30');
  assert.equal(slots[1].isBooked, true);
  assert.equal(slots[2].startTime, '10:00');
  assert.equal(slots[2].isBooked, false);
});
