import Link from "next/link";
export default function PrivacyPage() {
  return <main className="mx-auto max-w-2xl space-y-5 px-5 py-12"><Link href="/" className="text-primary">← EduPay Africa</Link><h1 className="text-3xl font-bold">Privacy</h1>
    <p>EduPay Africa uses your Pi account ID and username to identify invoices assigned to you and verify payments. Your Pi access token is used for verification and is not stored in the payments database.</p>
    <p>Invoices may contain school and student identifiers, a student name, class, fee description, due date, amount and school acknowledgement. Payment records include the invoice reference, Pi amount, payment ID, transaction ID and timestamps.</p>
    <p>Only the authenticated payer can retrieve their invoices and receipts through the app. Authorized operators and the issuing school may need invoice information to resolve payment issues. Pi processes authentication and payments; hosting and database providers process the data needed to run this service.</p>
    <p>Pending payment IDs may be kept in your browser session to recover interrupted payments. Payment records are retained to support receipts and reconciliation. Contact edupayafrica@gmail.com to request access, correction or deletion; some records may need to be retained to resolve obligations or disputes.</p>
    <p>EduPay does not request wallet passphrases, bank account numbers or mobile-money details in the school-fee checkout. Schools should provide only the student details needed to identify an invoice.</p>
    <p>Before real student onboarding, the operating entity, retention periods and school data-handling arrangements must be finalized. The current test environment should use test data only.</p>
  </main>;
}
