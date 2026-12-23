"use client";

import { useEffect, useState } from "react";
import { connectPi, forgetPayment, initializePi, piRequest, rememberPayment, recoverIncompletePiPayment } from "@/lib/pi-client";
import { getPaidServiceById } from "@/lib/services";

declare global { interface Window { Pi: any; } }

export function ServiceTestCheckout({ serviceId }: { serviceId: string }) {
  const service = getPaidServiceById(serviceId);
  const [ready, setReady] = useState(false);
  const [auth, setAuth] = useState<Awaited<ReturnType<typeof connectPi>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [pendingPaymentIds, setPendingPaymentIds] = useState<string[]>([]);
  const [context, setContext] = useState<{ orderId?: string; routeName?: string; school?: string; country?: string; price?: string; orderName?: string; supplier?: string; totalUsd?: string; totalPi?: string } | null>(null);

  useEffect(() => {
    initializePi().then(() => setReady(true)).catch(error => setMessage(error instanceof Error ? error.message : "Pi SDK is unavailable"));
    try {
      const saved = sessionStorage.getItem("edupay-" + serviceId + "-context");
      if (saved) setContext(JSON.parse(saved));
    } catch { /* Optional service context only. */ }
    const onPaymentComplete = (event: Event) => {
      const detail = (event as CustomEvent<{ serviceId?: string }>).detail;
      if (detail.serviceId === serviceId) setCompleted(true);
    };
    const onContextUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ serviceId?: string; context?: typeof context }>).detail;
      if (detail.serviceId === serviceId) {
        setContext(detail.context || null)
        if (!detail.context) { setCompleted(false); setPaymentId(null); setMessage("") }
        else setCompleted(false)
      }
    };
    window.addEventListener("edupay-service-payment-complete", onPaymentComplete);
    window.addEventListener("edupay-service-context-updated", onContextUpdated);
    return () => {
      window.removeEventListener("edupay-service-payment-complete", onPaymentComplete);
      window.removeEventListener("edupay-service-context-updated", onContextUpdated);
    };
  }, [serviceId]);
  if (!service) return null;

  const paymentMemo = context?.orderId ? `EduPay service:${service.id}:${context.orderId}` : `EduPay service:${service.id}`;

  const connect = async () => {
    setBusy(true); setMessage("");
    try {
      const connection = await connectPi();
      setAuth(connection);
      setPendingPaymentIds(connection.pendingPaymentIds);
      if (connection.recoveryErrors.length) setMessage(connection.recoveryErrors.join(" "));
      const recovered = connection.recoveredPayments.find(payment => payment.memo === paymentMemo);
      if (recovered) {
        setCompleted(true);
        window.dispatchEvent(new CustomEvent("edupay-service-payment-complete", { detail: { serviceId, paymentId: recovered.paymentId } }));
        setMessage("A completed Pi payment was recovered. This booking/order is closed and cannot be paid again.");
      }
    }
    catch (error) { setMessage(error instanceof Error ? error.message : "Pi connection failed"); }
    finally { setBusy(false); }
  };

  const recoverPending = async () => {
    setBusy(true); setMessage("");
    try {
      for (const id of pendingPaymentIds) await recoverIncompletePiPayment(id);
      setPendingPaymentIds([]);
      setMessage("Payment status refreshed. You can continue when no pending payment remains.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Failed to refresh pending payment"); }
    finally { setBusy(false); }
  };

  const pay = () => {
    if (!auth || !ready || busy) return;
    setBusy(true); setMessage("");
    try {
      window.Pi.createPayment({ amount: service.piAmount, memo: paymentMemo, metadata: { service: service.id, orderId: context?.orderId, test: true } }, {
        onReadyForServerApproval: async (id: string) => {
          rememberPayment(auth.user.uid, id); setPaymentId(id);
          await piRequest("/api/payments/approve", auth.accessToken, { paymentId: id });
        },
        onReadyForServerCompletion: async (id: string, txid: string) => {
          rememberPayment(auth.user.uid, id); setPaymentId(id);
          try {
            await piRequest("/api/payments/complete", auth.accessToken, { paymentId: id, txid });
            forgetPayment(auth.user.uid, id); setMessage("Payment confirmed. Your service test request was recorded.");
            let orderId: string | undefined;
            try {
              const savedContext = JSON.parse(sessionStorage.getItem("edupay-" + serviceId + "-context") || "{}");
              orderId = savedContext.orderId || savedContext.bookingId;
            } catch { /* Optional service context only. */ }
            window.dispatchEvent(new CustomEvent("edupay-service-payment-complete", { detail: { serviceId, paymentId: id, orderId } }));
          } catch (error) { setMessage(error instanceof Error ? error.message : "Payment completion failed"); throw error; }
          finally { setBusy(false); }
        },
        onCancel: () => { setBusy(false); setMessage("Payment cancelled. No service request was recorded."); },
        onError: (error: unknown) => { setBusy(false); setMessage(error instanceof Error ? error.message : "Pi checkout failed"); },
      });
    } catch (error) { setBusy(false); setMessage(error instanceof Error ? error.message : "Pi checkout failed"); }
  };

  return <section id="pi-service-checkout" className="mx-auto mt-8 max-w-2xl rounded-xl border bg-card p-5 shadow-sm">
    <h2 className="text-xl font-semibold">Test this service with Pi</h2>
    <p className="mt-2 text-sm text-muted-foreground">{service.description}. Sandbox/Testnet test amount: {service.piAmount} Pi. This records a test receipt; fulfilment is not a production order yet.</p>
    {context && <div className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm"><strong>{context.routeName}</strong><p className="mt-1 text-muted-foreground">{context.school} · {context.country} · {context.price}</p></div>}
    {context && <div className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm"><strong>{context.orderName}</strong><p className="mt-1 text-muted-foreground">Supplier: {context.supplier} · Cart total: USD {context.totalUsd} · {context.totalPi} Pi reference</p></div>}
    <p className="mt-4 rounded-lg border border-amber-500/40 bg-amber-50 p-3 text-xs text-amber-950">Pi checkout amount: {service.piAmount} Pi Sandbox test amount. Product prices above are community-reference estimates and are not an order settlement yet.</p>
    {message && <p role="alert" className="mt-4 rounded-md bg-muted p-3 text-sm">{message}</p>}
    {paymentId && <p className="mt-3 break-all text-xs text-muted-foreground">Payment ID: {paymentId}</p>}
    {completed ? <p className="mt-4 rounded-md border border-green-600/30 bg-green-50 p-3 text-sm text-green-900">Payment confirmed. This booking/order is closed and cannot be paid again. Check your service history for the receipt.</p>
      : ["accommodation", "suppliers", "health", "insurance", "flights", "cross-border", "transport", "marketplace", "partnerships", "payroll", "scholarships", "records"].includes(serviceId) && !context ? <p className="mt-4 rounded-md border bg-muted p-3 text-sm">Choose a service item or complete its form first. The Pi payment button will appear for that selected request only.</p>
      : pendingPaymentIds.length > 0 ? <button className="mt-4 rounded-md bg-amber-600 px-4 py-2 text-white disabled:opacity-60" disabled={busy} onClick={recoverPending}>{busy ? "Refreshing…" : "Refresh & recover pending payment"}</button>
      : !auth ? <button className="mt-4 rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60" disabled={!ready || busy} onClick={connect}>{busy ? "Connecting…" : ready ? "Connect Pi to test payment" : "Preparing Pi…"}</button>
      : <button className="mt-4 rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60" disabled={busy} onClick={pay}>{busy ? "Waiting for Pi…" : "Pay test amount with Pi"}</button>}
  </section>;
}
