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

