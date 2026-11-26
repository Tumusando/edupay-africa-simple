import { listCompletedPayments, requirePiUser } from "@/lib/payment-records";
import { apiFailure, privateJson } from "@/lib/api-errors";
export async function GET(req: Request) {
  try { const user = await requirePiUser(req); return privateJson({ payments: await listCompletedPayments(user.uid) }); }
  catch (error) { return apiFailure(error); }
}
