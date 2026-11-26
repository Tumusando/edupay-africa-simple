import { getCompletedPayment, requirePiUser } from "@/lib/payment-records";
import { ApiError, apiFailure, privateJson } from "@/lib/api-errors";
export async function GET(req: Request, { params }: { params: Promise<{ paymentId: string }> }) {
  try {
    const user = await requirePiUser(req); const { paymentId } = await params;
    const payment = await getCompletedPayment(paymentId, user.uid);
    if (!payment) throw new ApiError("Receipt unavailable", 404);
    return privateJson({ payment });
  } catch (error) { return apiFailure(error); }
}
