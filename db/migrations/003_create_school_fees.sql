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
