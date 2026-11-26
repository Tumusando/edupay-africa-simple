import Link from "next/link";
export default function TermsPage() {
  return <main className="mx-auto max-w-2xl space-y-5 px-5 py-12"><Link href="/" className="text-primary">← EduPay Africa</Link><h1 className="text-3xl font-bold">School fee payment terms</h1>
    <p>EduPay Africa records Pi payments against invoices issued by participating schools. Check the school, student and invoice amount before authorizing payment. Test-environment payments do not settle real school fees.</p>
    <p>School invoices use the voluntarily agreed community reference of USD 314,159 per Pi. This is not an official Pi Network price, a market exchange rate, or a promise to exchange Pi for dollars. The reference amount is converted to Pi and rounded upward to 7 decimal places. Only Pi is accepted in this checkout.</p>
    <p>A confirmed Pi payment means the transaction to the app wallet was verified and recorded. It does not by itself prove a school received a transfer or acknowledged the fee. School acknowledgement is displayed separately. No OUSD conversion or automatic bank or mobile-money payout is offered.</p>
    <p>Blockchain payments cannot simply be reversed. If an amount or invoice is wrong, contact your school and EduPay support with the invoice and payment IDs. Refunds require review and, if agreed, a separate supported payment; no automatic refund is promised.</p>
    <p>If checkout is interrupted, check the existing payment before starting another. Do not share your wallet passphrase or private key.</p>
    <p>Production launch requires agreed school settlement arrangements and a confirmed dispute/refund policy. Until those are finalized, use the test environment with test invoices.</p>
    <Link className="text-primary underline" href="/support">Contact support</Link>
  </main>;
}
