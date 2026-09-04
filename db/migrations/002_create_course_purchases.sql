CREATE TABLE IF NOT EXISTS course_purchases (
  id BIGSERIAL PRIMARY KEY,
  pi_payment_id TEXT NOT NULL UNIQUE REFERENCES payments(pi_payment_id),
  user_uid TEXT NOT NULL,
  course_id TEXT NOT NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_uid, course_id)
);

CREATE INDEX IF NOT EXISTS course_purchases_user_uid_idx
  ON course_purchases (user_uid, unlocked_at DESC);
