"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { connectPi } from "@/lib/pi-client";

type Payment = {
  receipt_number: string;
  pi_payment_id: string;
  txid: string;
  username: string;
  pi_amount: string | number;
  service_reference: string;
  status: string;
  pricing_reference_value: string | number;
  pricing_reference_currency: string;
  pricing_reference_type: string;
  completed_at: string;
  network: string;
};

export function PiReceipt({ paymentId }: { paymentId: string }) {
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const auth = await connectPi();
        const response = await fetch(`/api/payments/${encodeURIComponent(paymentId)}`, {
          headers: { Authorization: `Bearer ${auth.accessToken}` },
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Receipt not found");
        setPayment(data.payment);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to load receipt");
      }
    })();
  }, [paymentId]);

  if (error) return <main style={{ padding: 32 }}><p role="alert">{error}</p></main>;
  if (!payment) return <main style={{ padding: 32 }}>Loading receipt…</main>;

  return (
    <main style={{ maxWidth: 700, margin: "0 auto", padding: 32 }}>
      <h1>EduPay Africa Receipt</h1><p>Network: {payment.network}. {payment.network !== "mainnet" && "Test payment — not settlement of real school fees."}</p>
      <p><strong>{payment.receipt_number}</strong></p>
      <hr />
      <p>Username: {payment.username}</p>
      <p>Service/reference: {payment.service_reference}</p>
      <p>Pi amount: π{payment.pi_amount}</p>
      <p>Transaction status: {payment.status}</p><p>This receipt confirms the Pi payment to the app. Check your invoice for school acknowledgement.</p>
      <p>Completed: {new Date(payment.completed_at).toLocaleString()}</p>
      <p>Payment ID: <code>{payment.pi_payment_id}</code></p>
      <p>Transaction ID (TxID): <code>{payment.txid}</code></p>
      <hr />
      <p style={{ color: "#666" }}>
        GCV/community reference value: 1 Pi = USD 314,159. This is an EduPay Africa community reference, not an official Pi Network price, market price, exchange rate, or redemption guarantee.
      </p>
      <button type="button" onClick={() => window.print()} style={{ margin: "16px 0", display: "block" }}>Print / save receipt</button><Link href="/history">Back to transaction history</Link>
    </main>
  );
}
