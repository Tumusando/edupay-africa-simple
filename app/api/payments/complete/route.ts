import { NextResponse } from "next/server";
import { PI_PLATFORM_API_BASE_URL } from "@/lib/pi-platform";
import {
  markCompleted,
  markCompletionPending,
  markFailed,
  getPiPayment,
  getPaidCourse,
  unlockCourse,
  verifyPiAccessToken,
} from "@/lib/payment-records";

export async function POST(req: Request) {
  let paymentRecorded = false;
  let recordedPaymentId: string | null = null;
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
      console.error("[pi-payment] completion configuration error: PI_API_KEY is unavailable");
      return NextResponse.json(
        { error: "Payment completion is not configured" },
        { status: 503 }
      );
    }

    const piPayment = await getPiPayment(apiKey, paymentId.trim());
    if (piPayment.user_uid !== user.uid) {
      return NextResponse.json({ error: "Payment does not belong to the authenticated Pi user" }, { status: 403 });
    }
    if (piPayment.transaction?.txid !== txid.trim()) {
      return NextResponse.json({ error: "Pi transaction could not be verified" }, { status: 409 });
    }
    const course = getPaidCourse(piPayment);

    const recordStatus = await markCompletionPending({
      paymentId: piPayment.identifier,
      txid: piPayment.transaction.txid,
      user,
      piAmount: piPayment.amount,
      serviceReference: course.title,
    });
    paymentRecorded = true;
    recordedPaymentId = piPayment.identifier;
    if (recordStatus === "completed") {
      await unlockCourse({ paymentId: piPayment.identifier, userUid: user.uid, courseId: course.id });
      return NextResponse.json({ success: true, idempotent: true });
    }

    const response = await fetch(
      `${PI_PLATFORM_API_BASE_URL}/payments/${encodeURIComponent(piPayment.identifier)}/complete`,
      {
        method: "POST",
        headers: {
          Authorization: `Key ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ txid: piPayment.transaction.txid }),
      }
    );

    if (!response.ok) {
      console.error("[pi-payment] completion rejected", {
        paymentId,
        txid,
        status: response.status,
      });
      await markFailed(piPayment.identifier);
      return NextResponse.json(
        { error: "Pi rejected payment completion" },
        { status: response.status }
      );
    }

    await markCompleted(piPayment.identifier);
    await unlockCourse({ paymentId: piPayment.identifier, userUid: user.uid, courseId: course.id });
    console.info("[pi-payment] completion confirmed", { paymentId, txid });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    if (paymentRecorded && recordedPaymentId) {
      try {
        await markFailed(recordedPaymentId);
      } catch {
        // Preserve the original error; a later retry can reconcile the row.
      }
    }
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
