"use client";

import { useEffect, useState } from "react";
import { connectPi, forgetPayment, initializePi, piRequest, rememberPayment } from "@/lib/pi-client";
import { getPaidServiceById } from "@/lib/services";

declare global { interface Window { Pi: any; } }

export function ServiceTestCheckout({ serviceId }: { serviceId: string }) {
  const service = getPaidServiceById(serviceId);
  const [ready, setReady] = useState(false);
  const [auth, setAuth] = useState<Awaited<ReturnType<typeof connectPi>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [paymentId, setPaymentId] = useState<string | null>(null);

  useEffect(() => { initializePi().then(() => setReady(true)).catch(error => setMessage(error instanceof Error ? error.message : "Pi SDK is unavailable")); }, []);
  if (!service) return null;

  const connect = async () => {
    setBusy(true); setMessage("");
    try { setAuth(await connectPi()); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Pi connection failed"); }
    finally { setBusy(false); }
  };

  const pay = () => {
    if (!auth || !ready || busy) return;
    setBusy(true); setMessage("");
    try {
      window.Pi.createPayment({ amount: service.piAmount, memo: `EduPay service:${service.id}`, metadata: { service: service.id, test: true } }, {
        onReadyForServerApproval: async (id: string) => {
          rememberPayment(auth.user.uid, id); setPaymentId(id);
          await piRequest("/api/payments/approve", auth.accessToken, { paymentId: id });
        },
        onReadyForServerCompletion: async (id: string, txid: string) => {
          rememberPayment(auth.user.uid, id); setPaymentId(id);
          try {
            await piRequest("/api/payments/complete", auth.accessToken, { paymentId: id, txid });
            forgetPayment(auth.user.uid, id); setMessage("Payment confirmed. Your service test request was recorded.");
          } catch (error) { setMessage(error instanceof Error ? error.message : "Payment completion failed"); throw error; }
          finally { setBusy(false); }
        },
        onCancel: () => { setBusy(false); setMessage("Payment cancelled. No service request was recorded."); },
        onError: (error: unknown) => { setBusy(false); setMessage(error instanceof Error ? error.message : "Pi checkout failed"); },
      });
    } catch (error) { setBusy(false); setMessage(error instanceof Error ? error.message : "Pi checkout failed"); }
  };

  return <section className="mx-auto mt-8 max-w-2xl rounded-xl border bg-card p-5 shadow-sm">
    <h2 className="text-xl font-semibold">Test this service with Pi</h2>
    <p className="mt-2 text-sm text-muted-foreground">{service.description}. Sandbox/Testnet test amount: {service.piAmount} Pi. This records a test receipt; fulfilment is not a production order yet.</p>
    {message && <p role="alert" className="mt-4 rounded-md bg-muted p-3 text-sm">{message}</p>}
    {paymentId && <p className="mt-3 break-all text-xs text-muted-foreground">Payment ID: {paymentId}</p>}
    {!auth ? <button className="mt-4 rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60" disabled={!ready || busy} onClick={connect}>{busy ? "Connecting…" : ready ? "Connect Pi to test payment" : "Preparing Pi…"}</button>
      : <button className="mt-4 rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60" disabled={busy} onClick={pay}>{busy ? "Waiting for Pi…" : "Pay test amount with Pi"}</button>}
  </section>;
}
