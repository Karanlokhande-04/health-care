export const ROLES = ['ADMIN', 'RECEPTION', 'DOCTOR'] as const;
export type Role = (typeof ROLES)[number];

export const ALLERGY_STATES = ['UNVERIFIED', 'NKDA', 'ALLERGIC'] as const;
export type AllergyState = (typeof ALLERGY_STATES)[number];

export const QUEUE_STATUSES = [
  'WAITING',
  'CALLED',
  'IN_CONSULT',
  'HOLD',
  'DONE',
  'NO_SHOW',
  'CANCELLED',
] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

export const VISIT_SOURCES = [
  'WALK_IN',
  'BOOKED',
  'FOLLOW_UP',
  'PRIORITY',
] as const;
export type VisitSource = (typeof VISIT_SOURCES)[number];

export const PAYMENT_METHODS = ['CASH', 'UPI', 'CARD'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const INVOICE_STATUSES = [
  'UNPAID',
  'PARTIAL',
  'PAID',
  'REFUNDED',
  'WAIVED',
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const ENCOUNTER_STATUSES = ['DRAFT', 'SIGNED'] as const;
export type EncounterStatus = (typeof ENCOUNTER_STATUSES)[number];

export const PRIORITY_REASONS = [
  'ELDERLY',
  'PREGNANT',
  'EMERGENCY',
  'POST_OP',
] as const;
export type PriorityReason = (typeof PRIORITY_REASONS)[number];

export const SEX_OPTIONS = ['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'] as const;
export type Sex = (typeof SEX_OPTIONS)[number];

export const BLOOD_GROUPS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
  'UNKNOWN',
] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const FOOD_TIMINGS = ['BEFORE_FOOD', 'AFTER_FOOD', 'ANYTIME'] as const;
export type FoodTiming = (typeof FOOD_TIMINGS)[number];

export const CRITICAL_VITALS_THRESHOLDS = {
  systolicHigh: 180,
  systolicLow: 80,
  diastolicHigh: 120,
  spo2Low: 92,
  tempHighF: 103,
  pulseHigh: 130,
  pulseLow: 45,
} as const;

export const DEFAULT_TIMEZONE = 'Asia/Kolkata' as const;

export const ERROR_CODES = {
  SLOT_TAKEN: 'SLOT_TAKEN',
  ENCOUNTER_LOCKED: 'ENCOUNTER_LOCKED',
  RECEIPT_IMMUTABLE: 'RECEIPT_IMMUTABLE',
  DUPLICATE_IDEMPOTENCY_KEY: 'DUPLICATE_IDEMPOTENCY_KEY',
  DISCOUNT_LIMIT_EXCEEDED: 'DISCOUNT_LIMIT_EXCEEDED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  MFA_REQUIRED: 'MFA_REQUIRED',
  MFA_INVALID: 'MFA_INVALID',
  ACCOUNT_DEACTIVATED: 'ACCOUNT_DEACTIVATED',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  CSRF_INVALID: 'CSRF_INVALID',
  RATE_LIMITED: 'RATE_LIMITED',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  BAD_REQUEST: 'BAD_REQUEST',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
