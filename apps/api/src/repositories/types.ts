import type {
  AppointmentDto,
  AuditLogDto,
  BumpPriority,
  CashDrawerReportDto,
  CreateAddendum,
  CreateAppointment,
  CreateDepartment,
  CreateInvoice,
  CreatePatient,
  CreatePaymentLeg,
  CreateRefund,
  CreateStaff,
  DepartmentDto,
  EncounterDto,
  FavoriteMedicine,
  HospitalSettingsDto,
  InvoiceDto,
  NoteTemplate,
  PatientDto,
  QueueStatus,
  RecordVitals,
  Role,
  SaveEncounterDraft,
  StaffDto,
  TokenBoardDto,
  UpdateHospitalSettings,
  UpdatePatient,
  VitalsDto,
} from '@vitalcare/shared';

export interface AuthUserRecord {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: Role;
  passwordHash: string;
  nmcRegNumber: string | null;
  qualification: string | null;
  maxDiscountInr: number;
  mfaSecretEncrypted: string | null;
  mfaEnabled: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface SessionRecord {
  id: string;
  tokenHash: string;
  csrfTokenHash: string;
  userId: string;
  expiresAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

export interface AuditEntryInput {
  actorUserId: string | null;
  action?: string;
  entityType?: string;
  entityId?: string | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export interface AppRepositoryError extends Error {
  statusCode: number;
  code: string;
}

export function createDomainError(statusCode: number, code: string, message: string): AppRepositoryError {
  const err = new Error(message) as AppRepositoryError;
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

export interface OpdRepository {
  // Hospital & Departments & Staff
  getHospitalSettings(): Promise<HospitalSettingsDto>;
  updateHospitalSettings(input: UpdateHospitalSettings, actor: AuditEntryInput): Promise<HospitalSettingsDto>;
  listDepartments(): Promise<DepartmentDto[]>;
  createDepartment(input: CreateDepartment, actor: AuditEntryInput): Promise<DepartmentDto>;
  listStaff(): Promise<StaffDto[]>;
  getStaffById(id: string): Promise<StaffDto | null>;
  createStaff(input: CreateStaff & { passwordHash: string }, actor: AuditEntryInput): Promise<StaffDto>;
  deactivateStaff(id: string, actor: AuditEntryInput): Promise<StaffDto>;
  updateDoctorPreferences(
    doctorId: string,
    prefs: { favoriteMedicines: FavoriteMedicine[]; noteTemplates: NoteTemplate[] },
    actor: AuditEntryInput
  ): Promise<StaffDto>;

  // Auth & Sessions
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  findUserById(id: string): Promise<AuthUserRecord | null>;
  saveUserMfaSecret(userId: string, encryptedSecret: string, enabled: boolean): Promise<void>;
  updateUserPassword(userId: string, passwordHash: string, actor: AuditEntryInput, action: string, keepSessionId?: string): Promise<void>;
  createSession(input: {
    tokenHash: string;
    csrfTokenHash: string;
    userId: string;
    ipAddress?: string | null;
    userAgent?: string | null;
    expiresAt: Date;
  }): Promise<SessionRecord>;
  findActiveSessionByTokenHash(tokenHash: string): Promise<{ session: SessionRecord; user: AuthUserRecord } | null>;
  touchSession(sessionId: string): Promise<void>;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllUserSessions(userId: string): Promise<void>;

  // Patients
  searchPatients(query: string, limit?: number): Promise<PatientDto[]>;
  findPotentialDuplicates(input: { phone?: string; fullName: string }): Promise<PatientDto[]>;
  getPatientById(id: string): Promise<PatientDto | null>;
  createPatient(input: CreatePatient, actor: AuditEntryInput): Promise<PatientDto>;
  updatePatient(id: string, input: UpdatePatient, actor: AuditEntryInput): Promise<PatientDto>;

  // Appointments & Queue
  listAppointments(filter: { queueDate?: string; doctorId?: string; status?: QueueStatus; patientId?: string }): Promise<AppointmentDto[]>;
  getTokenBoard(queueDate: string): Promise<TokenBoardDto>;
  getAppointmentById(id: string): Promise<AppointmentDto | null>;
  createAppointment(
    input: CreateAppointment & { idempotencyKey?: string },
    actor: AuditEntryInput
  ): Promise<{ appointment: AppointmentDto; replayed: boolean }>;
  updateQueueStatus(id: string, status: QueueStatus, reason: string | undefined, actor: AuditEntryInput): Promise<AppointmentDto>;
  bumpPriority(id: string, input: BumpPriority, actor: AuditEntryInput): Promise<AppointmentDto>;

  // Vitals
  listVitalsByPatient(patientId: string): Promise<VitalsDto[]>;
  listVitalsByAppointment(appointmentId: string): Promise<VitalsDto[]>;
  recordVitals(input: RecordVitals, actor: AuditEntryInput): Promise<VitalsDto>;

  // Encounters & Prescriptions
  getEncounterByAppointment(appointmentId: string): Promise<EncounterDto | null>;
  getEncounterById(encounterId: string): Promise<EncounterDto | null>;
  listEncountersByPatient(patientId: string): Promise<EncounterDto[]>;
  saveEncounterDraft(appointmentId: string, input: SaveEncounterDraft, actor: AuditEntryInput): Promise<EncounterDto>;
  signEncounter(encounterId: string, actor: AuditEntryInput): Promise<EncounterDto>;
  addEncounterAddendum(encounterId: string, input: CreateAddendum, actor: AuditEntryInput): Promise<EncounterDto>;

  // Billing
  listInvoices(filter: { patientId?: string; date?: string; status?: string }): Promise<InvoiceDto[]>;
  getInvoiceById(id: string): Promise<InvoiceDto | null>;
  createInvoice(
    input: CreateInvoice & { idempotencyKey?: string; actorMaxDiscountInr: number; actorRole: Role },
    actor: AuditEntryInput
  ): Promise<{ invoice: InvoiceDto; replayed: boolean }>;
  addPaymentLeg(invoiceId: string, input: CreatePaymentLeg, actor: AuditEntryInput): Promise<InvoiceDto>;
  voidInvoice(invoiceId: string, reason: string, actor: AuditEntryInput): Promise<InvoiceDto>;
  refundInvoice(invoiceId: string, input: CreateRefund, actor: AuditEntryInput): Promise<InvoiceDto>;
  recordReceiptReprint(invoiceId: string, actor: AuditEntryInput): Promise<InvoiceDto>;
  getCashDrawerReport(date: string): Promise<CashDrawerReportDto>;

  // Audit
  writeAuditLog(entry: AuditEntryInput): Promise<void>;
  listAuditLogs(filter: { entityType?: string; action?: string; limit: number }): Promise<AuditLogDto[]>;
}
