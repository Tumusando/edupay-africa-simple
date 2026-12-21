"use client";

import Link from "next/link";
import { connectPi as authenticatePi, initializePi, rememberPayment, forgetPayment } from "@/lib/pi-client";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    Pi: any;
  }
}

type Course = {
  id: string;
  title: string;
  instructor: string;
  level: string;
  duration: string;
  piAmount: number;
};

async function paymentRequest(path: string, body: Record<string, string>, token: string) {
  // Pi Sandbox can load a Vercel Preview through its query-string bypass without
  // retaining the bypass cookie for a later API request. Preserve only Vercel's
  // two bypass parameters so approval/completion reach the same Preview.
  const requestUrl = new URL(path, window.location.origin);
  for (const name of ["x-vercel-protection-bypass", "x-vercel-set-bypass-cookie"]) {
    const value = new URLSearchParams(window.location.search).get(name);
    if (value) requestUrl.searchParams.set(name, value);
  }
  const response = await fetch(`${requestUrl.pathname}${requestUrl.search}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success !== true) throw new Error(data.error || "Payment verification failed.");
}

export function CourseCatalog({ courses }: { courses: Course[] }) {
  const [message, setMessage] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [payerUid, setPayerUid] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [recoveryBlocked, setRecoveryBlocked] = useState(false);
  const [pendingPaymentIds, setPendingPaymentIds] = useState<string[]>([]);
  const [recoveryCourseId, setRecoveryCourseId] = useState<string | null>(null);
  const paymentInitiationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPaymentInitiationTimer = () => {
    if (paymentInitiationTimer.current !== null) {
      clearTimeout(paymentInitiationTimer.current);
      paymentInitiationTimer.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    initializePi()
      .then(() => {
        if (active) setSdkReady(true);
      })
      .catch((error) => {
        if (active) {
          setMessage(
            error instanceof Error
              ? `Pi checkout is unavailable: ${error.message}`
              : "Pi checkout is unavailable. Open the app from its Pi Sandbox URL and try again."
          );
        }
      });
    return () => {
      active = false;
      clearPaymentInitiationTimer();
    };
  }, []);

  const connectPi = async (courseId: string) => {
    try {
      setMessage(null);
      setConnecting(courseId);
      const auth = await authenticatePi();
      if (!auth?.accessToken) throw new Error("Pi authentication did not return an access token.");
      setAccessToken(auth.accessToken);
      setPayerUid(auth.user.uid);
      setRecoveryCourseId(courseId);
      setPendingPaymentIds(auth.pendingPaymentIds);
      const recoveredCourse = auth.recoveredPaymentMemos.find(memo => memo === `EduPay course:${courseId}`);
      if (recoveredCourse) {
        setRecoveryBlocked(true);
        setMessage("Your previous Pi payment was recovered and the course is unlocked. Opening it now…");
        window.location.assign(`/learning/${encodeURIComponent(courseId)}`);
        return;
      }
      setRecoveryBlocked(auth.recoveryErrors.length > 0);
      setMessage(auth.recoveryErrors.length
        ? auth.recoveryErrors.join(" ") + " Reconnect to retry recovery before starting a new payment."
        : "Pi connected. Tap Pay with Pi & unlock to open the payment sheet.");
    } catch (error) {
      setMessage(error instanceof Error ? `Pi authentication error: ${error.message}` : "Pi authentication failed.");
    } finally {
      setConnecting((current) => current === courseId ? null : current);
    }
  };

  const buy = (course: Course) => {
    if (recoveryBlocked) {
      setMessage("A previous Pi payment is still being recovered. Do not start another payment; reconnect and try again.");
      return;
    }
    if (!accessToken) {
      void connectPi(course.id);
      return;
    }

    const token = accessToken;
    try {
      setMessage(null);
      setPaying(course.id);
      clearPaymentInitiationTimer();
      // Pi should call its first payment callback immediately after opening its
      // native flow. Without this recovery path a failed launch leaves exactly
      // one course stuck on "Waiting for Pi…" forever.
      paymentInitiationTimer.current = setTimeout(() => {
        setPaying((current) => current === course.id ? null : current);
        setMessage("Pi did not start the payment flow. Please try again.");
        paymentInitiationTimer.current = null;
      }, 15_000);
      // Keep this invocation directly in the checkout gesture. In particular,
      // do not await Pi.authenticate here: Pi Browser needs this call to be the
      // action that follows the user's Pay tap.
      void Promise.resolve(window.Pi.createPayment({ amount: course.piAmount, memo: `EduPay course:${course.id}`, metadata: { service: "course", courseId: course.id } }, {
        onReadyForServerApproval: async (paymentId: string) => {
          if (payerUid) rememberPayment(payerUid, paymentId);
          clearPaymentInitiationTimer();
          try {
            await paymentRequest("/api/payments/approve", { paymentId }, token);
          } catch (error) {
            setPaying(null);
            setMessage(error instanceof Error ? `Pi payment approval error: ${error.message}` : "Pi payment approval failed.");
            throw error;
          }
        },
        onReadyForServerCompletion: async (paymentId: string, txid: string) => {
          if (payerUid) rememberPayment(payerUid, paymentId);
          clearPaymentInitiationTimer();
          try {
            await paymentRequest("/api/payments/complete", { paymentId, txid }, token);
            if (payerUid) forgetPayment(payerUid, paymentId);
            setRecoveryBlocked(false);
            window.location.assign(`/learning/${encodeURIComponent(course.id)}`);
          } catch (error) {
            setPaying(null);
            setMessage(error instanceof Error ? `Pi payment completion error: ${error.message}` : "Pi payment completion failed.");
            throw error;
          }
        },
        onCancel: () => { clearPaymentInitiationTimer(); setPaying(null); setMessage("Payment cancelled. No course was unlocked."); },
        onError: (error: unknown) => {
          clearPaymentInitiationTimer();
          setPaying(null);
          setMessage(error instanceof Error ? `Pi payment error: ${error.message}` : "Pi payment could not be started. No course was unlocked.");
        },
      })).catch((error: unknown) => {
        clearPaymentInitiationTimer();
        setPaying(null);
        setMessage(error instanceof Error ? `Pi payment error: ${error.message}` : "Pi payment could not be started. No course was unlocked.");
      });
    } catch (error) {
      clearPaymentInitiationTimer();
      setPaying(null);
      setMessage(error instanceof Error ? error.message : "Payment could not be started.");
    }
  };

  return <main className="container mx-auto max-w-5xl px-4 py-10 pb-24">
    <Link href="/" className="text-sm text-primary">← Back to EduPay Africa</Link>
    <h1 className="mt-5 text-3xl font-bold">Online courses</h1>
    <p className="mt-2 text-muted-foreground">Test the course checkout with test Pi. These prototype courses contain lesson outlines only; full teaching content is not available yet.</p>
    {message && <p role="alert" className="mt-4 rounded-md bg-muted p-3">{message}</p>}
    {pendingPaymentIds.length > 0 && <div className="mt-4 rounded-md border border-amber-500 bg-amber-50 p-3 text-sm text-amber-950">
      <strong>Pending Pi payment detected.</strong>
      <p className="mt-1">EduPay is checking this payment with Pi. Do not start another payment.</p>
      <p className="mt-2 break-all font-mono text-xs">Payment ID: {pendingPaymentIds.join(", ")}</p>
      <button onClick={() => recoveryCourseId && void connectPi(recoveryCourseId)} disabled={connecting !== null || !recoveryCourseId} className="mt-3 rounded border px-3 py-2">Reconnect & recover</button>
    </div>}
    <div className="mt-8 grid gap-4 md:grid-cols-3">{courses.map((course) => <article key={course.id} className="rounded-lg border bg-card p-5">
      <p className="text-sm text-muted-foreground">{course.level} · {course.duration}</p><h2 className="mt-2 text-xl font-semibold">{course.title}</h2><p className="mt-1 text-sm">Instructor: {course.instructor}</p>
      <p className="mt-4 text-lg font-bold">π{course.piAmount}</p><p className="mt-1 text-xs text-muted-foreground">Pi Sandbox verification enrollment</p><p className="mt-1 text-xs text-muted-foreground">GCV/community reference value: 1 Pi = USD 314,159. This is an EduPay Africa community reference, not an official Pi Network price, market price, exchange rate, or redemption guarantee.</p>
      <button onClick={() => buy(course)} disabled={paying !== null || connecting !== null || !sdkReady || recoveryBlocked} className="mt-5 w-full rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-60">{recoveryBlocked ? "Recover pending Pi payment" : paying === course.id ? "Waiting for Pi…" : connecting === course.id ? "Connecting to Pi…" : sdkReady && !accessToken ? "Pay with Pi" : sdkReady ? "Pay with Pi & unlock" : "Preparing Pi…"}</button>
      <p className="mt-3 text-xs text-muted-foreground">Payment ID and Transaction ID (TxID) will be available in your receipt after completion.</p>
    </article>)}</div>
  </main>;
}
