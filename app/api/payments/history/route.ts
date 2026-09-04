import { NextResponse } from "next/server";
import { listCompletedPayments, verifyPiAccessToken } from "@/lib/payment-records";

export async function GET(req: Request) {
  try {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
    if (!token) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    const user = await verifyPiAccessToken(token);
    const payments = await listCompletedPayments(user.uid);
    return NextResponse.json({ payments });
  } catch (error) {
    console.error("[pi-payment] history request failed", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json({ error: "Unable to load payment history" }, { status: 500 });
  }
}
