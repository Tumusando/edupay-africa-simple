import Link from "next/link";
import { Wallet, FileCheck2, GraduationCap, ArrowRight } from "lucide-react";
import { PI_PAYMENT_CONFIG } from "@/lib/pi-platform";
import { PRICING_NOTICE } from "@/lib/pricing";
import { ServicesManager } from "@/components/services-manager";

export default function HomePage() {
  return <div className="min-h-screen bg-background text-foreground">
    <header className="border-b"><nav className="container mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
      <Link href="/" className="text-xl font-bold">EduPay <span className="text-primary">Africa</span></Link>
      <div className="flex gap-5 text-sm"><Link href="/fees">School fees</Link><Link href="/history">Receipts</Link><Link href="/schools">School office</Link><Link href="/support">Support</Link></div>
    </nav></header>
    <main className="container mx-auto max-w-6xl px-5">
      <section className="grid items-center gap-10 py-16 md:grid-cols-2 md:py-24">
        <div><p className="mb-5 text-sm font-semibold uppercase tracking-widest text-primary">Education starts with access</p>
          <h1 className="text-4xl font-bold leading-tight md:text-6xl">School fees.<br />Paid with Pi.<br />Clearly recorded.</h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">One place for families to view school-issued invoices, pay in Pi and keep a verifiable record of every completed payment.</p>
          <Link className="mt-8 inline-flex items-center gap-3 rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground" href="/fees">View my school fees <ArrowRight size={18} /></Link>
          <p className="mt-4 text-sm text-muted-foreground">{PI_PAYMENT_CONFIG.network === "mainnet" ? "Connect using your Pi account." : "Currently in " + PI_PAYMENT_CONFIG.network + " testing. No real school fees are settled."}</p>
        </div>
        <div className="rounded-2xl border bg-card p-8 shadow-sm">
          <GraduationCap className="mb-6 text-primary" size={40} /><h2 className="text-2xl font-semibold">Your school. Your invoice.</h2>
          <ol className="mt-7 space-y-6">
            <li><strong>01 · Connect with Pi</strong><p className="mt-1 text-muted-foreground">Access invoices assigned to your account.</p></li>
            <li><strong>02 · Check the details</strong><p className="mt-1 text-muted-foreground">Confirm the school, student, balance and agreed Pi price.</p></li>
            <li><strong>03 · Pay and keep your receipt</strong><p className="mt-1 text-muted-foreground">Track confirmed Pi payments and school acknowledgement separately.</p></li>
          </ol>
        </div>
      </section>
      <section className="grid gap-5 pb-14 md:grid-cols-3">
        {[{Icon: Wallet, title: "Pi payments", text: "Invoices are paid through Pi Browser. No wallet passphrase is collected."},
          {Icon: FileCheck2, title: "Clear records", text: "Payment IDs, transaction IDs and receipts help you follow up on every completed payment."},
          {Icon: GraduationCap, title: "Education first", text: "School fees are our focus. More education services will be added as they become ready."}].map(item =>
          <article key={item.title} className="rounded-xl border p-6"><item.Icon className="mb-4 text-primary" size={25} /><h2 className="font-semibold">{item.title}</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.text}</p></article>)}
      </section>
      <ServicesManager />
      <section className="mb-12 rounded-xl bg-muted p-6"><h2 className="font-semibold">An agreed community reference</h2><p className="mt-2 max-w-4xl text-sm leading-relaxed text-muted-foreground">{PRICING_NOTICE}</p></section>
      {PI_PAYMENT_CONFIG.network !== "mainnet" && <p className="mb-10 text-sm">Other education services: <Link className="text-primary underline" href="/learning">explore the course checkout prototype</Link>. Full learning content is still in preparation.</p>}
    </main>
    <footer className="border-t"><div className="container mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-5 py-7 text-sm text-muted-foreground"><span>EduPay Africa · School fees and education services</span><div className="flex gap-5"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/support">Support</Link></div></div></footer>
  </div>;
}
