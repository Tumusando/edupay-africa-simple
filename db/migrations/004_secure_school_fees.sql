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
