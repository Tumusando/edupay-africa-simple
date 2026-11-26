-- TEST ONLY: edupay-school-fees-test / neondb.
-- Verify selected Neon branch before running entire file. NEVER production.
-- Expected endpoint: ep-square-bonus-ayo5jshl-pooler.c-5.us-east-2.aws.neon.tech
-- SQL cannot itself verify the Neon branch.
-- sandbox on copied payments is a test label, not proof of original SDK mode.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE payments, course_purchases IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE edupay_before_payments ON COMMIT DROP AS SELECT to_jsonb(p)-'network' AS data FROM payments p;
CREATE TEMP TABLE edupay_before_purchases ON COMMIT DROP AS SELECT to_jsonb(p) AS data FROM course_purchases p;
CREATE TABLE IF NOT EXISTS school_fee_invoices (
  invoice_number TEXT PRIMARY KEY,
  school_id TEXT NOT NULL,
  school_name TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  fee_title TEXT NOT NULL,
  total_pi_amount NUMERIC(20, 7) NOT NULL,
  paid_pi_amount NUMERIC(20, 7) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid')),
  due_date DATE NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS school_fee_payments (
  id BIGSERIAL PRIMARY KEY,
  pi_payment_id TEXT NOT NULL UNIQUE REFERENCES payments(pi_payment_id),
  invoice_number TEXT NOT NULL REFERENCES school_fee_invoices(invoice_number),
  user_uid TEXT NOT NULL,
  payment_type TEXT NOT NULL CHECK (payment_type IN ('full', 'installment')),
  pi_amount NUMERIC(20, 7) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Apply after 001, 002 and 003. Existing demo invoices stay unassigned.
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS payer_uid TEXT;
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS network TEXT NOT NULL DEFAULT 'sandbox';
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS reference_usd_amount NUMERIC(20,2);
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS reference_usd_per_pi NUMERIC(20,2) NOT NULL DEFAULT 314159;
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS school_agreement_reference TEXT;
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS pending_payment_id TEXT;
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS school_acknowledged_at TIMESTAMPTZ;
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS school_acknowledgement_reference TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS network TEXT NOT NULL DEFAULT 'sandbox';
CREATE UNIQUE INDEX IF NOT EXISTS school_fee_pending_payment_idx ON school_fee_invoices(pending_payment_id) WHERE pending_payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS school_fee_payer_idx ON school_fee_invoices(payer_uid, network);

-- Serialize checkouts. Never expire a reservation while Pi may have received funds.
CREATE OR REPLACE FUNCTION reserve_school_fee(p_invoice TEXT, p_uid TEXT, p_network TEXT, p_payment TEXT, p_amount NUMERIC)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE inv school_fee_invoices%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM school_fee_invoices WHERE invoice_number = p_invoice FOR UPDATE;
  IF NOT FOUND OR inv.payer_uid IS DISTINCT FROM p_uid OR inv.network <> p_network THEN
    RAISE EXCEPTION 'Invoice unavailable';
  END IF;
  IF inv.school_agreement_reference IS NULL OR inv.school_agreement_reference = '' THEN
    RAISE EXCEPTION 'School agreement is required';
  END IF;
  IF inv.status <> 'open' OR p_amount <= 0 OR p_amount <> inv.total_pi_amount - inv.paid_pi_amount THEN
    RAISE EXCEPTION 'Payment must match the outstanding invoice balance';
  END IF;
  IF inv.pending_payment_id IS NOT NULL AND inv.pending_payment_id <> p_payment THEN
    RAISE EXCEPTION 'Another payment is pending for this invoice';
  END IF;
  UPDATE school_fee_invoices SET pending_payment_id = p_payment, updated_at = NOW() WHERE invoice_number = p_invoice;
END;
$$;

-- Called only after the backend verifies Pi completion. All three writes are atomic.
CREATE OR REPLACE FUNCTION settle_school_fee(p_invoice TEXT, p_uid TEXT, p_network TEXT, p_payment TEXT, p_amount NUMERIC)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE inv school_fee_invoices%ROWTYPE;
DECLARE recorded payments%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM school_fee_invoices WHERE invoice_number = p_invoice FOR UPDATE;
  IF NOT FOUND OR inv.payer_uid IS DISTINCT FROM p_uid OR inv.network <> p_network THEN
    RAISE EXCEPTION 'Invoice unavailable';
  END IF;
  SELECT * INTO recorded FROM payments WHERE pi_payment_id = p_payment FOR UPDATE;
  IF NOT FOUND OR recorded.user_uid <> p_uid OR recorded.network <> p_network OR recorded.pi_amount <> p_amount OR recorded.txid IS NULL THEN
    RAISE EXCEPTION 'Verified payment record is required';
  END IF;
  IF EXISTS (SELECT 1 FROM school_fee_payments WHERE pi_payment_id = p_payment AND invoice_number = p_invoice AND user_uid = p_uid AND pi_amount = p_amount) THEN
    RETURN;
  END IF;
  IF inv.pending_payment_id IS DISTINCT FROM p_payment OR p_amount <= 0 OR p_amount <> inv.total_pi_amount - inv.paid_pi_amount THEN
    RAISE EXCEPTION 'Payment does not match the reserved invoice';
  END IF;
  INSERT INTO school_fee_payments(pi_payment_id, invoice_number, user_uid, payment_type, pi_amount)
    VALUES(p_payment, p_invoice, p_uid, 'full', p_amount);
  UPDATE school_fee_invoices SET paid_pi_amount = paid_pi_amount + p_amount,
    status = CASE WHEN paid_pi_amount + p_amount >= total_pi_amount THEN 'paid' ELSE 'open' END,
    pending_payment_id = NULL, updated_at = NOW() WHERE invoice_number = p_invoice;
  UPDATE payments SET status = 'completed', completed_at = COALESCE(completed_at, NOW()), failed_at = NULL WHERE pi_payment_id = p_payment;
END;
$$;

-- Additive school administration. Existing payer invoices and payments remain intact.
CREATE TABLE IF NOT EXISTS education_schools (
  school_id TEXT NOT NULL, network TEXT NOT NULL CHECK (network IN ('sandbox','testnet','mainnet')),
  school_name TEXT NOT NULL, country TEXT NOT NULL,
  registration_reference TEXT NOT NULL, agreement_reference TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (school_id, network)
);
CREATE TABLE IF NOT EXISTS school_memberships (
  school_id TEXT NOT NULL, network TEXT NOT NULL, user_uid TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','bursar','viewer')), active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (school_id, network, user_uid),
  FOREIGN KEY (school_id, network) REFERENCES education_schools(school_id, network)
);
CREATE TABLE IF NOT EXISTS school_students (
  school_id TEXT NOT NULL, network TEXT NOT NULL, student_number TEXT NOT NULL,
  full_name TEXT NOT NULL, class_name TEXT NOT NULL, consent_reference TEXT NOT NULL,
  created_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (school_id, network, student_number),
  FOREIGN KEY (school_id, network) REFERENCES education_schools(school_id, network)
);
CREATE TABLE IF NOT EXISTS school_audit_events (
  id BIGSERIAL PRIMARY KEY, school_id TEXT NOT NULL, network TEXT NOT NULL,
  actor_uid TEXT NOT NULL, action TEXT NOT NULL, resource_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS school_audit_lookup ON school_audit_events(school_id, network, created_at DESC);
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS school_bill_reference TEXT;
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS payer_authorization_reference TEXT;
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS issued_by TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS school_bill_unique
  ON school_fee_invoices(school_id, network, school_bill_reference) WHERE school_bill_reference IS NOT NULL;

CREATE OR REPLACE FUNCTION school_portal_authorize(p_school TEXT, p_network TEXT, p_uid TEXT, p_write BOOLEAN)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE access_role TEXT;
BEGIN
  SELECT m.role INTO access_role FROM school_memberships m
    JOIN education_schools s ON s.school_id = m.school_id AND s.network = m.network
    WHERE m.school_id = p_school AND m.network = p_network AND m.user_uid = p_uid AND m.active AND s.active
    FOR SHARE OF m, s;
  IF NOT FOUND OR (p_write AND access_role NOT IN ('admin','bursar')) THEN
    RAISE EXCEPTION 'School access denied' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION school_portal_student(p_school TEXT, p_network TEXT, p_uid TEXT,
  p_number TEXT, p_name TEXT, p_class TEXT, p_consent TEXT, p_edit BOOLEAN DEFAULT FALSE)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE existing school_students%ROWTYPE;
BEGIN
  PERFORM school_portal_authorize(p_school, p_network, p_uid, TRUE);
  IF p_number IS NULL OR p_name IS NULL OR p_class IS NULL OR p_consent IS NULL OR LENGTH(TRIM(p_number)) NOT BETWEEN 1 AND 80 OR LENGTH(TRIM(p_name)) NOT BETWEEN 1 AND 160
    OR LENGTH(TRIM(p_class)) NOT BETWEEN 1 AND 80 OR LENGTH(TRIM(p_consent)) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Invalid student details' USING ERRCODE = '22023';
  END IF;
  IF p_edit THEN
    SELECT * INTO existing FROM school_students
      WHERE school_id = p_school AND network = p_network AND student_number = p_number FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Student unavailable' USING ERRCODE = '22023'; END IF;
    UPDATE school_students SET full_name = p_name, class_name = p_class, consent_reference = p_consent, updated_at = NOW()
      WHERE school_id = p_school AND network = p_network AND student_number = p_number;
  ELSE
    INSERT INTO school_students(school_id, network, student_number, full_name, class_name, consent_reference, created_by)
      VALUES(p_school,p_network,p_number,p_name,p_class,p_consent,p_uid) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN
      SELECT * INTO existing FROM school_students WHERE school_id = p_school AND network = p_network AND student_number = p_number;
      IF existing.full_name = p_name AND existing.class_name = p_class AND existing.consent_reference = p_consent THEN RETURN; END IF;
      RAISE EXCEPTION 'Student number already registered; use edit' USING ERRCODE = '23505';
    END IF;
  END IF;
  INSERT INTO school_audit_events(school_id,network,actor_uid,action,resource_id)
    VALUES(p_school,p_network,p_uid,CASE WHEN p_edit THEN 'student_updated' ELSE 'student_registered' END,p_number);
END;
$$;

CREATE OR REPLACE FUNCTION school_portal_invoice(p_school TEXT, p_network TEXT, p_uid TEXT,
  p_number TEXT, p_invoice TEXT, p_bill TEXT, p_payer TEXT, p_authorization TEXT,
  p_title TEXT, p_usd NUMERIC, p_pi NUMERIC, p_due DATE)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE pupil school_students%ROWTYPE;
DECLARE institution education_schools%ROWTYPE;
DECLARE existing school_fee_invoices%ROWTYPE;
DECLARE inserted_id TEXT;
BEGIN
  PERFORM school_portal_authorize(p_school,p_network,p_uid,TRUE);
  SELECT * INTO pupil FROM school_students WHERE school_id = p_school AND network = p_network AND student_number = p_number FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student unavailable' USING ERRCODE = '22023'; END IF;
  SELECT * INTO institution FROM education_schools WHERE school_id = p_school AND network = p_network;
  IF p_bill IS NULL OR p_payer IS NULL OR p_authorization IS NULL OR p_title IS NULL OR p_usd IS NULL OR p_usd <= 0 OR p_usd > 999999999.99 OR p_usd <> ROUND(p_usd, 2)
    OR p_pi IS NULL OR p_pi <> CEIL(p_usd / 314159 * 10000000) / 10000000 OR p_due IS NULL
    OR LENGTH(TRIM(p_bill)) NOT BETWEEN 1 AND 100 OR LENGTH(TRIM(p_payer)) NOT BETWEEN 1 AND 200
    OR LENGTH(TRIM(p_authorization)) NOT BETWEEN 1 AND 200 OR LENGTH(TRIM(p_title)) NOT BETWEEN 1 AND 160
    OR LENGTH(TRIM(institution.agreement_reference)) = 0 THEN
    RAISE EXCEPTION 'Invalid invoice details' USING ERRCODE = '22023';
  END IF;
  INSERT INTO school_fee_invoices(invoice_number,school_id,school_name,student_id,student_name,class_name,
    fee_title,total_pi_amount,due_date,payer_uid,network,reference_usd_amount,reference_usd_per_pi,
    school_agreement_reference,school_bill_reference,payer_authorization_reference,issued_by)
  VALUES(p_invoice,p_school,institution.school_name,p_number,pupil.full_name,pupil.class_name,p_title,
    p_pi,p_due,p_payer,p_network,p_usd,314159,institution.agreement_reference,p_bill,p_authorization,p_uid)
  ON CONFLICT (school_id,network,school_bill_reference) WHERE school_bill_reference IS NOT NULL DO NOTHING
  RETURNING invoice_number INTO inserted_id;
  IF inserted_id IS NULL THEN
    SELECT * INTO existing FROM school_fee_invoices
      WHERE school_id = p_school AND network = p_network AND school_bill_reference = p_bill;
    IF existing.student_id = p_number AND existing.payer_uid = p_payer AND existing.fee_title = p_title
      AND existing.reference_usd_amount = p_usd AND existing.due_date = p_due
      AND existing.payer_authorization_reference = p_authorization THEN RETURN existing.invoice_number; END IF;
    RAISE EXCEPTION 'Conflicting school bill reference' USING ERRCODE = '23505';
  END IF;
  INSERT INTO school_audit_events(school_id,network,actor_uid,action,resource_id,details)
    VALUES(p_school,p_network,p_uid,'invoice_issued',inserted_id,jsonb_build_object('pi_amount',p_pi,'bill_reference',p_bill));
  RETURN inserted_id;
END;
$$;

CREATE OR REPLACE FUNCTION school_portal_acknowledge(p_school TEXT,p_network TEXT,p_uid TEXT,p_invoice TEXT,p_reference TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE inv school_fee_invoices%ROWTYPE;
BEGIN
  PERFORM school_portal_authorize(p_school,p_network,p_uid,TRUE);
  SELECT * INTO inv FROM school_fee_invoices
    WHERE invoice_number = p_invoice AND school_id = p_school AND network = p_network FOR UPDATE;
  IF NOT FOUND OR inv.status <> 'paid' OR p_reference IS NULL OR LENGTH(TRIM(p_reference)) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'A paid school invoice and confirmation reference are required' USING ERRCODE = '22023';
  END IF;
  IF inv.school_acknowledged_at IS NOT NULL THEN
    IF inv.school_acknowledgement_reference = p_reference THEN RETURN; END IF;
    RAISE EXCEPTION 'Acknowledgement already recorded' USING ERRCODE = '23505';
  END IF;
  UPDATE school_fee_invoices SET school_acknowledged_at = NOW(), school_acknowledgement_reference = p_reference, updated_at = NOW()
    WHERE invoice_number = p_invoice;
  INSERT INTO school_audit_events(school_id,network,actor_uid,action,resource_id,details)
    VALUES(p_school,p_network,p_uid,'school_acknowledged',p_invoice,jsonb_build_object('confirmation_reference',p_reference));
END;
$$;

-- Add unique learner locators and explicit, school-controlled installment permission.
ALTER TABLE school_students ADD COLUMN IF NOT EXISTS edupay_code TEXT NOT NULL
  DEFAULT ('EDU-' || UPPER(REPLACE(gen_random_uuid()::text,'-','')));
CREATE UNIQUE INDEX IF NOT EXISTS school_student_code_unique ON school_students(edupay_code);
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS allow_installments BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS pending_pi_amount NUMERIC(20,7);
-- Existing reservations were full-balance reservations. Preserve them on upgrade.
UPDATE school_fee_invoices SET pending_pi_amount=total_pi_amount-paid_pi_amount
  WHERE pending_payment_id IS NOT NULL AND pending_pi_amount IS NULL;

CREATE OR REPLACE FUNCTION school_portal_installments(p_school TEXT,p_network TEXT,p_uid TEXT,p_invoice TEXT,p_enabled BOOLEAN)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE inv school_fee_invoices%ROWTYPE;
BEGIN
  PERFORM school_portal_authorize(p_school,p_network,p_uid,TRUE);
  SELECT * INTO inv FROM school_fee_invoices WHERE invoice_number=p_invoice AND school_id=p_school AND network=p_network FOR UPDATE;
  IF NOT FOUND OR inv.status <> 'open' OR inv.pending_payment_id IS NOT NULL OR p_enabled IS NULL THEN
    RAISE EXCEPTION 'Open invoice without a pending payment required' USING ERRCODE='22023';
  END IF;
  IF inv.allow_installments = p_enabled THEN RETURN; END IF;
  UPDATE school_fee_invoices SET allow_installments=p_enabled,updated_at=NOW() WHERE invoice_number=p_invoice;
  INSERT INTO school_audit_events(school_id,network,actor_uid,action,resource_id,details)
    VALUES(p_school,p_network,p_uid,'installment_policy_changed',p_invoice,jsonb_build_object('allowed',p_enabled));
END;
$$;

CREATE OR REPLACE FUNCTION reserve_school_fee(p_invoice TEXT, p_uid TEXT, p_network TEXT, p_payment TEXT, p_amount NUMERIC)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE inv school_fee_invoices%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM school_fee_invoices WHERE invoice_number = p_invoice FOR UPDATE;
  IF NOT FOUND OR inv.payer_uid IS DISTINCT FROM p_uid OR inv.network <> p_network THEN
    RAISE EXCEPTION 'Invoice unavailable';
  END IF;
  IF inv.school_agreement_reference IS NULL OR inv.school_agreement_reference = '' THEN
    RAISE EXCEPTION 'School agreement is required';
  END IF;
  IF inv.status <> 'open' OR p_amount IS NULL OR p_amount <= 0 OR p_amount <> ROUND(p_amount,7) OR (p_amount > inv.total_pi_amount - inv.paid_pi_amount OR (NOT inv.allow_installments AND p_amount <> inv.total_pi_amount - inv.paid_pi_amount)) THEN
    RAISE EXCEPTION 'Payment must match the outstanding invoice balance';
  END IF;
  IF inv.pending_payment_id IS NOT NULL AND (inv.pending_payment_id <> p_payment OR inv.pending_pi_amount IS DISTINCT FROM p_amount) THEN
    RAISE EXCEPTION 'Another payment is pending for this invoice';
  END IF;
  UPDATE school_fee_invoices SET pending_payment_id = p_payment, pending_pi_amount = p_amount, updated_at = NOW() WHERE invoice_number = p_invoice;
END;
$$;

-- Called only after the backend verifies Pi completion. All three writes are atomic.
CREATE OR REPLACE FUNCTION settle_school_fee(p_invoice TEXT, p_uid TEXT, p_network TEXT, p_payment TEXT, p_amount NUMERIC)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE inv school_fee_invoices%ROWTYPE;
DECLARE recorded payments%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM school_fee_invoices WHERE invoice_number = p_invoice FOR UPDATE;
  IF NOT FOUND OR inv.payer_uid IS DISTINCT FROM p_uid OR inv.network <> p_network THEN
    RAISE EXCEPTION 'Invoice unavailable';
  END IF;
  SELECT * INTO recorded FROM payments WHERE pi_payment_id = p_payment FOR UPDATE;
  IF NOT FOUND OR recorded.user_uid <> p_uid OR recorded.network <> p_network OR recorded.pi_amount <> p_amount OR recorded.txid IS NULL THEN
    RAISE EXCEPTION 'Verified payment record is required';
  END IF;
  IF EXISTS (SELECT 1 FROM school_fee_payments WHERE pi_payment_id = p_payment AND invoice_number = p_invoice AND user_uid = p_uid AND pi_amount = p_amount) THEN
    RETURN;
  END IF;
  IF inv.pending_payment_id IS DISTINCT FROM p_payment OR p_amount <= 0 OR p_amount IS DISTINCT FROM inv.pending_pi_amount OR p_amount > inv.total_pi_amount - inv.paid_pi_amount THEN
    RAISE EXCEPTION 'Payment does not match the reserved invoice';
  END IF;
  INSERT INTO school_fee_payments(pi_payment_id, invoice_number, user_uid, payment_type, pi_amount)
    VALUES(p_payment, p_invoice, p_uid, CASE WHEN p_amount < inv.total_pi_amount - inv.paid_pi_amount THEN 'installment' ELSE 'full' END, p_amount);
  UPDATE school_fee_invoices SET paid_pi_amount = paid_pi_amount + p_amount,
    status = CASE WHEN paid_pi_amount + p_amount >= total_pi_amount THEN 'paid' ELSE 'open' END,
    pending_payment_id = NULL, pending_pi_amount = NULL, updated_at = NOW() WHERE invoice_number = p_invoice;
  UPDATE payments SET status = 'completed', completed_at = COALESCE(completed_at, NOW()), failed_at = NULL WHERE pi_payment_id = p_payment;
END;
$$;

-- Preserve old invoice descriptions; do not guess their purpose.
ALTER TABLE school_fee_invoices ADD COLUMN IF NOT EXISTS fee_category TEXT NOT NULL DEFAULT 'other'
 CHECK (fee_category IN ('tuition','uniform','meals','transport','books','exams','boarding','other'));

CREATE OR REPLACE FUNCTION school_portal_categorized_invoice(p_school TEXT, p_network TEXT, p_uid TEXT,
  p_number TEXT, p_invoice TEXT, p_bill TEXT, p_payer TEXT, p_authorization TEXT,
  p_title TEXT, p_usd NUMERIC, p_pi NUMERIC, p_due DATE, p_category TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE pupil school_students%ROWTYPE;
DECLARE institution education_schools%ROWTYPE;
DECLARE existing school_fee_invoices%ROWTYPE;
DECLARE inserted_id TEXT;
BEGIN
  PERFORM school_portal_authorize(p_school,p_network,p_uid,TRUE);
  SELECT * INTO pupil FROM school_students WHERE school_id = p_school AND network = p_network AND student_number = p_number FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student unavailable' USING ERRCODE = '22023'; END IF;
  SELECT * INTO institution FROM education_schools WHERE school_id = p_school AND network = p_network;
  IF p_category IS NULL OR p_category NOT IN ('tuition','uniform','meals','transport','books','exams','boarding','other') OR p_bill IS NULL OR p_payer IS NULL OR p_authorization IS NULL OR p_title IS NULL OR p_usd IS NULL OR p_usd <= 0 OR p_usd > 999999999.99 OR p_usd <> ROUND(p_usd, 2)
    OR p_pi IS NULL OR p_pi <> CEIL(p_usd / 314159 * 10000000) / 10000000 OR p_due IS NULL
    OR LENGTH(TRIM(p_bill)) NOT BETWEEN 1 AND 100 OR LENGTH(TRIM(p_payer)) NOT BETWEEN 1 AND 200
    OR LENGTH(TRIM(p_authorization)) NOT BETWEEN 1 AND 200 OR LENGTH(TRIM(p_title)) NOT BETWEEN 1 AND 160
    OR LENGTH(TRIM(institution.agreement_reference)) = 0 THEN
    RAISE EXCEPTION 'Invalid invoice details' USING ERRCODE = '22023';
  END IF;
  INSERT INTO school_fee_invoices(invoice_number,school_id,school_name,student_id,student_name,class_name,
    fee_title,total_pi_amount,due_date,payer_uid,network,reference_usd_amount,reference_usd_per_pi,
    school_agreement_reference,school_bill_reference,payer_authorization_reference,issued_by,fee_category)
  VALUES(p_invoice,p_school,institution.school_name,p_number,pupil.full_name,pupil.class_name,p_title,
    p_pi,p_due,p_payer,p_network,p_usd,314159,institution.agreement_reference,p_bill,p_authorization,p_uid,p_category)
  ON CONFLICT (school_id,network,school_bill_reference) WHERE school_bill_reference IS NOT NULL DO NOTHING
  RETURNING invoice_number INTO inserted_id;
  IF inserted_id IS NULL THEN
    SELECT * INTO existing FROM school_fee_invoices
      WHERE school_id = p_school AND network = p_network AND school_bill_reference = p_bill;
    IF existing.fee_category = p_category AND existing.student_id = p_number AND existing.payer_uid = p_payer AND existing.fee_title = p_title
      AND existing.reference_usd_amount = p_usd AND existing.due_date = p_due
      AND existing.payer_authorization_reference = p_authorization THEN RETURN existing.invoice_number; END IF;
    RAISE EXCEPTION 'Conflicting school bill reference' USING ERRCODE = '23505';
  END IF;
  INSERT INTO school_audit_events(school_id,network,actor_uid,action,resource_id,details)
    VALUES(p_school,p_network,p_uid,'invoice_issued',inserted_id,jsonb_build_object('pi_amount',p_pi,'bill_reference',p_bill,'fee_category',p_category));
  RETURN inserted_id;
END;
$$;


DO $$
BEGIN
IF EXISTS (
(SELECT data FROM edupay_before_payments EXCEPT ALL SELECT to_jsonb(p)-'network' FROM payments p)
UNION ALL
(SELECT to_jsonb(p)-'network' FROM payments p EXCEPT ALL SELECT data FROM edupay_before_payments)
) OR EXISTS (
(SELECT data FROM edupay_before_purchases EXCEPT ALL SELECT to_jsonb(p) FROM course_purchases p)
UNION ALL
(SELECT to_jsonb(p) FROM course_purchases p EXCEPT ALL SELECT data FROM edupay_before_purchases)
) THEN RAISE EXCEPTION 'Historical records changed; rolling back'; END IF;
END;
$$;
COMMIT;
SELECT 'payments' AS table_name,COUNT(*) AS records FROM payments
UNION ALL SELECT 'course_purchases',COUNT(*) FROM course_purchases
UNION ALL SELECT 'education_schools',COUNT(*) FROM education_schools
UNION ALL SELECT 'school_students',COUNT(*) FROM school_students
UNION ALL SELECT 'school_fee_invoices',COUNT(*) FROM school_fee_invoices
UNION ALL SELECT 'school_fee_payments',COUNT(*) FROM school_fee_payments;
