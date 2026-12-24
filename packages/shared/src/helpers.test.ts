import { describe, expect, it } from 'vitest';
import {
  ALLERGY_STATES,
  CRITICAL_VITALS_THRESHOLDS,
  DEFAULT_TIMEZONE,
  ERROR_CODES,
  ROLES,
} from './constants.js';
import {
  buildWhatsAppLink,
  evaluateCriticalVitals,
  formatInr,
  formatIstDate,
  formatIstDateTime,
  formatReceiptNumber,
  formatUhid,
  maskPhoneLast4,
  maskTokenBoardLabel,
  normalizeIndianPhone,
} from './helpers.js';
import {
  ApiErrorSchema,
  CreateAppointmentSchema,
  CreatePatientSchema,
  CreatePaymentLegSchema,
  CreateStaffSchema,
  IndianPhoneSchema,
  PrescriptionItemSchema,
  VitalsSchema,
  VoidReceiptSchema,
} from './schemas.js';

describe('constants', () => {
  it('exposes expected domain defaults', () => {
    expect(DEFAULT_TIMEZONE).toBe('Asia/Kolkata');
    expect(ROLES).toEqual(['ADMIN', 'RECEPTION', 'DOCTOR']);
    expect(ALLERGY_STATES).toEqual(['UNVERIFIED', 'NKDA', 'ALLERGIC']);
    expect(CRITICAL_VITALS_THRESHOLDS.systolicHigh).toBe(180);
    expect(CRITICAL_VITALS_THRESHOLDS.spo2Low).toBe(92);
    expect(ERROR_CODES.SLOT_TAKEN).toBe('SLOT_TAKEN');
    expect(ERROR_CODES.ENCOUNTER_LOCKED).toBe('ENCOUNTER_LOCKED');
    expect(ERROR_CODES.RECEIPT_IMMUTABLE).toBe('RECEIPT_IMMUTABLE');
  });
});

describe('formatInr', () => {
  it('formats standard and lakh/crore Indian currency values', () => {
    expect(formatInr(0)).toBe('₹0.00');
    expect(formatInr(500)).toBe('₹500.00');
    expect(formatInr(123456.78)).toBe('₹1,23,456.78');
    expect(formatInr(-250.5)).toBe('-₹250.50');
  });

  it('throws on non-finite values', () => {
    expect(() => formatInr(Number.NaN)).toThrow(RangeError);
    expect(() => formatInr(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe('IST date/time helpers', () => {
  it('converts UTC timestamps across midnight into Asia/Kolkata', () => {
    const isoUtc = '2026-12-23T20:15:00.000Z'; // 24 Dec 2026, 01:45 am IST
    const formattedDate = formatIstDate(isoUtc);
    const formattedDateTime = formatIstDateTime(isoUtc);

    expect(formattedDate).toContain('24');
    expect(formattedDate).toContain('Dec');
    expect(formattedDate).toContain('2026');
    expect(formattedDateTime).toContain('24');
    expect(formattedDateTime).toMatch(/01:45\s*am/i);
  });

  it('throws RangeError for invalid ISO strings', () => {
    expect(() => formatIstDate('not-a-date')).toThrow(RangeError);
    expect(() => formatIstDateTime('')).toThrow(RangeError);
  });
});

describe('phone helpers', () => {
  it('normalizes valid Indian mobile numbers in common formats', () => {
    expect(normalizeIndianPhone('9876543210')).toBe('+919876543210');
    expect(normalizeIndianPhone('09876543210')).toBe('+919876543210');
    expect(normalizeIndianPhone('919876543210')).toBe('+919876543210');
    expect(normalizeIndianPhone('+91 98765-43210')).toBe('+919876543210');
    expect(normalizeIndianPhone('+91 (61234) 56789')).toBe('+916123456789');
  });

  it('rejects invalid phone numbers', () => {
    expect(normalizeIndianPhone('5876543210')).toBeNull();
    expect(normalizeIndianPhone('987654321')).toBeNull();
    expect(normalizeIndianPhone('+14155552671')).toBeNull();
    expect(normalizeIndianPhone('abcdefghij')).toBeNull();
  });

  it('masks all digits except the last 4', () => {
    expect(maskPhoneLast4('+919876543210')).toBe('••••••3210');
    expect(maskPhoneLast4('98765 43210')).toBe('••••••3210');
  });

  it('masks waiting-room TV token board labels without exposing name or full UHID', () => {
    expect(maskTokenBoardLabel('Ramesh Sharma', 'VC-000123')).toBe('R. ••••0123');
    expect(maskTokenBoardLabel('Unknown', 'UNK-2026-007')).toBe('U. ••••0007');
    expect(maskTokenBoardLabel('', '')).toBe('?. ••••0000');
  });
});

describe('UHID and receipt number formatting', () => {
  it('formats zero-padded UHID and receipt numbers', () => {
    expect(formatUhid('hosp', 123)).toBe('HOSP-000123');
    expect(formatUhid('VC', 1)).toBe('VC-000001');
    expect(formatReceiptNumber('rcp', 2026, 1)).toBe('RCP-2026-0001');
    expect(formatReceiptNumber('RCP', 2026, 12345)).toBe('RCP-2026-12345');
  });

  it('rejects invalid prefixes, years, or sequences', () => {
    expect(() => formatUhid('', 1)).toThrow(RangeError);
    expect(() => formatUhid('HOSP', -1)).toThrow(RangeError);
    expect(() => formatReceiptNumber('RCP', 26, 1)).toThrow(RangeError);
    expect(() => formatReceiptNumber('RCP', 2026, 1.5)).toThrow(RangeError);
  });
});

describe('evaluateCriticalVitals', () => {
  it('returns empty list for normal vitals', () => {
    expect(
      evaluateCriticalVitals({
        systolic: 120,
        diastolic: 80,
        pulse: 72,
        spo2: 98,
        tempF: 98.6,
        weightKg: 70,
        heightCm: 172,
        respiratoryRate: 16,
      }),
    ).toEqual([]);
  });

  it('flags critical high and low thresholds', () => {
    const highWarnings = evaluateCriticalVitals({
      systolic: 185,
      diastolic: 122,
      spo2: 90,
      tempF: 103.5,
      pulse: 135,
    });
    expect(highWarnings).toHaveLength(5);

    const lowWarnings = evaluateCriticalVitals({
      systolic: 78,
      pulse: 42,
    });
    expect(lowWarnings).toHaveLength(2);
  });

  it('flags exact boundary values', () => {
    const boundaryWarnings = evaluateCriticalVitals({
      systolic: 180,
      diastolic: 120,
      spo2: 92,
      tempF: 103,
      pulse: 45,
    });
    expect(boundaryWarnings).toHaveLength(5);
  });
});

describe('buildWhatsAppLink', () => {
  it('builds safely encoded wa.me URL for valid Indian phone', () => {
    const url = buildWhatsAppLink(
      '98765 43210',
      'Hello! Your token #12 is called & ready.',
    );
    expect(url).toBe(
      'https://wa.me/919876543210?text=Hello!%20Your%20token%20%2312%20is%20called%20%26%20ready.',
    );
  });

  it('returns null for invalid phone', () => {
    expect(buildWhatsAppLink('12345', 'Test')).toBeNull();
  });
});

describe('Zod schemas', () => {
  it('validates ApiErrorSchema', () => {
    const parsed = ApiErrorSchema.parse({
      code: ERROR_CODES.SLOT_TAKEN,
      message: 'Slot is already booked',
      requestId: 'req_123',
      fieldErrors: { scheduledAt: ['Already occupied'] },
    });
    expect(parsed.code).toBe('SLOT_TAKEN');
  });

  it('normalizes phone via IndianPhoneSchema', () => {
    expect(IndianPhoneSchema.parse('98765-43210')).toBe('+919876543210');
    expect(IndianPhoneSchema.safeParse('1234567890').success).toBe(false);
  });

  it('enforces dob OR approxAgeYears and defaults allergyState to UNVERIFIED', () => {
    const withDob = CreatePatientSchema.parse({
      fullName: 'Aarav Sharma',
      phone: '9876543210',
      dob: '1992-05-14',
      sex: 'MALE',
    });
    expect(withDob.phone).toBe('+919876543210');
    expect(withDob.allergyState).toBe('UNVERIFIED');
    expect(withDob.allergies).toEqual([]);

    // Same phone allowed for a family member (schema does not restrict uniqueness)
    const familyMember = CreatePatientSchema.parse({
      fullName: 'Meera Sharma',
      phone: '+919876543210',
      approxAgeYears: 8,
      sex: 'FEMALE',
      allergyState: 'ALLERGIC',
      allergies: ['Penicillin'],
      isUnknownEmergency: false,
    });
    expect(familyMember.phone).toBe(withDob.phone);
    expect(familyMember.approxAgeYears).toBe(8);

    const missingAge = CreatePatientSchema.safeParse({
      fullName: 'No Age',
      phone: '9876543210',
      sex: 'UNKNOWN',
    });
    expect(missingAge.success).toBe(false);

    const invalidDate = CreatePatientSchema.safeParse({
      fullName: 'Bad Dob',
      phone: '9876543210',
      dob: '2026-02-30',
      sex: 'OTHER',
    });
    expect(invalidDate.success).toBe(false);
  });

  it('validates CreateAppointmentSchema with UUIDs and ISO UTC timestamp', () => {
    const valid = CreateAppointmentSchema.parse({
      doctorId: '11111111-1111-4111-8111-111111111111',
      patientId: '22222222-2222-4222-8222-222222222222',
      scheduledAt: '2026-12-23T10:30:00.000Z',
      durationMinutes: 15,
      visitSource: 'PRIORITY',
      priorityReason: 'ELDERLY',
      notes: 'Needs wheelchair access',
    });
    expect(valid.durationMinutes).toBe(15);

    const nonUtc = CreateAppointmentSchema.safeParse({
      doctorId: '11111111-1111-4111-8111-111111111111',
      patientId: '22222222-2222-4222-8222-222222222222',
      scheduledAt: '2026-12-23T16:00:00+05:30',
      durationMinutes: 15,
      visitSource: 'BOOKED',
    });
    expect(nonUtc.success).toBe(false);
  });

  it('validates VitalsSchema and PrescriptionItemSchema', () => {
    expect(VitalsSchema.safeParse({ systolic: 120, spo2: 99 }).success).toBe(true);
    expect(VitalsSchema.safeParse({ spo2: 120 }).success).toBe(false);

    const rx = PrescriptionItemSchema.parse({
      medicineName: 'Paracetamol 500mg',
      dosage: '1 tablet',
      timingMorning: true,
      timingAfternoon: false,
      timingNight: true,
      foodTiming: 'AFTER_FOOD',
      durationDays: 5,
      instructions: 'Take with warm water',
    });
    expect(rx.foodTiming).toBe('AFTER_FOOD');
  });

  it('requires utrReference for UPI payments only', () => {
    expect(
      CreatePaymentLegSchema.safeParse({
        method: 'UPI',
        amountInr: 500,
      }).success,
    ).toBe(false);

    expect(
      CreatePaymentLegSchema.parse({
        method: 'UPI',
        amountInr: 500,
        utrReference: '435812345678',
      }).utrReference,
    ).toBe('435812345678');

    expect(
      CreatePaymentLegSchema.parse({
        method: 'CASH',
        amountInr: 500,
      }).method,
    ).toBe('CASH');

    expect(
      CreatePaymentLegSchema.safeParse({
        method: 'CARD',
        amountInr: 0,
      }).success,
    ).toBe(false);
  });

  it('enforces VoidReceiptSchema min reason length', () => {
    expect(VoidReceiptSchema.safeParse({ reason: 'dup' }).success).toBe(false);
    expect(
      VoidReceiptSchema.parse({ reason: 'Duplicate payment recorded' }).reason,
    ).toBe('Duplicate payment recorded');
  });

  it('requires nmcRegNumber for DOCTOR role only', () => {
    expect(
      CreateStaffSchema.safeParse({
        email: 'doc@vitalcare.in',
        fullName: 'Dr. Kavya Rao',
        role: 'DOCTOR',
        maxDiscountInr: 500,
      }).success,
    ).toBe(false);

    expect(
      CreateStaffSchema.parse({
        email: 'doc@vitalcare.in',
        fullName: 'Dr. Kavya Rao',
        role: 'DOCTOR',
        nmcRegNumber: 'NMC-12345',
        maxDiscountInr: 500,
      }).nmcRegNumber,
    ).toBe('NMC-12345');

    expect(
      CreateStaffSchema.parse({
        email: 'desk@vitalcare.in',
        fullName: 'Riya Verma',
        role: 'RECEPTION',
        maxDiscountInr: 100,
      }).role,
    ).toBe('RECEPTION');
  });
});
