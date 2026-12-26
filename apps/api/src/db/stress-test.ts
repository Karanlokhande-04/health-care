import 'dotenv/config';
import { buildApp } from '../app.js';
import { loadEnv } from '../config/env.js';
import { hashPassword } from '../lib/crypto.js';
import { PostgresOpdRepository } from '../repositories/postgres.js';
import { checkDbHealth, closePool, getPool } from './pool.js';

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(cond: boolean, label: string, detail?: string): void {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${label}`);
  } else {
    failed += 1;
    const msg = `${label}${detail ? ` — ${detail}` : ''}`;
    failures.push(msg);
    console.error(`  ✗ ${msg}`);
  }
}

async function main() {
  const env = loadEnv();
  const pool = getPool(env);
  const repo = new PostgresOpdRepository(pool);
  const app = await buildApp({ env, repo, checkDb: () => checkDbHealth(pool), enableLogger: false });

  const suffix = Date.now();
  const pw = 'StressTest@2026!';
  const hash = await hashPassword(pw);
  const sys = { actorUserId: null, requestId: `stress-${suffix}` };

  const admin = await repo.createStaff(
    { email: `s-admin-${suffix}@test.local`, fullName: 'Stress Admin', role: 'ADMIN', passwordHash: hash, maxDiscountInr: 100000, consultationFeeInr: 0, followUpFreeDays: 0, slotDurationMinutes: 15 },
    sys
  );
  const recep = await repo.createStaff(
    { email: `s-recep-${suffix}@test.local`, fullName: 'Stress Reception', role: 'RECEPTION', passwordHash: hash, maxDiscountInr: 100, consultationFeeInr: 0, followUpFreeDays: 0, slotDurationMinutes: 15 },
    sys
  );
  const doc = await repo.createStaff(
    { email: `s-doc-${suffix}@test.local`, fullName: 'Dr. Stress Test', role: 'DOCTOR', passwordHash: hash, nmcRegNumber: `STR-${suffix}`, qualification: 'MBBS', maxDiscountInr: 500, consultationFeeInr: 500, followUpFreeDays: 7, slotDurationMinutes: 15 },
    sys
  );

  const login = async (email: string) => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: pw } });
    if (res.statusCode !== 200) throw new Error(`Login failed ${email}: ${res.statusCode} ${res.body}`);
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []).map((c) => c.split(';')[0]).join('; ');
    return { cookie: cookies, csrf: res.json<{ csrfToken: string }>().csrfToken };
  };

  const aS = await login(admin.email);
  const rS = await login(recep.email);
  const dS = await login(doc.email);
  const h = (s: { cookie: string; csrf: string }, extra?: Record<string, string>) => ({
    cookie: s.cookie,
    'x-csrf-token': s.csrf,
    ...(extra ?? {}),
  });

  console.log('\n[1] Auth, CSRF & Cookie Security');
  check((await app.inject({ method: 'GET', url: '/api/v1/patients', headers: { cookie: 'vc_session=forged' } })).statusCode === 401, 'Forged session cookie -> 401');
  check((await app.inject({ method: 'POST', url: '/api/v1/patients', headers: { cookie: aS.cookie, 'x-csrf-token': 'bad' }, payload: {} })).statusCode === 403, 'Tampered CSRF token -> 403');
  const badUuid = await app.inject({ method: 'GET', url: '/api/v1/patients/not-a-uuid', headers: { cookie: aS.cookie } });
  check(badUuid.statusCode === 400, 'Malformed UUID -> 400', `got ${badUuid.statusCode}`);

  console.log('\n[2] RBAC Privilege Escalation Matrix');
  const recepDenied = [
    ['PATCH', '/api/v1/settings', { name: 'Hacked' }],
    ['POST', '/api/v1/departments', { code: 'HACK', name: 'Hack' }],
    ['POST', '/api/v1/staff', { email: `x-${suffix}@t.local`, fullName: 'X', role: 'ADMIN', maxDiscountInr: 0 }],
    ['POST', `/api/v1/staff/${doc.id}/deactivate`, undefined],
    ['POST', `/api/v1/staff/${doc.id}/reset-password`, undefined],
    ['GET', '/api/v1/audit-logs', undefined],
    ['POST', `/api/v1/invoices/00000000-0000-0000-0000-000000000001/void`, { reason: 'Hack void' }],
    ['POST', `/api/v1/invoices/00000000-0000-0000-0000-000000000001/refund`, { amountInr: 10, method: 'CASH', reason: 'Hack refund' }],
    ['PUT', '/api/v1/appointments/00000000-0000-0000-0000-000000000001/encounter', { items: [] }],
    ['POST', '/api/v1/encounters/00000000-0000-0000-0000-000000000001/sign', undefined],
    ['POST', '/api/v1/encounters/00000000-0000-0000-0000-000000000001/addenda', { reason: 'Hack add', content: 'abc' }],
  ] as const;
  for (const [m, url, payload] of recepDenied) {
    const res = await app.inject({ method: m, url, headers: h(rS), ...(payload ? { payload } : {}) });
    check(res.statusCode === 403, `RECEPTION blocked: ${m} ${url}`, `got ${res.statusCode}`);
  }
  const docDenied = [
    ['POST', '/api/v1/invoices', { patientId: '00000000-0000-0000-0000-000000000001', lineItems: [{ description: 'A', amountInr: 100 }] }],
    ['GET', '/api/v1/audit-logs', undefined],
    ['POST', '/api/v1/staff', { email: `y-${suffix}@t.local`, fullName: 'Y', role: 'ADMIN', maxDiscountInr: 0 }],
    ['GET', '/api/v1/reports/cash-drawer', undefined],
  ] as const;
  for (const [m, url, payload] of docDenied) {
    const res = await app.inject({ method: m, url, headers: h(dS), ...(payload ? { payload } : {}) });
    check(res.statusCode === 403, `DOCTOR blocked: ${m} ${url}`, `got ${res.statusCode}`);
  }

  console.log('\n[3] Validation, Injection & Boundary Edge Cases');
  const sqliName = `O'Brien'; DROP TABLE patients; --`;
  const xssName = `<script>alert('xss')</script>`;
  const pSqli = await app.inject({
    method: 'POST', url: '/api/v1/patients', headers: h(rS),
    payload: { fullName: sqliName, phone: '098765 43210', approxAgeYears: 40, sex: 'MALE' },
  });
  check(pSqli.statusCode === 201 && pSqli.json().patient.phone === '+919876543210', 'SQLi name stored literally + 098765... normalized to +919876543210');
  const pXss = await app.inject({
    method: 'POST', url: '/api/v1/patients', headers: h(rS),
    payload: { fullName: xssName, phone: '9123456780', approxAgeYears: 25, sex: 'FEMALE' },
  });
  check(pXss.statusCode === 201, 'XSS payload safely stored (React escapes on render)');
  const badSearch = await app.inject({ method: 'GET', url: `/api/v1/patients?q=${encodeURIComponent("' OR 1=1 --")}`, headers: { cookie: rS.cookie } });
  check(badSearch.statusCode === 200 && badSearch.json().length === 0, 'SQLi search returns 0 rows (parameterized)');

  const badPhone = await app.inject({
    method: 'POST', url: '/api/v1/patients', headers: h(rS),
    payload: { fullName: 'Bad Phone', phone: '5123456789', approxAgeYears: 22, sex: 'MALE' },
  });
  check(badPhone.statusCode === 400, 'Invalid Indian mobile (starts with 5) -> 400');

  const badNkda = await app.inject({
    method: 'POST', url: '/api/v1/patients', headers: h(rS),
    payload: { fullName: 'Bad NKDA', phone: '9876543211', approxAgeYears: 22, sex: 'MALE', allergyState: 'NKDA', allergies: ['Aspirin'] },
  });
  check(badNkda.statusCode === 400, 'NKDA with allergies list -> 400');

  const badAllergic = await app.inject({
    method: 'POST', url: '/api/v1/patients', headers: h(rS),
    payload: { fullName: 'Bad Allergic', phone: '9876543212', approxAgeYears: 22, sex: 'MALE', allergyState: 'ALLERGIC', allergies: [] },
  });
  check(badAllergic.statusCode === 400, 'ALLERGIC with empty list -> 400');

  const extraField = await app.inject({
    method: 'POST', url: '/api/v1/patients', headers: h(rS),
    payload: { fullName: 'Extra', phone: '9876543213', approxAgeYears: 22, sex: 'MALE', isAdmin: true },
  });
  check(extraField.statusCode === 400, 'Unexpected field rejected by strict Zod -> 400');

  const noNmc = await app.inject({
    method: 'POST', url: '/api/v1/staff', headers: h(aS),
    payload: { email: `nonmc-${suffix}@test.local`, fullName: 'No NMC Doc', role: 'DOCTOR', maxDiscountInr: 0 },
  });
  check(noNmc.statusCode === 400, 'DOCTOR without NMC Reg. No. -> 400');

  const patId = pSqli.json().patient.id as string;

  const upiNoUtr = await app.inject({
    method: 'POST', url: '/api/v1/invoices', headers: h(rS),
    payload: { patientId: patId, lineItems: [{ description: 'OPD', amountInr: 500 }], payments: [{ method: 'UPI', amountInr: 500 }] },
  });
  check(upiNoUtr.statusCode === 400, 'UPI payment without UTR -> 400');

  const negFee = await app.inject({
    method: 'POST', url: '/api/v1/invoices', headers: h(rS),
    payload: { patientId: patId, lineItems: [{ description: 'Hack', amountInr: -500 }], payments: [] },
  });
  check(negFee.statusCode === 400, 'Negative invoice line item -> 400');

  console.log('\n[4] Follow-Up Eligibility & Encounter Lock on Live PG16');
  const day1 = new Date(Date.now() - 2 * 86400_000).toISOString();
  const day2 = new Date(Date.now() + 86400_000).toISOString();
  const a1 = await app.inject({
    method: 'POST', url: '/api/v1/appointments', headers: h(rS),
    payload: { doctorId: doc.id, patientId: patId, scheduledAt: day1, durationMinutes: 15, visitSource: 'WALK_IN' },
  });
  check(a1.statusCode === 201, 'First appointment created');
  const a1Id = a1.json().id as string;
  const draft = await app.inject({
    method: 'PUT', url: `/api/v1/appointments/${a1Id}/encounter`, headers: h(dS),
    payload: { diagnosis: 'Viral fever', items: [{ medicineName: 'Tab. PCM 500', dosage: '500mg', timingMorning: true, timingAfternoon: false, timingNight: true, foodTiming: 'AFTER_FOOD', durationDays: 3 }] },
  });
  const encId = draft.json().id as string;
  await app.inject({ method: 'POST', url: `/api/v1/encounters/${encId}/sign`, headers: h(dS) });

  const a2 = await app.inject({
    method: 'POST', url: '/api/v1/appointments', headers: h(rS),
    payload: { doctorId: doc.id, patientId: patId, scheduledAt: day2, durationMinutes: 15, visitSource: 'FOLLOW_UP' },
  });
  check(a2.statusCode === 201 && a2.json().followUpEligible === true, 'Follow-up within 7 days flagged followUpEligible=true on live PG16');

  // Verify raw SQL prescription_items protection
  let rxItemBlocked = false;
  try {
    await pool.query(
      `INSERT INTO prescription_items (prescription_id, medicine_name, dosage, duration_days)
       SELECT id, 'Tamper', '1mg', 1 FROM prescriptions WHERE encounter_id = $1`,
      [encId]
    );
  } catch (e: unknown) {
    rxItemBlocked = (e as { code?: string }).code === '55000';
  }
  check(rxItemBlocked, 'Raw SQL INSERT on prescription_items of SIGNED encounter blocked (55000)');

  console.log('\n[5] Billing Concurrency Races & Idempotency on Live PG16');
  // 15 concurrent invoices -> 15 strictly unique sequential receipt numbers
  const seqRes = await Promise.all(
    Array.from({ length: 15 }).map(() =>
      app.inject({
        method: 'POST', url: '/api/v1/invoices', headers: h(rS),
        payload: { patientId: patId, lineItems: [{ description: 'Seq Check', amountInr: 100 }], payments: [{ method: 'CASH', amountInr: 100 }] },
      })
    )
  );
  const rcps = new Set(seqRes.filter((r) => r.statusCode === 201).map((r) => r.json().receiptNumber));
  check(rcps.size === 15, '15 concurrent invoices produced 15 unique sequential receipt numbers', `got ${rcps.size}`);

  // 10 concurrent payments of ₹300 on ₹500 unpaid invoice -> EXACTLY 1 succeeds, 9 fail (zero overpayment!)
  const unpaid = await app.inject({
    method: 'POST', url: '/api/v1/invoices', headers: h(rS),
    payload: { patientId: patId, lineItems: [{ description: 'Race Bill', amountInr: 500 }], payments: [] },
  });
  const raceInvId = unpaid.json().id as string;
  const payRace = await Promise.all(
    Array.from({ length: 10 }).map(() =>
      app.inject({
        method: 'POST', url: `/api/v1/invoices/${raceInvId}/payments`, headers: h(rS),
        payload: { method: 'CASH', amountInr: 300 },
      })
    )
  );
  const payOk = payRace.filter((r) => r.statusCode === 200).length;
  const payBad = payRace.filter((r) => r.statusCode === 400).length;
  check(payOk === 1 && payBad === 9, '10 concurrent ₹300 payments on ₹500 bill -> exact 1 OK / 9 rejected', `got ${payOk}/${payBad}`);

  // 10 concurrent refunds of ₹250 on ₹300 paid -> EXACTLY 1 succeeds, 9 fail (zero over-refund!)
  const refRace = await Promise.all(
    Array.from({ length: 10 }).map(() =>
      app.inject({
        method: 'POST', url: `/api/v1/invoices/${raceInvId}/refund`, headers: h(aS),
        payload: { method: 'CASH', amountInr: 250, reason: 'Concurrent refund stress test' },
      })
    )
  );
  const refOk = refRace.filter((r) => r.statusCode === 200).length;
  const refBad = refRace.filter((r) => r.statusCode === 400).length;
  check(refOk === 1 && refBad === 9, '10 concurrent ₹250 refunds on ₹300 paid -> exact 1 OK / 9 rejected', `got ${refOk}/${refBad}`);

  // Void twice rejected + pay voided rejected
  const v1 = await app.inject({ method: 'POST', url: `/api/v1/invoices/${raceInvId}/void`, headers: h(aS), payload: { reason: 'Stress void test' } });
  const v2 = await app.inject({ method: 'POST', url: `/api/v1/invoices/${raceInvId}/void`, headers: h(aS), payload: { reason: 'Double void' } });
  const payVoided = await app.inject({ method: 'POST', url: `/api/v1/invoices/${raceInvId}/payments`, headers: h(rS), payload: { method: 'CASH', amountInr: 10 } });
  check(v1.statusCode === 200 && v2.statusCode === 409 && payVoided.statusCode === 409, 'Double-void (409) & paying voided receipt (409) blocked');

  console.log('\n[6] Raw PG Append-Only Trigger Sweep');
  const appendTables = [
    ['payment_legs', `DELETE FROM payment_legs WHERE invoice_id = '${raceInvId}'`],
    ['refunds', `DELETE FROM refunds WHERE invoice_id = '${raceInvId}'`],
    ['audit_logs', `UPDATE audit_logs SET action = 'TAMPERED' WHERE request_id = 'stress-${suffix}'`],
    ['audit_logs', `DELETE FROM audit_logs WHERE request_id = 'stress-${suffix}'`],
  ] as const;
  for (const [tbl, sql] of appendTables) {
    let blocked = false;
    try {
      await pool.query(sql);
    } catch (e: unknown) {
      blocked = (e as { code?: string }).code === '55000';
    }
    check(blocked, `Raw SQL trigger blocked mutation on ${tbl} (55000)`);
  }

  console.log('\n[7] Login Brute-Force Rate Limiter');
  const rlEmail = `brute-${suffix}@test.local`;
  let got429 = false;
  for (let i = 0; i < 25; i += 1) {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: rlEmail, password: 'wrong' } });
    if (res.statusCode === 429) {
      got429 = true;
      break;
    }
  }
  check(got429, 'Brute-force login triggered 429 RATE_LIMITED');

  console.log('\n[8] Doctor Preferences Persistence');
  const prefRes = await app.inject({
    method: 'PUT', url: '/api/v1/doctors/me/preferences', headers: h(dS),
    payload: {
      favoriteMedicines: [{ medicineName: 'Tab. Amoxicillin 500mg', dosage: '500mg', timingMorning: true, timingAfternoon: false, timingNight: true, foodTiming: 'AFTER_FOOD', durationDays: 5 }],
      noteTemplates: [{ title: 'URI Check', diagnosis: 'Acute URI' }],
    },
  });
  check(prefRes.statusCode === 200 && prefRes.json().doctorProfile.favoriteMedicines.length === 1, 'Doctor favorite medicines persisted on live PG16');

  console.log(`\n========================================`);
  console.log(`STRESS TEST RESULT: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) {
    console.error('FAILURES:', failures);
    process.exitCode = 1;
  }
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
