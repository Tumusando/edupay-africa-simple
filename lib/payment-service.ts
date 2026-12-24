import "server-only";
import { ApiError } from "@/lib/api-errors";
import { PI_PLATFORM_API_BASE_URL, assertPaymentsEnabled } from "@/lib/pi-platform";
import { getPiPayment, getPaidService, markCompletionPending, markCompleted, unlockCourse, piApiKey, type PiUser } from "@/lib/payment-records";
import { reserveSchoolFee, recordSchoolFeePayment, releaseSchoolFee } from "@/lib/school-fees";

async function ownedPayment(paymentId: string, user: PiUser) {
  const key = piApiKey();
  const payment = await getPiPayment(key, paymentId);
  if (payment.user_uid !== user.uid) throw new ApiError("This payment belongs to another Pi user", 403);
  return { key, payment };
}
async function piAction(key: string, id: string, action: string, body: object = {}) {
  return fetch(PI_PLATFORM_API_BASE_URL + "/payments/" + encodeURIComponent(id) + "/" + action, {
    method: "POST", headers: { Authorization: "Key " + key, "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
}
async function completeAndWaitForPi(key: string, paymentId: string, txid: string) {
  let current = await getPiPayment(key, paymentId);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (current.status.developer_completed && current.status.transaction_verified && current.transaction?.verified && current.transaction.txid === txid) return current;
    // Pi can briefly return an unknown/transient error while the blockchain
    // transaction is propagating. Completion is idempotent, so retry the
    // server-side acknowledgement before returning a pending result. Never
    // mark the payment complete unless the subsequent GET is verified.
    if (!current.status.cancelled && !current.status.user_cancelled) {
      await piAction(key, paymentId, "complete", { txid });
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
    current = await getPiPayment(key, paymentId);
  }
  return current;
}
export async function approvePayment(paymentId: string, user: PiUser) {
  assertPaymentsEnabled();
  const { key, payment } = await ownedPayment(paymentId, user);
  if (payment.status.cancelled || payment.status.user_cancelled || payment.status.developer_completed) throw new ApiError("Payment is no longer awaiting approval", 409);
  const service = await getPaidService(payment);
  if (service.kind === "school-fee") await reserveSchoolFee(payment, service.invoiceNumber);
  // Leave the reservation intact on an ambiguous timeout. Reconciliation checks Pi.
  if (!payment.status.developer_approved) {
    const response = await piAction(key, paymentId, "approve");
    if (!response.ok) throw new ApiError("Pi approval was not confirmed. Use Check payment before trying again.", 502);
  }
  return { success: true };
}
export async function completePayment(paymentId: string, user: PiUser, expectedTxid?: string) {
  const { key, payment } = await ownedPayment(paymentId, user);
  if (payment.status.cancelled || payment.status.user_cancelled) {
    await releaseSchoolFee(payment);
    return { success: true, status: "cancelled" };
  }
  const txid = payment.transaction?.txid;
  if (!txid) return { success: true, status: "pending" };
  if (expectedTxid && txid !== expectedTxid) throw new ApiError("Transaction does not match Pi's record", 409);
  const service = await getPaidService(payment);
  await markCompletionPending({ paymentId, txid, user, piAmount: payment.amount,
    serviceReference: service.kind === "course" ? service.course.title : service.kind === "school-fee" ? service.serviceReference : service.service.title });
  const verified = await completeAndWaitForPi(key, paymentId, txid);
  if (!verified.status.developer_completed || !verified.status.transaction_verified ||
      !verified.transaction?.verified || verified.transaction.txid !== txid ||
      verified.user_uid !== user.uid || verified.amount !== payment.amount || verified.memo !== payment.memo ||
      verified.status.cancelled || verified.status.user_cancelled) throw new ApiError("Pi has not confirmed this transaction yet", 409);
  if (service.kind === "school-fee") await recordSchoolFeePayment(verified, service.invoiceNumber);
  else {
    await markCompleted(paymentId);
    if (service.kind === "course") await unlockCourse({ paymentId, userUid: user.uid, courseId: service.course.id });
  }
  return { success: true, status: "completed" };
}

// Pi invokes onIncompletePaymentFound before authenticate() resolves, so no
// user Bearer token exists yet. This recovery path is intentionally limited to
// an existing Pi payment: the server fetches it by ID, verifies the app,
// network, memo and amount, and only completes a transaction Pi already shows.
export async function recoverIncompletePayment(paymentId: string) {
  const key = piApiKey();
  const payment = await getPiPayment(key, paymentId);
  if (payment.status.cancelled || payment.status.user_cancelled) {
    await releaseSchoolFee(payment);
    return { success: true, status: "cancelled" as const };
  }
  const txid = payment.transaction?.txid;
  if (!txid) return { success: true, status: "pending" as const };
  if (!payment.memo.startsWith("EduPay ")) throw new ApiError("Payment is not an EduPay payment", 409);
  const verified = await completeAndWaitForPi(key, paymentId, txid);
  if (!verified.status.developer_completed || !verified.status.transaction_verified ||
      !verified.transaction?.verified || verified.transaction.txid !== txid ||
      verified.amount !== payment.amount || verified.memo !== payment.memo ||
      verified.status.cancelled || verified.status.user_cancelled) {
    throw new ApiError("Pi has not confirmed this transaction yet", 409);
  }
  try {
    const service = await getPaidService(verified);
    const recoveryUser = { uid: verified.user_uid, username: verified.user_uid };
    if (service.kind === "school-fee") await recordSchoolFeePayment(verified, service.invoiceNumber);
    else {
      await markCompletionPending({ paymentId, txid, user: recoveryUser, piAmount: payment.amount,
        serviceReference: service.kind === "course" ? service.course.title : service.service.title });
      await markCompleted(paymentId);
      if (service.kind === "course") await unlockCourse({ paymentId, userUid: verified.user_uid, courseId: service.course.id });
    }
  } catch (error) {
    // Pi has already settled the blockchain payment. Keep the payment
    // completed even if Neon is temporarily unavailable; the authenticated
    // recovery path can finish the local receipt/unlock on the next visit.
    console.error("[edupay] local recovery recording deferred", { type: error instanceof Error ? error.name : "Unknown" });
    return { success: true, status: "completed" as const, localRecording: "pending" as const };
  }
  return { success: true, status: "completed" as const };
}
export async function cancelPayment(paymentId: string, user: PiUser) {
  const { key, payment } = await ownedPayment(paymentId, user);
  if (payment.transaction || payment.status.developer_completed) throw new ApiError("This payment may have moved funds. Check payment instead of cancelling.", 409);
  if (!payment.status.cancelled && !payment.status.user_cancelled) {
    const response = await piAction(key, paymentId, "cancel");
    if (!response.ok) throw new ApiError("Pi has not confirmed cancellation", 502);
  }
  await releaseSchoolFee(await getPiPayment(key, paymentId));
  return { success: true, status: "cancelled" };
}
export function paymentIdFrom(body: { paymentId?: unknown }) {
  if (typeof body.paymentId !== "string" || !body.paymentId.trim() || body.paymentId.length > 200) throw new ApiError("A payment ID is required");
  return body.paymentId.trim();
}
