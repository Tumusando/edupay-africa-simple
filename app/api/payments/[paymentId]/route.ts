import { NextResponse } from "next/server";
import { getCompletedPayment, verifyPiAccessToken } from "@/lib/payment-records";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ paymentId: string }> }
) {
  try {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
    if (!token) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    const user = await verifyPiAccessToken(token);
    const { paymentId } = await params;
    const payment = await getCompletedPayment(paymentId, user.uid);
    if (!payment) return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    return NextResponse.json({ payment });
  } catch (error) {
    console.error("[pi-payment] receipt request failed", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json({ error: "Unable to load receipt" }, { status: 500 });
  }
}
