CREATE TABLE IF NOT EXISTS payments (
  id BIGSERIAL PRIMARY KEY,
  receipt_number TEXT NOT NULL UNIQUE,
  pi_payment_id TEXT NOT NULL UNIQUE,
  txid TEXT UNIQUE,
  user_uid TEXT NOT NULL,
  username TEXT NOT NULL,
  pi_amount NUMERIC(20, 7) NOT NULL,
  service_reference TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('completion_pending', 'completed', 'failed')),
  pricing_reference_value NUMERIC(20, 2) NOT NULL,
  pricing_reference_currency TEXT NOT NULL DEFAULT 'USD',
  pricing_reference_type TEXT NOT NULL DEFAULT 'community_reference',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS payments_user_uid_completed_at_idx
  ON payments (user_uid, completed_at DESC);
