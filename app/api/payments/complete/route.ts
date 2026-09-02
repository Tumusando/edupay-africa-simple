import { NextResponse } from "next/server";
import { PI_PLATFORM_API_BASE_URL } from "@/lib/pi-platform";

export async function POST(req: Request) {
  try {
    const { paymentId, txid } = await req.json();

    if (
      typeof paymentId !== "string" ||
      paymentId.trim().length === 0 ||
      typeof txid !== "string" ||
      txid.trim().length === 0
    ) {
      return NextResponse.json(
        { error: "Missing paymentId or txid" },
        { status: 400 }
      );
    }

    const apiKey = process.env.PI_API_KEY?.trim();
    if (!apiKey) {
      console.error("[pi-payment] completion configuration error: PI_API_KEY is unavailable");
      return NextResponse.json(
        { error: "Payment completion is not configured" },
        { status: 503 }
      );
    }

    const response = await fetch(
      `${PI_PLATFORM_API_BASE_URL}/payments/${encodeURIComponent(paymentId)}/complete`,
      {
        method: "POST",
        headers: {
          Authorization: `Key ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ txid: txid.trim() }),
      }
    );

    if (!response.ok) {
      console.error("[pi-payment] completion rejected", {
        paymentId,
        txid,
        status: response.status,
      });
      return NextResponse.json(
        { error: "Pi rejected payment completion" },
        { status: response.status }
      );
    }

    console.info("[pi-payment] completion confirmed", { paymentId, txid });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[pi-payment] completion request failed", {
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return NextResponse.json(
      {
        error: error.message || "Complete failed",
      },
      { status: 500 }
    );
  }
}
