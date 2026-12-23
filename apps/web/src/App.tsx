import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { WorkbenchLayout } from '@/components/WorkbenchLayout';
import { ModulePlaceholderPage } from '@/pages/ModulePlaceholderPage';
import { WorkbenchHomePage } from '@/pages/WorkbenchHomePage';

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route element={<WorkbenchLayout />}>
            <Route index element={<WorkbenchHomePage />} />
            <Route
              path="/queue"
              element={
                <ModulePlaceholderPage
                  title="OPD Token Queue & Booking"
                  routePath="/queue"
                  phase="PHASE 2"
                  summary="Unified daily token queue per doctor with walk-in, booked, follow-up, and priority handling."
                  deliverables={[
                    'Keyboard-first walk-in registration & token issuance in ≤ 15 seconds.',
                    'Race-safe Postgres slot locking returning HTTP 409 SLOT_TAKEN with next free slot.',
                    'Hold / Missed re-queue without duplicate billing and priority bump reason logging.',
                    'Doctor delay bulk-notify list with 1-click wa.me links and printable 8:30 AM OPD manifest.',
                  ]}
                  acceptanceGate="20 parallel booking requests for 1 slot produce exactly 1 success and 19 HTTP 409 SLOT_TAKEN responses."
                />
              }
            />
            <Route
              path="/patients"
              element={
                <ModulePlaceholderPage
                  title="Patient Registry (UHID)"
                  routePath="/patients"
                  phase="PHASE 2"
                  summary="Phone-first UHID patient index supporting Indian family grouping and emergency unknown registrations."
                  deliverables={[
                    'Auto-generated hospital UHID (HOSP-000123) as primary identity key.',
                    'Multiple family members allowed under a single +91 phone number; email optional.',
                    'Live duplicate-warning alert on phone/name match before saving.',
                    '1-click Unknown / Emergency registration (UNK-2026-001) editable once identity is confirmed.',
                  ]}
                  acceptanceGate="All patient writes persist strictly in PostgreSQL with audit logs and zero browser localStorage PHI."
                />
              }
            />
            <Route
              path="/doctor"
              element={
                <ModulePlaceholderPage
                  title="Doctor OPD Console & Rx Print"
                  routePath="/doctor"
                  phase="PHASE 3"
                  summary="Clinical consultation workspace with allergy safety banners, vitals alerts, and locked prescriptions."
                  deliverables={[
                    'Sticky 3-identifier banner: Name + Age/Sex + UHID + phone last 4 digits.',
                    'Explicit allergy states: Unverified (amber), NKDA, and Allergic (sticky red banner).',
                    'Vitals entry with critical red-flag alerts (e.g., BP 190/120, SpO2 86%, Temp 104°F).',
                    'Save Draft → Sign & Lock → Print A4/A5 Rx with NMC Reg. No., plus versioned Addenda for edits.',
                  ]}
                  acceptanceGate="Signed prescriptions reject direct edits with HTTP 409 and render clean A4 & A5 printouts."
                />
              }
            />
            <Route
              path="/billing"
              element={
                <ModulePlaceholderPage
                  title="Billing Counter & Cash Drawer"
                  routePath="/billing"
                  phase="PHASE 4"
                  summary="Append-only receipt ledger supporting split Cash/UPI/Card payments, Void/Refund, and shift handovers."
                  deliverables={[
                    'Split payments per receipt (Cash + Hospital UPI QR with UTR ref + Card machine).',
                    'Gapless sequential receipt numbering (RCP-2026-0001...) with DUPLICATE COPY reprints.',
                    'Role-capped discounts and Void/Refund workflow with mandatory reason.',
                    '80mm thermal / A5 receipt printing and End-of-Day Cash Drawer report per receptionist shift.',
                  ]}
                  acceptanceGate="No DELETE endpoint exists for paid receipts, and replayed Idempotency-Key returns the original receipt."
                />
              }
            />
            <Route
              path="/admin"
              element={
                <ModulePlaceholderPage
                  title="Audit Log & Hospital Settings"
                  routePath="/admin"
                  phase="PHASE 1 / 4"
                  summary="Hospital profile, staff RBAC/MFA controls, immutable audit trail viewer, and encrypted backup status."
                  deliverables={[
                    'Department, fee schedule, and doctor roster management including State Council / NMC Reg. No.',
                    'Role-based access (ADMIN, RECEPTION, DOCTOR) with Argon2id, TOTP MFA, and 1-click deactivation.',
                    'Read-only append-only audit_logs viewer with filterable actor, entity, and timestamp (IST).',
                    'Live backup timestamp, R2 storage usage warning (7 GB / 10 GB), and restore drill log.',
                  ]}
                  acceptanceGate="Automated tests confirm 401/403 on unauthorized or cross-role access and immutable audit records."
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
