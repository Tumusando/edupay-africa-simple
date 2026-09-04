"use client";

import Link from "next/link";
import { useState } from "react";
import { COURSES, courseMemo, type Course } from "@/lib/courses";

declare global { interface Window { Pi: any } }

async function piToken() {
  const deadline = Date.now() + 10_000;
  while (!window.Pi && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
  if (!window.Pi) throw new Error("Open EduPay Africa in Pi Browser to purchase a course.");
  await window.Pi.init({ version: "2.0", sandbox: true });
  const auth = await window.Pi.authenticate(["username", "payments"], () => {});
  if (!auth?.accessToken) throw new Error("Pi authentication failed.");
  return auth.accessToken as string;
}

async function paymentRequest(path: string, body: Record<string, string>, token: string) {
  const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success !== true) throw new Error(data.error || "Payment verification failed.");
}

export function CourseCatalog() {
  const [message, setMessage] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);

  const buy = async (course: Course) => {
    try {
      setMessage(null); setPaying(course.id);
      const token = await piToken();
      await window.Pi.createPayment({ amount: course.piAmount, memo: courseMemo(course), metadata: { service: "course", courseId: course.id } }, {
        onReadyForServerApproval: (paymentId: string) => paymentRequest("/api/payments/approve", { paymentId }, token),
        onReadyForServerCompletion: async (paymentId: string, txid: string) => {
          await paymentRequest("/api/payments/complete", { paymentId, txid }, token);
          window.location.assign(`/learning/${encodeURIComponent(course.id)}`);
        },
        onCancel: () => setMessage("Payment cancelled. No course was unlocked."),
        onError: () => setMessage("Payment could not be completed. No course was unlocked."),
      });
    } catch (error) { setMessage(error instanceof Error ? error.message : "Payment could not be started."); }
    finally { setPaying(null); }
  };

  return <main className="container mx-auto max-w-5xl px-4 py-10 pb-24">
    <Link href="/" className="text-sm text-primary">← Back to EduPay Africa</Link>
    <h1 className="mt-5 text-3xl font-bold">Online courses</h1>
    <p className="mt-2 text-muted-foreground">Choose a course, pay in Pi inside Pi Browser, then return here to learn. Course access is unlocked only after Pi confirms the payment.</p>
    {message && <p role="alert" className="mt-4 rounded-md bg-muted p-3">{message}</p>}
    <div className="mt-8 grid gap-4 md:grid-cols-3">{COURSES.map((course) => <article key={course.id} className="rounded-lg border bg-card p-5">
      <p className="text-sm text-muted-foreground">{course.level} · {course.duration}</p><h2 className="mt-2 text-xl font-semibold">{course.title}</h2><p className="mt-1 text-sm">Instructor: {course.instructor}</p>
      <p className="mt-4 text-lg font-bold">π{course.piAmount}</p><p className="mt-1 text-xs text-muted-foreground">GCV/community reference value: 1 Pi = USD 314,159. This is an EduPay Africa community reference, not an official Pi Network price, market price, exchange rate, or redemption guarantee.</p>
      <button onClick={() => buy(course)} disabled={paying !== null} className="mt-5 w-full rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-60">{paying === course.id ? "Waiting for Pi…" : "Pay with Pi & unlock"}</button>
      <p className="mt-3 text-xs text-muted-foreground">Payment ID and Transaction ID (TxID) will be available in your receipt after completion.</p>
    </article>)}</div>
  </main>;
}
