import "server-only";
import { getDatabase } from "@/lib/db";
import { PI_PAYMENT_CONFIG } from "@/lib/pi-platform";
import { piUnits } from "@/lib/pricing";
import type { PiPayment } from "@/lib/payment-records";

export type SchoolFeeInvoice = {
  invoiceNumber: string; studentCode: string | null; allowInstallments: boolean; schoolName: string; studentId: string; studentName: string;
  className: string; feeCategory: string; feeTitle: string; totalPiAmount: string; paidPiAmount: string;
  balancePiAmount: string; status: "open" | "paid"; dueDate: string;
  pendingPaymentId: string | null; referenceUsdAmount: string | null;
  referenceUsdPerPi: string; schoolAcknowledgedAt: string | null;
};

export async function listSchoolFeeInvoices(uid: string) {
  const sql = getDatabase();
  const rows = await sql`
    SELECT invoice_number, fee_category, allow_installments, (SELECT s.edupay_code FROM school_students s WHERE s.school_id=i.school_id AND s.network=i.network AND s.student_number=i.student_id) AS edupay_code, school_name, student_id, student_name, class_name, fee_title,
      total_pi_amount, paid_pi_amount, total_pi_amount - paid_pi_amount AS balance_pi_amount,
      status, due_date, pending_payment_id, reference_usd_amount, reference_usd_per_pi, school_acknowledged_at
    FROM school_fee_invoices i WHERE payer_uid = ${uid} AND network = ${PI_PAYMENT_CONFIG.network}
    ORDER BY due_date, invoice_number
  `;
  return rows.map(row => ({
    invoiceNumber: row.invoice_number, studentCode: row.edupay_code, allowInstallments: row.allow_installments, schoolName: row.school_name,
    studentId: row.student_id, studentName: row.student_name, className: row.class_name,
    feeCategory: row.fee_category, feeTitle: row.fee_title, totalPiAmount: String(row.total_pi_amount),
    paidPiAmount: String(row.paid_pi_amount), balancePiAmount: String(row.balance_pi_amount),
    status: row.status, dueDate: row.due_date instanceof Date ? row.due_date.toISOString().slice(0, 10) : String(row.due_date).slice(0, 10),
    pendingPaymentId: row.pending_payment_id, referenceUsdAmount: row.reference_usd_amount,
    referenceUsdPerPi: String(row.reference_usd_per_pi), schoolAcknowledgedAt: row.school_acknowledged_at,
  })) as SchoolFeeInvoice[];
}

export async function getPaidSchoolFee(payment: PiPayment) {
  const match = /^EduPay school-fee:([A-Za-z0-9_-]{1,80}):(full|installment)$/.exec(payment.memo);
  if (!match) throw new Error("Invalid school fee invoice reference");
  const sql = getDatabase();
  const rows = await sql`
    SELECT i.*, EXISTS(SELECT 1 FROM school_fee_payments f WHERE f.pi_payment_id = ${payment.identifier}
      AND f.invoice_number = i.invoice_number AND f.user_uid = ${payment.user_uid} AND f.pi_amount = ${payment.amount}) AS already_recorded
    FROM school_fee_invoices i WHERE invoice_number = ${match[1]} AND payer_uid = ${payment.user_uid}
      AND network = ${PI_PAYMENT_CONFIG.network}
  `;
  const invoice = rows[0];
  if (!invoice || !invoice.school_agreement_reference) throw new Error("Invoice is not available for this Pi user");
  const amount = piUnits(payment.amount);
  const balance = piUnits(invoice.total_pi_amount) - piUnits(invoice.paid_pi_amount);
  if (!invoice.already_recorded && (amount <= BigInt(0) || amount > balance ||
      (amount !== balance && (match[2] !== "installment" || !invoice.allow_installments)))) {
    throw new Error("Payment does not match the outstanding invoice balance");
  }
  return { invoiceNumber: match[1], serviceReference: "[" + (invoice.fee_category || "other") + "] " + invoice.invoice_number + " · " + invoice.school_name + " · " + invoice.fee_title };
}
export async function reserveSchoolFee(payment: PiPayment, invoiceNumber: string) {
  const sql = getDatabase();
  await sql`SELECT reserve_school_fee(${invoiceNumber}, ${payment.user_uid}, ${PI_PAYMENT_CONFIG.network}, ${payment.identifier}, ${payment.amount})`;
}
export async function recordSchoolFeePayment(payment: PiPayment, invoiceNumber: string) {
  const sql = getDatabase();
  await sql`SELECT settle_school_fee(${invoiceNumber}, ${payment.user_uid}, ${PI_PAYMENT_CONFIG.network}, ${payment.identifier}, ${payment.amount})`;
}
export async function releaseSchoolFee(payment: PiPayment) {
  if (!(payment.status?.cancelled || payment.status?.user_cancelled) || payment.transaction) {
    throw new Error("Pi has not confirmed cancellation. Keep this payment pending for reconciliation.");
  }
  const sql = getDatabase();
  await sql`UPDATE school_fee_invoices SET pending_payment_id = NULL, pending_pi_amount = NULL, updated_at = NOW()
    WHERE pending_payment_id = ${payment.identifier} AND payer_uid = ${payment.user_uid} AND network = ${PI_PAYMENT_CONFIG.network}`;
}
