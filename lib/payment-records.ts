import { getDatabase } from "@/lib/db";
import { PI_PLATFORM_API_BASE_URL, PI_PAYMENT_CONFIG } from "@/lib/pi-platform";
import { courseMemo, getCourse } from "@/lib/courses";
import { getPaidServiceById, serviceMemo } from "@/lib/services";
import { getPaidSchoolFee } from "@/lib/school-fees";
import { ApiError } from "@/lib/api-errors";
import { piUnits } from "@/lib/pricing";

export const GCV_REFERENCE_VALUE = "314159";
export const GCV_REFERENCE_CURRENCY = "USD";
export const GCV_REFERENCE_TYPE = "community_reference";
export type PiUser = { uid: string; username: string };
export type PiPayment = {
  identifier: string; user_uid: string; amount: number; memo: string;
  network: string; direction: string; to_address: string;
  status: { developer_approved: boolean; developer_completed: boolean; transaction_verified: boolean; cancelled: boolean; user_cancelled: boolean };
  transaction: { txid: string; verified: boolean } | null;
};
export async function verifyPiAccessToken(accessToken: string): Promise<PiUser> {
  const response = await fetch(PI_PLATFORM_API_BASE_URL + "/me", {
    headers: { Authorization: "Bearer " + accessToken }, cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new ApiError("Pi authentication could not be verified. Reconnect Pi.", response.status === 401 ? 401 : 503);
  const user = await response.json() as Partial<PiUser>;
  if (!user.uid || !user.username) throw new ApiError("Pi user data is incomplete", 401);
  return { uid: user.uid, username: user.username };
}
export async function requirePiUser(req: Request) {
  const header = req.headers.get("authorization");
  if (!header || !/^Bearer\s+\S+$/i.test(header)) throw new ApiError("Connect with Pi to continue", 401);
  return verifyPiAccessToken(header.replace(/^Bearer\s+/i, ""));
}
export function piApiKey() {
  const key = process.env.PI_API_KEY?.trim();
  if (!key) throw new ApiError("Pi payments are not configured", 503);
  return key;
}
export async function getPiPayment(apiKey: string, paymentId: string): Promise<PiPayment> {
  const response = await fetch(PI_PLATFORM_API_BASE_URL + "/payments/" + encodeURIComponent(paymentId), {
    headers: { Authorization: "Key " + apiKey }, cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new ApiError("Pi payment could not be verified", 502);
  const payment = await response.json() as PiPayment;
  if (payment.identifier !== paymentId || !payment.user_uid || typeof payment.amount !== "number" ||
      !Number.isFinite(payment.amount) || payment.amount <= 0 || !payment.memo || !payment.status ||
      payment.direction !== "user_to_app" || payment.network !== (PI_PAYMENT_CONFIG.network === "mainnet" ? "Pi Network" : "Pi Testnet")) {
    throw new ApiError("Payment does not match this app's network or payment type", 409);
  }
  piUnits(payment.amount);
  if (PI_PAYMENT_CONFIG.network === "mainnet" && (!process.env.PI_APP_WALLET || payment.to_address !== process.env.PI_APP_WALLET.trim())) {
    throw new ApiError("Payment recipient could not be verified", 409);
  }
  return payment;
}
export async function getPaidService(payment: PiPayment) {
  if (payment.memo.startsWith("EduPay school-fee-request:")) {
    const requestId = payment.memo.slice("EduPay school-fee-request:".length);
    if (!/^[A-Za-z0-9-]{10,80}$/.test(requestId)) throw new ApiError("Invalid school fee payment request", 409);
    return { kind: "service" as const, service: { id: "school-fee-request", title: "School fee payment request", description: "Payer-entered school fee request", piAmount: payment.amount } };
  }
  if (payment.memo.startsWith("EduPay course:")) {
    const course = getCourse(payment.memo.slice("EduPay course:".length));
    if (!course || payment.memo !== courseMemo(course) || piUnits(payment.amount) !== piUnits(course.piAmount)) {
      throw new ApiError("Payment does not match a course price", 409);
    }
    // The current catalogue is test content, not a mainnet product.
    if (PI_PAYMENT_CONFIG.network === "mainnet") throw new ApiError("Course checkout is not available on mainnet", 409);
    return { kind: "course" as const, course };
  }
  if (payment.memo.startsWith("EduPay school-fee:")) return { kind: "school-fee" as const, ...await getPaidSchoolFee(payment) };
  if (payment.memo.startsWith("EduPay service:")) {
    // Service flows may append their own order/request ID to the stable
    // service memo. Keep the service and amount validation, while allowing
    // `EduPay service:scholarships:scholarship-...` to be completed.
    const serviceId = payment.memo.slice("EduPay service:".length).split(":", 1)[0];
    const service = getPaidServiceById(serviceId);
    const expectedMemo = service ? serviceMemo(service) : "";
    const validMemo = Boolean(service && (payment.memo === expectedMemo || payment.memo.startsWith(expectedMemo + ":")));
    if (!service || !validMemo || piUnits(payment.amount) !== piUnits(service.piAmount)) {
      throw new ApiError("Payment does not match a service test price", 409);
    }
    if (PI_PAYMENT_CONFIG.network === "mainnet") throw new ApiError("Generic service checkout is not available on mainnet", 409);
    return { kind: "service" as const, service };
  }
  throw new ApiError("Payment is not for an EduPay service", 409);
}
export async function markCompletionPending(input: { paymentId: string; txid: string; user: PiUser; piAmount: number; serviceReference: string }) {
  const sql = getDatabase();
  const receipt = "EDU-" + crypto.randomUUID().toUpperCase();
  const rows = await sql`
    INSERT INTO payments (receipt_number, pi_payment_id, txid, user_uid, username, pi_amount, service_reference,
      status, pricing_reference_value, pricing_reference_currency, pricing_reference_type, network, approved_at)
    VALUES (${receipt}, ${input.paymentId}, ${input.txid}, ${input.user.uid}, ${input.user.username}, ${input.piAmount},
      ${input.serviceReference}, 'completion_pending', ${GCV_REFERENCE_VALUE}, 'USD', 'community_reference', ${PI_PAYMENT_CONFIG.network}, NOW())
    ON CONFLICT (pi_payment_id) DO UPDATE SET
      txid = COALESCE(payments.txid, EXCLUDED.txid),
      status = CASE WHEN payments.status = 'completed' THEN 'completed' ELSE 'completion_pending' END
    WHERE payments.user_uid = EXCLUDED.user_uid AND payments.network = EXCLUDED.network
      AND payments.pi_amount = EXCLUDED.pi_amount AND (payments.txid IS NULL OR payments.txid = EXCLUDED.txid)
      AND payments.service_reference = EXCLUDED.service_reference
    RETURNING status
  `;
  if (!rows[0]) throw new ApiError("Stored payment details do not match", 409);
  return rows[0].status as string;
}
export async function markCompleted(paymentId: string) {
  const sql = getDatabase();
  await sql`UPDATE payments SET status = 'completed', completed_at = COALESCE(completed_at, NOW()), failed_at = NULL WHERE pi_payment_id = ${paymentId}`;
}
export async function unlockCourse(input: { paymentId: string; userUid: string; courseId: string }) {
  const sql = getDatabase();
  await sql`INSERT INTO course_purchases(pi_payment_id, user_uid, course_id)
    VALUES (${input.paymentId}, ${input.userUid}, ${input.courseId}) ON CONFLICT DO NOTHING`;
}
export async function hasCourseAccess(userUid: string, courseId: string, courseTitle: string) {
  const sql = getDatabase();
  await sql`INSERT INTO course_purchases(pi_payment_id, user_uid, course_id)
    SELECT pi_payment_id, user_uid, ${courseId} FROM payments
    WHERE user_uid = ${userUid} AND service_reference = ${courseTitle} AND status = 'completed' AND network = ${PI_PAYMENT_CONFIG.network}
    ON CONFLICT DO NOTHING`;
  const rows = await sql`SELECT 1 FROM course_purchases cp JOIN payments p ON p.pi_payment_id = cp.pi_payment_id
    WHERE cp.user_uid = ${userUid} AND cp.course_id = ${courseId} AND p.status = 'completed' AND p.network = ${PI_PAYMENT_CONFIG.network} LIMIT 1`;
  return rows.length > 0;
}
export async function listCompletedPayments(userUid: string) {
  const sql = getDatabase();
  return sql`SELECT receipt_number, pi_payment_id, txid, username, pi_amount, service_reference, status,
    pricing_reference_value, pricing_reference_currency, pricing_reference_type, network, created_at, completed_at
    FROM payments WHERE user_uid = ${userUid} AND status = 'completed' AND network = ${PI_PAYMENT_CONFIG.network}
    ORDER BY completed_at DESC`;
}
export async function getCompletedPayment(paymentId: string, userUid: string) {
  const sql = getDatabase();
  const rows = await sql`SELECT receipt_number, pi_payment_id, txid, username, pi_amount, service_reference, status,
    pricing_reference_value, pricing_reference_currency, pricing_reference_type, network, created_at, completed_at
    FROM payments WHERE pi_payment_id = ${paymentId} AND user_uid = ${userUid} AND status = 'completed' AND network = ${PI_PAYMENT_CONFIG.network} LIMIT 1`;
  return rows[0] ?? null;
}
