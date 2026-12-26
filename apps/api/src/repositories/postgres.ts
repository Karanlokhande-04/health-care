import type { Pool, PoolClient } from 'pg';
import {
  ERROR_CODES,
  evaluateCriticalVitals,
  formatReceiptNumber,
  formatUhid,
  maskTokenBoardLabel,
  normalizeIndianPhone,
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
  type EncounterDto,
  type FavoriteMedicine,
  type HospitalSettingsDto,
  type InvoiceDto,
  type InvoiceLineItem,
  type NoteTemplate,
  type PatientDto,
  type QueueStatus,
  type RecordVitals,
  type Role,
  type SaveEncounterDraft,
  type StaffDto,
  type TokenBoardDto,
  type UpdateHospitalSettings,
  type UpdatePatient,
  type VitalsDto,
} from '@vitalcare/shared';
import {
  createDomainError,
  type AuditEntryInput,
  type AuthUserRecord,
  type OpdRepository,
  type SessionRecord,
} from './types.js';

function getPgErrorCode(err: unknown): string | undefined {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code)
    : undefined;
}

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

function toIso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function toDateStr(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getUTCFullYear();
    const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
    const d = String(parsed.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return s.slice(0, 10);
}

function num(val: unknown): number {
  return Number(val ?? 0);
}

export class PostgresOpdRepository implements OpdRepository {
  constructor(private readonly pool: Pool) {}

  private async withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  private async nextSequence(client: PoolClient, key: string): Promise<number> {
    const res = await client.query<{ last_value: string }>(
      `INSERT INTO sequences (key, last_value) VALUES ($1, 1)
       ON CONFLICT (key) DO UPDATE SET last_value = sequences.last_value + 1
       RETURNING last_value`,
      [key]
    );
    return Number(res.rows[0].last_value);
  }

  private async insertAudit(client: PoolClient | Pool, entry: AuditEntryInput): Promise<void> {
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent, request_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        entry.actorUserId,
        entry.action ?? 'UNKNOWN',
        entry.entityType ?? 'unknown',
        entry.entityId ?? null,
        entry.oldValues ? JSON.stringify(entry.oldValues) : null,
        entry.newValues ? JSON.stringify(entry.newValues) : null,
        entry.ipAddress ?? null,
        entry.userAgent ?? null,
        entry.requestId ?? null,
      ]
    );
  }

  private mapPatient(r: Record<string, unknown>): PatientDto {
    return {
      id: String(r.id),
      uhid: String(r.uhid),
      fullName: String(r.full_name),
      phone: r.phone ? String(r.phone) : null,
      email: r.email ? String(r.email) : null,
      dob: toDateStr(r.dob),
      approxAgeYears: r.approx_age_years === null ? null : Number(r.approx_age_years),
      dobIsEstimated: Boolean(r.dob_is_estimated),
      sex: r.sex as PatientDto['sex'],
      bloodGroup: (r.blood_group as PatientDto['bloodGroup']) ?? null,
      allergyState: r.allergy_state as PatientDto['allergyState'],
      allergies: Array.isArray(r.allergies) ? (r.allergies as string[]) : [],
      isUnknownEmergency: Boolean(r.is_unknown_emergency),
      consentRecordedAt: r.consent_recorded_at ? toIso(r.consent_recorded_at) : null,
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    };
  }

  private mapStaff(r: Record<string, unknown>): StaffDto {
    const hasDoctor = r.dp_user_id !== null && r.dp_user_id !== undefined;
    return {
      id: String(r.id),
      email: String(r.email ?? ''),
      phone: r.phone ? String(r.phone) : null,
      fullName: String(r.full_name),
      role: r.role as Role,
      nmcRegNumber: r.nmc_reg_number ? String(r.nmc_reg_number) : null,
      qualification: r.qualification ? String(r.qualification) : null,
      maxDiscountInr: num(r.max_discount_inr),
      mfaEnabled: Boolean(r.mfa_enabled),
      isActive: Boolean(r.is_active),
      createdAt: toIso(r.created_at),
      ...(hasDoctor
        ? {
            doctorProfile: {
              departmentId: r.department_id ? String(r.department_id) : null,
              departmentName: r.department_name ? String(r.department_name) : null,
              consultationFeeInr: num(r.consultation_fee_inr),
              followUpFreeDays: Number(r.follow_up_free_days ?? 7),
              slotDurationMinutes: Number(r.slot_duration_minutes ?? 15),
              favoriteMedicines: (r.favorite_medicines as FavoriteMedicine[]) ?? [],
              noteTemplates: (r.note_templates as NoteTemplate[]) ?? [],
            },
          }
        : {}),
    };
  }

  async getHospitalSettings(): Promise<HospitalSettingsDto> {
    const res = await this.pool.query(
      `INSERT INTO hospital_settings (id) VALUES (TRUE) ON CONFLICT (id) DO UPDATE SET id = TRUE RETURNING *`
    );
    const r = res.rows[0];
    return {
      code: String(r.code),
      name: String(r.name),
      address: r.address ? String(r.address) : null,
      phone: r.phone ? String(r.phone) : null,
      erHotline: String(r.er_hotline),
      timezone: String(r.timezone),
      receiptPrefix: String(r.receipt_prefix),
      uhidPrefix: String(r.uhid_prefix),
      updatedAt: toIso(r.updated_at),
    };
  }

  async updateHospitalSettings(input: UpdateHospitalSettings, actor: AuditEntryInput): Promise<HospitalSettingsDto> {
    return this.withTx(async (client) => {
      const old = await this.getHospitalSettings();
      const res = await client.query(
        `UPDATE hospital_settings SET
          name = COALESCE($1, name),
          address = CASE WHEN $2::boolean THEN $3 ELSE address END,
          phone = CASE WHEN $4::boolean THEN $5 ELSE phone END,
          er_hotline = COALESCE($6, er_hotline),
          timezone = COALESCE($7, timezone),
          receipt_prefix = COALESCE($8, receipt_prefix),
          uhid_prefix = COALESCE($9, uhid_prefix)
         WHERE id = TRUE RETURNING *`,
        [
          input.name ?? null,
          input.address !== undefined,
          input.address ?? null,
          input.phone !== undefined,
          input.phone ?? null,
          input.erHotline ?? null,
          input.timezone ?? null,
          input.receiptPrefix ?? null,
          input.uhidPrefix ?? null,
        ]
      );
      const r = res.rows[0];
      const next: HospitalSettingsDto = {
        code: String(r.code),
        name: String(r.name),
        address: r.address ? String(r.address) : null,
        phone: r.phone ? String(r.phone) : null,
        erHotline: String(r.er_hotline),
        timezone: String(r.timezone),
        receiptPrefix: String(r.receipt_prefix),
        uhidPrefix: String(r.uhid_prefix),
        updatedAt: toIso(r.updated_at),
      };
      await this.insertAudit(client, {
        ...actor,
        action: 'SETTINGS_UPDATE',
        entityType: 'hospital_settings',
        entityId: 'singleton',
        oldValues: old as unknown as Record<string, unknown>,
        newValues: next as unknown as Record<string, unknown>,
      });
      return next;
    });
  }

  async listDepartments(): Promise<DepartmentDto[]> {
    const res = await this.pool.query('SELECT id, code, name, is_active FROM departments ORDER BY name ASC');
    return res.rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      name: String(r.name),
      isActive: Boolean(r.is_active),
    }));
  }

  async createDepartment(input: CreateDepartment, actor: AuditEntryInput): Promise<DepartmentDto> {
    try {
      return await this.withTx(async (client) => {
        const res = await client.query(
          'INSERT INTO departments (code, name) VALUES ($1, $2) RETURNING id, code, name, is_active',
          [input.code, input.name]
        );
        const r = res.rows[0];
        const dept: DepartmentDto = {
          id: String(r.id),
          code: String(r.code),
          name: String(r.name),
          isActive: Boolean(r.is_active),
        };
        await this.insertAudit(client, {
          ...actor,
          action: 'DEPARTMENT_CREATE',
          entityType: 'department',
          entityId: dept.id,
          newValues: { code: dept.code, name: dept.name },
        });
        return dept;
      });
    } catch (err) {
      if (getPgErrorCode(err) === '23505') {
        throw createDomainError(409, ERROR_CODES.CONFLICT, `Department code ${input.code} already exists`);
      }
      throw err;
    }
  }

  private readonly staffSelectSql = `
    SELECT u.*, dp.user_id AS dp_user_id, dp.department_id, d.name AS department_name,
           dp.consultation_fee_inr, dp.follow_up_free_days, dp.slot_duration_minutes,
           dp.favorite_medicines, dp.note_templates
      FROM users u
      LEFT JOIN doctor_profiles dp ON dp.user_id = u.id
      LEFT JOIN departments d ON d.id = dp.department_id
  `;

  async listStaff(): Promise<StaffDto[]> {
    const res = await this.pool.query(`${this.staffSelectSql} ORDER BY u.created_at ASC`);
    return res.rows.map((r) => this.mapStaff(r));
  }

  async getStaffById(id: string): Promise<StaffDto | null> {
    const res = await this.pool.query(`${this.staffSelectSql} WHERE u.id = $1`, [id]);
    return res.rows[0] ? this.mapStaff(res.rows[0]) : null;
  }

  async createStaff(input: CreateStaff & { passwordHash: string }, actor: AuditEntryInput): Promise<StaffDto> {
    try {
      const id = await this.withTx(async (client) => {
        const res = await client.query<{ id: string }>(
          `INSERT INTO users (email, phone, full_name, role, password_hash, nmc_reg_number, qualification, max_discount_inr)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          [
            input.email.toLowerCase(),
            input.phone ?? null,
            input.fullName,
            input.role,
            input.passwordHash,
            input.nmcRegNumber ?? null,
            input.qualification ?? null,
            input.maxDiscountInr ?? 0,
          ]
        );
        const userId = res.rows[0].id;
        if (input.role === 'DOCTOR') {
          await client.query(
            `INSERT INTO doctor_profiles (user_id, department_id, consultation_fee_inr, follow_up_free_days, slot_duration_minutes)
             VALUES ($1,$2,$3,$4,$5)`,
            [
              userId,
              input.departmentId ?? null,
              input.consultationFeeInr ?? 500,
              input.followUpFreeDays ?? 7,
              input.slotDurationMinutes ?? 15,
            ]
          );
        }
        await this.insertAudit(client, {
          ...actor,
          action: 'STAFF_CREATE',
          entityType: 'user',
          entityId: userId,
          newValues: { email: input.email.toLowerCase(), fullName: input.fullName, role: input.role },
        });
        return userId;
      });
      const created = await this.getStaffById(id);
      if (!created) throw new Error('Failed to load created staff');
      return created;
    } catch (err) {
      if (getPgErrorCode(err) === '23505') {
        throw createDomainError(409, ERROR_CODES.CONFLICT, 'Email is already registered');
      }
      throw err;
    }
  }

  async deactivateStaff(id: string, actor: AuditEntryInput): Promise<StaffDto> {
    await this.withTx(async (client) => {
      const res = await client.query(
        'UPDATE users SET is_active = FALSE, deactivated_at = now() WHERE id = $1 RETURNING id',
        [id]
      );
      if (res.rowCount === 0) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Staff member not found');
      await client.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
      await this.insertAudit(client, {
        ...actor,
        action: 'STAFF_DEACTIVATE',
        entityType: 'user',
        entityId: id,
        oldValues: { isActive: true },
        newValues: { isActive: false },
      });
    });
    const updated = await this.getStaffById(id);
    if (!updated) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Staff member not found');
    return updated;
  }

  async updateDoctorPreferences(
    doctorId: string,
    prefs: { favoriteMedicines: FavoriteMedicine[]; noteTemplates: NoteTemplate[] },
    actor: AuditEntryInput
  ): Promise<StaffDto> {
    await this.withTx(async (client) => {
      await client.query(
        `INSERT INTO doctor_profiles (user_id, favorite_medicines, note_templates)
         VALUES ($1, $2::jsonb, $3::jsonb)
         ON CONFLICT (user_id) DO UPDATE
           SET favorite_medicines = EXCLUDED.favorite_medicines,
               note_templates = EXCLUDED.note_templates`,
        [doctorId, JSON.stringify(prefs.favoriteMedicines), JSON.stringify(prefs.noteTemplates)]
      );
      await this.insertAudit(client, {
        ...actor,
        action: 'DOCTOR_PREFS_UPDATE',
        entityType: 'doctor_profile',
        entityId: doctorId,
        newValues: {
          favoriteMedicinesCount: prefs.favoriteMedicines.length,
          noteTemplatesCount: prefs.noteTemplates.length,
        },
      });
    });
    const updated = await this.getStaffById(doctorId);
    if (!updated) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Doctor not found');
    return updated;
  }

  private mapAuthUser(r: Record<string, unknown>): AuthUserRecord {
    return {
      id: String(r.id),
      email: String(r.email ?? ''),
      phone: r.phone ? String(r.phone) : null,
      fullName: String(r.full_name),
      role: r.role as Role,
      passwordHash: String(r.password_hash),
      nmcRegNumber: r.nmc_reg_number ? String(r.nmc_reg_number) : null,
      qualification: r.qualification ? String(r.qualification) : null,
      maxDiscountInr: num(r.max_discount_inr),
      mfaSecretEncrypted: r.mfa_secret_encrypted ? String(r.mfa_secret_encrypted) : null,
      mfaEnabled: Boolean(r.mfa_enabled),
      isActive: Boolean(r.is_active),
      createdAt: toIso(r.created_at),
    };
  }

  async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
    const res = await this.pool.query('SELECT * FROM users WHERE lower(email) = lower($1)', [email]);
    return res.rows[0] ? this.mapAuthUser(res.rows[0]) : null;
  }

  async findUserById(id: string): Promise<AuthUserRecord | null> {
    const res = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return res.rows[0] ? this.mapAuthUser(res.rows[0]) : null;
  }

  async saveUserMfaSecret(userId: string, encryptedSecret: string, enabled: boolean): Promise<void> {
    await this.pool.query('UPDATE users SET mfa_secret_encrypted = $1, mfa_enabled = $2 WHERE id = $3', [
      encryptedSecret,
      enabled,
      userId,
    ]);
  }

  async updateUserPassword(
    userId: string,
    passwordHash: string,
    actor: AuditEntryInput,
    action: string,
    keepSessionId?: string
  ): Promise<void> {
    await this.withTx(async (client) => {
      const res = await client.query('UPDATE users SET password_hash = $1 WHERE id = $2 RETURNING id', [
        passwordHash,
        userId,
      ]);
      if (res.rowCount === 0) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Staff member not found');
      if (keepSessionId) {
        await client.query(
          'UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL AND id <> $2',
          [userId, keepSessionId]
        );
      } else {
        await client.query(
          'UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
          [userId]
        );
      }
      await this.insertAudit(client, {
        ...actor,
        action,
        entityType: 'user',
        entityId: userId,
      });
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
    const res = await this.pool.query(
      `INSERT INTO sessions (token_hash, csrf_token_hash, user_id, ip_address, user_agent, expires_at)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [input.tokenHash, input.csrfTokenHash, input.userId, input.ipAddress ?? null, input.userAgent ?? null, input.expiresAt]
    );
    const r = res.rows[0];
    return {
      id: String(r.id),
      tokenHash: String(r.token_hash),
      csrfTokenHash: String(r.csrf_token_hash),
      userId: String(r.user_id),
      expiresAt: toIso(r.expires_at),
      lastSeenAt: toIso(r.last_seen_at),
      revokedAt: r.revoked_at ? toIso(r.revoked_at) : null,
    };
  }

  async findActiveSessionByTokenHash(tokenHash: string): Promise<{ session: SessionRecord; user: AuthUserRecord } | null> {
    const res = await this.pool.query(
      `SELECT s.id AS s_id, s.token_hash, s.csrf_token_hash, s.user_id, s.expires_at, s.last_seen_at, s.revoked_at,
              u.*
         FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.revoked_at IS NULL`,
      [tokenHash]
    );
    if (!res.rows[0]) return null;
    const r = res.rows[0];
    return {
      session: {
        id: String(r.s_id),
        tokenHash: String(r.token_hash),
        csrfTokenHash: String(r.csrf_token_hash),
        userId: String(r.user_id),
        expiresAt: toIso(r.expires_at),
        lastSeenAt: toIso(r.last_seen_at),
        revokedAt: null,
      },
      user: this.mapAuthUser(r),
    };
  }

  async touchSession(sessionId: string): Promise<void> {
    await this.pool.query('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [sessionId]);
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.pool.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [sessionId]);
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    await this.pool.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  }

  async searchPatients(query: string, limit = 30): Promise<PatientDto[]> {
    const q = query.trim();
    if (!q) {
      const res = await this.pool.query(
        'SELECT * FROM patients WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT $1',
        [limit]
      );
      return res.rows.map((r) => this.mapPatient(r));
    }
    const pattern = `%${q}%`;
    const res = await this.pool.query(
      `SELECT * FROM patients
        WHERE deleted_at IS NULL
          AND (uhid ILIKE $1 OR full_name ILIKE $1 OR phone ILIKE $1)
        ORDER BY created_at DESC LIMIT $2`,
      [pattern, limit]
    );
    return res.rows.map((r) => this.mapPatient(r));
  }

  async findPotentialDuplicates(input: { phone?: string; fullName: string }): Promise<PatientDto[]> {
    const rawPhone = input.phone?.trim() || null;
    const normalizedPhone = rawPhone ? normalizeIndianPhone(rawPhone) ?? rawPhone : null;
    const trimmedName = input.fullName.trim();
    const res = await this.pool.query(
      `SELECT * FROM patients
        WHERE deleted_at IS NULL
          AND (
            ($1::text IS NOT NULL AND (phone = $1 OR ($3::text IS NOT NULL AND phone = $3)))
            OR ($2::text <> '' AND lower(full_name) = lower($2))
          )
        LIMIT 10`,
      [normalizedPhone, trimmedName, rawPhone]
    );
    return res.rows.map((r) => this.mapPatient(r));
  }

  async getPatientById(id: string): Promise<PatientDto | null> {
    const res = await this.pool.query('SELECT * FROM patients WHERE id = $1 AND deleted_at IS NULL', [id]);
    return res.rows[0] ? this.mapPatient(res.rows[0]) : null;
  }

  async createPatient(input: CreatePatient, actor: AuditEntryInput): Promise<PatientDto> {
    return this.withTx(async (client) => {
      const settingsRes = await client.query('SELECT uhid_prefix FROM hospital_settings WHERE id = TRUE');
      const prefix = String(settingsRes.rows[0]?.uhid_prefix ?? 'VC');
      let uhid: string;
      if (input.isUnknownEmergency) {
        const year = new Date().getUTCFullYear();
        const seq = await this.nextSequence(client, `uhid_unknown_${year}`);
        uhid = `UNK-${year}-${String(seq).padStart(3, '0')}`;
      } else {
        const seq = await this.nextSequence(client, 'uhid_main');
        uhid = formatUhid(prefix, seq);
      }
      const normalizedPhone = input.phone
        ? normalizeIndianPhone(input.phone) ?? input.phone.trim()
        : null;
      const res = await client.query(
        `INSERT INTO patients (uhid, full_name, phone, email, dob, approx_age_years, dob_is_estimated, sex, blood_group, allergy_state, allergies, is_unknown_emergency, consent_recorded_at, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
        [
          uhid,
          input.fullName,
          normalizedPhone,
          input.email ?? null,
          input.dob ?? null,
          input.approxAgeYears ?? null,
          input.dob === undefined && input.approxAgeYears !== undefined,
          input.sex,
          input.bloodGroup ?? null,
          input.allergyState,
          input.allergies,
          Boolean(input.isUnknownEmergency),
          input.consentRecorded ? new Date() : null,
          actor.actorUserId,
        ]
      );
      const patient = this.mapPatient(res.rows[0]);
      await this.insertAudit(client, {
        ...actor,
        action: 'PATIENT_CREATE',
        entityType: 'patient',
        entityId: patient.id,
        newValues: { uhid: patient.uhid, fullName: patient.fullName, allergyState: patient.allergyState },
      });
      return patient;
    });
  }

  async updatePatient(id: string, input: UpdatePatient, actor: AuditEntryInput): Promise<PatientDto> {
    return this.withTx(async (client) => {
      const oldRes = await client.query('SELECT * FROM patients WHERE id = $1 AND deleted_at IS NULL FOR UPDATE', [id]);
      if (!oldRes.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Patient not found');
      const old = this.mapPatient(oldRes.rows[0]);
      const normalizedPhone =
        input.phone !== undefined && input.phone !== null
          ? normalizeIndianPhone(input.phone) ?? input.phone.trim()
          : null;
      const res = await client.query(
        `UPDATE patients SET
          full_name = COALESCE($1, full_name),
          phone = COALESCE($2, phone),
          email = CASE WHEN $3::boolean THEN $4 ELSE email END,
          dob = CASE WHEN $5::boolean THEN $6::date ELSE dob END,
          approx_age_years = CASE WHEN $7::boolean THEN $8 ELSE approx_age_years END,
          sex = COALESCE($9, sex),
          blood_group = CASE WHEN $10::boolean THEN $11 ELSE blood_group END,
          allergy_state = COALESCE($12, allergy_state),
          allergies = COALESCE($13, allergies)
         WHERE id = $14 RETURNING *`,
        [
          input.fullName ?? null,
          normalizedPhone,
          input.email !== undefined,
          input.email ?? null,
          input.dob !== undefined,
          input.dob ?? null,
          input.approxAgeYears !== undefined,
          input.approxAgeYears ?? null,
          input.sex ?? null,
          input.bloodGroup !== undefined,
          input.bloodGroup ?? null,
          input.allergyState ?? null,
          input.allergies ?? null,
          id,
        ]
      );
      const updated = this.mapPatient(res.rows[0]);
      await this.insertAudit(client, {
        ...actor,
        action: 'PATIENT_UPDATE',
        entityType: 'patient',
        entityId: id,
        oldValues: { fullName: old.fullName, allergyState: old.allergyState, allergies: old.allergies, reason: input.reason },
        newValues: { fullName: updated.fullName, allergyState: updated.allergyState, allergies: updated.allergies, reason: input.reason },
      });
      return updated;
    });
  }

  private readonly appointmentSelectSql = `
    SELECT a.*,
           p.uhid AS p_uhid, p.full_name AS p_name, p.phone AS p_phone, p.dob AS p_dob,
           p.approx_age_years AS p_approx_age, p.dob_is_estimated AS p_dob_est,
           p.sex AS p_sex, p.allergy_state AS p_allergy_state, p.allergies AS p_allergies,
           u.full_name AS d_name, u.nmc_reg_number AS d_nmc,
           e.id AS enc_id, e.status AS enc_status,
           EXISTS (
             SELECT 1
               FROM appointments prev
               LEFT JOIN doctor_profiles dp ON dp.user_id = a.doctor_id
              WHERE prev.patient_id = a.patient_id
                AND prev.doctor_id = a.doctor_id
                AND prev.id <> a.id
                AND prev.queue_status = 'DONE'
                AND prev.scheduled_at <= a.scheduled_at
                AND prev.scheduled_at >= a.scheduled_at - make_interval(days => COALESCE(dp.follow_up_free_days, 7))
           ) AS follow_up_eligible,
           COALESCE(v.is_critical, FALSE) AS has_critical_vitals,
           COALESCE(v.critical_flags, '{}'::text[]) AS critical_flags
      FROM appointments a
      JOIN patients p ON p.id = a.patient_id
      JOIN users u ON u.id = a.doctor_id
      LEFT JOIN encounters e ON e.appointment_id = a.id
      LEFT JOIN LATERAL (
        SELECT is_critical, critical_flags
          FROM vitals_entries
         WHERE appointment_id = a.id
         ORDER BY recorded_at DESC
         LIMIT 1
      ) v ON TRUE
  `;

  private mapAppointment(r: Record<string, unknown>): AppointmentDto {
    return {
      id: String(r.id),
      patientId: String(r.patient_id),
      patientUhid: String(r.p_uhid),
      patientName: String(r.p_name),
      patientPhone: r.p_phone ? String(r.p_phone) : null,
      patientAgeLabel: calcAgeLabel(
        toDateStr(r.p_dob),
        r.p_approx_age === null ? null : Number(r.p_approx_age),
        Boolean(r.p_dob_est)
      ),
      patientSex: r.p_sex as AppointmentDto['patientSex'],
      patientAllergyState: r.p_allergy_state as AppointmentDto['patientAllergyState'],
      patientAllergies: Array.isArray(r.p_allergies) ? (r.p_allergies as string[]) : [],
      doctorId: String(r.doctor_id),
      doctorName: String(r.d_name),
      doctorNmcReg: r.d_nmc ? String(r.d_nmc) : null,
      scheduledAt: toIso(r.scheduled_at),
      durationMinutes: Number(r.duration_minutes),
      visitSource: r.visit_source as AppointmentDto['visitSource'],
      priorityReason: (r.priority_reason as AppointmentDto['priorityReason']) ?? null,
      queueDate: toDateStr(r.queue_date) ?? '',
      tokenNumber: r.token_number === null ? null : Number(r.token_number),
      queueStatus: r.queue_status as QueueStatus,
      notes: r.notes ? String(r.notes) : null,
      followUpEligible: Boolean(r.follow_up_eligible),
      hasCriticalVitals: Boolean(r.has_critical_vitals),
      criticalFlags: Array.isArray(r.critical_flags) ? (r.critical_flags as string[]) : [],
      encounterStatus: (r.enc_status as AppointmentDto['encounterStatus']) ?? null,
      encounterId: r.enc_id ? String(r.enc_id) : null,
      createdAt: toIso(r.created_at),
    };
  }

  async listAppointments(filter: {
    queueDate?: string;
    doctorId?: string;
    status?: QueueStatus;
    patientId?: string;
  }): Promise<AppointmentDto[]> {
    const conds: string[] = [];
    const params: unknown[] = [];
    if (filter.queueDate) {
      params.push(filter.queueDate);
      conds.push(`a.queue_date = $${params.length}::date`);
    }
    if (filter.doctorId) {
      params.push(filter.doctorId);
      conds.push(`a.doctor_id = $${params.length}`);
    }
    if (filter.status) {
      params.push(filter.status);
      conds.push(`a.queue_status = $${params.length}`);
    }
    if (filter.patientId) {
      params.push(filter.patientId);
      conds.push(`a.patient_id = $${params.length}`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await this.pool.query(
      `${this.appointmentSelectSql} ${where}
       ORDER BY has_critical_vitals DESC, (a.priority_reason IS NOT NULL) DESC, a.token_number ASC NULLS LAST, a.scheduled_at ASC`,
      params
    );
    return res.rows.map((r) => this.mapAppointment(r));
  }

  async getTokenBoard(queueDate: string): Promise<TokenBoardDto> {
    const [settingsRes, rowsRes] = await Promise.all([
      this.pool.query('SELECT name, er_hotline FROM hospital_settings WHERE id = TRUE'),
      this.pool.query(
        `SELECT a.token_number, a.queue_status, (a.priority_reason IS NOT NULL) AS is_priority,
                u.full_name AS doctor_name, p.full_name AS patient_name, p.uhid AS patient_uhid
           FROM appointments a
           JOIN patients p ON p.id = a.patient_id
           JOIN users u ON u.id = a.doctor_id
          WHERE a.queue_date = $1::date
            AND a.token_number IS NOT NULL
            AND a.queue_status IN ('WAITING', 'CALLED', 'IN_CONSULT', 'HOLD')
          ORDER BY (a.priority_reason IS NOT NULL) DESC, a.token_number ASC`,
        [queueDate]
      ),
    ]);
    const toEntry = (r: Record<string, unknown>): TokenBoardDto['nowServing'][number] => ({
      tokenNumber: Number(r.token_number),
      doctorName: String(r.doctor_name),
      queueStatus: String(r.queue_status) as TokenBoardDto['nowServing'][number]['queueStatus'],
      isPriority: Boolean(r.is_priority),
      maskedLabel: maskTokenBoardLabel(String(r.patient_name), String(r.patient_uhid)),
    });
    const all = rowsRes.rows.map((r) => toEntry(r));
    const waiting = all.filter((e) => e.queueStatus === 'WAITING');
    return {
      hospitalName: String(settingsRes.rows[0]?.name ?? 'VitalCare Hospital'),
      erHotline: String(settingsRes.rows[0]?.er_hotline ?? '108'),
      queueDate,
      generatedAt: new Date().toISOString(),
      nowServing: all.filter((e) => e.queueStatus === 'CALLED' || e.queueStatus === 'IN_CONSULT'),
      upNext: waiting.slice(0, 10),
      upNextTotal: waiting.length,
      onHold: all.filter((e) => e.queueStatus === 'HOLD'),
    };
  }

  async getAppointmentById(id: string): Promise<AppointmentDto | null> {
    const res = await this.pool.query(`${this.appointmentSelectSql} WHERE a.id = $1`, [id]);
    return res.rows[0] ? this.mapAppointment(res.rows[0]) : null;
  }

  async createAppointment(
    input: CreateAppointment & { idempotencyKey?: string },
    actor: AuditEntryInput
  ): Promise<{ appointment: AppointmentDto; replayed: boolean }> {
    if (input.idempotencyKey) {
      const existing = await this.pool.query<{ id: string }>(
        'SELECT id FROM appointments WHERE idempotency_key = $1',
        [input.idempotencyKey]
      );
      if (existing.rows[0]) {
        const apt = await this.getAppointmentById(existing.rows[0].id);
        if (apt) return { appointment: apt, replayed: true };
      }
    }

    try {
      const id = await this.withTx(async (client) => {
        const queueDate = getIstDateString(input.scheduledAt);
        const tokenNumber = await this.nextSequence(client, `token_${input.doctorId}_${queueDate}`);
        const res = await client.query<{ id: string }>(
          `INSERT INTO appointments (patient_id, doctor_id, scheduled_at, duration_minutes, visit_source, priority_reason, queue_date, token_number, notes, idempotency_key, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7::date,$8,$9,$10,$11) RETURNING id`,
          [
            input.patientId,
            input.doctorId,
            input.scheduledAt,
            input.durationMinutes,
            input.visitSource,
            input.priorityReason ?? null,
            queueDate,
            tokenNumber,
            input.notes ?? null,
            input.idempotencyKey ?? null,
            actor.actorUserId,
          ]
        );
        const aptId = res.rows[0].id;
        await this.insertAudit(client, {
          ...actor,
          action: 'APPOINTMENT_CREATE',
          entityType: 'appointment',
          entityId: aptId,
          newValues: { doctorId: input.doctorId, patientId: input.patientId, tokenNumber, queueDate },
        });
        return aptId;
      });
      const apt = await this.getAppointmentById(id);
      if (!apt) throw new Error('Failed to load appointment');
      return { appointment: apt, replayed: false };
    } catch (err) {
      const code = getPgErrorCode(err);
      if (code === '23P01') {
        throw createDomainError(
          409,
          ERROR_CODES.SLOT_TAKEN,
          'This time slot is already booked for the selected doctor. Please pick another slot.'
        );
      }
      if (code === '23505' && input.idempotencyKey) {
        const existing = await this.pool.query<{ id: string }>(
          'SELECT id FROM appointments WHERE idempotency_key = $1',
          [input.idempotencyKey]
        );
        if (existing.rows[0]) {
          const apt = await this.getAppointmentById(existing.rows[0].id);
          if (apt) return { appointment: apt, replayed: true };
        }
      }
      throw err;
    }
  }

  async updateQueueStatus(
    id: string,
    status: QueueStatus,
    reason: string | undefined,
    actor: AuditEntryInput
  ): Promise<AppointmentDto> {
    await this.withTx(async (client) => {
      const old = await client.query<{ queue_status: string }>(
        'SELECT queue_status FROM appointments WHERE id = $1 FOR UPDATE',
        [id]
      );
      if (!old.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
      await client.query('UPDATE appointments SET queue_status = $1 WHERE id = $2', [status, id]);
      await this.insertAudit(client, {
        ...actor,
        action: 'QUEUE_STATUS_UPDATE',
        entityType: 'appointment',
        entityId: id,
        oldValues: { queueStatus: old.rows[0].queue_status },
        newValues: { queueStatus: status, reason: reason ?? null },
      });
    });
    const apt = await this.getAppointmentById(id);
    if (!apt) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
    return apt;
  }

  async bumpPriority(id: string, input: BumpPriority, actor: AuditEntryInput): Promise<AppointmentDto> {
    await this.withTx(async (client) => {
      const old = await client.query<{ priority_reason: string | null }>(
        'SELECT priority_reason FROM appointments WHERE id = $1 FOR UPDATE',
        [id]
      );
      if (!old.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
      await client.query(
        `UPDATE appointments SET priority_reason = $1, visit_source = 'PRIORITY',
           notes = CASE WHEN $2::text IS NULL THEN notes ELSE COALESCE(notes || ' | ', '') || 'Priority: ' || $2 END
         WHERE id = $3`,
        [input.priorityReason, input.notes ?? null, id]
      );
      await this.insertAudit(client, {
        ...actor,
        action: 'QUEUE_PRIORITY_BUMP',
        entityType: 'appointment',
        entityId: id,
        oldValues: { priorityReason: old.rows[0].priority_reason },
        newValues: { priorityReason: input.priorityReason, notes: input.notes ?? null },
      });
    });
    const apt = await this.getAppointmentById(id);
    if (!apt) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
    return apt;
  }

  private mapVitals(r: Record<string, unknown>): VitalsDto {
    const optNum = (v: unknown): number | undefined =>
      v === null || v === undefined ? undefined : Number(v);
    return {
      id: String(r.id),
      appointmentId: String(r.appointment_id),
      patientId: String(r.patient_id),
      systolic: optNum(r.systolic),
      diastolic: optNum(r.diastolic),
      pulse: optNum(r.pulse),
      spo2: optNum(r.spo2),
      tempF: optNum(r.temp_f),
      weightKg: optNum(r.weight_kg),
      heightCm: optNum(r.height_cm),
      respiratoryRate: optNum(r.respiratory_rate),
      isCritical: Boolean(r.is_critical),
      criticalFlags: Array.isArray(r.critical_flags) ? (r.critical_flags as string[]) : [],
      recordedByName: r.recorded_by_name ? String(r.recorded_by_name) : null,
      recordedAt: toIso(r.recorded_at),
    };
  }

  async listVitalsByPatient(patientId: string): Promise<VitalsDto[]> {
    const res = await this.pool.query(
      `SELECT v.*, u.full_name AS recorded_by_name
         FROM vitals_entries v LEFT JOIN users u ON u.id = v.recorded_by
        WHERE v.patient_id = $1 ORDER BY v.recorded_at DESC`,
      [patientId]
    );
    return res.rows.map((r) => this.mapVitals(r));
  }

  async listVitalsByAppointment(appointmentId: string): Promise<VitalsDto[]> {
    const res = await this.pool.query(
      `SELECT v.*, u.full_name AS recorded_by_name
         FROM vitals_entries v LEFT JOIN users u ON u.id = v.recorded_by
        WHERE v.appointment_id = $1 ORDER BY v.recorded_at DESC`,
      [appointmentId]
    );
    return res.rows.map((r) => this.mapVitals(r));
  }

  async recordVitals(input: RecordVitals, actor: AuditEntryInput): Promise<VitalsDto> {
    return this.withTx(async (client) => {
      const aptRes = await client.query<{ id: string; patient_id: string }>(
        'SELECT id, patient_id FROM appointments WHERE id = $1',
        [input.appointmentId]
      );
      if (!aptRes.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
      const flags = evaluateCriticalVitals(input);
      const res = await client.query(
        `INSERT INTO vitals_entries (appointment_id, patient_id, recorded_by, systolic, diastolic, pulse, spo2, temp_f, weight_kg, height_cm, respiratory_rate, is_critical, critical_flags)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [
          input.appointmentId,
          aptRes.rows[0].patient_id,
          actor.actorUserId,
          input.systolic ?? null,
          input.diastolic ?? null,
          input.pulse ?? null,
          input.spo2 ?? null,
          input.tempF ?? null,
          input.weightKg ?? null,
          input.heightCm ?? null,
          input.respiratoryRate ?? null,
          flags.length > 0,
          flags,
        ]
      );
      const r = res.rows[0];
      await this.insertAudit(client, {
        ...actor,
        action: 'VITALS_RECORD',
        entityType: 'vitals',
        entityId: String(r.id),
        newValues: { appointmentId: input.appointmentId, isCritical: flags.length > 0, criticalFlags: flags },
      });
      return {
        id: String(r.id),
        appointmentId: String(r.appointment_id),
        patientId: String(r.patient_id),
        systolic: r.systolic === null ? undefined : Number(r.systolic),
        diastolic: r.diastolic === null ? undefined : Number(r.diastolic),
        pulse: r.pulse === null ? undefined : Number(r.pulse),
        spo2: r.spo2 === null ? undefined : Number(r.spo2),
        tempF: r.temp_f === null ? undefined : Number(r.temp_f),
        weightKg: r.weight_kg === null ? undefined : Number(r.weight_kg),
        heightCm: r.height_cm === null ? undefined : Number(r.height_cm),
        respiratoryRate: r.respiratory_rate === null ? undefined : Number(r.respiratory_rate),
        isCritical: Boolean(r.is_critical),
        criticalFlags: flags,
        recordedByName: null,
        recordedAt: toIso(r.recorded_at),
      };
    });
  }

  private async hydrateEncounter(row: Record<string, unknown>): Promise<EncounterDto> {
    const id = String(row.id);
    const rxRes = await this.pool.query(
      `SELECT p.notes, i.*
         FROM prescriptions p
         LEFT JOIN prescription_items i ON i.prescription_id = p.id
        WHERE p.encounter_id = $1
        ORDER BY i.sort_order ASC`,
      [id]
    );
    const addRes = await this.pool.query(
      `SELECT a.*, u.full_name AS author_name
         FROM encounter_addenda a JOIN users u ON u.id = a.author_id
        WHERE a.encounter_id = $1 ORDER BY a.created_at ASC`,
      [id]
    );
    return {
      id,
      appointmentId: String(row.appointment_id),
      patientId: String(row.patient_id),
      doctorId: String(row.doctor_id),
      doctorName: String(row.doctor_name),
      doctorQualification: row.doctor_qual ? String(row.doctor_qual) : null,
      doctorNmcReg: row.doctor_nmc ? String(row.doctor_nmc) : null,
      chiefComplaint: row.chief_complaint ? String(row.chief_complaint) : null,
      clinicalNotes: row.clinical_notes ? String(row.clinical_notes) : null,
      diagnosis: row.diagnosis ? String(row.diagnosis) : null,
      advice: row.advice ? String(row.advice) : null,
      followUpDays: row.follow_up_days === null ? null : Number(row.follow_up_days),
      status: row.status as EncounterDto['status'],
      signedAt: row.signed_at ? toIso(row.signed_at) : null,
      rxNotes: rxRes.rows[0]?.notes ? String(rxRes.rows[0].notes) : null,
      items: rxRes.rows
        .filter((x) => x.medicine_name !== null && x.medicine_name !== undefined)
        .map((x) => ({
          medicineName: String(x.medicine_name),
          dosage: String(x.dosage),
          timingMorning: Boolean(x.timing_morning),
          timingAfternoon: Boolean(x.timing_afternoon),
          timingNight: Boolean(x.timing_night),
          foodTiming: x.food_timing as EncounterDto['items'][number]['foodTiming'],
          durationDays: Number(x.duration_days),
          instructions: x.instructions ? String(x.instructions) : undefined,
        })),
      addenda: addRes.rows.map((a) => ({
        id: String(a.id),
        encounterId: String(a.encounter_id),
        authorId: String(a.author_id),
        authorName: String(a.author_name),
        reason: String(a.reason),
        content: String(a.content),
        createdAt: toIso(a.created_at),
      })),
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    };
  }

  private readonly encounterSelectSql = `
    SELECT e.*, u.full_name AS doctor_name, u.qualification AS doctor_qual, u.nmc_reg_number AS doctor_nmc
      FROM encounters e JOIN users u ON u.id = e.doctor_id
  `;

  async getEncounterByAppointment(appointmentId: string): Promise<EncounterDto | null> {
    const res = await this.pool.query(`${this.encounterSelectSql} WHERE e.appointment_id = $1`, [appointmentId]);
    return res.rows[0] ? this.hydrateEncounter(res.rows[0]) : null;
  }

  async getEncounterById(encounterId: string): Promise<EncounterDto | null> {
    const res = await this.pool.query(`${this.encounterSelectSql} WHERE e.id = $1`, [encounterId]);
    return res.rows[0] ? this.hydrateEncounter(res.rows[0]) : null;
  }

  async listEncountersByPatient(patientId: string): Promise<EncounterDto[]> {
    const res = await this.pool.query(
      `${this.encounterSelectSql} WHERE e.patient_id = $1 ORDER BY e.created_at DESC`,
      [patientId]
    );
    return Promise.all(res.rows.map((r) => this.hydrateEncounter(r)));
  }

  async saveEncounterDraft(
    appointmentId: string,
    input: SaveEncounterDraft,
    actor: AuditEntryInput
  ): Promise<EncounterDto> {
    try {
      const encId = await this.withTx(async (client) => {
        const aptRes = await client.query<{ id: string; patient_id: string; doctor_id: string }>(
          'SELECT id, patient_id, doctor_id FROM appointments WHERE id = $1',
          [appointmentId]
        );
        if (!aptRes.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Appointment not found');
        const apt = aptRes.rows[0];
        const existing = await client.query<{ id: string; status: string }>(
          'SELECT id, status FROM encounters WHERE appointment_id = $1 FOR UPDATE',
          [appointmentId]
        );
        if (existing.rows[0]?.status === 'SIGNED') {
          throw createDomainError(
            409,
            ERROR_CODES.ENCOUNTER_LOCKED,
            'Signed encounters are locked and cannot be edited directly. Create an addendum instead.'
          );
        }
        let id: string;
        if (existing.rows[0]) {
          id = existing.rows[0].id;
          await client.query(
            `UPDATE encounters SET chief_complaint=$1, clinical_notes=$2, diagnosis=$3, advice=$4, follow_up_days=$5 WHERE id=$6`,
            [
              input.chiefComplaint ?? null,
              input.clinicalNotes ?? null,
              input.diagnosis ?? null,
              input.advice ?? null,
              input.followUpDays ?? null,
              id,
            ]
          );
        } else {
          const ins = await client.query<{ id: string }>(
            `INSERT INTO encounters (appointment_id, patient_id, doctor_id, chief_complaint, clinical_notes, diagnosis, advice, follow_up_days)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
            [
              apt.id,
              apt.patient_id,
              apt.doctor_id,
              input.chiefComplaint ?? null,
              input.clinicalNotes ?? null,
              input.diagnosis ?? null,
              input.advice ?? null,
              input.followUpDays ?? null,
            ]
          );
          id = ins.rows[0].id;
        }
        const rxRes = await client.query<{ id: string }>(
          `INSERT INTO prescriptions (encounter_id, patient_id, doctor_id, notes)
           VALUES ($1,$2,$3,$4)
           ON CONFLICT (encounter_id) DO UPDATE SET notes = EXCLUDED.notes
           RETURNING id`,
          [id, apt.patient_id, apt.doctor_id, input.rxNotes ?? null]
        );
        const rxId = rxRes.rows[0].id;
        await client.query('DELETE FROM prescription_items WHERE prescription_id = $1', [rxId]);
        for (let i = 0; i < input.items.length; i += 1) {
          const item = input.items[i];
          await client.query(
            `INSERT INTO prescription_items (prescription_id, medicine_name, dosage, timing_morning, timing_afternoon, timing_night, food_timing, duration_days, instructions, sort_order)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
            [
              rxId,
              item.medicineName,
              item.dosage,
              item.timingMorning,
              item.timingAfternoon,
              item.timingNight,
              item.foodTiming,
              item.durationDays,
              item.instructions ?? null,
              i,
            ]
          );
        }
        await this.insertAudit(client, {
          ...actor,
          action: 'ENCOUNTER_DRAFT_SAVE',
          entityType: 'encounter',
          entityId: id,
          newValues: { appointmentId, itemCount: input.items.length },
        });
        return id;
      });
      const enc = await this.getEncounterById(encId);
      if (!enc) throw new Error('Failed to load encounter');
      return enc;
    } catch (err) {
      if (getPgErrorCode(err) === '55000') {
        throw createDomainError(409, ERROR_CODES.ENCOUNTER_LOCKED, 'Signed encounter is immutable');
      }
      throw err;
    }
  }

  async signEncounter(encounterId: string, actor: AuditEntryInput): Promise<EncounterDto> {
    try {
      await this.withTx(async (client) => {
        const res = await client.query<{ appointment_id: string; status: string }>(
          'SELECT appointment_id, status FROM encounters WHERE id = $1 FOR UPDATE',
          [encounterId]
        );
        if (!res.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Encounter not found');
        if (res.rows[0].status === 'SIGNED') {
          throw createDomainError(409, ERROR_CODES.ENCOUNTER_LOCKED, 'Encounter is already signed and locked');
        }
        await client.query(`UPDATE encounters SET status = 'SIGNED', signed_at = now() WHERE id = $1`, [encounterId]);
        await client.query(`UPDATE appointments SET queue_status = 'DONE' WHERE id = $1`, [res.rows[0].appointment_id]);
        await this.insertAudit(client, {
          ...actor,
          action: 'ENCOUNTER_SIGN',
          entityType: 'encounter',
          entityId: encounterId,
          newValues: { status: 'SIGNED' },
        });
      });
      const enc = await this.getEncounterById(encounterId);
      if (!enc) throw new Error('Failed to load encounter');
      return enc;
    } catch (err) {
      if (getPgErrorCode(err) === '55000') {
        throw createDomainError(409, ERROR_CODES.ENCOUNTER_LOCKED, 'Encounter is already signed and locked');
      }
      throw err;
    }
  }

  async addEncounterAddendum(
    encounterId: string,
    input: CreateAddendum,
    actor: AuditEntryInput
  ): Promise<EncounterDto> {
    await this.withTx(async (client) => {
      const res = await client.query<{ status: string }>('SELECT status FROM encounters WHERE id = $1', [encounterId]);
      if (!res.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Encounter not found');
      if (res.rows[0].status !== 'SIGNED') {
        throw createDomainError(400, ERROR_CODES.BAD_REQUEST, 'Addenda are only for signed encounters');
      }
      const add = await client.query<{ id: string }>(
        'INSERT INTO encounter_addenda (encounter_id, author_id, reason, content) VALUES ($1,$2,$3,$4) RETURNING id',
        [encounterId, actor.actorUserId, input.reason, input.content]
      );
      await this.insertAudit(client, {
        ...actor,
        action: 'ENCOUNTER_ADDENDUM_ADD',
        entityType: 'encounter',
        entityId: encounterId,
        newValues: { addendumId: add.rows[0].id, reason: input.reason },
      });
    });
    const enc = await this.getEncounterById(encounterId);
    if (!enc) throw new Error('Failed to load encounter');
    return enc;
  }

  private async hydrateInvoice(r: Record<string, unknown>): Promise<InvoiceDto> {
    const id = String(r.id);
    const [payRes, refRes, repRes] = await Promise.all([
      this.pool.query(
        `SELECT pl.*, u.full_name AS rec_name FROM payment_legs pl LEFT JOIN users u ON u.id = pl.recorded_by WHERE pl.invoice_id = $1 ORDER BY pl.created_at ASC`,
        [id]
      ),
      this.pool.query(
        `SELECT rf.*, u.full_name AS app_name FROM refunds rf LEFT JOIN users u ON u.id = rf.approved_by WHERE rf.invoice_id = $1 ORDER BY rf.created_at ASC`,
        [id]
      ),
      this.pool.query('SELECT COUNT(*)::int AS cnt FROM receipt_reprints WHERE invoice_id = $1', [id]),
    ]);
    const total = num(r.total_inr);
    const paid = payRes.rows.reduce((s, p) => s + num(p.amount_inr), 0);
    const refunded = refRes.rows.reduce((s, rf) => s + num(rf.amount_inr), 0);
    return {
      id,
      receiptNumber: String(r.receipt_number),
      patientId: String(r.patient_id),
      patientUhid: String(r.p_uhid),
      patientName: String(r.p_name),
      patientPhone: r.p_phone ? String(r.p_phone) : null,
      appointmentId: r.appointment_id ? String(r.appointment_id) : null,
      lineItems: (r.line_items as InvoiceLineItem[]) ?? [],
      subtotalInr: num(r.subtotal_inr),
      discountInr: num(r.discount_inr),
      discountReason: r.discount_reason ? String(r.discount_reason) : null,
      totalInr: total,
      paidInr: Number(paid.toFixed(2)),
      refundedInr: Number(refunded.toFixed(2)),
      balanceInr: Number(Math.max(0, total - paid).toFixed(2)),
      status: r.status as InvoiceDto['status'],
      voidReason: r.void_reason ? String(r.void_reason) : null,
      voidedAt: r.voided_at ? toIso(r.voided_at) : null,
      reprintCount: Number(repRes.rows[0]?.cnt ?? 0),
      payments: payRes.rows.map((p) => ({
        id: String(p.id),
        invoiceId: id,
        method: p.method as InvoiceDto['payments'][number]['method'],
        amountInr: num(p.amount_inr),
        utrReference: p.utr_reference ? String(p.utr_reference) : null,
        recordedByName: p.rec_name ? String(p.rec_name) : null,
        createdAt: toIso(p.created_at),
      })),
      refunds: refRes.rows.map((rf) => ({
        id: String(rf.id),
        invoiceId: id,
        amountInr: num(rf.amount_inr),
        method: rf.method as InvoiceDto['refunds'][number]['method'],
        reason: String(rf.reason),
        approvedByName: rf.app_name ? String(rf.app_name) : null,
        createdAt: toIso(rf.created_at),
      })),
      createdByName: r.c_name ? String(r.c_name) : null,
      createdAt: toIso(r.created_at),
    };
  }

  private readonly invoiceSelectSql = `
    SELECT i.*, p.uhid AS p_uhid, p.full_name AS p_name, p.phone AS p_phone, u.full_name AS c_name
      FROM invoices i
      JOIN patients p ON p.id = i.patient_id
      LEFT JOIN users u ON u.id = i.created_by
  `;

  async listInvoices(
    filter: { patientId?: string; date?: string; status?: string },
    limit: number | null = 200
  ): Promise<InvoiceDto[]> {
    const conds: string[] = [];
    const params: unknown[] = [];
    if (filter.patientId) {
      params.push(filter.patientId);
      conds.push(`i.patient_id = $${params.length}`);
    }
    if (filter.status) {
      params.push(filter.status);
      conds.push(`i.status = $${params.length}`);
    }
    if (filter.date) {
      params.push(filter.date);
      conds.push(`(i.created_at AT TIME ZONE 'Asia/Kolkata')::date = $${params.length}::date`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const limitSql = limit === null ? '' : `LIMIT $${params.length + 1}`;
    if (limit !== null) params.push(limit);
    const res = await this.pool.query(`${this.invoiceSelectSql} ${where} ORDER BY i.created_at DESC ${limitSql}`, params);
    return Promise.all(res.rows.map((r) => this.hydrateInvoice(r)));
  }

  async getInvoiceById(id: string): Promise<InvoiceDto | null> {
    const res = await this.pool.query(`${this.invoiceSelectSql} WHERE i.id = $1`, [id]);
    return res.rows[0] ? this.hydrateInvoice(res.rows[0]) : null;
  }

  async createInvoice(
    input: CreateInvoice & { idempotencyKey?: string; actorMaxDiscountInr: number; actorRole: Role },
    actor: AuditEntryInput
  ): Promise<{ invoice: InvoiceDto; replayed: boolean }> {
    if (input.idempotencyKey) {
      const ex = await this.pool.query<{ id: string }>('SELECT id FROM invoices WHERE idempotency_key = $1', [
        input.idempotencyKey,
      ]);
      if (ex.rows[0]) {
        const inv = await this.getInvoiceById(ex.rows[0].id);
        if (inv) return { invoice: inv, replayed: true };
      }
    }
    if (input.actorRole !== 'ADMIN' && input.discountInr > input.actorMaxDiscountInr) {
      throw createDomainError(
        403,
        ERROR_CODES.DISCOUNT_LIMIT_EXCEEDED,
        `Discount exceeds your role limit of ₹${input.actorMaxDiscountInr}. Ask an Admin to approve.`
      );
    }

    const id = await this.withTx(async (client) => {
      const sRes = await client.query('SELECT receipt_prefix FROM hospital_settings WHERE id = TRUE');
      const prefix = String(sRes.rows[0]?.receipt_prefix ?? 'RCP');
      const year = new Date().getUTCFullYear();
      const seq = await this.nextSequence(client, `receipt_${year}`);
      const receiptNumber = formatReceiptNumber(prefix, year, seq);
      const subtotal = Number(input.lineItems.reduce((s, i) => s + i.amountInr, 0).toFixed(2));
      const total = Number((subtotal - input.discountInr).toFixed(2));
      const paid = input.payments.reduce((s, p) => s + p.amountInr, 0);
      const status = paid >= total - 0.01 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'UNPAID';

      const ins = await client.query<{ id: string }>(
        `INSERT INTO invoices (receipt_number, patient_id, appointment_id, line_items, subtotal_inr, discount_inr, discount_reason, total_inr, status, idempotency_key, created_by)
         VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [
          receiptNumber,
          input.patientId,
          input.appointmentId ?? null,
          JSON.stringify(input.lineItems),
          subtotal,
          input.discountInr,
          input.discountReason ?? null,
          total,
          status,
          input.idempotencyKey ?? null,
          actor.actorUserId,
        ]
      );
      const invId = ins.rows[0].id;
      for (const p of input.payments) {
        await client.query(
          `INSERT INTO payment_legs (invoice_id, method, amount_inr, utr_reference, recorded_by) VALUES ($1,$2,$3,$4,$5)`,
          [invId, p.method, p.amountInr, p.utrReference ?? null, actor.actorUserId]
        );
      }
      await this.insertAudit(client, {
        ...actor,
        action: 'INVOICE_CREATE',
        entityType: 'invoice',
        entityId: invId,
        newValues: { receiptNumber, totalInr: total, status },
      });
      return invId;
    });
    const inv = await this.getInvoiceById(id);
    if (!inv) throw new Error('Failed to load invoice');
    return { invoice: inv, replayed: false };
  }

  async addPaymentLeg(invoiceId: string, input: CreatePaymentLeg, actor: AuditEntryInput): Promise<InvoiceDto> {
    await this.withTx(async (client) => {
      const invRes = await client.query('SELECT total_inr, voided_at FROM invoices WHERE id = $1 FOR UPDATE', [invoiceId]);
      if (!invRes.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Invoice not found');
      if (invRes.rows[0].voided_at) throw createDomainError(409, ERROR_CODES.RECEIPT_IMMUTABLE, 'Cannot pay a voided receipt');
      const paidRes = await client.query<{ sum: string }>(
        'SELECT COALESCE(SUM(amount_inr),0) AS sum FROM payment_legs WHERE invoice_id = $1',
        [invoiceId]
      );
      const total = num(invRes.rows[0].total_inr);
      const alreadyPaid = num(paidRes.rows[0].sum);
      if (alreadyPaid + input.amountInr > total + 0.01) {
        throw createDomainError(400, ERROR_CODES.BAD_REQUEST, 'Payment exceeds remaining balance');
      }
      await client.query(
        'INSERT INTO payment_legs (invoice_id, method, amount_inr, utr_reference, recorded_by) VALUES ($1,$2,$3,$4,$5)',
        [invoiceId, input.method, input.amountInr, input.utrReference ?? null, actor.actorUserId]
      );
      const nextStatus = alreadyPaid + input.amountInr >= total - 0.01 ? 'PAID' : 'PARTIAL';
      await client.query('UPDATE invoices SET status = $1 WHERE id = $2', [nextStatus, invoiceId]);
      await this.insertAudit(client, {
        ...actor,
        action: 'PAYMENT_ADD',
        entityType: 'invoice',
        entityId: invoiceId,
        newValues: { method: input.method, amountInr: input.amountInr, utrReference: input.utrReference ?? null },
      });
    });
    const inv = await this.getInvoiceById(invoiceId);
    if (!inv) throw new Error('Failed to load invoice');
    return inv;
  }

  async voidInvoice(invoiceId: string, reason: string, actor: AuditEntryInput): Promise<InvoiceDto> {
    await this.withTx(async (client) => {
      const old = await client.query('SELECT status, voided_at FROM invoices WHERE id = $1 FOR UPDATE', [invoiceId]);
      if (!old.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Invoice not found');
      if (old.rows[0].voided_at) throw createDomainError(409, ERROR_CODES.RECEIPT_IMMUTABLE, 'Receipt already voided');
      await client.query(
        `UPDATE invoices SET status = 'WAIVED', void_reason = $1, voided_by = $2, voided_at = now() WHERE id = $3`,
        [reason, actor.actorUserId, invoiceId]
      );
      await this.insertAudit(client, {
        ...actor,
        action: 'INVOICE_VOID',
        entityType: 'invoice',
        entityId: invoiceId,
        oldValues: { status: old.rows[0].status },
        newValues: { status: 'WAIVED', voidReason: reason },
      });
    });
    const inv = await this.getInvoiceById(invoiceId);
    if (!inv) throw new Error('Failed to load invoice');
    return inv;
  }

  async refundInvoice(invoiceId: string, input: CreateRefund, actor: AuditEntryInput): Promise<InvoiceDto> {
    await this.withTx(async (client) => {
      const invRes = await client.query('SELECT id FROM invoices WHERE id = $1 FOR UPDATE', [invoiceId]);
      if (!invRes.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Invoice not found');
      const paidRes = await client.query<{ sum: string }>('SELECT COALESCE(SUM(amount_inr),0) AS sum FROM payment_legs WHERE invoice_id = $1', [invoiceId]);
      const refRes = await client.query<{ sum: string }>('SELECT COALESCE(SUM(amount_inr),0) AS sum FROM refunds WHERE invoice_id = $1', [invoiceId]);
      const paid = num(paidRes.rows[0].sum);
      const refunded = num(refRes.rows[0].sum);
      if (input.amountInr > paid - refunded + 0.01) {
        throw createDomainError(400, ERROR_CODES.BAD_REQUEST, 'Refund exceeds refundable paid balance');
      }
      await client.query(
        'INSERT INTO refunds (invoice_id, amount_inr, method, reason, approved_by) VALUES ($1,$2,$3,$4,$5)',
        [invoiceId, input.amountInr, input.method, input.reason, actor.actorUserId]
      );
      if (refunded + input.amountInr >= paid - 0.01) {
        await client.query(`UPDATE invoices SET status = 'REFUNDED' WHERE id = $1`, [invoiceId]);
      }
      await this.insertAudit(client, {
        ...actor,
        action: 'INVOICE_REFUND',
        entityType: 'invoice',
        entityId: invoiceId,
        newValues: { amountInr: input.amountInr, method: input.method, reason: input.reason },
      });
    });
    const inv = await this.getInvoiceById(invoiceId);
    if (!inv) throw new Error('Failed to load invoice');
    return inv;
  }

  async recordReceiptReprint(invoiceId: string, actor: AuditEntryInput): Promise<InvoiceDto> {
    await this.withTx(async (client) => {
      const ex = await client.query('SELECT id FROM invoices WHERE id = $1', [invoiceId]);
      if (!ex.rows[0]) throw createDomainError(404, ERROR_CODES.NOT_FOUND, 'Invoice not found');
      await client.query('INSERT INTO receipt_reprints (invoice_id, reprinted_by) VALUES ($1,$2)', [
        invoiceId,
        actor.actorUserId,
      ]);
      await this.insertAudit(client, {
        ...actor,
        action: 'RECEIPT_REPRINT',
        entityType: 'invoice',
        entityId: invoiceId,
      });
    });
    const inv = await this.getInvoiceById(invoiceId);
    if (!inv) throw new Error('Failed to load invoice');
    return inv;
  }

  async getCashDrawerReport(date: string): Promise<CashDrawerReportDto> {
    const dayInvoices = await this.listInvoices({ date }, null);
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
      for (const r of inv.refunds) totalRefundsInr += r.amountInr;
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
    await this.insertAudit(this.pool, entry);
  }

  async listAuditLogs(filter: { entityType?: string; action?: string; limit: number }): Promise<AuditLogDto[]> {
    const conds: string[] = [];
    const params: unknown[] = [];
    if (filter.entityType) {
      params.push(filter.entityType);
      conds.push(`a.entity_type = $${params.length}`);
    }
    if (filter.action) {
      params.push(filter.action);
      conds.push(`a.action = $${params.length}`);
    }
    params.push(filter.limit);
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await this.pool.query(
      `SELECT a.*, u.full_name AS actor_name
         FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
        ${where} ORDER BY a.created_at DESC LIMIT $${params.length}`,
      params
    );
    return res.rows.map((r) => ({
      id: Number(r.id),
      actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
      actorName: r.actor_name ? String(r.actor_name) : null,
      action: String(r.action),
      entityType: String(r.entity_type),
      entityId: r.entity_id ? String(r.entity_id) : null,
      oldValues: (r.old_values as Record<string, unknown>) ?? null,
      newValues: (r.new_values as Record<string, unknown>) ?? null,
      requestId: r.request_id ? String(r.request_id) : null,
      createdAt: toIso(r.created_at),
    }));
  }
}
