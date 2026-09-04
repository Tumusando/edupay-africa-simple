import { NextResponse } from "next/server";
import { PI_PLATFORM_API_BASE_URL } from "@/lib/pi-platform";
import { getPaidCourse, getPiPayment, verifyPiAccessToken } from "@/lib/payment-records";

export async function POST(req: Request) {
  try {
    const { paymentId } = await req.json();

    if (typeof paymentId !== "string" || paymentId.trim().length === 0) {
      return NextResponse.json(
        { error: "Missing paymentId" },
        { status: 400 }
      );
    }

    const accessToken = req.headers
      .get("authorization")
      ?.replace(/^Bearer\s+/i, "")
      .trim();
    if (!accessToken) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const user = await verifyPiAccessToken(accessToken);

    const apiKey = process.env.PI_API_KEY?.trim();
    if (!apiKey) {
      console.error("[pi-payment] approval configuration error: PI_API_KEY is unavailable");
      return NextResponse.json(
        { error: "Payment approval is not configured" },
        { status: 503 }
      );
    }

    const payment = await getPiPayment(apiKey, paymentId.trim());
    if (payment.user_uid !== user.uid) {
      return NextResponse.json({ error: "Payment does not belong to the authenticated Pi user" }, { status: 403 });
    }
    getPaidCourse(payment);

    const response = await fetch(
      `${PI_PLATFORM_API_BASE_URL}/payments/${encodeURIComponent(payment.identifier)}/approve`,
      {
        method: "POST",
        headers: {
          Authorization: `Key ${apiKey}`,
          "Content-Type": "application/json",
        },
      }
    );

    if (!response.ok) {
      console.error("[pi-payment] approval rejected", {
        paymentId,
        status: response.status,
      });
      return NextResponse.json(
        { error: "Pi rejected payment approval" },
        { status: response.status }
      );
    }

    console.info("[pi-payment] approval confirmed", { paymentId });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[pi-payment] approval request failed", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json(
      {
        error: error.message || "Approve failed",
      },
      { status: 500 }
    );
  }
}
