import { z } from 'zod';
import {
  ALLERGY_STATES,
  BLOOD_GROUPS,
  ERROR_CODES,
  FOOD_TIMINGS,
  PAYMENT_METHODS,
  PRIORITY_REASONS,
  ROLES,
  SEX_OPTIONS,
  VISIT_SOURCES,
  type ErrorCode,
} from './constants.js';
import { normalizeIndianPhone } from './helpers.js';

const ERROR_CODE_VALUES = Object.values(ERROR_CODES) as [
  ErrorCode,
  ...ErrorCode[],
];

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoCalendarDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return parsed.toISOString().slice(0, 10) === value;
}

export const ApiErrorSchema = z
  .object({
    code: z.enum(ERROR_CODE_VALUES),
    message: z.string().min(1),
    requestId: z.string().min(1),
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  })
  .strict();

export const IndianPhoneSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const normalized = normalizeIndianPhone(value);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Must be a valid 10-digit Indian mobile number (+91)',
      });
      return z.NEVER;
    }
    return normalized;
  });

export const CreatePatientSchema = z
  .object({
    fullName: z.string().trim().min(1).max(160),
    phone: IndianPhoneSchema,
    email: z.string().trim().email().max(254).optional(),
    dob: z
      .string()
      .refine(isValidIsoCalendarDate, {
        message: 'Date of birth must be a valid YYYY-MM-DD date',
      })
      .optional(),
    approxAgeYears: z.number().int().min(0).max(130).optional(),
    sex: z.enum(SEX_OPTIONS),
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    allergyState: z.enum(ALLERGY_STATES).default('UNVERIFIED'),
    allergies: z.array(z.string().trim().min(1).max(120)).default([]),
    isUnknownEmergency: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.dob === undefined && data.approxAgeYears === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dob'],
        message: 'Either dob or approxAgeYears must be provided',
      });
    }
  });

export const CreateAppointmentSchema = z
  .object({
    doctorId: z.string().uuid(),
    patientId: z.string().uuid(),
    scheduledAt: z.string().datetime(),
    durationMinutes: z.number().int().min(5).max(240),
    visitSource: z.enum(VISIT_SOURCES),
    priorityReason: z.enum(PRIORITY_REASONS).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict();

export const VitalsSchema = z
  .object({
    systolic: z.number().int().min(30).max(350).optional(),
    diastolic: z.number().int().min(20).max(250).optional(),
    pulse: z.number().int().min(20).max(300).optional(),
    spo2: z.number().min(0).max(100).optional(),
    tempF: z.number().min(80).max(115).optional(),
    weightKg: z.number().positive().max(500).optional(),
    heightCm: z.number().positive().max(300).optional(),
    respiratoryRate: z.number().int().min(4).max(80).optional(),
  })
  .strict();

export const PrescriptionItemSchema = z
  .object({
    medicineName: z.string().trim().min(1).max(200),
    dosage: z.string().trim().min(1).max(100),
    timingMorning: z.boolean(),
    timingAfternoon: z.boolean(),
    timingNight: z.boolean(),
    foodTiming: z.enum(FOOD_TIMINGS),
    durationDays: z.number().int().min(1).max(365),
    instructions: z.string().trim().max(500).optional(),
  })
  .strict();

export const CreatePaymentLegSchema = z
  .object({
    method: z.enum(PAYMENT_METHODS),
    amountInr: z.number().finite().positive(),
    utrReference: z.string().trim().min(1).max(100).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.method === 'UPI' && !data.utrReference) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['utrReference'],
        message: 'UTR reference is required for UPI payments',
      });
    }
  });

export const VoidReceiptSchema = z
  .object({
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

export const CreateStaffSchema = z
  .object({
    email: z.string().trim().email().max(254),
    fullName: z.string().trim().min(1).max(160),
    role: z.enum(ROLES),
    nmcRegNumber: z.string().trim().min(1).max(64).optional(),
    maxDiscountInr: z.number().finite().min(0),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.role === 'DOCTOR' && !data.nmcRegNumber) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nmcRegNumber'],
        message: 'NMC registration number is required for doctors',
      });
    }
  });

export type ApiError = z.infer<typeof ApiErrorSchema>;
export type IndianPhone = z.infer<typeof IndianPhoneSchema>;
export type CreatePatient = z.infer<typeof CreatePatientSchema>;
export type CreatePatientInput = z.input<typeof CreatePatientSchema>;
export type CreateAppointment = z.infer<typeof CreateAppointmentSchema>;
export type Vitals = z.infer<typeof VitalsSchema>;
export type PrescriptionItem = z.infer<typeof PrescriptionItemSchema>;
export type CreatePaymentLeg = z.infer<typeof CreatePaymentLegSchema>;
export type VoidReceipt = z.infer<typeof VoidReceiptSchema>;
export type CreateStaff = z.infer<typeof CreateStaffSchema>;
export type CreateStaffInput = z.input<typeof CreateStaffSchema>;
