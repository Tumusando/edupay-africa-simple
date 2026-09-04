import { getDatabase } from "@/lib/db";
import { PI_PLATFORM_API_BASE_URL } from "@/lib/pi-platform";
import { courseMemo, getCourse } from "@/lib/courses";

export const GCV_REFERENCE_VALUE = "314159";
export const GCV_REFERENCE_CURRENCY = "USD";
export const GCV_REFERENCE_TYPE = "community_reference";

export type PiUser = { uid: string; username: string };

export type PiPayment = {
  identifier: string;
  user_uid: string;
  amount: number;
  memo: string;
  transaction: { txid: string; verified: boolean } | null;
};

export async function verifyPiAccessToken(accessToken: string): Promise<PiUser> {
  const response = await fetch("https://api.minepi.com/v2/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Pi authentication could not be verified");
  const user = (await response.json()) as Partial<PiUser>;
  if (!user.uid || !user.username) throw new Error("Pi user data is incomplete");
  return { uid: user.uid, username: user.username };
}

export async function getPiPayment(apiKey: string, paymentId: string): Promise<PiPayment> {
  const response = await fetch(
    `${PI_PLATFORM_API_BASE_URL}/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: { Authorization: `Key ${apiKey}` },
      cache: "no-store",
    }
  );
  if (!response.ok) throw new Error("Pi payment could not be verified");

  const payment = (await response.json()) as Partial<PiPayment>;
  if (
    payment.identifier !== paymentId ||
    !payment.user_uid ||
    typeof payment.amount !== "number" ||
    !Number.isFinite(payment.amount) ||
    payment.amount <= 0 ||
    typeof payment.memo !== "string" ||
    payment.memo.trim().length === 0
  ) {
    throw new Error("Pi payment data is incomplete");
  }
  return payment as PiPayment;
}

export function getPaidCourse(payment: PiPayment) {
  const courseId = payment.memo.startsWith("EduPay course:")
    ? payment.memo.slice("EduPay course:".length)
    : "";
  const course = getCourse(courseId);
  if (!course || payment.memo !== courseMemo(course) || payment.amount !== course.piAmount) {
    throw new Error("The payment does not match an EduPay course price");
  }
  return course;
}

function newReceiptNumber() {
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  return `EDU-${stamp}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

export async function markCompletionPending(input: {
  paymentId: string;
  txid: string;
  user: PiUser;
  piAmount: number;
  serviceReference: string;
}) {
  const sql = getDatabase();
  const receiptNumber = newReceiptNumber();
  const rows = await sql`
    INSERT INTO payments (
      receipt_number, pi_payment_id, txid, user_uid, username, pi_amount,
      service_reference, status, pricing_reference_value,
      pricing_reference_currency, pricing_reference_type, approved_at
    ) VALUES (
      ${receiptNumber}, ${input.paymentId}, ${input.txid}, ${input.user.uid},
      ${input.user.username}, ${input.piAmount}, ${input.serviceReference},
      'completion_pending', ${GCV_REFERENCE_VALUE}, ${GCV_REFERENCE_CURRENCY},
      ${GCV_REFERENCE_TYPE}, NOW()
    )
    ON CONFLICT (pi_payment_id) DO UPDATE SET
      txid = COALESCE(payments.txid, EXCLUDED.txid),
      status = CASE WHEN payments.status = 'completed' THEN payments.status ELSE 'completion_pending' END
    RETURNING user_uid, status
  `;
  const record = rows[0] as { user_uid: string; status: string } | undefined;
  if (!record || record.user_uid !== input.user.uid) {
    throw new Error("Payment does not belong to the authenticated Pi user");
  }
  return record.status;
}

export async function markCompleted(paymentId: string) {
  const sql = getDatabase();
  await sql`
    UPDATE payments
    SET status = 'completed', completed_at = COALESCE(completed_at, NOW())
    WHERE pi_payment_id = ${paymentId}
  `;
}

export async function unlockCourse(input: { paymentId: string; userUid: string; courseId: string }) {
  const sql = getDatabase();
  await sql`
    INSERT INTO course_purchases (pi_payment_id, user_uid, course_id)
    VALUES (${input.paymentId}, ${input.userUid}, ${input.courseId})
    ON CONFLICT DO NOTHING
  `;
}

export async function hasCourseAccess(userUid: string, courseId: string, courseTitle: string) {
  const sql = getDatabase();
  // Completion is authoritative. If the entitlement insert was interrupted
  // after Pi completion, recover it from the completed, server-verified row.
  await sql`
    INSERT INTO course_purchases (pi_payment_id, user_uid, course_id)
    SELECT pi_payment_id, user_uid, ${courseId}
    FROM payments
    WHERE user_uid = ${userUid} AND service_reference = ${courseTitle} AND status = 'completed'
    ON CONFLICT DO NOTHING
  `;
  const rows = await sql`
    SELECT 1 FROM course_purchases cp
    JOIN payments p ON p.pi_payment_id = cp.pi_payment_id
    WHERE cp.user_uid = ${userUid} AND cp.course_id = ${courseId} AND p.status = 'completed'
    LIMIT 1
  `;
  return rows.length > 0;
}

export async function markFailed(paymentId: string) {
  const sql = getDatabase();
  await sql`
    UPDATE payments
    SET status = 'failed', failed_at = COALESCE(failed_at, NOW())
    WHERE pi_payment_id = ${paymentId} AND status <> 'completed'
  `;
}

export async function listCompletedPayments(userUid: string) {
  const sql = getDatabase();
  return sql`
    SELECT receipt_number, pi_payment_id, txid, username, pi_amount,
      service_reference, status, pricing_reference_value,
      pricing_reference_currency, pricing_reference_type, created_at,
      completed_at
    FROM payments
    WHERE user_uid = ${userUid} AND status = 'completed'
    ORDER BY completed_at DESC
  `;
}

export async function getCompletedPayment(paymentId: string, userUid: string) {
  const sql = getDatabase();
  const rows = await sql`
    SELECT receipt_number, pi_payment_id, txid, username, pi_amount,
      service_reference, status, pricing_reference_value,
      pricing_reference_currency, pricing_reference_type, created_at,
      completed_at
    FROM payments
    WHERE pi_payment_id = ${paymentId} AND user_uid = ${userUid} AND status = 'completed'
    LIMIT 1
  `;
  return rows[0] ?? null;
}
