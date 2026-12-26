import { z } from 'zod';
import {
  ALLERGY_STATES,
  BLOOD_GROUPS,
  ENCOUNTER_STATUSES,
  ERROR_CODES,
  FOOD_TIMINGS,
  INVOICE_STATUSES,
  PAYMENT_METHODS,
  PRIORITY_REASONS,
  QUEUE_STATUSES,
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
  if (!ISO_DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;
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
        code: 'custom',
        message: 'Must be a valid 10-digit Indian mobile number (+91)',
      });
      return z.NEVER;
    }
    return normalized;
  });

// --- Auth ---
export const LoginSchema = z
  .object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(200),
    totpCode: z.string().trim().regex(/^\d{6}$/).optional(),
  })
  .strict();

export const EnableMfaSchema = z
  .object({
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit authenticator code'),
  })
  .strict();

export const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(200),
    newPassword: z.string().min(8, 'New password must be at least 8 characters').max(200),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.newPassword === data.currentPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: 'New password must be different from current password',
      });
    }
  });

// --- Hospital Settings & Staff ---
export const UpdateHospitalSettingsSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    address: z.string().trim().max(400).nullable().optional(),
    phone: z.string().trim().max(32).nullable().optional(),
    erHotline: z.string().trim().min(3).max(32).optional(),
    timezone: z.string().trim().min(3).max(64).optional(),
    receiptPrefix: z.string().trim().min(2).max(10).regex(/^[A-Z0-9]+$/).optional(),
    uhidPrefix: z.string().trim().min(2).max(10).regex(/^[A-Z0-9]+$/).optional(),
  })
  .strict();

export const CreateDepartmentSchema = z
  .object({
    code: z.string().trim().min(2).max(16).regex(/^[A-Z0-9_]+$/),
    name: z.string().trim().min(2).max(100),
  })
  .strict();

export const FavoriteMedicineSchema = z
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

export const NoteTemplateSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
    chiefComplaint: z.string().trim().max(300).optional(),
    clinicalNotes: z.string().trim().max(2000).optional(),
    diagnosis: z.string().trim().max(300).optional(),
    advice: z.string().trim().max(1000).optional(),
  })
  .strict();

export const CreateStaffSchema = z
  .object({
    email: z.string().trim().email().max(254),
    phone: z.string().trim().max(32).optional(),
    fullName: z.string().trim().min(1).max(160),
    role: z.enum(ROLES),
    password: z.string().min(8).max(200).optional(),
    nmcRegNumber: z.string().trim().min(1).max(64).optional(),
    qualification: z.string().trim().max(120).optional(),
    maxDiscountInr: z.number().finite().min(0).default(0),
    departmentId: z.string().uuid().optional(),
    consultationFeeInr: z.number().finite().min(0).default(500),
    followUpFreeDays: z.number().int().min(0).max(90).default(7),
    slotDurationMinutes: z.number().int().min(5).max(120).default(15),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.role === 'DOCTOR' && !data.nmcRegNumber) {
      ctx.addIssue({
        code: 'custom',
        path: ['nmcRegNumber'],
        message: 'NMC registration number is required for doctors',
      });
    }
  });

export const UpdateDoctorPreferencesSchema = z
  .object({
    favoriteMedicines: z.array(FavoriteMedicineSchema).max(50),
    noteTemplates: z.array(NoteTemplateSchema).max(30),
  })
  .strict();

// --- Patients ---
export const CreatePatientSchema = z
  .object({
    fullName: z.string().trim().min(1).max(160),
    phone: IndianPhoneSchema.optional(),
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
    allergies: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
    isUnknownEmergency: z.boolean().optional(),
    consentRecorded: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.isUnknownEmergency && !data.phone) {
      ctx.addIssue({
        code: 'custom',
        path: ['phone'],
        message: 'Phone number is required unless this is an Unknown Emergency registration',
      });
    }
    if (data.dob === undefined && data.approxAgeYears === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['dob'],
        message: 'Either dob or approxAgeYears must be provided',
      });
    }
    if (data.allergyState === 'NKDA' && data.allergies.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['allergies'],
        message: 'Allergies list must be empty when allergy state is NKDA',
      });
    }
    if (data.allergyState === 'ALLERGIC' && data.allergies.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['allergies'],
        message: 'Add at least one allergy when state is ALLERGIC',
      });
    }
  });

export const UpdatePatientSchema = z
  .object({
    fullName: z.string().trim().min(1).max(160).optional(),
    phone: IndianPhoneSchema.optional(),
    email: z.string().trim().email().max(254).nullable().optional(),
    dob: z
      .string()
      .refine(isValidIsoCalendarDate, {
        message: 'Date of birth must be a valid YYYY-MM-DD date',
      })
      .nullable()
      .optional(),
    approxAgeYears: z.number().int().min(0).max(130).nullable().optional(),
    sex: z.enum(SEX_OPTIONS).optional(),
    bloodGroup: z.enum(BLOOD_GROUPS).nullable().optional(),
    allergyState: z.enum(ALLERGY_STATES).optional(),
    allergies: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
    reason: z.string().trim().min(3, 'Reason for demographic change is required').max(300),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.allergyState === 'NKDA' && data.allergies && data.allergies.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['allergies'],
        message: 'Allergies list must be empty when allergy state is NKDA',
      });
    }
    if (data.allergyState === 'ALLERGIC' && data.allergies && data.allergies.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['allergies'],
        message: 'Add at least one allergy when state is ALLERGIC',
      });
    }
  });

// --- Appointments & Queue ---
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

export const UpdateQueueStatusSchema = z
  .object({
    status: z.enum(QUEUE_STATUSES),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export const BumpPrioritySchema = z
  .object({
    priorityReason: z.enum(PRIORITY_REASONS),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

// --- Vitals & Encounters ---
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

export const RecordVitalsSchema = VitalsSchema.extend({
  appointmentId: z.string().uuid(),
});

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

export const SaveEncounterDraftSchema = z
  .object({
    chiefComplaint: z.string().trim().max(500).optional(),
    clinicalNotes: z.string().trim().max(5000).optional(),
    diagnosis: z.string().trim().max(500).optional(),
    advice: z.string().trim().max(2000).optional(),
    followUpDays: z.number().int().min(0).max(365).nullable().optional(),
    rxNotes: z.string().trim().max(1000).optional(),
    items: z.array(PrescriptionItemSchema).max(40).default([]),
  })
  .strict();

export const CreateAddendumSchema = z
  .object({
    reason: z.string().trim().min(5, 'Provide a reason for the addendum').max(500),
    content: z.string().trim().min(3, 'Addendum content is required').max(3000),
  })
  .strict();

// --- Billing ---
export const CreatePaymentLegSchema = z
  .object({
    method: z.enum(PAYMENT_METHODS),
    amountInr: z.number().finite().positive().max(1000000),
    utrReference: z.string().trim().min(1).max(100).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.method === 'UPI' && !data.utrReference) {
      ctx.addIssue({
        code: 'custom',
        path: ['utrReference'],
        message: 'UTR reference is required for UPI payments',
      });
    }
  });

export const InvoiceLineItemSchema = z
  .object({
    description: z.string().trim().min(1).max(160),
    amountInr: z.number().finite().min(0).max(1000000),
  })
  .strict();

export const CreateInvoiceSchema = z
  .object({
    patientId: z.string().uuid(),
    appointmentId: z.string().uuid().optional(),
    lineItems: z.array(InvoiceLineItemSchema).min(1).max(20),
    discountInr: z.number().finite().min(0).max(1000000).default(0),
    discountReason: z.string().trim().max(300).optional(),
    payments: z.array(CreatePaymentLegSchema).max(10).default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    const subtotal = data.lineItems.reduce((sum, i) => sum + i.amountInr, 0);
    if (data.discountInr > subtotal) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountInr'],
        message: 'Discount cannot exceed subtotal',
      });
    }
    if (data.discountInr > 0 && (!data.discountReason || data.discountReason.length < 3)) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountReason'],
        message: 'Discount reason is required when applying a discount',
      });
    }
    const paid = data.payments.reduce((sum, p) => sum + p.amountInr, 0);
    const total = subtotal - data.discountInr;
    if (paid > total + 0.01) {
      ctx.addIssue({
        code: 'custom',
        path: ['payments'],
        message: 'Total payments cannot exceed invoice total',
      });
    }
  });

export const VoidReceiptSchema = z
  .object({
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

export const CreateRefundSchema = z
  .object({
    amountInr: z.number().finite().positive().max(1000000),
    method: z.enum(PAYMENT_METHODS),
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

export const AuditLogQuerySchema = z
  .object({
    entityType: z.string().trim().max(64).optional(),
    action: z.string().trim().max(64).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

// --- Domain Response DTOs ---
export type ApiError = z.infer<typeof ApiErrorSchema>;
export type IndianPhone = z.infer<typeof IndianPhoneSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type CreatePatient = z.infer<typeof CreatePatientSchema>;
export type CreatePatientInput = z.input<typeof CreatePatientSchema>;
export type UpdatePatient = z.infer<typeof UpdatePatientSchema>;
export type CreateAppointment = z.infer<typeof CreateAppointmentSchema>;
export type UpdateQueueStatus = z.infer<typeof UpdateQueueStatusSchema>;
export type BumpPriority = z.infer<typeof BumpPrioritySchema>;
export type Vitals = z.infer<typeof VitalsSchema>;
export type RecordVitals = z.infer<typeof RecordVitalsSchema>;
export type PrescriptionItem = z.infer<typeof PrescriptionItemSchema>;
export type FavoriteMedicine = z.infer<typeof FavoriteMedicineSchema>;
export type NoteTemplate = z.infer<typeof NoteTemplateSchema>;
export type SaveEncounterDraft = z.infer<typeof SaveEncounterDraftSchema>;
export type CreateAddendum = z.infer<typeof CreateAddendumSchema>;
export type CreatePaymentLeg = z.infer<typeof CreatePaymentLegSchema>;
export type CreateInvoice = z.infer<typeof CreateInvoiceSchema>;
export type InvoiceLineItem = z.infer<typeof InvoiceLineItemSchema>;
export type VoidReceipt = z.infer<typeof VoidReceiptSchema>;
export type CreateRefund = z.infer<typeof CreateRefundSchema>;
export type CreateStaff = z.infer<typeof CreateStaffSchema>;
export type CreateStaffInput = z.input<typeof CreateStaffSchema>;
export type UpdateHospitalSettings = z.infer<typeof UpdateHospitalSettingsSchema>;
export type CreateDepartment = z.infer<typeof CreateDepartmentSchema>;
export type EncounterStatusDto = (typeof ENCOUNTER_STATUSES)[number];
export type InvoiceStatusDto = (typeof INVOICE_STATUSES)[number];

export interface HospitalSettingsDto {
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  erHotline: string;
  timezone: string;
  receiptPrefix: string;
  uhidPrefix: string;
  updatedAt: string;
}

export interface DepartmentDto {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface StaffDto {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: (typeof ROLES)[number];
  nmcRegNumber: string | null;
  qualification: string | null;
  maxDiscountInr: number;
  mfaEnabled: boolean;
  isActive: boolean;
  createdAt: string;
  doctorProfile?: {
    departmentId: string | null;
    departmentName: string | null;
    consultationFeeInr: number;
    followUpFreeDays: number;
    slotDurationMinutes: number;
    favoriteMedicines: FavoriteMedicine[];
    noteTemplates: NoteTemplate[];
  };
}

export interface PatientDto {
  id: string;
  uhid: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  dob: string | null;
  approxAgeYears: number | null;
  dobIsEstimated: boolean;
  sex: (typeof SEX_OPTIONS)[number];
  bloodGroup: (typeof BLOOD_GROUPS)[number] | null;
  allergyState: (typeof ALLERGY_STATES)[number];
  allergies: string[];
  isUnknownEmergency: boolean;
  consentRecordedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentDto {
  id: string;
  patientId: string;
  patientUhid: string;
  patientName: string;
  patientPhone: string | null;
  patientAgeLabel: string;
  patientSex: (typeof SEX_OPTIONS)[number];
  patientAllergyState: (typeof ALLERGY_STATES)[number];
  patientAllergies: string[];
  doctorId: string;
  doctorName: string;
  doctorNmcReg: string | null;
  scheduledAt: string;
  durationMinutes: number;
  visitSource: (typeof VISIT_SOURCES)[number];
  priorityReason: (typeof PRIORITY_REASONS)[number] | null;
  queueDate: string;
  tokenNumber: number | null;
  queueStatus: (typeof QUEUE_STATUSES)[number];
  notes: string | null;
  followUpEligible: boolean;
  hasCriticalVitals: boolean;
  criticalFlags: string[];
  encounterStatus: (typeof ENCOUNTER_STATUSES)[number] | null;
  encounterId: string | null;
  createdAt: string;
}

export interface VitalsDto extends Vitals {
  id: string;
  appointmentId: string;
  patientId: string;
  isCritical: boolean;
  criticalFlags: string[];
  recordedByName: string | null;
  recordedAt: string;
}

export interface EncounterAddendumDto {
  id: string;
  encounterId: string;
  authorId: string;
  authorName: string;
  reason: string;
  content: string;
  createdAt: string;
}

export interface EncounterDto {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  doctorQualification: string | null;
  doctorNmcReg: string | null;
  chiefComplaint: string | null;
  clinicalNotes: string | null;
  diagnosis: string | null;
  advice: string | null;
  followUpDays: number | null;
  status: (typeof ENCOUNTER_STATUSES)[number];
  signedAt: string | null;
  rxNotes: string | null;
  items: PrescriptionItem[];
  addenda: EncounterAddendumDto[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentLegDto {
  id: string;
  invoiceId: string;
  method: (typeof PAYMENT_METHODS)[number];
  amountInr: number;
  utrReference: string | null;
  recordedByName: string | null;
  createdAt: string;
}

export interface RefundDto {
  id: string;
  invoiceId: string;
  amountInr: number;
  method: (typeof PAYMENT_METHODS)[number];
  reason: string;
  approvedByName: string | null;
  createdAt: string;
}

export interface InvoiceDto {
  id: string;
  receiptNumber: string;
  patientId: string;
  patientUhid: string;
  patientName: string;
  patientPhone: string | null;
  appointmentId: string | null;
  lineItems: InvoiceLineItem[];
  subtotalInr: number;
  discountInr: number;
  discountReason: string | null;
  totalInr: number;
  paidInr: number;
  refundedInr: number;
  balanceInr: number;
  status: (typeof INVOICE_STATUSES)[number];
  voidReason: string | null;
  voidedAt: string | null;
  reprintCount: number;
  payments: PaymentLegDto[];
  refunds: RefundDto[];
  createdByName: string | null;
  createdAt: string;
}

export interface CashDrawerReportDto {
  date: string;
  receiptCount: number;
  voidedCount: number;
  totalBilledInr: number;
  totalDiscountsInr: number;
  collectedCashInr: number;
  collectedUpiInr: number;
  collectedCardInr: number;
  totalCollectedInr: number;
  totalRefundsInr: number;
  pendingDuesInr: number;
  netHandoverInr: number;
  cashiers: Array<{
    userName: string;
    cashInr: number;
    upiInr: number;
    cardInr: number;
    totalInr: number;
  }>;
}

export interface AuditLogDto {
  id: number;
  actorUserId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  requestId: string | null;
  createdAt: string;
}

/**
 * Strictly non-PHI waiting-room TV token board payload.
 * Never add patientId, fullName, uhid, phone, dob, age, sex, allergies, vitals, or notes.
 */
export interface TokenBoardEntryDto {
  tokenNumber: number;
  doctorName: string;
  queueStatus: Extract<(typeof QUEUE_STATUSES)[number], 'WAITING' | 'CALLED' | 'IN_CONSULT' | 'HOLD'>;
  isPriority: boolean;
  maskedLabel: string;
}

export interface TokenBoardDto {
  hospitalName: string;
  erHotline: string;
  queueDate: string;
  generatedAt: string;
  nowServing: TokenBoardEntryDto[];
  upNext: TokenBoardEntryDto[];
  upNextTotal: number;
  onHold: TokenBoardEntryDto[];
}
