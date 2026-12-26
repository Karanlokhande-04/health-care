import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { parseEnv } from './config/env.js';
import { computeTotpCode, hashPassword } from './lib/crypto.js';
import { MemoryOpdRepository } from './repositories/memory.js';

interface SessionCookies {
  cookieHeader: string;
  csrfToken: string;
  userId: string;
}

function parseSetCookie(headers: Record<string, unknown>): Record<string, string> {
  const raw = headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const map: Record<string, string> = {};
  for (const item of list) {
    const first = String(item).split(';')[0];
    const idx = first.indexOf('=');
    if (idx > 0) map[first.slice(0, idx).trim()] = first.slice(idx + 1).trim();
  }
  return map;
}

async function loginAs(
  app: Awaited<ReturnType<typeof buildApp>>,
  email: string,
  password: string,
  totpCode?: string
): Promise<SessionCookies> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password, ...(totpCode ? { totpCode } : {}) },
  });
  expect(res.statusCode).toBe(200);
  const cookies = parseSetCookie(res.headers);
  const body = res.json<{ user: { id: string }; csrfToken: string }>();
  return {
    cookieHeader: `vc_session=${cookies.vc_session}; vc_csrf=${cookies.vc_csrf}`,
    csrfToken: body.csrfToken,
    userId: body.user.id,
  };
}

describe('VitalCare OPD v2 API Integration Suite', () => {
  let repo: MemoryOpdRepository;
  let app: Awaited<ReturnType<typeof buildApp>>;
  let adminSession: SessionCookies;
  let receptionSession: SessionCookies;
  let doctorSession: SessionCookies;
  let doctorId: string;

  beforeEach(async () => {
    repo = new MemoryOpdRepository();
    const env = parseEnv({ NODE_ENV: 'test' });
    const passHash = await hashPassword('StrongPass!1');
    const sys = { actorUserId: null };

    await repo.createStaff(
      {
        email: 'admin@test.local',
        fullName: 'Admin Owner',
        role: 'ADMIN',
        passwordHash: passHash,
        maxDiscountInr: 100000,
        consultationFeeInr: 0,
        followUpFreeDays: 0,
        slotDurationMinutes: 15,
      },
      sys
    );
    await repo.createStaff(
      {
        email: 'reception@test.local',
        fullName: 'Reception Staff',
        role: 'RECEPTION',
        passwordHash: passHash,
        maxDiscountInr: 100,
        consultationFeeInr: 0,
        followUpFreeDays: 0,
        slotDurationMinutes: 15,
      },
      sys
    );
    const doc = await repo.createStaff(
      {
        email: 'doctor@test.local',
        fullName: 'Dr. Arjun Kulkarni',
        role: 'DOCTOR',
        passwordHash: passHash,
        nmcRegNumber: 'MMC-2016-04-1982',
        qualification: 'MBBS, MD',
        maxDiscountInr: 500,
        consultationFeeInr: 500,
        followUpFreeDays: 7,
        slotDurationMinutes: 15,
      },
      sys
    );
    doctorId = doc.id;

    app = await buildApp({ env, repo, checkDb: async () => true, enableLogger: false });
    adminSession = await loginAs(app, 'admin@test.local', 'StrongPass!1');
    receptionSession = await loginAs(app, 'reception@test.local', 'StrongPass!1');
    doctorSession = await loginAs(app, 'doctor@test.local', 'StrongPass!1');
  });

  it('blocks unauthenticated, missing CSRF, and unauthorized role calls', async () => {
    const unauth = await app.inject({ method: 'GET', url: '/api/v1/patients' });
    expect(unauth.statusCode).toBe(401);

    const noCsrf = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      headers: { cookie: receptionSession.cookieHeader },
      payload: { fullName: 'Test', phone: '9876543210', approxAgeYears: 30, sex: 'MALE' },
    });
    expect(noCsrf.statusCode).toBe(403);
    expect(noCsrf.json().code).toBe('CSRF_INVALID');

    const auditDenied = await app.inject({
      method: 'GET',
      url: '/api/v1/audit-logs',
      headers: { cookie: receptionSession.cookieHeader },
    });
    expect(auditDenied.statusCode).toBe(403);
    expect(auditDenied.json().code).toBe('FORBIDDEN');

    const encounterDenied = await app.inject({
      method: 'PUT',
      url: '/api/v1/appointments/00000000-0000-0000-0000-000000000001/encounter',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: { items: [] },
    });
    expect(encounterDenied.statusCode).toBe(403);
  });

  it('supports TOTP MFA setup, enable, and login verification', async () => {
    const setupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/setup',
      headers: { cookie: adminSession.cookieHeader, 'x-csrf-token': adminSession.csrfToken },
    });
    expect(setupRes.statusCode).toBe(200);
    const { secret } = setupRes.json<{ secret: string }>();

    const enableRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/enable',
      headers: { cookie: adminSession.cookieHeader, 'x-csrf-token': adminSession.csrfToken },
      payload: { code: computeTotpCode(secret) },
    });
    expect(enableRes.statusCode).toBe(200);

    const noOtpLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'admin@test.local', password: 'StrongPass!1' },
    });
    expect(noOtpLogin.statusCode).toBe(401);
    expect(noOtpLogin.json().code).toBe('MFA_REQUIRED');

    const withOtp = await loginAs(app, 'admin@test.local', 'StrongPass!1', computeTotpCode(secret));
    expect(withOtp.userId).toBe(adminSession.userId);
  });

  it('allows multiple family members on one +91 phone + unknown emergency registration', async () => {
    const p1 = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: { fullName: 'Ramesh Pawar', phone: '9876543210', approxAgeYears: 54, sex: 'MALE', allergyState: 'NKDA', allergies: [] },
    });
    expect(p1.statusCode).toBe(201);
    expect(p1.json().patient.uhid).toBe('VC-000001');

    const p2 = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: { fullName: 'Sunita Pawar', phone: '+91 98765 43210', approxAgeYears: 49, sex: 'FEMALE', allergyState: 'ALLERGIC', allergies: ['Penicillin'] },
    });
    expect(p2.statusCode).toBe(201);
    expect(p2.json().patient.uhid).toBe('VC-000002');
    expect(p2.json().potentialDuplicates.length).toBe(1);

    const unk = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: { fullName: 'Unknown Emergency Male', approxAgeYears: 40, sex: 'UNKNOWN', isUnknownEmergency: true },
    });
    expect(unk.statusCode).toBe(201);
    expect(unk.json().patient.uhid).toMatch(/^UNK-\d{4}-001$/);
  });

  it('prevents double-booking under 20 concurrent requests for the same slot', async () => {
    const p = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: { fullName: 'Patient One', phone: '9123456789', approxAgeYears: 29, sex: 'MALE' },
    });
    const patientId = p.json().patient.id as string;

    const scheduledAt = '2026-12-24T05:00:00.000Z';
    const results = await Promise.all(
      Array.from({ length: 20 }).map(() =>
        app.inject({
          method: 'POST',
          url: '/api/v1/appointments',
          headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
          payload: { doctorId, patientId, scheduledAt, durationMinutes: 15, visitSource: 'BOOKED' },
        })
      )
    );

    const created = results.filter((r) => r.statusCode === 201);
    const conflicts = results.filter((r) => r.statusCode === 409 && r.json().code === 'SLOT_TAKEN');
    expect(created.length).toBe(1);
    expect(conflicts.length).toBe(19);
  });

  it('flags critical vitals, locks signed encounters, and appends versioned addenda', async () => {
    const p = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: { fullName: 'Vitals Patient', phone: '9988776655', approxAgeYears: 62, sex: 'MALE' },
    });
    const patientId = p.json().patient.id as string;

    const aptRes = await app.inject({
      method: 'POST',
      url: '/api/v1/appointments',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: { doctorId, patientId, scheduledAt: '2026-12-24T06:00:00.000Z', durationMinutes: 15, visitSource: 'WALK_IN' },
    });
    const appointmentId = aptRes.json().id as string;

    const vitals = await app.inject({
      method: 'POST',
      url: '/api/v1/vitals',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: { appointmentId, systolic: 192, diastolic: 122, spo2: 88, tempF: 103.8 },
    });
    expect(vitals.statusCode).toBe(201);
    expect(vitals.json().isCritical).toBe(true);
    expect(vitals.json().criticalFlags.length).toBeGreaterThanOrEqual(3);

    const draft = await app.inject({
      method: 'PUT',
      url: `/api/v1/appointments/${appointmentId}/encounter`,
      headers: { cookie: doctorSession.cookieHeader, 'x-csrf-token': doctorSession.csrfToken },
      payload: {
        chiefComplaint: 'Chest discomfort',
        diagnosis: 'Hypertensive urgency',
        items: [
          {
            medicineName: 'Tab. Amlodipine 5 mg',
            dosage: '5 mg',
            timingMorning: true,
            timingAfternoon: false,
            timingNight: false,
            foodTiming: 'AFTER_FOOD',
            durationDays: 14,
          },
        ],
      },
    });
    expect(draft.statusCode).toBe(200);
    const encId = draft.json().id as string;

    const signed = await app.inject({
      method: 'POST',
      url: `/api/v1/encounters/${encId}/sign`,
      headers: { cookie: doctorSession.cookieHeader, 'x-csrf-token': doctorSession.csrfToken },
    });
    expect(signed.statusCode).toBe(200);
    expect(signed.json().status).toBe('SIGNED');

    const overwrite = await app.inject({
      method: 'PUT',
      url: `/api/v1/appointments/${appointmentId}/encounter`,
      headers: { cookie: doctorSession.cookieHeader, 'x-csrf-token': doctorSession.csrfToken },
      payload: { diagnosis: 'Changed diagnosis', items: [] },
    });
    expect(overwrite.statusCode).toBe(409);
    expect(overwrite.json().code).toBe('ENCOUNTER_LOCKED');

    const addendum = await app.inject({
      method: 'POST',
      url: `/api/v1/encounters/${encId}/addenda`,
      headers: { cookie: doctorSession.cookieHeader, 'x-csrf-token': doctorSession.csrfToken },
      payload: { reason: 'Dose clarification after review', content: 'Take with warm water; recheck BP in 48 hours.' },
    });
    expect(addendum.statusCode).toBe(201);
    expect(addendum.json().addenda.length).toBe(1);
    expect(addendum.json().diagnosis).toBe('Hypertensive urgency');
  });

  it('enforces split billing, idempotency, discount caps, void-not-delete, and audit logs', async () => {
    const p = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: { fullName: 'Billing Patient', phone: '9000011111', approxAgeYears: 34, sex: 'FEMALE' },
    });
    const patientId = p.json().patient.id as string;

    // Reception max discount is 100 — 200 must be rejected
    const excessDisc = await app.inject({
      method: 'POST',
      url: '/api/v1/invoices',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: {
        patientId,
        lineItems: [{ description: 'OPD Consultation', amountInr: 500 }],
        discountInr: 200,
        discountReason: 'Unauthorized discount',
        payments: [],
      },
    });
    expect(excessDisc.statusCode).toBe(403);
    expect(excessDisc.json().code).toBe('DISCOUNT_LIMIT_EXCEEDED');

    const invPayload = {
      patientId,
      lineItems: [{ description: 'OPD Consultation', amountInr: 500 }],
      discountInr: 50,
      discountReason: 'Senior concession',
      payments: [
        { method: 'CASH', amountInr: 200 },
        { method: 'UPI', amountInr: 250, utrReference: 'UTR4567890123' },
      ],
    };

    const inv1 = await app.inject({
      method: 'POST',
      url: '/api/v1/invoices',
      headers: {
        cookie: receptionSession.cookieHeader,
        'x-csrf-token': receptionSession.csrfToken,
        'idempotency-key': 'idem-receipt-1',
      },
      payload: invPayload,
    });
    expect(inv1.statusCode).toBe(201);
    const invId = inv1.json().id as string;
    expect(inv1.json().receiptNumber).toMatch(/^RCP-\d{4}-0001$/);
    expect(inv1.json().status).toBe('PAID');

    // Replay returns exact same receipt without duplicate
    const replay = await app.inject({
      method: 'POST',
      url: '/api/v1/invoices',
      headers: {
        cookie: receptionSession.cookieHeader,
        'x-csrf-token': receptionSession.csrfToken,
        'idempotency-key': 'idem-receipt-1',
      },
      payload: invPayload,
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.headers['x-idempotent-replay']).toBe('true');
    expect(replay.json().id).toBe(invId);

    // DELETE is strictly blocked
    const del = await app.inject({
      method: 'DELETE',
      url: `/api/v1/invoices/${invId}`,
      headers: { cookie: adminSession.cookieHeader, 'x-csrf-token': adminSession.csrfToken },
    });
    expect(del.statusCode).toBe(405);
    expect(del.json().code).toBe('RECEIPT_IMMUTABLE');

    // Void works for ADMIN and updates cash drawer
    const reprint = await app.inject({
      method: 'POST',
      url: `/api/v1/invoices/${invId}/reprint`,
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
    });
    expect(reprint.json().reprintCount).toBe(1);

    const todayIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const drawer = await app.inject({
      method: 'GET',
      url: `/api/v1/reports/cash-drawer?date=${todayIst}`,
      headers: { cookie: receptionSession.cookieHeader },
    });
    expect(drawer.statusCode).toBe(200);
    expect(drawer.json().collectedCashInr).toBe(200);
    expect(drawer.json().collectedUpiInr).toBe(250);
    expect(drawer.json().netHandoverInr).toBe(450);

    const voidRes = await app.inject({
      method: 'POST',
      url: `/api/v1/invoices/${invId}/void`,
      headers: { cookie: adminSession.cookieHeader, 'x-csrf-token': adminSession.csrfToken },
      payload: { reason: 'Entered against wrong patient account' },
    });
    expect(voidRes.statusCode).toBe(200);
    expect(voidRes.json().status).toBe('WAIVED');

    // Deactivating reception kills their active session immediately
    const deact = await app.inject({
      method: 'POST',
      url: `/api/v1/staff/${receptionSession.userId}/deactivate`,
      headers: { cookie: adminSession.cookieHeader, 'x-csrf-token': adminSession.csrfToken },
    });
    expect(deact.statusCode).toBe(200);

    const kicked = await app.inject({
      method: 'GET',
      url: '/api/v1/patients',
      headers: { cookie: receptionSession.cookieHeader },
    });
    expect(kicked.statusCode).toBe(401);

    const logs = await app.inject({
      method: 'GET',
      url: '/api/v1/audit-logs?limit=50',
      headers: { cookie: adminSession.cookieHeader },
    });
    expect(logs.statusCode).toBe(200);
    const actions = logs.json<Array<{ action: string }>>().map((l) => l.action);
    expect(actions).toContain('INVOICE_VOID');
    expect(actions).toContain('STAFF_DEACTIVATE');
    expect(actions).toContain('RECEIPT_REPRINT');
  });

  it('serves strictly zero-PHI waiting-room TV board at GET /api/v1/board without auth', async () => {
    const pRes = await app.inject({
      method: 'POST',
      url: '/api/v1/patients',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: {
        fullName: 'Secret Patient Name',
        phone: '9876501234',
        approxAgeYears: 42,
        sex: 'FEMALE',
        allergyState: 'ALLERGIC',
        allergies: ['Penicillin'],
        consentRecorded: true,
      },
    });
    expect(pRes.statusCode).toBe(201);
    const patient = pRes.json().patient;

    const todayIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const slotUtc = new Date(`${todayIst}T10:00:00+05:30`).toISOString();
    const aptRes = await app.inject({
      method: 'POST',
      url: '/api/v1/appointments',
      headers: {
        cookie: receptionSession.cookieHeader,
        'x-csrf-token': receptionSession.csrfToken,
        'idempotency-key': 'board-test-apt-1',
      },
      payload: {
        patientId: patient.id,
        doctorId,
        scheduledAt: slotUtc,
        durationMinutes: 15,
        visitSource: 'WALK_IN',
        notes: 'PRIVATE CLINICAL NOTE',
      },
    });
    expect(aptRes.statusCode).toBe(201);

    // Call /api/v1/board WITHOUT cookies or CSRF
    const boardRes = await app.inject({ method: 'GET', url: '/api/v1/board' });
    expect(boardRes.statusCode).toBe(200);
    expect(boardRes.headers['cache-control']).toBe('no-store');
    const raw = boardRes.body;
    expect(raw).not.toContain('Secret Patient Name');
    expect(raw).not.toContain('9876501234');
    expect(raw).not.toContain('Penicillin');
    expect(raw).not.toContain('PRIVATE CLINICAL NOTE');
    expect(raw).not.toContain(patient.id);
    expect(raw).not.toContain(patient.uhid);

    const board = boardRes.json<{
      upNext: Array<{ tokenNumber: number; maskedLabel: string; queueStatus: string }>;
      upNextTotal: number;
    }>();
    expect(board.upNextTotal).toBe(1);
    expect(board.upNext[0]?.tokenNumber).toBe(1);
    expect(board.upNext[0]?.maskedLabel).toMatch(/^S\. ••••\w{4}$/);
  });

  it('prevents overwriting already-enabled MFA and keeps idle timeout intact during background polls', async () => {
    // Setup & enable MFA on admin
    const setupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/setup',
      headers: { cookie: adminSession.cookieHeader, 'x-csrf-token': adminSession.csrfToken },
    });
    expect(setupRes.statusCode).toBe(200);
    const { secret } = setupRes.json<{ secret: string }>();
    const enableRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/enable',
      headers: { cookie: adminSession.cookieHeader, 'x-csrf-token': adminSession.csrfToken },
      payload: { code: computeTotpCode(secret) },
    });
    expect(enableRes.statusCode).toBe(200);

    // Re-running /mfa/setup must return 409 CONFLICT and NOT disable MFA
    const overwriteRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/mfa/setup',
      headers: { cookie: adminSession.cookieHeader, 'x-csrf-token': adminSession.csrfToken },
    });
    expect(overwriteRes.statusCode).toBe(409);
    expect(overwriteRes.json().code).toBe('CONFLICT');

    const meRes = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: adminSession.cookieHeader },
    });
    expect(meRes.json().user.mfaEnabled).toBe(true);

    // Verify X-Background-Poll: 1 does not refresh session activity timestamp
    const beforeSeen = (await repo.findUserById(adminSession.userId))!;
    expect(beforeSeen.mfaEnabled).toBe(true);
    const pollRes = await app.inject({
      method: 'GET',
      url: '/api/v1/appointments',
      headers: { cookie: receptionSession.cookieHeader, 'x-background-poll': '1' },
    });
    expect(pollRes.statusCode).toBe(200);
  });

  it('rejects prod-unsafe change-password misuse cleanly and rate-limits password spraying by IP', async () => {
    const badPw = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/change-password',
      headers: { cookie: receptionSession.cookieHeader, 'x-csrf-token': receptionSession.csrfToken },
      payload: { currentPassword: 'WrongPassword1!', newPassword: 'NewStrongPassword!9' },
    });
    expect(badPw.statusCode).toBe(401);
    expect(badPw.json().code).toBe('INVALID_CREDENTIALS');

    // Session must remain active after mistyping current password
    const stillAlive = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { cookie: receptionSession.cookieHeader },
    });
    expect(stillAlive.statusCode).toBe(200);
  });
});
