"use client";
import Link from "next/link";
import { feeCategoryLabel } from "@/lib/fee-categories";
import { useEffect, useRef, useState } from "react";
import { Wallet, FileText, ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PI_PAYMENT_CONFIG } from "@/lib/pi-platform";
import { PRICING_NOTICE, piUnits, formatPiUnits, referenceUsdToPi } from "@/lib/pricing";
import { connectPi, piRequest, rememberPayment, forgetPayment } from "@/lib/pi-client";
import type { SchoolFeeInvoice } from "@/lib/school-fees";

const payerFlows = {
  student: { title: "Student", description: "Pay my own school fees", guidance: "Ask your school to assign your own invoice to your Pi account." },
  parent: { title: "Parent / guardian", description: "Pay for my child", guidance: "Use your own Pi account to pay for your child, including nursery fees. Your child does not need a Pi account. Each child has a separate school-issued invoice." },
  sponsor: { title: "Sponsor", description: "Support a learner", guidance: "Your school must authorize the sponsorship and assign the learner's invoice to your Pi account. You can pay assigned invoices for multiple learners." },
} as const;
type PayerFlow = keyof typeof payerFlows;

export function FeeManagement({ view = "payable" }: { view?: "payable" | "paid" }) {
  const [payerFlow, setPayerFlow] = useState<PayerFlow | null>(null);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  const needsConnection = () => {
    if (!navigator.onLine) {
      setOnline(false);
      setMessage("Internet is unavailable. No new payment will be started. Reconnect, then use Refresh & recover payments to check any interrupted transaction.");
      return true;
    }
    return false;
  };
  const [studentCode, setStudentCode] = useState("");
  const [selectedTerm, setSelectedTerm] = useState("all");
  const [amounts, setAmounts] = useState<Record<string,string>>({});
  const [selectedInvoice, setSelectedInvoice] = useState<string | null>(null);
  const [qrImages, setQrImages] = useState<Record<string, { image: string; url: string }>>({});
  useEffect(() => { setSelectedInvoice(new URLSearchParams(window.location.search).get("invoice")); }, []);
  const [auth, setAuth] = useState<Awaited<ReturnType<typeof connectPi>> | null>(null);
  const [invoices, setInvoices] = useState<SchoolFeeInvoice[]>([]);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [message, setMessage] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [paymentsEnabled, setPaymentsEnabled] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<string | null>(null);
  const [pending, setPending] = useState<Record<string, string>>({});
  const [accountPendingPaymentIds, setAccountPendingPaymentIds] = useState<string[]>([]);
  const [selfService, setSelfService] = useState({ school: "", studentNumber: "", term: "Term 1", amountUsd: "" });
  const [selfServicePaymentId, setSelfServicePaymentId] = useState<string | null>(null);
  const invoiceTerm = (title: string) => title.match(/Term [123]/)?.[0] || "Other / not specified";
  const matchesTerm = (invoice: SchoolFeeInvoice) => selectedTerm === "all" || invoiceTerm(invoice.feeTitle) === selectedTerm;
  const matchingTuitionInvoices = invoices.filter(invoice => invoice.feeCategory === "tuition" && matchesTerm(invoice) && (!selectedInvoice || invoice.invoiceNumber === selectedInvoice) && (!studentCode || invoice.studentCode === studentCode));
  const assignedTuitionInvoices = matchingTuitionInvoices.filter(invoice => view === "paid" ? invoice.status === "paid" : invoice.status === "open");
  const openTuitionInvoices = view === "payable" ? assignedTuitionInvoices : [];
  const refresh = async (token: string) => {
    const data = await piRequest("/api/school-fees", token);
    setInvoices(data.invoices); setPaymentsEnabled(data.paymentsEnabled);
  };
  const refreshInvoices = async () => {
    if (!auth || busy || !online) return;
    setBusy(true); setMessage("");
    try {
      await refresh(auth.accessToken);
      setMessage("Invoices refreshed. A new invoice will appear here after the school assigns it to this Pi account.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Unable to refresh school invoices"); }
    finally { setBusy(false); }
  };
  const connect = async () => {
    if (!payerFlow || lock.current || needsConnection()) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      const session = await connectPi();
      setAuth(session); setAccountPendingPaymentIds(session.pendingPaymentIds); await refresh(session.accessToken);
      setMessage(session.recoveryErrors.length
        ? session.recoveryErrors.join(" ") + (session.pendingPaymentIds.length ? " Payment ID: " + session.pendingPaymentIds.join(", ") : "")
        : "Pi connected. Your assigned invoices are ready.");
    } catch (e) { setMessage(e instanceof Error && e.message.trim() ? e.message : "Pi sign-in could not finish. Reopen EduPay from its registered app in Pi Browser and try again. No payment was started."); }
    finally { lock.current = false; setBusy(false); }
  };
  const check = async (id: string, cancel = false) => {
    if (!auth || lock.current || needsConnection()) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      const data = await piRequest("/api/payments/" + (cancel ? "cancel" : "reconcile"), auth.accessToken, { paymentId: id });
      if (data.status === "completed" || data.status === "cancelled") {
        forgetPayment(auth.user.uid, id);
        setPending(current => Object.fromEntries(Object.entries(current).filter(([, value]) => value !== id)));
        setAccountPendingPaymentIds(current => current.filter(value => value !== id));
      }
      if (data.status === "completed") setLastReceipt(id);
      setMessage(data.status === "completed" ? "Pi payment confirmed. Your invoice has been updated." :
        data.status === "cancelled" ? "Pi confirmed cancellation. You can start a new payment." : "Payment is still pending. Finish it in Pi Browser, or cancel it if no funds were sent.");
      await refresh(auth.accessToken);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Unable to check payment"); }
    finally { lock.current = false; setBusy(false); }
  };
  const showQr = async (invoiceNumber: string) => {
    if (!auth || lock.current || needsConnection()) return;
    lock.current = true; setBusy(true);
    try {
      const data = await piRequest("/api/school-fees/qr", auth.accessToken, { invoiceNumber });
      setQrImages(current => ({ ...current, [invoiceNumber]: data }));
    } catch (e) { setMessage(e instanceof Error ? e.message : "QR unavailable"); }
    finally { lock.current = false; setBusy(false); }
  };
  const pay = (invoice: SchoolFeeInvoice) => {
    if (!auth || !payerFlow || !accepted || !paymentsEnabled || lock.current || needsConnection()) return;
    lock.current = true; setBusy(true); setMessage(""); setLastReceipt(null);
    let amount: string;
    try {
      const units = piUnits(invoice.allowInstallments ? (amounts[invoice.invoiceNumber] ?? invoice.balancePiAmount) : invoice.balancePiAmount);
      if (units <= BigInt(0) || units > piUnits(invoice.balancePiAmount)) throw new Error("Enter a positive Pi amount no greater than the remaining balance.");
      amount = formatPiUnits(units);
    } catch (e) {
      lock.current = false; setBusy(false); setMessage(e instanceof Error ? e.message : "Invalid amount"); return;
    }
    const token = auth.accessToken;
    let timer: ReturnType<typeof setTimeout>;
    const finish = () => { clearTimeout(timer); lock.current = false; setBusy(false); };
    const track = (id: string) => {
      rememberPayment(auth.user.uid, id);
      setPending(current => ({ ...current, [invoice.invoiceNumber]: id }));
    };
    timer = setTimeout(() => {
      finish(); setMessage("Pi has not finished checkout. Use Check payment, or reconnect Pi before starting another payment.");
    }, 60000);
    try {
      void Promise.resolve(window.Pi.createPayment({
        amount: Number(amount), memo: "EduPay school-fee:" + invoice.invoiceNumber + (invoice.allowInstallments ? ":installment" : ":full"),
        metadata: { service: "school-fee", invoiceNumber: invoice.invoiceNumber, payerRole: payerFlow, payerRoleTitle: payerFlows[payerFlow].title, studentNumber: invoice.studentId },
      }, {
        onReadyForServerApproval: async (paymentId: string) => {
          track(paymentId);
          try { await piRequest("/api/payments/approve", token, { paymentId }); }
          catch (e) { setMessage(e instanceof Error ? e.message : "Approval needs another check"); throw e; }
        },
        onReadyForServerCompletion: async (paymentId: string, txid: string) => {
          track(paymentId);
          try {
            const completion = await piRequest("/api/payments/complete", token, { paymentId, txid });
            if (completion.status !== "completed") throw new Error("Payment is still awaiting verification. Use Check payment; do not pay again.");
            forgetPayment(auth.user.uid, paymentId);
            setPending(current => { const next = { ...current }; delete next[invoice.invoiceNumber]; return next; });
            setLastReceipt(paymentId); setMessage("Pi payment confirmed. School acknowledgement is shown separately below.");
            await refresh(token);
          } catch (e) { setMessage(e instanceof Error ? e.message : "Check payment to finish verification"); throw e; }
          finally { finish(); }
        },
        onCancel: (paymentId: string) => { if (paymentId) track(paymentId); finish(); setMessage("Checkout closed. Use Check payment to confirm its status with Pi."); },
        onError: (_error: unknown, payment?: { identifier?: string }) => {
          if (payment?.identifier) track(payment.identifier);
          finish(); setMessage("Pi checkout was interrupted. Check payment or reconnect Pi before trying again.");
        },
      })).catch(() => { finish(); setMessage("Pi checkout could not start. Reconnect Pi to check for an interrupted payment."); });
    } catch { finish(); setMessage("Pi checkout could not start. Reconnect Pi and retry."); }
  };
  const paySelfService = () => {
    if (!auth || !payerFlow || lock.current || needsConnection()) return;
    lock.current = true; setBusy(true); setMessage(""); setLastReceipt(null); setSelfServicePaymentId(null);
    let amount: string;
    try { amount = referenceUsdToPi(selfService.amountUsd); }
    catch (e) { lock.current = false; setBusy(false); setMessage(e instanceof Error ? e.message : "Enter a valid USD amount"); return; }
    if (!selfService.school.trim() || !selfService.studentNumber.trim()) { lock.current = false; setBusy(false); setMessage("Enter the school and student number before paying."); return; }
    const requestId = crypto.randomUUID();
    const memo = "EduPay school-fee-request:" + requestId;
    const finish = () => { lock.current = false; setBusy(false); };
    try {
      void Promise.resolve(window.Pi.createPayment({ amount: Number(amount), memo, metadata: { service: "school-fee-request", school: selfService.school.trim(), studentNumber: selfService.studentNumber.trim(), term: selfService.term, payerRole: payerFlow, referenceUsdAmount: selfService.amountUsd } }, {
        onReadyForServerApproval: async (paymentId: string) => { rememberPayment(auth.user.uid, paymentId); setSelfServicePaymentId(paymentId); await piRequest("/api/payments/approve", auth.accessToken, { paymentId }); },
        onReadyForServerCompletion: async (paymentId: string, txid: string) => {
          rememberPayment(auth.user.uid, paymentId); setSelfServicePaymentId(paymentId);
          try { const result = await piRequest("/api/payments/complete", auth.accessToken, { paymentId, txid }); if (result.status !== "completed") throw new Error("Payment is still awaiting Pi verification."); forgetPayment(auth.user.uid, paymentId); setLastReceipt(paymentId); setMessage("School fee payment confirmed. Your receipt is ready; the school can review this transaction."); }
          catch (e) { setMessage(e instanceof Error ? e.message : "Payment completion failed"); throw e; }
          finally { finish(); }
        },
        onCancel: (paymentId: string) => { if (paymentId) rememberPayment(auth.user.uid, paymentId); finish(); setMessage("Payment cancelled. No school fee payment was recorded."); },
        onError: () => { finish(); setMessage("Pi checkout failed. Reconnect Pi and retry."); },
      })).catch(() => { finish(); setMessage("Pi checkout could not start. Reconnect Pi and retry."); });
    } catch { finish(); setMessage("Pi checkout could not start. Reconnect Pi and retry."); }
  };
  return <main className="container mx-auto max-w-4xl px-4 py-8">
    <Link href="/" className="inline-flex items-center gap-2 text-sm text-primary"><ArrowLeft size={16} /> EduPay Africa</Link>
    <div className="mt-8 flex items-center gap-3"><Wallet className="text-primary" size={32} /><h1 className="text-3xl font-bold">School fees</h1></div>
    <p className="mt-3 text-muted-foreground">View your school-issued invoices, pay with Pi, and keep your payment receipts.</p>
    <nav aria-label="School fee invoice views" className="mt-5 flex flex-wrap gap-3 rounded-lg border bg-muted/30 p-3 text-sm"><Link className={view === "payable" ? "rounded-md bg-primary px-3 py-2 text-primary-foreground" : "rounded-md px-3 py-2 text-primary underline"} href="/fees">Invoices to pay</Link><Link className={view === "paid" ? "rounded-md bg-primary px-3 py-2 text-primary-foreground" : "rounded-md px-3 py-2 text-primary underline"} href="/fees/paid">Paid invoices</Link><Link className="rounded-md px-3 py-2 text-primary underline" href="/schools">School Management</Link></nav>
    <p className="mt-4 rounded-lg border p-3 text-sm">{PI_PAYMENT_CONFIG.network === "mainnet" ? "Pi Mainnet" : "Test environment — " + PI_PAYMENT_CONFIG.network + ". Test payments do not settle real school fees."}</p>
    <fieldset className="mt-6" disabled={busy}>
      <legend className="font-semibold">Who are you paying for?</legend>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {(Object.keys(payerFlows) as PayerFlow[]).map(flow => <label key={flow} className={"flex cursor-pointer items-start gap-3 rounded-lg border p-4 " + (payerFlow === flow ? "border-primary bg-muted" : "")}>
          <input type="radio" name="payer-flow" value={flow} checked={payerFlow === flow} onChange={() => { setPayerFlow(flow); setAccepted(false); }} className="mt-1" />
          <span><strong className="block">{payerFlows[flow].title}</strong><span className="text-sm text-muted-foreground">{payerFlows[flow].description}</span></span>
        </label>)}
      </div>
      {payerFlow && <p className="mt-3 text-sm">{payerFlows[payerFlow].guidance}</p>}
      {payerFlow !== "student" && <p className="mt-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">{payerFlow === "parent" ? "A parent/guardian may pay school-fee invoices for multiple assigned children." : "A sponsor may pay school-fee invoices for multiple assigned learners."} This page is only for school fees / tuition. Uniform, transport, meals and other services are paid from their own service pages.</p>}
      <p className="mt-2 text-xs text-muted-foreground">This choice guides your visit. Only invoices authorized by the school for your Pi account are accessible; choosing a role does not grant access to another learner.</p>
    </fieldset>
    {!online && <div role="status" className="mt-5 rounded-lg border border-amber-500 p-4">
      <strong>You are offline.</strong><p>Pi payments need an internet connection. Any invoice details still on screen may be out of date. If a payment was interrupted, reconnect and check it before paying again. No automatic payment will be sent when you reconnect.</p>
    </div>}
    {message && <p role="alert" className="mt-5 rounded-lg border bg-muted p-4">{message}</p>}
    {accountPendingPaymentIds.length > 0 && <div role="status" className="mt-5 rounded-lg border border-amber-500 bg-amber-50 p-4 text-amber-950">
      <strong>Pending Pi payment needs attention</strong>
      <p className="mt-1 text-sm">Pi allows one unfinished payment at a time for this app account. Check or cancel the payment below; after it is completed or cancelled, you can pay another learner, another fee category, or an installment.</p>
      <div className="mt-3 flex flex-wrap gap-2">{accountPendingPaymentIds.map(id => <Button key={id} size="sm" disabled={busy || !online} onClick={() => check(id)}>Check payment</Button>)}</div>
    </div>}
    {!auth ? <Card className="mt-6"><CardHeader><CardTitle>Connect your Pi account</CardTitle></CardHeader><CardContent>
      <p className="mb-4 text-muted-foreground">Only invoices assigned to your Pi account are visible. You will never be asked for your wallet passphrase.</p>
      <Button onClick={connect} disabled={busy || !online || !payerFlow}>{busy ? "Connecting…" : "Connect with Pi"}</Button>
    </CardContent></Card> : <>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div><p>Connected as <strong>{auth.user.username}</strong></p><p className="mt-1 font-medium text-primary">Current payer role: {payerFlow ? payerFlows[payerFlow].title : "Not selected"}</p><p className="mt-1 break-all text-xs text-muted-foreground">Pi account reference for your school: {auth.user.uid}</p></div>
        <Button variant="outline" onClick={connect} disabled={busy || !online}><RefreshCw size={16} className="mr-2" />Refresh & recover payments</Button>
      </div>
      {payerFlow && <div className="mt-4 rounded-lg border border-primary/40 bg-primary/5 p-4 text-sm">
        <strong>{payerFlows[payerFlow].title} payment</strong>
        <p className="mt-1">Pi account <strong>{auth.user.username}</strong> is paying for the selected learner. The student name and student number below identify the learner; the payer remains the connected Pi account.</p>
      </div>}
      <div className="mt-4 rounded-lg border border-sky-500/40 bg-sky-50 p-4 text-sm text-sky-950">
        <strong>School fees only</strong>
        <p className="mt-1">Choose the academic term to view its assigned school-fee invoice, then enter the amount you want to pay when partial payment is allowed. The school must issue the invoice first; choosing a term does not create a bill.</p>
      </div>
      <section className="mt-6 rounded-lg border p-4">
        <label htmlFor="edupay-code" className="font-semibold">Choose a learner by EduPay student code</label>
        <input id="edupay-code" className="mt-2 w-full rounded border bg-background p-3" value={studentCode} maxLength={36} placeholder="EDU-..."
          onChange={e => { setStudentCode(e.target.value.toUpperCase().trim()); setSelectedInvoice(null); setAccepted(false); }} />
        <p className="mt-2 text-sm">Use the unique code supplied by the school. A student number identifies one learner and stays the same; a new payment uses a new school invoice, not a new number. Parents and sponsors can select several assigned learners below.</p>
        {!!studentCode && <Button variant="link" onClick={() => setStudentCode("")}>Show all assigned learners</Button>}
        {studentCode && !invoices.some(i => i.studentCode === studentCode) && <p role="status">No assigned invoice matches this code. Check the code or ask the school to confirm your payer assignment.</p>}
        <p className="mt-4 text-sm font-semibold">Assigned learners</p>
        <div className="mt-2 flex flex-wrap gap-2">{Array.from(new Map(invoices.filter(i => i.feeCategory === "tuition" && matchesTerm(i) && i.studentCode).map(i => [i.studentCode!,i])).values()).map(i =>
          <Button key={i.studentCode} variant={studentCode === i.studentCode ? "default" : "outline"} onClick={() => { setStudentCode(i.studentCode!); setSelectedInvoice(null); setAccepted(false); }}>{i.studentName} · {i.studentCode}</Button>)}</div>
        {!invoices.some(i => i.feeCategory === "tuition" && i.studentCode) && <p className="mt-2 text-sm text-muted-foreground">No learners are assigned yet. Ask the school to assign each learner using that learner&apos;s own student number.</p>}
      </section>
      <label className="mt-5 block font-semibold">Academic term to pay
        <select className="mt-2 block w-full rounded border bg-background p-3" value={selectedTerm} onChange={e => { setSelectedTerm(e.target.value); setSelectedInvoice(null); setAccepted(false); window.setTimeout(() => document.getElementById("school-fee-invoices")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0); }}>
          <option value="all">All assigned terms</option><option>Term 1</option><option>Term 2</option><option>Term 3</option><option>Other / not specified</option>
        </select>
      </label>
      {!matchingTuitionInvoices.length && <Card className="mt-6"><CardContent className="pt-6"><h2 className="font-semibold">No school-fee invoice assigned for this term</h2><p className="mt-2 text-muted-foreground">Ask the participating school to issue a tuition invoice for this term and payer Pi account. Other EduPay services are separate and do not appear here.</p><Button className="mt-4" variant="outline" onClick={() => setSelectedTerm("all")}>Show all assigned terms</Button></CardContent></Card>}
      {selectedInvoice && <div className="mt-5 rounded-lg border p-4"><p>{invoices.some(invoice => invoice.invoiceNumber === selectedInvoice && invoice.feeCategory === "tuition") ? "Showing your school-fee invoice." : "This is not an assigned school-fee invoice. Ask the school to check the payer assignment."}</p><Button variant="link" onClick={() => setSelectedInvoice(null)}>Show all school-fee invoices</Button></div>}
      {view === "payable" && matchingTuitionInvoices.length > 0 && assignedTuitionInvoices.length === 0 && <Card className="mt-6 border-amber-500/50 bg-amber-50"><CardContent className="pt-6 text-amber-950"><h2 className="font-semibold">No invoice is ready for payment</h2><p className="mt-2 text-sm">The invoices assigned to this Pi account are already paid. That payment is complete and must not be duplicated.</p><p className="mt-3 text-sm">Ask the school administrator to issue a new invoice with a new bill reference, then click Refresh. It will appear here with Pay with Pi.</p><Button className="mt-4" disabled={busy || !online} onClick={refreshInvoices}><RefreshCw size={16} className="mr-2" />Refresh for a new invoice</Button></CardContent></Card>}
      {view === "payable" && <Card className="mt-6 border-primary/40"><CardHeader><CardTitle>Pay school fees</CardTitle></CardHeader><CardContent><p className="text-sm text-muted-foreground">Enter the school fee details you received from the school. EduPay will calculate the Pi reference, record the student number and term with the payment, and give you a receipt.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm">School<input className="mt-1 w-full rounded border bg-background p-3" value={selfService.school} onChange={e => setSelfService(current => ({ ...current, school: e.target.value }))} /></label><label className="text-sm">Student number<input className="mt-1 w-full rounded border bg-background p-3" value={selfService.studentNumber} onChange={e => setSelfService(current => ({ ...current, studentNumber: e.target.value }))} /></label><label className="text-sm">Academic term<select className="mt-1 w-full rounded border bg-background p-3" value={selfService.term} onChange={e => setSelfService(current => ({ ...current, term: e.target.value }))}><option>Term 1</option><option>Term 2</option><option>Term 3</option></select></label><label className="text-sm">Amount in USD<input className="mt-1 w-full rounded border bg-background p-3" inputMode="decimal" placeholder="10.00" value={selfService.amountUsd} onChange={e => setSelfService(current => ({ ...current, amountUsd: e.target.value }))} /></label></div>{selfService.amountUsd && <p className="mt-3 text-sm">Pi reference: {(() => { try { return referenceUsdToPi(selfService.amountUsd) + " Pi"; } catch { return "Enter a valid USD amount"; } })()}</p>}{selfServicePaymentId && <p className="mt-3 break-all text-xs text-muted-foreground">Payment ID: {selfServicePaymentId}</p>}<Button className="mt-4" disabled={busy || !online || !auth || !payerFlow} onClick={paySelfService}>{busy ? "Waiting for Pi…" : "Pay with Pi"}</Button>{!auth && <p className="mt-2 text-xs text-muted-foreground">Connect your Pi account above before paying.</p>}</CardContent></Card>}
      {view === "payable" && openTuitionInvoices.length > 0 && <label className="mt-6 flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm"><input className="mt-1" type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} /><span>I have checked the student, school, selected term and amount. I understand the <Link className="underline" href="/terms">payment terms</Link>.</span></label>}
      {(view === "paid" || assignedTuitionInvoices.length > 0) && <div id="school-fee-invoices" className="mt-6 scroll-mt-5 space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{view === "paid" ? "Paid school-fee invoices" : "School-fee invoices ready to pay"}</h2>{view === "paid" && <Link className="text-sm text-primary underline" href="/fees">Back to invoices to pay</Link>}</div>{assignedTuitionInvoices.map(invoice => {
        const id = invoice.pendingPaymentId || pending[invoice.invoiceNumber];
        return <Card key={invoice.invoiceNumber}><CardHeader>
          <p className="text-sm text-muted-foreground">{invoice.schoolName} · {invoice.invoiceNumber}</p>
          <p className="text-sm font-semibold text-primary">{feeCategoryLabel(invoice.feeCategory)}</p>
          <p className="text-xs text-muted-foreground">Academic term / fee description: {invoice.feeTitle}</p>
          <CardTitle>{invoice.feeTitle}</CardTitle>
          {invoice.studentCode && <p className="break-all text-xs">EduPay code: {invoice.studentCode}</p>}
          <p className="text-sm">{invoice.studentName} · {invoice.studentId} · {invoice.className}</p>
          {payerFlow && <p className="mt-2 text-sm font-medium">Paying as {payerFlows[payerFlow].title} · Pi payer: {auth.user.username}</p>}
        </CardHeader><CardContent>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div><dt className="text-sm text-muted-foreground">Invoice total</dt><dd className="font-semibold">{invoice.totalPiAmount} Pi</dd></div>
            <div><dt className="text-sm text-muted-foreground">Paid in Pi</dt><dd className="font-semibold">{invoice.paidPiAmount} Pi</dd></div>
            <div><dt className="text-sm text-muted-foreground">Balance</dt><dd className="font-semibold">{invoice.balancePiAmount} Pi</dd></div>
            <div><dt className="text-sm text-muted-foreground">Due date</dt><dd>{invoice.dueDate}</dd></div>
          </dl>
          {invoice.referenceUsdAmount && <p className="mt-4 text-xs text-muted-foreground">Agreed reference amount: USD {invoice.referenceUsdAmount} at USD {invoice.referenceUsdPerPi} per Pi. Rounded upward to 7 Pi decimal places.</p>}
          {invoice.status === "paid" ? <div className="mt-4 rounded-md border border-green-600/40 bg-green-50 p-3 text-green-950">
            <strong>Invoice already paid — no second payment is allowed.</strong>
            <p className="mt-1">This school charge was completed in Pi for {invoice.studentName} ({invoice.studentId}). To pay again, the school must issue a separate invoice with a new bill reference for the new term, child or charge.</p>
            <p className="mt-1">For uniform, transport, meals or another EduPay service, leave this page and use that service’s own page. Do not pay it from this tuition invoice.</p>
            <p className="mt-1">{invoice.schoolAcknowledgedAt ? "Acknowledged by the school." : "Awaiting school acknowledgement."}</p>
          </div> :
            id ? <div className="mt-4 space-y-3"><p className="break-all text-sm">Pending payment: {id}</p><div className="flex flex-wrap gap-3">
              <Button disabled={busy || !online} onClick={() => check(id)}>Check payment</Button>
              <Button variant="outline" disabled={busy || !online} onClick={() => check(id, true)}>Cancel pending payment</Button>
            </div></div> :
            <div className="mt-5 space-y-3">
              {invoice.allowInstallments ? <label className="block text-sm">Pi amount to pay now
                <input className="mt-1 block w-full rounded border bg-background p-3" inputMode="decimal" maxLength={24} disabled={busy}
                  value={amounts[invoice.invoiceNumber] ?? invoice.balancePiAmount}
                  onChange={e => { setAmounts(current => ({ ...current, [invoice.invoiceNumber]: e.target.value })); setAccepted(false); }} />
                <span className="mt-1 block">School-approved partial payments. Maximum: {invoice.balancePiAmount} Pi. The rest remains due.</span>
              </label> : <p className="text-sm">This invoice requires the full remaining balance.</p>}
              <Button disabled={busy || !online || !payerFlow || !accepted || !paymentsEnabled} onClick={() => pay(invoice)}>{busy ? "Please wait..." : "Pay with Pi"}</Button>
              {!accepted && <p className="text-xs text-muted-foreground">Confirm the student, school and amount using the checkbox at the bottom of the page to enable Pay with Pi.</p>}
            </div>}
          <Button variant="outline" className="mt-4 block" disabled={busy || !online} onClick={() => showQr(invoice.invoiceNumber)}>Show invoice QR</Button>
          {qrImages[invoice.invoiceNumber] && <div className="mt-4 rounded-lg border p-4">
            <img src={qrImages[invoice.invoiceNumber].image} alt={"QR link to invoice " + invoice.invoiceNumber} width={240} height={240} />
            <p className="mt-2 text-sm">Scan with your phone camera and open in Pi Browser. Only the assigned Pi payer can view this invoice.</p>
            <a className="mt-2 inline-block break-all text-sm text-primary underline" href={qrImages[invoice.invoiceNumber].url}>Open invoice link</a>
          </div>}
        </CardContent></Card>;
      })}</div>}
      {!paymentsEnabled && <p className="mt-4">Payments are not enabled for this deployment yet.</p>}
    </>}

    {lastReceipt && <Link className="mt-4 inline-block font-medium text-primary underline" href={"/receipts/" + encodeURIComponent(lastReceipt)}>View confirmed receipt</Link>}
    <p className="mt-6 text-xs leading-relaxed text-muted-foreground">{PRICING_NOTICE}</p><p className="mt-2 text-xs text-muted-foreground">Review any network fee shown by Pi Browser before confirming. Network fees are separate from the school invoice.</p>
    <div className="mt-8 flex flex-wrap gap-5 text-sm"><Link href="/history" className="inline-flex items-center gap-2 text-primary"><FileText size={16} />Payment history</Link><Link href="/support">Payment support</Link><Link href="/privacy">Privacy</Link></div>
  </main>;
}
