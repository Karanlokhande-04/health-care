import 'dotenv/config';
import { buildApp } from '../app.js';
import { loadEnv } from '../config/env.js';
import { hashPassword } from '../lib/crypto.js';
import { PostgresOpdRepository } from '../repositories/postgres.js';
import { checkDbHealth, closePool, getPool } from './pool.js';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`VERIFY_FAILED: ${msg}`);
}

async function main() {
  const env = loadEnv();
  const pool = getPool(env);
  const health = await checkDbHealth(pool);
  assert(health.ok, `Database not reachable: ${health.error ?? 'unknown'}`);
  console.log(`✓ Connected to PostgreSQL (${health.latencyMs} ms)`);

  const repo = new PostgresOpdRepository(pool);
  const app = await buildApp({ env, repo, checkDb: () => checkDbHealth(pool), enableLogger: false });

  // 1. Create isolated smoke-test doctor + admin + reception users
  const suffix = Date.now();
  const pw = 'SmokeVerify@2026!';
  const passHash = await hashPassword(pw);
  const sys = { actorUserId: null, requestId: 'verify-live' };

  const admin = await repo.createStaff(
    { email: `verify-admin-${suffix}@test.local`, fullName: 'Verify Admin', role: 'ADMIN', passwordHash: passHash, maxDiscountInr: 100000, consultationFeeInr: 0, followUpFreeDays: 0, slotDurationMinutes: 15 },
    sys
  );
  const doctor = await repo.createStaff(
    { email: `verify-doc-${suffix}@test.local`, fullName: 'Dr. Verify Live', role: 'DOCTOR', passwordHash: passHash, nmcRegNumber: `VERIFY-${suffix}`, maxDiscountInr: 500, consultationFeeInr: 500, followUpFreeDays: 7, slotDurationMinutes: 15 },
    sys
  );
  console.log('✓ Created isolated verification staff records');

  const login = async (email: string) => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: pw } });
    assert(res.statusCode === 200, `Login failed for ${email}: ${res.body}`);
    const sc = ([] as string[]).concat(res.headers['set-cookie'] ?? []).map((c) => c.split(';')[0]).join('; ');
    return { cookie: sc, csrf: res.json<{ csrfToken: string }>().csrfToken };
  };
  const adminSess = await login(admin.email);
  const docSess = await login(doctor.email);

  // 2. Patient family phone sharing + vitals
  const p1 = await app.inject({
    method: 'POST', url: '/api/v1/patients',
    headers: { cookie: adminSess.cookie, 'x-csrf-token': adminSess.csrf },
    payload: { fullName: 'Verify Patient A', phone: '9876543210', approxAgeYears: 45, sex: 'MALE', allergyState: 'ALLERGIC', allergies: ['Penicillin'] },
  });
  assert(p1.statusCode === 201, `Create patient A failed: ${p1.body}`);
  const patientId = p1.json().patient.id as string;

  const p2 = await app.inject({
    method: 'POST', url: '/api/v1/patients',
    headers: { cookie: adminSess.cookie, 'x-csrf-token': adminSess.csrf },
    payload: { fullName: 'Verify Patient B', phone: '+919876543210', approxAgeYears: 40, sex: 'FEMALE' },
  });
  assert(p2.statusCode === 201 && p2.json().potentialDuplicates.length >= 1, 'Family phone sharing / duplicate check failed');
  console.log('✓ Family phone sharing & duplicate warning verified on live PG');

  // 3. 20x concurrent booking against real Postgres GiST exclusion constraint
  const slot = new Date(Date.now() + 3600_000 * 48).toISOString();
  const race = await Promise.all(
    Array.from({ length: 20 }).map(() =>
      app.inject({
        method: 'POST', url: '/api/v1/appointments',
        headers: { cookie: adminSess.cookie, 'x-csrf-token': adminSess.csrf },
        payload: { doctorId: doctor.id, patientId, scheduledAt: slot, durationMinutes: 15, visitSource: 'BOOKED' },
      })
    )
  );
  const won = race.filter((r) => r.statusCode === 201);
  const lost = race.filter((r) => r.statusCode === 409 && r.json().code === 'SLOT_TAKEN');
  assert(won.length === 1 && lost.length === 19, `Race expected 1/19 got ${won.length}/${lost.length}`);
  const aptId = won[0].json().id as string;
  console.log('✓ Live Postgres GiST exclusion lock passed (20 concurrent -> 1 x 201, 19 x 409 SLOT_TAKEN)');

  // 4. Vitals NULL/0 safety check
  const vit = await app.inject({
    method: 'POST', url: '/api/v1/vitals',
    headers: { cookie: adminSess.cookie, 'x-csrf-token': adminSess.csrf },
    payload: { appointmentId: aptId, systolic: 190, spo2: 88 },
  });
  assert(vit.statusCode === 201 && vit.json().isCritical === true && vit.json().diastolic === undefined, 'Vitals check failed');
  console.log('✓ Critical vitals & NULL diastolic mapping verified on live PG');

  // 5. Encounter Sign & Lock trigger + DB-level immutability
  const draft = await app.inject({
    method: 'PUT', url: `/api/v1/appointments/${aptId}/encounter`,
    headers: { cookie: docSess.cookie, 'x-csrf-token': docSess.csrf },
    payload: { diagnosis: 'Verify Dx', items: [{ medicineName: 'Tab. Test 500mg', dosage: '500mg', timingMorning: true, timingAfternoon: false, timingNight: true, foodTiming: 'AFTER_FOOD', durationDays: 5 }] },
  });
  assert(draft.statusCode === 200, `Draft failed: ${draft.body}`);
  const encId = draft.json().id as string;
  const sign = await app.inject({ method: 'POST', url: `/api/v1/encounters/${encId}/sign`, headers: { cookie: docSess.cookie, 'x-csrf-token': docSess.csrf } });
  assert(sign.statusCode === 200, `Sign failed: ${sign.body}`);
  const overwrite = await app.inject({
    method: 'PUT', url: `/api/v1/appointments/${aptId}/encounter`,
    headers: { cookie: docSess.cookie, 'x-csrf-token': docSess.csrf },
    payload: { diagnosis: 'Tampered', items: [] },
  });
  assert(overwrite.statusCode === 409 && overwrite.json().code === 'ENCOUNTER_LOCKED', 'Signed lock failed');
  let rawTriggerBlocked = false;
  try {
    await pool.query(`UPDATE encounters SET diagnosis = 'Direct SQL Tamper' WHERE id = $1`, [encId]);
  } catch (e: unknown) {
    rawTriggerBlocked = (e as { code?: string }).code === '55000';
  }
  assert(rawTriggerBlocked, 'Direct SQL trigger did not block UPDATE on signed encounter');
  console.log('✓ Sign & Lock trigger verified (API 409 + raw SQL ERRCODE 55000)');

  // 6. Invoice no-delete + audit_logs immutable triggers
  const inv = await app.inject({
    method: 'POST', url: '/api/v1/invoices',
    headers: { cookie: adminSess.cookie, 'x-csrf-token': adminSess.csrf, 'idempotency-key': `verify-${suffix}` },
    payload: { patientId, lineItems: [{ description: 'Verify OPD', amountInr: 500 }], discountInr: 0, payments: [{ method: 'CASH', amountInr: 200 }, { method: 'UPI', amountInr: 300, utrReference: `UTR${suffix}` }] },
  });
  assert(inv.statusCode === 201, `Invoice failed: ${inv.body}`);
  const invId = inv.json().id as string;
  let invDelBlocked = false;
  try {
    await pool.query('DELETE FROM invoices WHERE id = $1', [invId]);
  } catch (e: unknown) {
    invDelBlocked = (e as { code?: string }).code === '55000';
  }
  assert(invDelBlocked, 'invoices DELETE trigger did not block delete');

  let auditBlocked = false;
  try {
    await pool.query(`DELETE FROM audit_logs WHERE request_id = 'verify-live'`);
  } catch (e: unknown) {
    auditBlocked = (e as { code?: string }).code === '55000';
  }
  assert(auditBlocked, 'audit_logs DELETE trigger did not block delete');
  console.log('✓ Invoices no-delete & append-only audit_logs triggers verified on live PG');

  // 7. Public zero-PHI TV token board query on live PG16
  const boardRes = await app.inject({ method: 'GET', url: '/api/v1/board' });
  assert(boardRes.statusCode === 200, `GET /api/v1/board failed: ${boardRes.body}`);
  assert(boardRes.headers['cache-control'] === 'no-store', 'Board must set Cache-Control: no-store');
  assert(!boardRes.body.includes('Verify Patient'), 'Board leaked patient full name');
  assert(!boardRes.body.includes('9876543210'), 'Board leaked patient phone');
  assert(!boardRes.body.includes('Penicillin'), 'Board leaked patient allergy');
  console.log('✓ Public zero-PHI GET /api/v1/board verified on live PG16');

  console.log('\nALL LIVE POSTGRESQL 16 CHECKS PASSED.');
  await app.close();
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
