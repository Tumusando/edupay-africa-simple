import { listSchoolFeeInvoices } from "@/lib/school-fees";
import { requirePiUser } from "@/lib/payment-records";
import { apiFailure, privateJson } from "@/lib/api-errors";
import { PI_PAYMENT_CONFIG } from "@/lib/pi-platform";
export async function GET(req: Request) {
  try {
    const user = await requirePiUser(req);
    return privateJson({ invoices: await listSchoolFeeInvoices(user.uid), user, network: PI_PAYMENT_CONFIG.network,
      paymentsEnabled: PI_PAYMENT_CONFIG.network !== "mainnet" || process.env.PI_MAINNET_PAYMENTS_ENABLED === "true" });
  } catch (error) { return apiFailure(error); }
}
