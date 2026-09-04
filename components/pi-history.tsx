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
  created_at: string;
  completed_at: string;
};

async function getPiAccessToken() {
  const deadline = Date.now() + 10_000;
  while (!window.Pi && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!window.Pi) throw new Error("Pi SDK is unavailable");
  await Promise.resolve(window.Pi.init({ version: "2.0", sandbox: true }));
  const auth = await window.Pi.authenticate(["username", "payments"], () => {});
  if (!auth?.accessToken) throw new Error("Pi authentication failed");
  return auth.accessToken as string;
}

export function PiHistory() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getPiAccessToken();
        const response = await fetch("/api/payments/history", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load history");
        if (active) setPayments(data.payments ?? []);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load history");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <main style={{ padding: 32 }}>Loading Pi transaction history…</main>;
  if (error) return <main style={{ padding: 32 }}><p role="alert">{error}</p></main>;

  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: 32 }}>
      <h1>Pi Transaction History</h1>
      <p style={{ color: "#666" }}>Completed EduPay Africa payments</p>
      {payments.length === 0 ? (
        <p>No completed payments found.</p>
      ) : (
        <div style={{ display: "grid", gap: 16, marginTop: 24 }}>
          {payments.map((payment) => (
            <article key={payment.pi_payment_id} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 16 }}>
              <strong>{payment.service_reference}</strong>
              <p>Receipt: {payment.receipt_number}</p>
              <p>Payment ID: <code>{payment.pi_payment_id}</code></p>
              <p>Transaction ID (TxID): <code>{payment.txid}</code></p>
              <p>Amount: π{payment.pi_amount}</p>
              <p>Transaction status: {payment.status}</p>
              <p>Completed: {new Date(payment.completed_at).toLocaleString()}</p>
              <Link href={`/receipts/${encodeURIComponent(payment.pi_payment_id)}`}>View receipt</Link>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
