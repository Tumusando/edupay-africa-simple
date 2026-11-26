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
