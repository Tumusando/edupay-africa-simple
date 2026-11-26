import QRCode from "qrcode";
import { requirePiUser } from "@/lib/payment-records";
import { listSchoolFeeInvoices } from "@/lib/school-fees";
import { ApiError, apiFailure, privateJson } from "@/lib/api-errors";
import { PI_PAYMENT_CONFIG } from "@/lib/pi-platform";
export async function POST(req: Request) {
  try {
    const user = await requirePiUser(req);
    const body = await req.json();
    const invoices = await listSchoolFeeInvoices(user.uid);
    if (!invoices.some(invoice => invoice.invoiceNumber === body.invoiceNumber)) throw new ApiError("Invoice unavailable", 404);
    const origin = process.env.NEXT_PUBLIC_APP_URL;
    if (!origin) throw new ApiError("Invoice QR links are not configured yet", 503);
    const url = new URL("/fees", origin);
    if (url.protocol !== "https:" && !(PI_PAYMENT_CONFIG.network !== "mainnet" && url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
      throw new ApiError("Invoice links require a secure app URL", 503);
    }
    // This is a locator, never an authorization token or a student profile.
    url.searchParams.set("invoice", body.invoiceNumber);
    const image = await QRCode.toDataURL(url.toString(), { errorCorrectionLevel: "M", width: 320, margin: 4 });
    return privateJson({ image, url: url.toString() });
  } catch (error) { return apiFailure(error); }
}
