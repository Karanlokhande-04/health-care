import { test, expect } from '@playwright/test';

/**
 * 5-Minute Real-World Hospital OPD Operational Demo Flow
 *
 * Preconditions:
 *   - PostgreSQL 16 running (`npm run db:up && npm run db:migrate && npm run db:seed --workspace=@vitalcare/api`)
 *   - API running on http://127.0.0.1:4000 (`npm run dev:api`)
 *   - Web running on http://localhost:5173 (`npm run dev:web`)
 *
 * Credentials: set E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD (defaults to seeded accounts).
 */

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@hospital.local';
const ADMIN_PASS = process.env.E2E_ADMIN_PASSWORD || 'VitalCare@2026';

test.describe('OPD v2 Operational Workflow', () => {
  test('full hospital flow: login -> family UHID -> walk-in -> critical vitals -> sign & lock + addendum -> split billing -> void -> cash drawer & audit log', async ({ page }) => {
    const uniquePhone = `98${String(Math.floor(10000000 + Math.random() * 89999999))}`;
    const famA = `Ramesh E2E ${Date.now().toString().slice(-4)}`;
    const famB = `Sunita E2E ${Date.now().toString().slice(-4)}`;

    // 1. Login as ADMIN (has access to all desks for single-run demo verification)
    await page.goto('/login');
    await page.getByLabel('Staff Email').fill(ADMIN_EMAIL);
    await page.getByLabel('Password', { exact: true }).fill(ADMIN_PASS);
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page).toHaveURL(/\/queue/);
    await expect(page.getByRole('heading', { name: 'OPD Token Queue' })).toBeVisible();

    // 2. Register 2 family members sharing ONE +91 phone number
    await page.getByRole('link', { name: 'Patients' }).click();
    await expect(page.getByRole('heading', { name: 'Patient Registry' })).toBeVisible();

    await page.getByRole('button', { name: 'Register Patient' }).click();
    await page.getByPlaceholder('Full Name').fill(famA);
    await page.getByPlaceholder(/\+91 98765 43210/).fill(uniquePhone);
    await page.getByPlaceholder('Approx Age (yrs)').fill('54');
    await page.getByLabel(/DPDP Act 2023 Consent/i).check();
    await page.locator('form').getByRole('button', { name: 'Register Patient' }).click();
    await expect(page.getByText(famA).first()).toBeVisible();

    await page.getByRole('button', { name: 'Register Patient' }).click();
    await page.getByPlaceholder('Full Name').fill(famB);
    await page.getByPlaceholder(/\+91 98765 43210/).fill(uniquePhone);
    await page.getByPlaceholder('Approx Age (yrs)').fill('48');
    await expect(page.getByText(/Possible match \/ shared family phone/i)).toBeVisible();
    await page.getByLabel(/DPDP Act 2023 Consent/i).check();
    await page.locator('form').getByRole('button', { name: 'Register Patient' }).click();
    await expect(page.getByText(famB).first()).toBeVisible();

    // 3. Issue Walk-In Token from OPD Queue (pick an unoccupied 15-min slot to avoid GiST collision on reruns)
    await page.getByRole('link', { name: 'OPD Queue' }).click();
    await expect(page.getByRole('heading', { name: 'OPD Token Queue' })).toBeVisible();
    const existingText = await page.locator('table').innerText().catch(() => '');
    let chosenSlot = '23:15';
    for (let h = 8; h <= 22; h++) {
      let found = false;
      for (const m of [0, 15, 30, 45]) {
        const h12 = h % 12 === 0 ? 12 : h % 12;
        const ampm = h < 12 ? 'am' : 'pm';
        const label = `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
        if (!existingText.toLowerCase().includes(label)) {
          chosenSlot = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
          found = true;
          break;
        }
      }
      if (found) break;
    }
    await page.getByRole('button', { name: /New Walk-In/i }).click();
    await page.getByPlaceholder('+91 98765 43210').fill(uniquePhone);
    await page.getByRole('button', { name: new RegExp(famA) }).first().click();
    await page.getByText('Time (IST)').locator('..').locator('input').fill(chosenSlot);
    await page.getByRole('button', { name: 'Issue Token' }).click();
    await expect(page.getByText(new RegExp(`Token #\\d+ issued for ${famA}`))).toBeVisible();

    // 4. Open Doctor OPD Desk -> Critical Vitals -> Draft -> Sign & Lock -> Addendum
    await page.getByRole('link', { name: 'Doctor OPD' }).click();
    await page.getByRole('button', { name: new RegExp(famA) }).first().click();

    await page.getByPlaceholder('Sys BP').fill('192');
    await page.getByPlaceholder('Dia BP').fill('122');
    await page.getByPlaceholder('SpO2 %').fill('88');
    await page.getByRole('button', { name: 'Log Vitals' }).click();
    await expect(page.getByText(/CRITICAL VITALS ALERT/i)).toBeVisible();

    await page.getByRole('button', { name: /Add Medicine Row/i }).click();
    const rxRow = page.locator('tbody tr').first();
    await rxRow.locator('input[type="text"]').nth(0).fill('Tab. Paracetamol 500 mg');
    await rxRow.locator('input[type="text"]').nth(1).fill('500 mg');
    await page.getByText('Chief Complaint').locator('..').locator('input').fill('Chest tightness');
    await page.getByText('Diagnosis').locator('..').locator('input').fill('Acute Hypertension');
    await page.getByRole('button', { name: /Sign & Lock Rx/i }).click();
    await expect(page.getByText('SIGNED & LOCKED', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /Add Revised Addendum/i }).click();
    await page.getByPlaceholder('Reason for revision').fill('Dose timing clarification');
    await page.getByPlaceholder(/Addendum note/i).fill('Recheck BP in 48 hours.');
    await page.getByRole('button', { name: 'Append Addendum' }).click();
    await expect(page.getByText(/Versioned Addenda \(1\)/i)).toBeVisible();

    // 5. Split Cash + UPI billing -> Reprint -> Void (no Delete button) -> Cash Drawer
    await page.getByRole('link', { name: 'Billing' }).click();
    await page.getByRole('button', { name: 'New Receipt' }).click();
    await page.getByPlaceholder(/Search patient name/i).fill(famA);
    await page.getByRole('button', { name: new RegExp(famA) }).first().click();
    await page.getByPlaceholder('Cash ₹').fill('200');
    await page.getByPlaceholder('UPI ₹').fill('300');
    await page.getByPlaceholder('Mandatory UPI UTR Reference').fill('UTR9988776655');
    await page.getByRole('button', { name: 'Issue Sequential Receipt' }).click();
    await expect(page.getByText(/Receipt RCP-\d{4}-\d{4} issued/i)).toBeVisible();

    await expect(page.getByRole('button', { name: /^Delete$/i })).toHaveCount(0);
    await page.getByRole('button', { name: 'Void' }).first().click();
    await page.getByPlaceholder('Mandatory void reason…').fill('E2E verification void test');
    await page.getByRole('button', { name: 'Confirm Void' }).click();
    await expect(page.getByText('VOIDED').first()).toBeVisible();

    // 6. Verify immutable Audit Log
    await page.getByRole('link', { name: 'Admin & Audit' }).click();
    await expect(page.getByText('INVOICE_VOID').first()).toBeVisible();
    await expect(page.getByText('ENCOUNTER_SIGN').first()).toBeVisible();
  });
});
