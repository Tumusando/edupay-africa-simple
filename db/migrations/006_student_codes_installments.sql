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
