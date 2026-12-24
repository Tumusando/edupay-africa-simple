"use client";
import Link from "next/link";
import { FEE_CATEGORIES, feeCategoryLabel } from "@/lib/fee-categories";
import { useRef, useState, type FormEvent } from "react";
import { connectPi, piRequest } from "@/lib/pi-client";
import { PI_PAYMENT_CONFIG } from "@/lib/pi-platform";
import { PRICING_NOTICE, referenceUsdToPi } from "@/lib/pricing";

type School = { school_id: string; school_name: string; country: string; role: string };
type Student = { edupay_code: string; student_number: string; full_name: string; class_name: string; consent_reference: string };
type Invoice = { fee_category: string; allow_installments: boolean; invoice_number: string; student_id: string; student_name: string; fee_title: string; balance_pi_amount: string; status: string; school_acknowledged_at: string | null };
type Portal = { school: School; students: Student[]; invoices: Invoice[]; moreStudents: boolean; moreInvoices: boolean;
  totals: { invoices: number; billed_pi: string; paid_pi: string; awaiting_acknowledgement: number };
  audit: { actor_uid: string; action: string; resource_id: string; created_at: string }[] };
const box = "rounded-xl border p-5 space-y-4";
const field = "w-full rounded border bg-background p-2";
const button = "rounded bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50";
function Input({ name, label, type = "text", maxLength = 200 }: { name: string; label: string; type?: string; maxLength?: number }) {
  return <label className="block text-sm">{label}<input className={field} name={name} type={type} maxLength={maxLength} required /></label>;
}
export default function SchoolPortal() {
  const [token, setToken] = useState(""), [schools, setSchools] = useState<School[]>([]);
  const [selected, setSelected] = useState(""), [data, setData] = useState<Portal | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  const [search, setSearch] = useState(""), [usd, setUsd] = useState(""), [editing, setEditing] = useState<Student | null>(null);
  const lock = useRef(false);
  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(""); setMessage("");
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : "Request failed"); }
    finally { lock.current = false; setBusy(false); }
  }
  async function refresh(id = selected, access = token, query = search) {
    const result = await piRequest("/api/schools/" + encodeURIComponent(id) + "?student=" + encodeURIComponent(query), access);
    setData(result);
  }
  async function login() { await run(async () => {
    const session = await connectPi(); const result = await piRequest("/api/schools", session.accessToken);
    setToken(session.accessToken); setSchools(result.schools); setData(null); setSelected(""); setSearch(""); setEditing(null);
    setMessage(session.recoveryErrors.length ? session.recoveryErrors.join(" ") : "Connected. Select your school.");
  }); }
  function submit(event: FormEvent<HTMLFormElement>, action: string) {
    event.preventDefault(); const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    void run(async () => {
      const result = await piRequest("/api/schools/" + encodeURIComponent(selected), token, { ...values, action });
      setMessage(result.message); form.reset(); setEditing(null); setUsd("");
      try { await refresh(); } catch { setError("Saved, but the list could not refresh. Refresh before repeating the action."); }
    });
  }
  const writable = data?.school.role === "admin" || data?.school.role === "bursar";
  let preview = ""; try { if (usd) preview = referenceUsdToPi(usd); } catch { /* Show preview only for valid values. */ }
  return <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
    <nav className="flex flex-wrap gap-5"><Link href="/">EduPay Africa</Link><Link href="/fees">Invoices to pay</Link><Link href="/fees/paid">Paid invoices</Link><Link href="/support">Support</Link></nav>
    <header><h1 className="text-3xl font-bold">School office</h1><p className="mt-2 text-muted-foreground">Manage students, school bills and school acknowledgement.</p>
      <p className="text-sm">Network: {PI_PAYMENT_CONFIG.network}. {PI_PAYMENT_CONFIG.network !== "mainnet" && "Testing only; no real school fees are settled."}</p></header>
    <button className={button} disabled={busy} onClick={login}>{token ? "Reconnect Pi account" : "Connect with Pi"}</button>
    {error && <p role="alert" className="rounded border border-red-500 p-3">{error}</p>}
    {message && <p role="status" className="rounded border p-3">{message}</p>}
    {token && schools.length === 0 && <p>No school access is assigned to this Pi account. A verified school representative must be onboarded by EduPay.</p>}
    {!!schools.length && <label className="block">Your schools<select className={field} value={selected} disabled={busy} onChange={event => {
      const id = event.target.value; setSelected(id); setData(null); setSearch(""); setEditing(null); setUsd("");
      if (id) void run(() => refresh(id, token, ""));
    }}><option value="">Select a school</option>{schools.map(s => <option key={s.school_id} value={s.school_id}>{s.school_name} ({s.role})</option>)}</select></label>}
    {selected && !data && !busy && <button className={button} onClick={() => void run(() => refresh())}>Retry school details</button>}
    {data && <div className="space-y-6" key={selected}>
      <section className={box}><h2 className="text-xl font-semibold">{data.school.school_name}</h2><p>{data.school.country} / {data.school.role}</p>
        <p>{data.totals.invoices} invoices / {data.totals.billed_pi} Pi billed / {data.totals.paid_pi} Pi paid / {data.totals.awaiting_acknowledgement} awaiting school acknowledgement</p>
        <p className="text-sm">Totals cover all school invoices. Pi payment and school receipt confirmation are separate; this portal does not send payouts.</p>
        <div className="flex flex-wrap gap-3 text-sm"><Link className="rounded border px-3 py-2 text-primary underline" href="/fees">Open payer invoice view</Link><Link className="rounded border px-3 py-2 text-primary underline" href="/fees/paid">Review paid invoices</Link></div></section>
      <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); void run(() => refresh()); }}>
        <label>Find exact student number<input className={field} value={search} maxLength={80} onChange={e => setSearch(e.target.value)} /></label>
        <button className={button} disabled={busy}>Search / refresh</button>
        <button type="button" className={button} disabled={busy} onClick={() => { setSearch(""); void run(() => refresh(selected, token, "")); }}>Show recent</button>
      </form>
      <section className={box}><h2 className="text-xl font-semibold">Students</h2>
        {data.moreStudents && <p>Showing the latest 200. Use an exact student number to find older records.</p>}
        {!data.students.length && <p>No students match this view.</p>}
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Student number / EduPay code</th><th>Name</th><th>Class</th><th>Action</th></tr></thead>
          <tbody>{data.students.map(s => <tr key={s.student_number}><td className="py-3">{s.student_number}<br /><span className="break-all text-xs">{s.edupay_code}</span></td><td>{s.full_name}</td><td>{s.class_name}</td><td>{writable && <button disabled={busy} className="underline" onClick={() => setEditing(s)}>Edit</button>}</td></tr>)}</tbody></table></div>
      </section>
      {writable && <fieldset disabled={busy} className="grid gap-5 md:grid-cols-2">
        <form className={box} key={editing?.student_number || "new"} onSubmit={e => submit(e, editing ? "updateStudent" : "registerStudent")}>
          <h2 className="text-xl font-semibold">{editing ? "Edit student" : "Register student"}</h2>
          <label className="block text-sm">School student number<input className={field} name="studentNumber" required maxLength={80} defaultValue={editing?.student_number} readOnly={!!editing} /></label>
          <label className="block text-sm">Full name<input className={field} name="fullName" required maxLength={160} defaultValue={editing?.full_name} /></label>
          <label className="block text-sm">Class<input className={field} name="className" required maxLength={80} defaultValue={editing?.class_name} /></label>
          <label className="block text-sm">Student data authorization reference<input className={field} name="consentReference" required maxLength={200} defaultValue={editing?.consent_reference} /></label>
          <p className="text-sm">Use the school's original number, including leading zeroes. Record a reference to the school's authorization; do not paste identity documents. Editing does not alter already issued invoices.</p>
          <button className={button}>Save student</button> {editing && <button type="button" className="underline" onClick={() => setEditing(null)}>Cancel edit</button>}
        </form>
        <form className={box} onSubmit={e => submit(e, "importStudents")}><h2 className="text-xl font-semibold">Import students</h2>
          <p className="text-sm">Paste up to 100 CSV rows. A conflicting row cancels the entire import. Identical existing records are preserved.</p>
          <code className="block break-all text-xs">studentNumber,fullName,className,consentReference</code>
          <textarea aria-label="Students CSV including header" name="csv" className={field} rows={10} maxLength={60000} required />
          <button className={button}>Import CSV</button>
        </form>
        <form className={box} onSubmit={e => submit(e, "issueInvoice")}><h2 className="text-xl font-semibold">Issue school invoice</h2>
          <Input name="studentNumber" label="Registered student number" maxLength={80} />
          <Input name="billReference" label="Unique school bill reference (reuse this reference when retrying)" maxLength={100} />
          <label className="block text-sm">What is this invoice for?<select className={field} name="feeCategory" defaultValue="tuition">{Object.entries(FEE_CATEGORIES).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <p className="text-xs">Issue a separate invoice for each charge type. Select the academic term and keep a new bill reference for every new invoice. Payment does not confirm that goods have been delivered.</p>
          <label className="block text-sm">Academic term<select className={field} name="term" defaultValue="Term 1" required><option>Term 1</option><option>Term 2</option><option>Term 3</option></select></label>
          <Input name="feeTitle" label="Fee description and term" maxLength={160} />
          <Input name="payerUid" label="Authorized payer Pi account UID" />
          <Input name="payerAuthorization" label="Payer assignment authorization reference" />
          <label className="block text-sm">USD reference amount<input className={field} name="referenceUsdAmount" inputMode="decimal" required maxLength={12} value={usd} onChange={e => setUsd(e.target.value)} /></label>
          {preview && <p>Invoice amount: {preview} Pi</p>}
          <Input name="dueDate" label="Due date" type="date" />
          <p className="text-xs">{PRICING_NOTICE}</p><button className={button}>Issue invoice</button>
        </form>
        <form className={box} onSubmit={e => submit(e, "acknowledgeInvoice")}><h2 className="text-xl font-semibold">Confirm school receipt</h2>
          <p className="text-sm">Only confirm after checking the school's own records. Pi payment alone does not establish that the school has received settlement.</p>
          <label className="block text-sm">Paid invoice<select className={field} name="invoiceNumber" required><option value="">Select invoice</option>{data.invoices.filter(i => i.status === "paid" && !i.school_acknowledged_at).map(i => <option key={i.invoice_number} value={i.invoice_number}>{i.student_id} / {i.invoice_number}</option>)}</select></label>
          <Input name="reference" label="School receipt / confirmation reference" />
          <button className={button}>Record school confirmation</button>
        </form>
        <form className={box} onSubmit={e => submit(e, "setInstallments")}><h2 className="text-xl font-semibold">Allow partial payments</h2>
          <p className="text-sm">Choose whether this school invoice can be paid in smaller amounts. A pending payment must be resolved before changing this policy.</p>
          <label className="block">Open invoice<select className={field} name="invoiceNumber" required><option value="">Select invoice</option>{data.invoices.filter(i => i.status === "open").map(i => <option key={i.invoice_number} value={i.invoice_number}>{i.student_id} / {i.invoice_number} / {i.allow_installments ? "Partial allowed" : "Full balance only"}</option>)}</select></label>
          <label className="block">Payment policy<select className={field} name="enabled"><option value="false">Full balance only</option><option value="true">Allow partial payments</option></select></label>
          <button className={button}>Save payment policy</button>
        </form>
      </fieldset>}
      <section className={box}><h2 className="text-xl font-semibold">Invoices</h2>{data.moreInvoices && <p>Showing the latest 200. Search the student's exact number for older records.</p>}
        {!data.invoices.length && <p>No invoices match this view.</p>}
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Invoice</th><th>Student</th><th>Fee</th><th>Balance Pi</th><th>Status</th></tr></thead><tbody>
          {data.invoices.map(i => <tr key={i.invoice_number}><td className="max-w-48 break-all py-3">{i.invoice_number}</td><td>{i.student_id}<br />{i.student_name}</td><td>{feeCategoryLabel(i.fee_category)}<br />{i.fee_title}</td><td>{i.balance_pi_amount}</td><td>{i.status}<br />{i.school_acknowledged_at ? "School confirmed" : "School not confirmed"}</td></tr>)}
        </tbody></table></div></section>
      <details className={box}><summary>Recent activity (latest 50)</summary>{data.audit.map((a, i) => <p key={i} className="break-all text-sm">{a.created_at} / {a.action} / {a.resource_id} / {a.actor_uid}</p>)}</details>
    </div>}
  </main>;
}
