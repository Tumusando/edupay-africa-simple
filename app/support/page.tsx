import Link from "next/link";
export default function SupportPage() {
  return <main className="mx-auto max-w-2xl space-y-5 px-5 py-12"><Link href="/" className="text-primary">← EduPay Africa</Link><h1 className="text-3xl font-bold">Payment support</h1>
    <p>If checkout was interrupted, reconnect Pi on the school fees page and use Check payment. Do not pay the same invoice again while verification is pending.</p>
    <p>For invoice corrections or school acknowledgement, contact your school. For a payment problem, email <a className="underline" href="mailto:edupayafrica@gmail.com">edupayafrica@gmail.com</a> with the invoice number and payment ID.</p>
    <p>Never send your wallet passphrase, access token or private key. This page does not offer live chat or promise an instant response.</p>
    <Link className="inline-block text-primary underline" href="/fees">Go to school fees</Link></main>;
}
