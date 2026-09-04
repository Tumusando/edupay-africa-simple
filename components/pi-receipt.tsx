"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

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
};

export function PiReceipt({ paymentId }: { paymentId: string }) {
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        while (!window.Pi) await new Promise((resolve) => setTimeout(resolve, 100));
        await Promise.resolve(window.Pi.init({ version: "2.0", sandbox: true }));
        const auth = await window.Pi.authenticate(["username", "payments"], () => {});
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
      <h1>EduPay Africa Receipt</h1>
      <p><strong>{payment.receipt_number}</strong></p>
      <hr />
      <p>Username: {payment.username}</p>
      <p>Service/reference: {payment.service_reference}</p>
      <p>Pi amount: π{payment.pi_amount}</p>
      <p>Transaction status: {payment.status}</p>
      <p>Completed: {new Date(payment.completed_at).toLocaleString()}</p>
      <p>Payment ID: <code>{payment.pi_payment_id}</code></p>
      <p>Transaction ID (TxID): <code>{payment.txid}</code></p>
      <hr />
      <p style={{ color: "#666" }}>
        GCV/community reference value: 1 Pi = USD 314,159. This is an EduPay Africa community reference, not an official Pi Network price, market price, exchange rate, or redemption guarantee.
      </p>
      <Link href="/history">Back to transaction history</Link>
    </main>
  );
}
