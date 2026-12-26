-- VitalCare OPD v2 — Initial Schema (PostgreSQL 16)
--
-- Least-privilege runtime role setup (run as DB superuser/owner after migrations):
--
--   CREATE ROLE vitalcare_app WITH LOGIN PASSWORD '<strong-random-password>';
--   GRANT CONNECT ON DATABASE vitalcare_opd TO vitalcare_app;
--   GRANT USAGE ON SCHEMA public TO vitalcare_app;
--   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO vitalcare_app;
--   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO vitalcare_app;
--   REVOKE UPDATE, DELETE ON audit_logs, payment_legs FROM vitalcare_app;
--   REVOKE UPDATE, DELETE ON encounter_addenda, refunds, receipt_reprints FROM vitalcare_app;
--   REVOKE UPDATE, DELETE ON invoices FROM vitalcare_app;
--   GRANT UPDATE (status, void_reason, voided_by, voided_at, updated_at) ON invoices TO vitalcare_app;
--   REVOKE INSERT, UPDATE, DELETE ON schema_migrations FROM vitalcare_app;
--   ALTER DEFAULT PRIVILEGES IN SCHEMA public
--     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO vitalcare_app;
--   ALTER DEFAULT PRIVILEGES IN SCHEMA public
--     GRANT USAGE, SELECT ON SEQUENCES TO vitalcare_app;
--
-- Note: Voiding/status transitions on invoices should go through a narrowly scoped
-- SECURITY DEFINER function or privileged maintenance flow if UPDATE is revoked
-- on invoices for vitalcare_app.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ---------------------------------------------------------------------------
-- Helper Functions
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION prevent_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table "%" is append-only; % is not permitted', TG_TABLE_NAME, TG_OP
    USING ERRCODE = '55000';
END;
$$;

CREATE OR REPLACE FUNCTION prevent_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'DELETE is not permitted on table "%"', TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

-- Truly immutable UTC-normalized slot range helper for GiST exclusion constraint.
-- Avoids PostgreSQL's STABLE timestamptz + interval operator error in index expressions.
CREATE OR REPLACE FUNCTION appointment_slot_range(start_at TIMESTAMPTZ, duration_mins INT)
RETURNS tstzrange
LANGUAGE sql
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
  SELECT tstzrange(
    start_at,
    ((start_at AT TIME ZONE 'UTC') + make_interval(mins => duration_mins)) AT TIME ZONE 'UTC',
    '[)'
  );
$$;

-- ---------------------------------------------------------------------------
-- Schema Migrations Tracking
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS schema_migrations (
  filename   TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Hospital Settings (Single Row) & Departments
-- ---------------------------------------------------------------------------

CREATE TABLE hospital_settings (
  id             BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  code           TEXT NOT NULL DEFAULT 'HOSP',
  name           TEXT NOT NULL DEFAULT 'VitalCare Hospital',
  address        TEXT,
  phone          TEXT,
  er_hotline     TEXT NOT NULL DEFAULT '108',
  timezone       TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  receipt_prefix TEXT NOT NULL DEFAULT 'RCP',
  uhid_prefix    TEXT NOT NULL DEFAULT 'VC',
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_hospital_settings_updated_at
  BEFORE UPDATE ON hospital_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE departments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code       TEXT UNIQUE NOT NULL,
  name       TEXT NOT NULL,
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_departments_updated_at
  BEFORE UPDATE ON departments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Users & Sessions
-- ---------------------------------------------------------------------------

CREATE TABLE users (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email                TEXT UNIQUE,
  phone                TEXT,
  full_name            TEXT NOT NULL,
  role                 TEXT NOT NULL CHECK (role IN ('ADMIN', 'RECEPTION', 'DOCTOR')),
  password_hash        TEXT NOT NULL,
  nmc_reg_number       TEXT,
  qualification        TEXT,
  max_discount_inr     NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (max_discount_inr >= 0),
  mfa_secret_encrypted TEXT,
  mfa_enabled          BOOLEAN NOT NULL DEFAULT FALSE,
  is_active            BOOLEAN NOT NULL DEFAULT TRUE,
  deactivated_at       TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE sessions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash      TEXT UNIQUE NOT NULL,
  csrf_token_hash TEXT NOT NULL,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ip_address      INET,
  user_agent      TEXT,
  expires_at      TIMESTAMPTZ NOT NULL,
  last_seen_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sequences (
  key        TEXT PRIMARY KEY,
  last_value BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_sessions_user_active ON sessions (user_id) WHERE revoked_at IS NULL;
CREATE INDEX idx_sessions_expires ON sessions (expires_at);

-- ---------------------------------------------------------------------------
-- Patients (phone is intentionally NOT UNIQUE to allow family phone sharing)
-- ---------------------------------------------------------------------------

CREATE TABLE patients (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uhid                 TEXT UNIQUE NOT NULL,
  full_name            TEXT NOT NULL,
  phone                TEXT,
  email                TEXT,
  dob                  DATE,
  approx_age_years     INT CHECK (approx_age_years >= 0 AND approx_age_years <= 150),
  dob_is_estimated     BOOLEAN NOT NULL DEFAULT FALSE,
  sex                  TEXT NOT NULL CHECK (sex IN ('MALE', 'FEMALE', 'OTHER', 'UNKNOWN')),
  blood_group          TEXT CHECK (
    blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'UNKNOWN')
  ),
  allergy_state        TEXT NOT NULL DEFAULT 'UNVERIFIED'
                       CHECK (allergy_state IN ('UNVERIFIED', 'NKDA', 'ALLERGIC')),
  allergies            TEXT[] NOT NULL DEFAULT '{}',
  is_unknown_emergency BOOLEAN NOT NULL DEFAULT FALSE,
  consent_recorded_at  TIMESTAMPTZ,
  created_by           UUID REFERENCES users(id),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at           TIMESTAMPTZ,
  deleted_by           UUID REFERENCES users(id),
  CHECK (allergy_state <> 'NKDA' OR COALESCE(array_length(allergies, 1), 0) = 0)
);

CREATE INDEX idx_patients_phone ON patients (phone);
CREATE INDEX idx_patients_uhid_active ON patients (uhid) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_patients_updated_at
  BEFORE UPDATE ON patients
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Doctor Profiles
-- ---------------------------------------------------------------------------

CREATE TABLE doctor_profiles (
  user_id               UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  department_id         UUID REFERENCES departments(id),
  consultation_fee_inr  NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (consultation_fee_inr >= 0),
  follow_up_free_days   INT NOT NULL DEFAULT 7 CHECK (follow_up_free_days >= 0),
  slot_duration_minutes INT NOT NULL DEFAULT 15 CHECK (slot_duration_minutes BETWEEN 5 AND 120),
  favorite_medicines    JSONB NOT NULL DEFAULT '[]'::jsonb,
  note_templates        JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_doctor_profiles_updated_at
  BEFORE UPDATE ON doctor_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Appointments & Queue
-- ---------------------------------------------------------------------------

CREATE TABLE appointments (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id       UUID NOT NULL REFERENCES patients(id),
  doctor_id        UUID NOT NULL REFERENCES users(id),
  scheduled_at     TIMESTAMPTZ NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 15 CHECK (duration_minutes BETWEEN 5 AND 240),
  visit_source     TEXT NOT NULL CHECK (visit_source IN ('WALK_IN', 'BOOKED', 'FOLLOW_UP', 'PRIORITY')),
  priority_reason  TEXT,
  queue_date       DATE NOT NULL,
  token_number     INT CHECK (token_number > 0),
  queue_status     TEXT NOT NULL DEFAULT 'WAITING'
                   CHECK (queue_status IN ('WAITING', 'CALLED', 'IN_CONSULT', 'HOLD', 'DONE', 'NO_SHOW', 'CANCELLED')),
  notes            TEXT,
  idempotency_key  TEXT UNIQUE,
  created_by       UUID REFERENCES users(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ex_appointments_no_doctor_overlap
    EXCLUDE USING gist (
      doctor_id WITH =,
      appointment_slot_range(scheduled_at, duration_minutes) WITH &&
    )
    WHERE (queue_status NOT IN ('CANCELLED', 'NO_SHOW'))
);

CREATE UNIQUE INDEX idx_appointments_doctor_date_token
  ON appointments (doctor_id, queue_date, token_number)
  WHERE token_number IS NOT NULL;

CREATE INDEX idx_appointments_queue
  ON appointments (queue_date, doctor_id, queue_status);

CREATE INDEX idx_appointments_patient_created
  ON appointments (patient_id, created_at DESC);

CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- Vitals Entries
-- ---------------------------------------------------------------------------

CREATE TABLE vitals_entries (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id   UUID NOT NULL REFERENCES appointments(id),
  patient_id       UUID NOT NULL REFERENCES patients(id),
  recorded_by      UUID REFERENCES users(id),
  systolic         INT CHECK (systolic BETWEEN 20 AND 350),
  diastolic        INT CHECK (diastolic BETWEEN 10 AND 250),
  pulse            INT CHECK (pulse BETWEEN 10 AND 300),
  spo2             INT CHECK (spo2 BETWEEN 0 AND 100),
  temp_f           NUMERIC(5, 2) CHECK (temp_f BETWEEN 70 AND 115),
  weight_kg        NUMERIC(6, 2) CHECK (weight_kg > 0 AND weight_kg <= 500),
  height_cm        NUMERIC(5, 2) CHECK (height_cm > 0 AND height_cm <= 300),
  respiratory_rate INT CHECK (respiratory_rate BETWEEN 1 AND 120),
  is_critical      BOOLEAN NOT NULL DEFAULT FALSE,
  critical_flags   TEXT[] NOT NULL DEFAULT '{}',
  recorded_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_vitals_patient_recorded
  ON vitals_entries (patient_id, recorded_at DESC);

CREATE INDEX idx_vitals_appointment
  ON vitals_entries (appointment_id, recorded_at DESC);

-- ---------------------------------------------------------------------------
-- Encounters & Append-Only Addenda
-- ---------------------------------------------------------------------------

CREATE TABLE encounters (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id  UUID UNIQUE NOT NULL REFERENCES appointments(id),
  patient_id      UUID NOT NULL REFERENCES patients(id),
  doctor_id       UUID NOT NULL REFERENCES users(id),
  chief_complaint TEXT,
  clinical_notes  TEXT,
  diagnosis       TEXT,
  advice          TEXT,
  follow_up_days  INT CHECK (follow_up_days >= 0),
  status          TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SIGNED')),
  signed_at       TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_encounters_patient_created
  ON encounters (patient_id, created_at DESC);

CREATE TRIGGER trg_encounters_updated_at
  BEFORE UPDATE ON encounters
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION protect_signed_encounter()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'SIGNED' THEN
    RAISE EXCEPTION 'Signed encounter "%" is immutable; add an addendum instead', OLD.id
      USING ERRCODE = '55000';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  IF NEW.status = 'SIGNED' AND NEW.signed_at IS NULL THEN
    NEW.signed_at := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_encounters_protect_signed
  BEFORE UPDATE OR DELETE ON encounters
  FOR EACH ROW EXECUTE FUNCTION protect_signed_encounter();

CREATE TABLE encounter_addenda (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id UUID NOT NULL REFERENCES encounters(id),
  author_id    UUID NOT NULL REFERENCES users(id),
  reason       TEXT NOT NULL,
  content      TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_encounter_addenda_encounter
  ON encounter_addenda (encounter_id, created_at ASC);

CREATE TRIGGER trg_encounter_addenda_immutable
  BEFORE UPDATE OR DELETE ON encounter_addenda
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

-- ---------------------------------------------------------------------------
-- Prescriptions & Prescription Items (Locked once Encounter is SIGNED)
-- ---------------------------------------------------------------------------

CREATE TABLE prescriptions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id UUID UNIQUE NOT NULL REFERENCES encounters(id),
  patient_id   UUID NOT NULL REFERENCES patients(id),
  doctor_id    UUID NOT NULL REFERENCES users(id),
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_prescriptions_updated_at
  BEFORE UPDATE ON prescriptions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION protect_signed_prescription()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_status TEXT;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    SELECT status INTO v_status FROM encounters WHERE id = OLD.encounter_id;
    IF v_status = 'SIGNED' THEN
      RAISE EXCEPTION 'Prescription for signed encounter "%" is immutable', OLD.encounter_id
        USING ERRCODE = '55000';
    END IF;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    SELECT status INTO v_status FROM encounters WHERE id = NEW.encounter_id;
    IF v_status = 'SIGNED' THEN
      RAISE EXCEPTION 'Prescription for signed encounter "%" is immutable', NEW.encounter_id
        USING ERRCODE = '55000';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prescriptions_protect_signed
  BEFORE INSERT OR UPDATE OR DELETE ON prescriptions
  FOR EACH ROW EXECUTE FUNCTION protect_signed_prescription();

CREATE TABLE prescription_items (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id  UUID NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  medicine_name    TEXT NOT NULL,
  dosage           TEXT NOT NULL,
  timing_morning   BOOLEAN NOT NULL DEFAULT FALSE,
  timing_afternoon BOOLEAN NOT NULL DEFAULT FALSE,
  timing_night     BOOLEAN NOT NULL DEFAULT FALSE,
  food_timing      TEXT NOT NULL DEFAULT 'AFTER_FOOD'
                   CHECK (food_timing IN ('BEFORE_FOOD', 'AFTER_FOOD', 'ANYTIME')),
  duration_days    INT NOT NULL CHECK (duration_days BETWEEN 1 AND 365),
  instructions     TEXT,
  sort_order       INT NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_prescription_items_rx
  ON prescription_items (prescription_id, sort_order ASC);

CREATE OR REPLACE FUNCTION protect_signed_prescription_item()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_status TEXT;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    SELECT e.status INTO v_status
      FROM prescriptions p
      JOIN encounters e ON e.id = p.encounter_id
     WHERE p.id = OLD.prescription_id;
    IF v_status = 'SIGNED' THEN
      RAISE EXCEPTION 'Prescription items for signed encounter are immutable'
        USING ERRCODE = '55000';
    END IF;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    SELECT e.status INTO v_status
      FROM prescriptions p
      JOIN encounters e ON e.id = p.encounter_id
     WHERE p.id = NEW.prescription_id;
    IF v_status = 'SIGNED' THEN
      RAISE EXCEPTION 'Prescription items for signed encounter are immutable'
        USING ERRCODE = '55000';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prescription_items_protect_signed
  BEFORE INSERT OR UPDATE OR DELETE ON prescription_items
  FOR EACH ROW EXECUTE FUNCTION protect_signed_prescription_item();

-- ---------------------------------------------------------------------------
-- Billing, Payments, Refunds & Receipt Reprints
-- ---------------------------------------------------------------------------

CREATE TABLE invoices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number  TEXT UNIQUE NOT NULL,
  patient_id      UUID NOT NULL REFERENCES patients(id),
  appointment_id  UUID REFERENCES appointments(id),
  line_items      JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal_inr    NUMERIC(12, 2) NOT NULL CHECK (subtotal_inr >= 0),
  discount_inr    NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_inr >= 0),
  discount_reason TEXT,
  total_inr       NUMERIC(12, 2) NOT NULL CHECK (total_inr >= 0),
  status          TEXT NOT NULL DEFAULT 'UNPAID'
                  CHECK (status IN ('UNPAID', 'PARTIAL', 'PAID', 'REFUNDED', 'WAIVED')),
  idempotency_key TEXT UNIQUE,
  void_reason     TEXT,
  voided_by       UUID REFERENCES users(id),
  voided_at       TIMESTAMPTZ,
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (total_inr = subtotal_inr - discount_inr)
);

CREATE INDEX idx_invoices_patient_created
  ON invoices (patient_id, created_at DESC);

CREATE TRIGGER trg_invoices_updated_at
  BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_invoices_no_delete
  BEFORE DELETE ON invoices
  FOR EACH ROW EXECUTE FUNCTION prevent_delete();

CREATE TABLE payment_legs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id    UUID NOT NULL REFERENCES invoices(id),
  method        TEXT NOT NULL CHECK (method IN ('CASH', 'UPI', 'CARD')),
  amount_inr    NUMERIC(12, 2) NOT NULL CHECK (amount_inr > 0),
  utr_reference TEXT,
  recorded_by   UUID REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_payment_legs_invoice_created
  ON payment_legs (invoice_id, created_at DESC);

CREATE TRIGGER trg_payment_legs_immutable
  BEFORE UPDATE OR DELETE ON payment_legs
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

CREATE TABLE refunds (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id  UUID NOT NULL REFERENCES invoices(id),
  amount_inr  NUMERIC(12, 2) NOT NULL CHECK (amount_inr > 0),
  method      TEXT NOT NULL CHECK (method IN ('CASH', 'UPI', 'CARD')),
  reason      TEXT NOT NULL,
  approved_by UUID REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_refunds_invoice_created
  ON refunds (invoice_id, created_at DESC);

CREATE TRIGGER trg_refunds_immutable
  BEFORE UPDATE OR DELETE ON refunds
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

CREATE TABLE receipt_reprints (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id   UUID NOT NULL REFERENCES invoices(id),
  reprinted_by UUID REFERENCES users(id),
  reprinted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_receipt_reprints_invoice
  ON receipt_reprints (invoice_id, reprinted_at DESC);

CREATE TRIGGER trg_receipt_reprints_immutable
  BEFORE UPDATE OR DELETE ON receipt_reprints
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();

-- ---------------------------------------------------------------------------
-- Append-Only Audit Logs
-- ---------------------------------------------------------------------------

CREATE TABLE audit_logs (
  id            BIGSERIAL PRIMARY KEY,
  actor_user_id UUID REFERENCES users(id),
  action        TEXT NOT NULL,
  entity_type   TEXT NOT NULL,
  entity_id     TEXT,
  old_values    JSONB,
  new_values    JSONB,
  ip_address    INET,
  user_agent    TEXT,
  request_id    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_created
  ON audit_logs (created_at DESC);

CREATE INDEX idx_audit_logs_entity
  ON audit_logs (entity_type, entity_id, created_at DESC);

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_mutation();
