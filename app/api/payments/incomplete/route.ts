import { apiFailure, privateJson } from "@/lib/api-errors";
import { paymentIdFrom } from "@/lib/payment-service";
import { recoverIncompletePayment } from "@/lib/payment-service";

// This endpoint is called by Pi's onIncompletePaymentFound callback, which
// runs before Pi.authenticate returns an access token. It never creates a
// payment and only completes an already submitted, app-owned payment.
export async function POST(req: Request) {
  try {
    const body = await req.json();
    return privateJson(await recoverIncompletePayment(paymentIdFrom(body)));
  } catch (error) { return apiFailure(error); }
}
