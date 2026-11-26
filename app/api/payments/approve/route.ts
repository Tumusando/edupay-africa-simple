import { requirePiUser } from "@/lib/payment-records";
import { approvePayment, paymentIdFrom } from "@/lib/payment-service";
import { apiFailure, privateJson } from "@/lib/api-errors";
export async function POST(req: Request) {
  try { const user = await requirePiUser(req); const body = await req.json(); return privateJson(await approvePayment(paymentIdFrom(body), user)); }
  catch (error) { return apiFailure(error); }
}
