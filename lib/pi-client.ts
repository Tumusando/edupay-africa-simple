"use client";
import { PI_PAYMENT_CONFIG } from "@/lib/pi-platform";
declare global { interface Window { Pi: any; } }
let initialized = false;
let initialization: Promise<void> | null = null;
export async function initializePi() {
  if (initialized) return;
  if (initialization) return initialization;
  initialization = (async () => {
    const deadline = Date.now() + 15000;
    while (!window.Pi && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
    if (!window.Pi) throw new Error("Pi SDK did not load. Open the registered EduPay app in Pi Browser and retry.");
    // Pi.init must run once before authenticate/createPayment. Do not await it:
    // the Sandbox bridge can intentionally leave this promise unresolved.
    const result = window.Pi.init({ version: PI_PAYMENT_CONFIG.sdkVersion, sandbox: PI_PAYMENT_CONFIG.sandbox });
    // Let the Pi Browser bridge settle, but never block the UI forever if the
    // Sandbox implementation returns a promise that does not settle.
    await Promise.race([Promise.resolve(result), new Promise(resolve => setTimeout(resolve, 5000))]);
    initialized = true;
    void Promise.resolve(result).catch(() => { initialized = false; initialization = null; });
  })();
  try { await initialization; }
  catch (error) { initialized = false; initialization = null; throw error; }
}
export async function piRequest(path: string, token: string, body?: object) {
  const url = new URL(path, window.location.origin);
  for (const name of ["x-vercel-protection-bypass", "x-vercel-set-bypass-cookie"]) {
    const value = new URLSearchParams(window.location.search).get(name);
    if (value) url.searchParams.set(name, value);
  }
  const response = await fetch(url.pathname + url.search, {
    method: body ? "POST" : "GET", headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), cache: "no-store", signal: AbortSignal.timeout(30000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed. Check payment before trying again.");
  return data;
}
export async function recoverIncompletePiPayment(paymentId: string) {
  const url = new URL("/api/payments/incomplete", window.location.origin);
  for (const name of ["x-vercel-protection-bypass", "x-vercel-set-bypass-cookie"]) {
    const value = new URLSearchParams(window.location.search).get(name);
    if (value) url.searchParams.set(name, value);
  }
  const response = await fetch(url.pathname + url.search, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ paymentId }), cache: "no-store", signal: AbortSignal.timeout(30000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Failed to check a pending payment.");
  return data;
}
const storageKey = (uid: string) => "edupay-pending:" + PI_PAYMENT_CONFIG.network + ":" + uid;
export function rememberPayment(uid: string, id: string) {
  try {
    const ids: string[] = JSON.parse(sessionStorage.getItem(storageKey(uid)) || "[]");
    sessionStorage.setItem(storageKey(uid), JSON.stringify([...new Set([...ids, id])]));
  } catch { /* Recovery still uses Pi's incomplete-payment callback. */ }
}
export function forgetPayment(uid: string, id: string) {
  try {
    const ids: string[] = JSON.parse(sessionStorage.getItem(storageKey(uid)) || "[]");
    sessionStorage.setItem(storageKey(uid), JSON.stringify(ids.filter(value => value !== id)));
  } catch { /* Storage may be unavailable in Pi Browser. */ }
}
export async function connectPi() {
  await initializePi();
  const incomplete = new Map<string, string | undefined>();
  let authTimer: ReturnType<typeof setTimeout> | undefined;
  let auth: any;
  try {
    const identity = await Promise.race([
      // Request the payments scope required by createPayment. Keep the
      // incomplete-payment callback synchronous: Pi Browser can invoke it
      // before authenticate resolves, and recovery runs after authentication.
      window.Pi.authenticate(["username", "payments"], (payment: { identifier?: string; memo?: string }) => {
        if (payment?.identifier) {
          incomplete.set(payment.identifier, payment.memo);
          void recoverIncompletePiPayment(payment.identifier).catch(() => {
            // The authenticated recovery loop below retries and reports the
            // status without allowing a duplicate payment.
          });
        }
      }),
      new Promise<never>((_, reject) => {
        authTimer = setTimeout(() => reject(new Error("Pi sign-in did not respond. Open the registered EduPay Testnet app in Pi Browser and retry. No payment was started.")), 30000);
      }),
    ]);
    clearTimeout(authTimer);
    auth = identity;
  } finally {
    clearTimeout(authTimer);
  }
  if (!auth?.accessToken || !auth?.user?.uid) throw new Error("Pi authentication did not finish");
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey(auth.user.uid)) || "[]");
    if (Array.isArray(stored)) stored.filter(id => typeof id === "string").forEach(id => incomplete.set(id, undefined));
  } catch { /* Optional recovery hints; server remains authoritative. */ }
  const recoveryErrors: string[] = [];
  const recoveredPaymentMemos: string[] = [];
  const recoveredPayments: Array<{ paymentId: string; memo: string }> = [];
  const pendingPaymentIds: string[] = [];
  for (const [paymentId, memo] of incomplete) {
    rememberPayment(auth.user.uid, paymentId);
    try {
      const result = await piRequest("/api/payments/reconcile", auth.accessToken, { paymentId });
      if (result.status === "completed" || result.status === "cancelled") {
        forgetPayment(auth.user.uid, paymentId);
        if (result.status === "completed" && memo) {
          recoveredPaymentMemos.push(memo);
          recoveredPayments.push({ paymentId, memo });
        }
      }
      else {
        pendingPaymentIds.push(paymentId);
        recoveryErrors.push("Payment " + paymentId + " is still pending. Check its status before paying again.");
      }
    } catch {
      pendingPaymentIds.push(paymentId);
      recoveryErrors.push("Payment " + paymentId + " needs another status check. Do not pay twice.");
    }
  }
  return {
    accessToken: auth.accessToken as string,
    user: auth.user as { uid: string; username: string },
    recoveryErrors,
    recoveredPaymentMemos,
    recoveredPayments,
    pendingPaymentIds,
  };
}
