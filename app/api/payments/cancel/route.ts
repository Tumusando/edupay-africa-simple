import { requirePiUser } from "@/lib/payment-records";
import { cancelPayment, paymentIdFrom } from "@/lib/payment-service";
import { apiFailure, privateJson } from "@/lib/api-errors";
export async function POST(req: Request) {
  try { const user = await requirePiUser(req); return privateJson(await cancelPayment(paymentIdFrom(await req.json()), user)); }
  catch (error) { return apiFailure(error); }
}
