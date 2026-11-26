import { requirePiUser } from "@/lib/payment-records";
import { completePayment, paymentIdFrom } from "@/lib/payment-service";
import { ApiError, apiFailure, privateJson } from "@/lib/api-errors";
export async function POST(req: Request) {
  try {
    const user = await requirePiUser(req); const body = await req.json();
    if (typeof body.txid !== "string" || !body.txid.trim()) throw new ApiError("A transaction ID is required");
    const result = await completePayment(paymentIdFrom(body), user, body.txid.trim());
    if (result.status !== "completed") throw new ApiError("Pi has not confirmed completion. Check payment.", 409);
    return privateJson(result);
  } catch (error) { return apiFailure(error); }
}
