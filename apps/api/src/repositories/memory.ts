import crypto from 'node:crypto';
import {
  evaluateCriticalVitals,
  formatReceiptNumber,
  formatUhid,
  maskTokenBoardLabel,
  type AppointmentDto,
  type AuditLogDto,
  type BumpPriority,
  type CashDrawerReportDto,
  type CreateAddendum,
  type CreateAppointment,
  type CreateDepartment,
  type CreateInvoice,
  type CreatePatient,
  type CreatePaymentLeg,
  type CreateRefund,
  type CreateStaff,
  type DepartmentDto,
  type EncounterAddendumDto,
  type EncounterDto,
  type FavoriteMedicine,
  type HospitalSettingsDto,
  type InvoiceDto,
  type InvoiceStatusDto,
  type NoteTemplate,
  type PatientDto,
  type PaymentLegDto,
  type QueueStatus,
  type RecordVitals,
  type RefundDto,
  type Role,
  type SaveEncounterDraft,
  type StaffDto,
  type TokenBoardDto,
  type UpdateHospitalSettings,
  type UpdatePatient,
  type VitalsDto,
} from '@vitalcare/shared';
import { ERROR_CODES } from '@vitalcare/shared';
import {
  createDomainError,
  type AuditEntryInput,
  type AuthUserRecord,
  type OpdRepository,
  type SessionRecord,
} from './types.js';

function getIstDateString(isoUtc: string): string {
  const d = new Date(isoUtc);
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function calcAgeLabel(dob: string | null, approxAgeYears: number | null, estimated: boolean): string {
  if (approxAgeYears !== null && approxAgeYears !== undefined) {
    return estimated ? `~${approxAgeYears}y` : `${approxAgeYears}y`;
  }
  if (!dob) return '—';
  const birth = new Date(`${dob}T00:00:00.000Z`);
  const age = Math.max(0, Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 60 * 60 * 1000)));
  return `${age}y`;
}

export class MemoryOpdRepository implements OpdRepository {
  private settings: HospitalSettingsDto = {
    code: 'HOSP',
    name: 'VitalCare Hospital',
    address: 'MG Road, Pune, Maharashtra',
    phone: '+912025550100',
    erHotline: '108',
    timezone: 'Asia/Kolkata',
    receiptPrefix: 'RCP',
    uhidPrefix: 'VC',
    updatedAt: new Date().toISOString(),
  };

  private departments = new Map<string, DepartmentDto>();
  private users = new Map<string, AuthUserRecord>();
  private doctorProfiles = new Map<
    string,
    {
      departmentId: string | null;
      consultationFeeInr: number;
      followUpFreeDays: number;
      slotDurationMinutes: number;
      favoriteMedicines: FavoriteMedicine[];
      noteTemplates: NoteTemplate[];
    }
  >();
  private sessions = new Map<string, SessionRecord>();
  private patients = new Map<string, PatientDto>();
  private appointments = new Map<string, AppointmentDto & { idempotencyKey?: string }>();
  private vitals: VitalsDto[] = [];
  private encounters = new Map<string, EncounterDto>();
  private invoices = new Map<string, InvoiceDto & { idempotencyKey?: string }>();
  private auditLogs: AuditLogDto[] = [];
  private uhidSeq = 0;
  private unknownSeq = 0;
  private receiptSeq = new Map<number, number>();
  private auditSeq = 0;

  async getHospitalSettings(): Promise<HospitalSettingsDto> {
    return { ...this.settings };
  }

  async updateHospitalSettings(input: UpdateHospitalSettings, actor: AuditEntryInput): Promise<HospitalSettingsDto> {
    const old = { ...this.settings };
    this.settings = {
      ...this.settings,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.erHotline !== undefined ? { erHotline: input.erHotline } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.receiptPrefix !== undefined ? { receiptPrefix: input.receiptPrefix } : {}),
      ...(input.uhidPrefix !== undefined ? { uhidPrefix: input.uhidPrefix } : {}),
      updatedAt: new Date().toISOString(),
    };
    await this.writeAuditLog({
      ...actor,
      action: 'SETTINGS_UPDATE',
      entityType: 'hospital_settings',
      entityId: 'singleton',
      oldValues: old as unknown as Record<string, unknown>,
      newValues: this.settings as unknown as Record<string, unknown>,
    });
    return { ...this.settings };
  }

  async listDepartments(): Promise<DepartmentDto[]> {
    return [...this.departments.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  async createDepartment(input: CreateDepartment, actor: AuditEntryInput): Promise<DepartmentDto> {
    for (const d of this.departments.values()) {
      if (d.code === input.code) {
        throw createDomainError(409, ERROR_CODES.CONFLICT, `Department code ${input.code} already exists`);
      }
    }
    const dept: DepartmentDto = { id: crypto.randomUUID(), code: input.code, name: input.name, isActive: true };
    this.departments.set(dept.id, dept);
    await this.writeAuditLog({
      ...actor,
      action: 'DEPARTMENT_CREATE',
      entityType: 'department',
      entityId: dept.id,
      newValues: { code: dept.code, name: dept.name },
    });
    return dept;
  }

  private toStaffDto(u: AuthUserRecord): StaffDto {
    const dp = this.doctorProfiles.get(u.id);
    const dept = dp?.departmentId ? this.departments.get(dp.departmentId) : undefined;
    return {
      id: u.id,
      email: u.email,
      phone: u.phone,
      fullName: u.fullName,
      role: u.role,
      nmcRegNumber: u.nmcRegNumber,
      qualification: u.qualification,
      maxDiscountInr: u.maxDiscountInr,
      mfaEnabled: u.mfaEnabled,
      isActive: u.isActive,
      createdAt: u.createdAt,
      ...(dp
        ? {
            doctorProfile: {
              departmentId: dp.departmentId,
              departmentName: dept?.name ?? null,
              consultationFeeInr: dp.consultationFeeInr,
              followUpFreeDays: dp.followUpFreeDays,
              slotDurationMinutes: dp.slotDurationMinutes,
              favoriteMedicines: dp.favoriteMedicines,
              noteTemplates: dp.noteTemplates,
            },
          }
        : {}),
    };
  }

  async listStaff(): Promise<StaffDto[]> {
    return [...this.users.values()].map((u) => this.toStaffDto(u));
  }

  async getStaffById(id: string): Promise<StaffDto | null> {
    const u = this.users.get(id);
    return u ? this.toStaffDto(u) : null;
  }

  async createStaff(input: CreateStaff & { passwordHash: string }, actor: AuditEntryInput): Promise<StaffDto> {
    const lowerEmail = input.email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === lowerEmail) {
        throw createDomainError(409, ERROR_CODES.CONFLICT, 'Email is already registered');
      }
    }
    const id = crypto.randomUUID();
    const record: AuthUserRecord = {
      id,
      email: lowerEmail,
      phone: input.phone ?? null,
      fullName: input.fullName,
      role: input.role,
      passwordHash: input.passwordHash,
      nmcRegNumber: input.nmcRegNumber ?? null,
      qualification: input.qualification ?? null,
      maxDiscountInr: input.maxDiscountInr ?? 0,
      mfaSecretEncrypted: null,
      mfaEnabled: false,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    this.users.set(id, record);
    if (input.role === 'DOCTOR') {
      this.doctorProfiles.set(id, {
        departmentId: input.departmentId ?? null,
        consultationFeeInr: input.consultationFeeInr ?? 500,
        followUpFreeDays: input.followUpFreeDays ?? 7,
        slotDurationMinutes: input.slotDurationMinutes ?? 15,
        favoriteMedicines: [],
        noteTemplates: [],
      });
    }
    await this.writeAuditLog({
      ...actor,
      action: 'STAFF_CREATE',
      entityType: 'user',
      entityId: id,
      newValues: { email: lowerEmail, fullName: record.fullName, role: record.role },
    });
    return this.toStaffDto(record);
  }

  async deactivateStaff(id: string, actor: AuditEntryInput): Promise<StaffDto> {
    const u = this.users.get(id);
    if (!u) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Staff member not found');
    u.isActive = false;
    await this.revokeAllUserSessions(id);
    await this.writeAuditLog({
      ...actor,
      action: 'STAFF_DEACTIVATE',
      entityType: 'user',
      entityId: id,
      oldValues: { isActive: true },
      newValues: { isActive: false },
    });
    return this.toStaffDto(u);
  }

  async updateDoctorPreferences(
    doctorId: string,
    prefs: { favoriteMedicines: FavoriteMedicine[]; noteTemplates: NoteTemplate[] },
    actor: AuditEntryInput
  ): Promise<StaffDto> {
    const u = this.users.get(doctorId);
    if (!u || u.role !== 'DOCTOR') throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Doctor not found');
    const dp = this.doctorProfiles.get(doctorId) ?? {
      departmentId: null,
      consultationFeeInr: 500,
      followUpFreeDays: 7,
      slotDurationMinutes: 15,
      favoriteMedicines: [],
      noteTemplates: [],
    };
    dp.favoriteMedicines = prefs.favoriteMedicines;
    dp.noteTemplates = prefs.noteTemplates;
    this.doctorProfiles.set(doctorId, dp);
    await this.writeAuditLog({
      ...actor,
      action: 'DOCTOR_PREFS_UPDATE',
      entityType: 'doctor_profile',
      entityId: doctorId,
      newValues: {
        favoriteMedicinesCount: prefs.favoriteMedicines.length,
        noteTemplatesCount: prefs.noteTemplates.length,
      },
    });
    return this.toStaffDto(u);
  }

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const lower = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === lower) return { ...u };
    }
    return null;
  }

  async findUserById(id: string): Promise<AuthUserRecord | null> {
    const u = this.users.get(id);
    return u ? { ...u } : null;
  }

  async saveUserMfaSecret(userId: string, encryptedSecret: string, enabled: boolean): Promise<void> {
    const u = this.users.get(userId);
    if (!u) return;
    u.mfaSecretEncrypted = encryptedSecret;
    u.mfaEnabled = enabled;
  }

  async updateUserPassword(
    userId: string,
    passwordHash: string,
    actor: AuditEntryInput,
    action: string,
    keepSessionId?: string
  ): Promise<void> {
    const u = this.users.get(userId);
    if (!u) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Staff member not found');
    u.passwordHash = passwordHash;
    const now = new Date().toISOString();
    for (const s of this.sessions.values()) {
      if (s.userId === userId && !s.revokedAt && s.id !== keepSessionId) {
        s.revokedAt = now;
      }
    }
    await this.writeAuditLog({
      ...actor,
      action,
      entityType: 'user',
      entityId: userId,
    });
  }

  async createSession(input: {
    tokenHash: string;
    csrfTokenHash: string;
    userId: string;
    ipAddress?: string | null;
    userAgent?: string | null;
    expiresAt: Date;
  }): Promise<SessionRecord> {
    const s: SessionRecord = {
      id: crypto.randomUUID(),
      tokenHash: input.tokenHash,
      csrfTokenHash: input.csrfTokenHash,
      userId: input.userId,
      expiresAt: input.expiresAt.toISOString(),
      lastSeenAt: new Date().toISOString(),
      revokedAt: null,
    };
    this.sessions.set(s.id, s);
    return s;
  }

  async findActiveSessionByTokenHash(tokenHash: string): Promise<{ session: SessionRecord; user: AuthUserRecord } | null> {
    for (const s of this.sessions.values()) {
      if (s.tokenHash === tokenHash && !s.revokedAt) {
        const user = this.users.get(s.userId);
        if (!user) return null;
        return { session: { ...s }, user: { ...user } };
      }
    }
    return null;
  }

  async touchSession(sessionId: string): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s) s.lastSeenAt = new Date().toISOString();
  }

  async revokeSession(sessionId: string): Promise<void> {
    const s = this.sessions.get(sessionId);
    if (s) s.revokedAt = new Date().toISOString();
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    const now = new Date().toISOString();
    for (const s of this.sessions.values()) {
      if (s.userId === userId && !s.revokedAt) s.revokedAt = now;
    }
  }

  async searchPatients(query: string, limit = 30): Promise<PatientDto[]> {
    const q = query.trim().toLowerCase();
    const list = [...this.patients.values()].filter((p) => {
      if (!q) return true;
      return (
        p.uhid.toLowerCase().includes(q) ||
        p.fullName.toLowerCase().includes(q) ||
        (p.phone && p.phone.toLowerCase().includes(q))
      );
    });
    return list.slice(0, limit);
  }

  async findPotentialDuplicates(input: { phone?: string; fullName: string }): Promise<PatientDto[]> {
    const nameLower = input.fullName.trim().toLowerCase();
    return [...this.patients.values()].filter(
      (p) =>
        (input.phone && p.phone === input.phone) ||
        p.fullName.toLowerCase() === nameLower
    );
  }

  async getPatientById(id: string): Promise<PatientDto | null> {
    return this.patients.get(id) ?? null;
  }

  async createPatient(input: CreatePatient, actor: AuditEntryInput): Promise<PatientDto> {
    const now = new Date().toISOString();
    let uhid: string;
    if (input.isUnknownEmergency) {
      this.unknownSeq += 1;
      const year = new Date().getUTCFullYear();
      uhid = `UNK-${year}-${String(this.unknownSeq).padStart(3, '0')}`;
    } else {
      this.uhidSeq += 1;
      uhid = formatUhid(this.settings.uhidPrefix, this.uhidSeq);
    }
    const patient: PatientDto = {
      id: crypto.randomUUID(),
      uhid,
      fullName: input.fullName,
      phone: input.phone ?? null,
      email: input.email ?? null,
      dob: input.dob ?? null,
      approxAgeYears: input.approxAgeYears ?? null,
      dobIsEstimated: input.dob === undefined && input.approxAgeYears !== undefined,
      sex: input.sex,
      bloodGroup: input.bloodGroup ?? null,
      allergyState: input.allergyState,
      allergies: input.allergies,
      isUnknownEmergency: Boolean(input.isUnknownEmergency),
      consentRecordedAt: input.consentRecorded ? now : null,
      createdAt: now,
      updatedAt: now,
    };
    this.patients.set(patient.id, patient);
    await this.writeAuditLog({
      ...actor,
      action: 'PATIENT_CREATE',
      entityType: 'patient',
      entityId: patient.id,
      newValues: { uhid: patient.uhid, fullName: patient.fullName, allergyState: patient.allergyState },
    });
    return patient;
  }

  async updatePatient(id: string, input: UpdatePatient, actor: AuditEntryInput): Promise<PatientDto> {
    const p = this.patients.get(id);
    if (!p) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Patient not found');
    const old = { ...p };
    const updated: PatientDto = {
      ...p,
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.dob !== undefined ? { dob: input.dob, dobIsEstimated: input.dob === null } : {}),
      ...(input.approxAgeYears !== undefined ? { approxAgeYears: input.approxAgeYears } : {}),
      ...(input.sex !== undefined ? { sex: input.sex } : {}),
      ...(input.bloodGroup !== undefined ? { bloodGroup: input.bloodGroup } : {}),
      ...(input.allergyState !== undefined ? { allergyState: input.allergyState } : {}),
      ...(input.allergies !== undefined ? { allergies: input.allergies } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.patients.set(id, updated);
    await this.writeAuditLog({
      ...actor,
      action: 'PATIENT_UPDATE',
      entityType: 'patient',
      entityId: id,
      oldValues: {
        fullName: old.fullName,
        allergyState: old.allergyState,
        allergies: old.allergies,
        reason: input.reason,
      },
      newValues: {
        fullName: updated.fullName,
        allergyState: updated.allergyState,
        allergies: updated.allergies,
        reason: input.reason,
      },
    });
    return updated;
  }

  async listAppointments(filter: {
    queueDate?: string;
    doctorId?: string;
    status?: QueueStatus;
    patientId?: string;
  }): Promise<AppointmentDto[]> {
    const list = [...this.appointments.values()].filter((a) => {
      if (filter.queueDate && a.queueDate !== filter.queueDate) return false;
      if (filter.doctorId && a.doctorId !== filter.doctorId) return false;
      if (filter.status && a.queueStatus !== filter.status) return false;
      if (filter.patientId && a.patientId !== filter.patientId) return false;
      return true;
    });
    // Priority & critical vitals floated to top, then token number
    return list.sort((a, b) => {
      if (a.hasCriticalVitals !== b.hasCriticalVitals) return a.hasCriticalVitals ? -1 : 1;
      if ((a.priorityReason !== null) !== (b.priorityReason !== null)) return a.priorityReason ? -1 : 1;
      return (a.tokenNumber ?? 9999) - (b.tokenNumber ?? 9999);
    });
  }

  async getTokenBoard(queueDate: string): Promise<TokenBoardDto> {
    const active = [...this.appointments.values()]
      .filter(
        (a) =>
          a.queueDate === queueDate &&
          a.tokenNumber !== null &&
          (a.queueStatus === 'WAITING' ||
            a.queueStatus === 'CALLED' ||
            a.queueStatus === 'IN_CONSULT' ||
            a.queueStatus === 'HOLD')
      )
      .sort((a, b) => {
        if ((a.priorityReason !== null) !== (b.priorityReason !== null)) return a.priorityReason ? -1 : 1;
        return (a.tokenNumber ?? 9999) - (b.tokenNumber ?? 9999);
      });
    const toEntry = (a: AppointmentDto): TokenBoardDto['nowServing'][number] => ({
      tokenNumber: a.tokenNumber!,
      doctorName: a.doctorName,
      queueStatus: a.queueStatus as TokenBoardDto['nowServing'][number]['queueStatus'],
      isPriority: a.priorityReason !== null,
      maskedLabel: maskTokenBoardLabel(a.patientName, a.patientUhid),
    });
    const waiting = active.filter((a) => a.queueStatus === 'WAITING');
    return {
      hospitalName: this.settings.name,
      erHotline: this.settings.erHotline,
      queueDate,
      generatedAt: new Date().toISOString(),
      nowServing: active
        .filter((a) => a.queueStatus === 'CALLED' || a.queueStatus === 'IN_CONSULT')
        .map(toEntry),
      upNext: waiting.slice(0, 10).map(toEntry),
      upNextTotal: waiting.length,
      onHold: active.filter((a) => a.queueStatus === 'HOLD').map(toEntry),
    };
  }

  async getAppointmentById(id: string): Promise<AppointmentDto | null> {
    return this.appointments.get(id) ?? null;
  }

  async createAppointment(
    input: CreateAppointment & { idempotencyKey?: string },
    actor: AuditEntryInput
  ): Promise<{ appointment: AppointmentDto; replayed: boolean }> {
    if (input.idempotencyKey) {
      for (const a of this.appointments.values()) {
        if (a.idempotencyKey === input.idempotencyKey) {
          return { appointment: a, replayed: true };
        }
      }
    }
    const patient = this.patients.get(input.patientId);
    if (!patient) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Patient not found');
    const doctor = this.users.get(input.doctorId);
    if (!doctor || doctor.role !== 'DOCTOR') {
      throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Doctor not found');
    }

    const startMs = new Date(input.scheduledAt).getTime();
    const endMs = startMs + input.durationMinutes * 60_000;

    // Enforce exact same overlap exclusion rule as Postgres GiST constraint
    for (const existing of this.appointments.values()) {
      if (
        existing.doctorId === input.doctorId &&
        existing.queueStatus !== 'CANCELLED' &&
        existing.queueStatus !== 'NO_SHOW'
      ) {
        const exStart = new Date(existing.scheduledAt).getTime();
        const exEnd = exStart + existing.durationMinutes * 60_000;
        if (startMs < exEnd && exStart < endMs) {
          throw createDomainError(
            409,
            ERROR_CODES.SLOT_TAKEN,
            'This time slot is already booked for the selected doctor. Please pick another slot.'
          );
        }
      }
    }

    const queueDate = getIstDateString(input.scheduledAt);
    const sameDay = [...this.appointments.values()].filter(
      (a) => a.doctorId === input.doctorId && a.queueDate === queueDate
    );
    const maxToken = sameDay.reduce((max, a) => Math.max(max, a.tokenNumber ?? 0), 0);

    const dp = this.doctorProfiles.get(doctor.id);
    const freeDays = dp?.followUpFreeDays ?? 7;
    const followUpEligible = [...this.appointments.values()].some((a) => {
      if (a.patientId !== patient.id || a.doctorId !== doctor.id || a.queueStatus !== 'DONE') return false;
      const diffDays = (startMs - new Date(a.scheduledAt).getTime()) / (24 * 60 * 60 * 1000);
      return diffDays >= 0 && diffDays <= freeDays;
    });

    const apt: AppointmentDto & { idempotencyKey?: string } = {
      id: crypto.randomUUID(),
      patientId: patient.id,
      patientUhid: patient.uhid,
      patientName: patient.fullName,
      patientPhone: patient.phone,
      patientAgeLabel: calcAgeLabel(patient.dob, patient.approxAgeYears, patient.dobIsEstimated),
      patientSex: patient.sex,
      patientAllergyState: patient.allergyState,
      patientAllergies: patient.allergies,
      doctorId: doctor.id,
      doctorName: doctor.fullName,
      doctorNmcReg: doctor.nmcRegNumber,
      scheduledAt: input.scheduledAt,
      durationMinutes: input.durationMinutes,
      visitSource: input.visitSource,
      priorityReason: input.priorityReason ?? null,
      queueDate,
      tokenNumber: maxToken + 1,
      queueStatus: 'WAITING',
      notes: input.notes ?? null,
      followUpEligible,
      hasCriticalVitals: false,
      criticalFlags: [],
      encounterStatus: null,
      encounterId: null,
      createdAt: new Date().toISOString(),
      idempotencyKey: input.idempotencyKey,
    };
    this.appointments.set(apt.id, apt);
    await this.writeAuditLog({
      ...actor,
      action: 'APPOINTMENT_CREATE',
      entityType: 'appointment',
      entityId: apt.id,
      newValues: { doctorId: apt.doctorId, patientId: apt.patientId, tokenNumber: apt.tokenNumber, queueDate },
    });
    return { appointment: apt, replayed: false };
  }

  async updateQueueStatus(
    id: string,
    status: QueueStatus,
    reason: string | undefined,
    actor: AuditEntryInput
  ): Promise<AppointmentDto> {
    const apt = this.appointments.get(id);
    if (!apt) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
    const prev = apt.queueStatus;
    apt.queueStatus = status;
    await this.writeAuditLog({
      ...actor,
      action: 'QUEUE_STATUS_UPDATE',
      entityType: 'appointment',
      entityId: id,
      oldValues: { queueStatus: prev },
      newValues: { queueStatus: status, reason: reason ?? null },
    });
    return apt;
  }

  async bumpPriority(id: string, input: BumpPriority, actor: AuditEntryInput): Promise<AppointmentDto> {
    const apt = this.appointments.get(id);
    if (!apt) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
    const prev = apt.priorityReason;
    apt.priorityReason = input.priorityReason;
    apt.visitSource = 'PRIORITY';
    if (input.notes) apt.notes = apt.notes ? `${apt.notes} | Priority: ${input.notes}` : `Priority: ${input.notes}`;
    await this.writeAuditLog({
      ...actor,
      action: 'QUEUE_PRIORITY_BUMP',
      entityType: 'appointment',
      entityId: id,
      oldValues: { priorityReason: prev },
      newValues: { priorityReason: input.priorityReason, notes: input.notes ?? null },
    });
    return apt;
  }

  async listVitalsByPatient(patientId: string): Promise<VitalsDto[]> {
    return this.vitals.filter((v) => v.patientId === patientId).sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  }

  async listVitalsByAppointment(appointmentId: string): Promise<VitalsDto[]> {
    return this.vitals.filter((v) => v.appointmentId === appointmentId).sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  }

  async recordVitals(input: RecordVitals, actor: AuditEntryInput): Promise<VitalsDto> {
    const apt = this.appointments.get(input.appointmentId);
    if (!apt) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
    const flags = evaluateCriticalVitals(input);
    const recorder = actor.actorUserId ? this.users.get(actor.actorUserId) : undefined;
    const entry: VitalsDto = {
      id: crypto.randomUUID(),
      appointmentId: apt.id,
      patientId: apt.patientId,
      systolic: input.systolic,
      diastolic: input.diastolic,
      pulse: input.pulse,
      spo2: input.spo2,
      tempF: input.tempF,
      weightKg: input.weightKg,
      heightCm: input.heightCm,
      respiratoryRate: input.respiratoryRate,
      isCritical: flags.length > 0,
      criticalFlags: flags,
      recordedByName: recorder?.fullName ?? null,
      recordedAt: new Date().toISOString(),
    };
    this.vitals.push(entry);
    if (entry.isCritical) {
      apt.hasCriticalVitals = true;
      apt.criticalFlags = flags;
    }
    await this.writeAuditLog({
      ...actor,
      action: 'VITALS_RECORD',
      entityType: 'vitals',
      entityId: entry.id,
      newValues: { appointmentId: apt.id, isCritical: entry.isCritical, criticalFlags: flags },
    });
    return entry;
  }

  async getEncounterByAppointment(appointmentId: string): Promise<EncounterDto | null> {
    for (const e of this.encounters.values()) {
      if (e.appointmentId === appointmentId) return e;
    }
    return null;
  }

  async getEncounterById(encounterId: string): Promise<EncounterDto | null> {
    return this.encounters.get(encounterId) ?? null;
  }

  async listEncountersByPatient(patientId: string): Promise<EncounterDto[]> {
    return [...this.encounters.values()]
      .filter((e) => e.patientId === patientId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveEncounterDraft(
    appointmentId: string,
    input: SaveEncounterDraft,
    actor: AuditEntryInput
  ): Promise<EncounterDto> {
    const apt = this.appointments.get(appointmentId);
    if (!apt) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
    const existing = await this.getEncounterByAppointment(appointmentId);
    if (existing && existing.status === 'SIGNED') {
      throw createDomainError(
        409,
        ERROR_CODES.ENCOUNTER_LOCKED,
        'Signed encounters are locked and cannot be edited directly. Create a versioned addendum instead.'
      );
    }
    const doctor = this.users.get(apt.doctorId);
    const now = new Date().toISOString();
    const enc: EncounterDto = existing
      ? {
          ...existing,
          chiefComplaint: input.chiefComplaint ?? existing.chiefComplaint,
          clinicalNotes: input.clinicalNotes ?? existing.clinicalNotes,
          diagnosis: input.diagnosis ?? existing.diagnosis,
          advice: input.advice ?? existing.advice,
          followUpDays: input.followUpDays === undefined ? existing.followUpDays : input.followUpDays,
          rxNotes: input.rxNotes ?? existing.rxNotes,
          items: input.items,
          updatedAt: now,
        }
      : {
          id: crypto.randomUUID(),
          appointmentId: apt.id,
          patientId: apt.patientId,
          doctorId: apt.doctorId,
          doctorName: doctor?.fullName ?? apt.doctorName,
          doctorQualification: doctor?.qualification ?? null,
          doctorNmcReg: doctor?.nmcRegNumber ?? null,
          chiefComplaint: input.chiefComplaint ?? null,
          clinicalNotes: input.clinicalNotes ?? null,
          diagnosis: input.diagnosis ?? null,
          advice: input.advice ?? null,
          followUpDays: input.followUpDays ?? null,
          status: 'DRAFT',
          signedAt: null,
          rxNotes: input.rxNotes ?? null,
          items: input.items,
          addenda: [],
          createdAt: now,
          updatedAt: now,
        };
    this.encounters.set(enc.id, enc);
    apt.encounterId = enc.id;
    apt.encounterStatus = enc.status;
    await this.writeAuditLog({
      ...actor,
      action: 'ENCOUNTER_DRAFT_SAVE',
      entityType: 'encounter',
      entityId: enc.id,
      newValues: { appointmentId, itemCount: enc.items.length },
    });
    return enc;
  }

  async signEncounter(encounterId: string, actor: AuditEntryInput): Promise<EncounterDto> {
    const enc = this.encounters.get(encounterId);
    if (!enc) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Encounter not found');
    if (enc.status === 'SIGNED') {
      throw createDomainError(409, ERROR_CODES.ENCOUNTER_LOCKED, 'Encounter is already signed and locked');
    }
    enc.status = 'SIGNED';
    enc.signedAt = new Date().toISOString();
    enc.updatedAt = enc.signedAt;
    const apt = this.appointments.get(enc.appointmentId);
    if (apt) {
      apt.encounterStatus = 'SIGNED';
      apt.queueStatus = 'DONE';
    }
    await this.writeAuditLog({
      ...actor,
      action: 'ENCOUNTER_SIGN',
      entityType: 'encounter',
      entityId: enc.id,
      newValues: { status: 'SIGNED', signedAt: enc.signedAt },
    });
    return enc;
  }

  async addEncounterAddendum(
    encounterId: string,
    input: CreateAddendum,
    actor: AuditEntryInput
  ): Promise<EncounterDto> {
    const enc = this.encounters.get(encounterId);
    if (!enc) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Encounter not found');
    if (enc.status !== 'SIGNED') {
      throw createDomainError(400, ERROR_CODES.BAD_REQUEST, 'Addenda are only for signed encounters; edit draft directly.');
    }
    const author = actor.actorUserId ? this.users.get(actor.actorUserId) : undefined;
    const addendum: EncounterAddendumDto = {
      id: crypto.randomUUID(),
      encounterId: enc.id,
      authorId: actor.actorUserId ?? 'unknown',
      authorName: author?.fullName ?? 'Clinician',
      reason: input.reason,
      content: input.content,
      createdAt: new Date().toISOString(),
    };
    enc.addenda = [...enc.addenda, addendum];
    await this.writeAuditLog({
      ...actor,
      action: 'ENCOUNTER_ADDENDUM_ADD',
      entityType: 'encounter',
      entityId: enc.id,
      newValues: { addendumId: addendum.id, reason: addendum.reason },
    });
    return enc;
  }

  private recomputeInvoiceStatus(inv: InvoiceDto): void {
    const paid = inv.payments.reduce((s, p) => s + p.amountInr, 0);
    const refunded = inv.refunds.reduce((s, r) => s + r.amountInr, 0);
    inv.paidInr = Number(paid.toFixed(2));
    inv.refundedInr = Number(refunded.toFixed(2));
    inv.balanceInr = Number(Math.max(0, inv.totalInr - paid).toFixed(2));
    if (inv.voidedAt) {
      inv.status = 'WAIVED';
    } else if (refunded > 0 && refunded >= paid - 0.01) {
      inv.status = 'REFUNDED';
    } else if (paid >= inv.totalInr - 0.01) {
      inv.status = 'PAID';
    } else if (paid > 0) {
      inv.status = 'PARTIAL';
    } else {
      inv.status = 'UNPAID';
    }
  }

  async listInvoices(filter: { patientId?: string; date?: string; status?: string }): Promise<InvoiceDto[]> {
    return [...this.invoices.values()]
      .filter((inv) => {
        if (filter.patientId && inv.patientId !== filter.patientId) return false;
        if (filter.status && inv.status !== filter.status) return false;
        if (filter.date && getIstDateString(inv.createdAt) !== filter.date) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getInvoiceById(id: string): Promise<InvoiceDto | null> {
    return this.invoices.get(id) ?? null;
  }

  async createInvoice(
    input: CreateInvoice & { idempotencyKey?: string; actorMaxDiscountInr: number; actorRole: Role },
    actor: AuditEntryInput
  ): Promise<{ invoice: InvoiceDto; replayed: boolean }> {
    if (input.idempotencyKey) {
      for (const inv of this.invoices.values()) {
        if (inv.idempotencyKey === input.idempotencyKey) {
          return { invoice: inv, replayed: true };
        }
      }
    }
    if (input.actorRole !== 'ADMIN' && input.discountInr > input.actorMaxDiscountInr) {
      throw createDomainError(
        403,
        ERROR_CODES.DISCOUNT_LIMIT_EXCEEDED,
        `Discount exceeds your role limit of ₹${input.actorMaxDiscountInr}. Ask an Admin to approve.`
      );
    }
    const patient = this.patients.get(input.patientId);
    if (!patient) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Patient not found');
    const year = new Date().getUTCFullYear();
    const nextSeq = (this.receiptSeq.get(year) ?? 0) + 1;
    this.receiptSeq.set(year, nextSeq);
    const subtotal = Number(input.lineItems.reduce((s, i) => s + i.amountInr, 0).toFixed(2));
    const total = Number((subtotal - input.discountInr).toFixed(2));
    const creator = actor.actorUserId ? this.users.get(actor.actorUserId) : undefined;
    const invId = crypto.randomUUID();
    const payments: PaymentLegDto[] = input.payments.map((p) => ({
      id: crypto.randomUUID(),
      invoiceId: invId,
      method: p.method,
      amountInr: p.amountInr,
      utrReference: p.utrReference ?? null,
      recordedByName: creator?.fullName ?? null,
      createdAt: new Date().toISOString(),
    }));
    const inv: InvoiceDto & { idempotencyKey?: string } = {
      id: invId,
      receiptNumber: formatReceiptNumber(this.settings.receiptPrefix, year, nextSeq),
      patientId: patient.id,
      patientUhid: patient.uhid,
      patientName: patient.fullName,
      patientPhone: patient.phone,
      appointmentId: input.appointmentId ?? null,
      lineItems: input.lineItems,
      subtotalInr: subtotal,
      discountInr: input.discountInr,
      discountReason: input.discountReason ?? null,
      totalInr: total,
      paidInr: 0,
      refundedInr: 0,
      balanceInr: total,
      status: 'UNPAID' as InvoiceStatusDto,
      voidReason: null,
      voidedAt: null,
      reprintCount: 0,
      payments,
      refunds: [],
      createdByName: creator?.fullName ?? null,
      createdAt: new Date().toISOString(),
      idempotencyKey: input.idempotencyKey,
    };
    this.recomputeInvoiceStatus(inv);
    this.invoices.set(inv.id, inv);
    await this.writeAuditLog({
      ...actor,
      action: 'INVOICE_CREATE',
      entityType: 'invoice',
      entityId: inv.id,
      newValues: { receiptNumber: inv.receiptNumber, totalInr: inv.totalInr, status: inv.status },
    });
    return { invoice: inv, replayed: false };
  }

  async addPaymentLeg(invoiceId: string, input: CreatePaymentLeg, actor: AuditEntryInput): Promise<InvoiceDto> {
    const inv = this.invoices.get(invoiceId);
    if (!inv) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Invoice not found');
    if (inv.voidedAt) throw createDomainError(409, ERROR_CODES.RECEIPT_IMMUTABLE, 'Cannot pay a voided receipt');
    if (input.amountInr > inv.balanceInr + 0.01) {
      throw createDomainError(400, ERROR_CODES.BAD_REQUEST, `Payment exceeds remaining balance ₹${inv.balanceInr}`);
    }
    const creator = actor.actorUserId ? this.users.get(actor.actorUserId) : undefined;
    const leg: PaymentLegDto = {
      id: crypto.randomUUID(),
      invoiceId: inv.id,
      method: input.method,
      amountInr: input.amountInr,
      utrReference: input.utrReference ?? null,
      recordedByName: creator?.fullName ?? null,
      createdAt: new Date().toISOString(),
    };
    inv.payments = [...inv.payments, leg];
    this.recomputeInvoiceStatus(inv);
    await this.writeAuditLog({
      ...actor,
      action: 'PAYMENT_ADD',
      entityType: 'invoice',
      entityId: inv.id,
      newValues: { method: leg.method, amountInr: leg.amountInr, utrReference: leg.utrReference },
    });
    return inv;
  }

  async voidInvoice(invoiceId: string, reason: string, actor: AuditEntryInput): Promise<InvoiceDto> {
    const inv = this.invoices.get(invoiceId);
    if (!inv) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Invoice not found');
    if (inv.voidedAt) throw createDomainError(409, ERROR_CODES.RECEIPT_IMMUTABLE, 'Receipt is already voided');
    const oldStatus = inv.status;
    inv.voidReason = reason;
    inv.voidedAt = new Date().toISOString();
    inv.status = 'WAIVED';
    await this.writeAuditLog({
      ...actor,
      action: 'INVOICE_VOID',
      entityType: 'invoice',
      entityId: inv.id,
      oldValues: { status: oldStatus },
      newValues: { status: 'WAIVED', voidReason: reason },
    });
    return inv;
  }

  async refundInvoice(invoiceId: string, input: CreateRefund, actor: AuditEntryInput): Promise<InvoiceDto> {
    const inv = this.invoices.get(invoiceId);
    if (!inv) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Invoice not found');
    if (input.amountInr > inv.paidInr - inv.refundedInr + 0.01) {
      throw createDomainError(400, ERROR_CODES.BAD_REQUEST, 'Refund exceeds refundable paid balance');
    }
    const approver = actor.actorUserId ? this.users.get(actor.actorUserId) : undefined;
    const ref: RefundDto = {
      id: crypto.randomUUID(),
      invoiceId: inv.id,
      amountInr: input.amountInr,
      method: input.method,
      reason: input.reason,
      approvedByName: approver?.fullName ?? null,
      createdAt: new Date().toISOString(),
    };
    inv.refunds = [...inv.refunds, ref];
    this.recomputeInvoiceStatus(inv);
    await this.writeAuditLog({
      ...actor,
      action: 'INVOICE_REFUND',
      entityType: 'invoice',
      entityId: inv.id,
      newValues: { amountInr: ref.amountInr, method: ref.method, reason: ref.reason },
    });
    return inv;
  }

  async recordReceiptReprint(invoiceId: string, actor: AuditEntryInput): Promise<InvoiceDto> {
    const inv = this.invoices.get(invoiceId);
    if (!inv) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Invoice not found');
    inv.reprintCount += 1;
    await this.writeAuditLog({
      ...actor,
      action: 'RECEIPT_REPRINT',
      entityType: 'invoice',
      entityId: inv.id,
      newValues: { reprintCount: inv.reprintCount },
    });
    return inv;
  }

  async getCashDrawerReport(date: string): Promise<CashDrawerReportDto> {
    const dayInvoices = await this.listInvoices({ date });
    let totalBilledInr = 0;
    let totalDiscountsInr = 0;
    let collectedCashInr = 0;
    let collectedUpiInr = 0;
    let collectedCardInr = 0;
    let totalRefundsInr = 0;
    let pendingDuesInr = 0;
    let voidedCount = 0;
    const cashierMap = new Map<string, { cashInr: number; upiInr: number; cardInr: number }>();

    for (const inv of dayInvoices) {
      if (inv.voidedAt) {
        voidedCount += 1;
        continue;
      }
      totalBilledInr += inv.totalInr;
      totalDiscountsInr += inv.discountInr;
      pendingDuesInr += inv.balanceInr;
      for (const p of inv.payments) {
        if (p.method === 'CASH') collectedCashInr += p.amountInr;
        if (p.method === 'UPI') collectedUpiInr += p.amountInr;
        if (p.method === 'CARD') collectedCardInr += p.amountInr;
        const name = p.recordedByName ?? 'Unknown';
        const cur = cashierMap.get(name) ?? { cashInr: 0, upiInr: 0, cardInr: 0 };
        if (p.method === 'CASH') cur.cashInr += p.amountInr;
        if (p.method === 'UPI') cur.upiInr += p.amountInr;
        if (p.method === 'CARD') cur.cardInr += p.amountInr;
        cashierMap.set(name, cur);
      }
      for (const r of inv.refunds) {
        totalRefundsInr += r.amountInr;
      }
    }
    const totalCollectedInr = collectedCashInr + collectedUpiInr + collectedCardInr;
    return {
      date,
      receiptCount: dayInvoices.length,
      voidedCount,
      totalBilledInr: Number(totalBilledInr.toFixed(2)),
      totalDiscountsInr: Number(totalDiscountsInr.toFixed(2)),
      collectedCashInr: Number(collectedCashInr.toFixed(2)),
      collectedUpiInr: Number(collectedUpiInr.toFixed(2)),
      collectedCardInr: Number(collectedCardInr.toFixed(2)),
      totalCollectedInr: Number(totalCollectedInr.toFixed(2)),
      totalRefundsInr: Number(totalRefundsInr.toFixed(2)),
      pendingDuesInr: Number(pendingDuesInr.toFixed(2)),
      netHandoverInr: Number((totalCollectedInr - totalRefundsInr).toFixed(2)),
      cashiers: [...cashierMap.entries()].map(([userName, v]) => ({
        userName,
        cashInr: Number(v.cashInr.toFixed(2)),
        upiInr: Number(v.upiInr.toFixed(2)),
        cardInr: Number(v.cardInr.toFixed(2)),
        totalInr: Number((v.cashInr + v.upiInr + v.cardInr).toFixed(2)),
      })),
    };
  }

  async writeAuditLog(entry: AuditEntryInput): Promise<void> {
    this.auditSeq += 1;
    const actor = entry.actorUserId ? this.users.get(entry.actorUserId) : undefined;
    this.auditLogs.unshift({
      id: this.auditSeq,
      actorUserId: entry.actorUserId,
      actorName: actor?.fullName ?? null,
      action: entry.action ?? 'UNKNOWN',
      entityType: entry.entityType ?? 'unknown',
      entityId: entry.entityId ?? null,
      oldValues: entry.oldValues ?? null,
      newValues: entry.newValues ?? null,
      requestId: entry.requestId ?? null,
      createdAt: new Date().toISOString(),
    });
  }

  async listAuditLogs(filter: { entityType?: string; action?: string; limit: number }): Promise<AuditLogDto[]> {
    return this.auditLogs
      .filter((l) => {
        if (filter.entityType && l.entityType !== filter.entityType) return false;
        if (filter.action && l.action !== filter.action) return false;
        return true;
      })
      .slice(0, filter.limit);
  }
}
