import "server-only";
import { getDatabase } from "@/lib/db";
import { PI_PAYMENT_CONFIG, assertPaymentsEnabled } from "@/lib/pi-platform";
import { referenceUsdToPi } from "@/lib/pricing";
import type { PortalAction } from "@/lib/school-input";
import { ApiError } from "@/lib/api-errors";

export function schoolError(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (code === "42501") return new ApiError("Your Pi account is not authorized for this school action", 403);
  if (code === "23505") return new ApiError("This student number or school bill already exists with different details. Review the existing record.", 409);
  if (code === "22023" || code === "23503") return new ApiError("Check the student, invoice status and required details", 400);
  return error;
}
export async function listManagedSchools(uid: string) {
  const sql = getDatabase();
  return sql`SELECT s.school_id, s.school_name, s.country, m.role FROM education_schools s
    JOIN school_memberships m ON m.school_id = s.school_id AND m.network = s.network
    WHERE m.user_uid = ${uid} AND m.active AND s.active AND s.network = ${PI_PAYMENT_CONFIG.network}
    ORDER BY s.school_name`;
}
export async function getSchoolPortal(schoolId: string, uid: string, studentNumber: string) {
  const sql = getDatabase(); const network = PI_PAYMENT_CONFIG.network;
  // The first statement holds membership/school share locks until all reads finish.
  const data = await sql.transaction([
    sql`SELECT school_portal_authorize(${schoolId},${network},${uid},FALSE)`,
    sql`SELECT s.school_id,s.school_name,s.country,m.role FROM education_schools s
      JOIN school_memberships m USING(school_id,network) WHERE s.school_id=${schoolId} AND s.network=${network} AND m.user_uid=${uid}`,
    sql`SELECT edupay_code,student_number,full_name,class_name,consent_reference FROM school_students
      WHERE school_id=${schoolId} AND network=${network} AND (${studentNumber} = '' OR student_number=${studentNumber})
      ORDER BY created_at DESC,student_number LIMIT 201`,
    sql`SELECT invoice_number,fee_category,allow_installments,school_bill_reference,student_id,student_name,class_name,fee_title,
      total_pi_amount,paid_pi_amount,total_pi_amount-paid_pi_amount AS balance_pi_amount,status,
      payer_uid,due_date,pending_payment_id,school_acknowledged_at,school_acknowledgement_reference
      FROM school_fee_invoices WHERE school_id=${schoolId} AND network=${network}
        AND (${studentNumber} = '' OR student_id=${studentNumber})
      ORDER BY updated_at DESC,invoice_number LIMIT 201`,
    sql`SELECT COUNT(*)::int AS invoices, COALESCE(SUM(total_pi_amount),0)::text AS billed_pi,
      COALESCE(SUM(paid_pi_amount),0)::text AS paid_pi,
      COUNT(*) FILTER (WHERE status='paid' AND school_acknowledged_at IS NULL)::int AS awaiting_acknowledgement
      FROM school_fee_invoices WHERE school_id=${schoolId} AND network=${network}`,
    sql`SELECT actor_uid,action,resource_id,created_at FROM school_audit_events
      WHERE school_id=${schoolId} AND network=${network} ORDER BY id DESC LIMIT 50`,
  ]);
  return { school: data[1][0], students: data[2].slice(0,200), invoices: data[3].slice(0,200),
    moreStudents: data[2].length > 200, moreInvoices: data[3].length > 200, totals: data[4][0], audit: data[5] };
}
export async function performSchoolAction(schoolId: string, uid: string, input: PortalAction) {
  const sql = getDatabase(); const network = PI_PAYMENT_CONFIG.network;
  if (input.action === "registerStudent" || input.action === "updateStudent") {
    const s = input.student;
    await sql`SELECT school_portal_student(${schoolId},${network},${uid},${s.studentNumber},${s.fullName},${s.className},${s.consentReference},${input.action === "updateStudent"})`;
    return { success: true, message: "Student record saved" };
  }
  if (input.action === "importStudents") {
    await sql.transaction(input.students.map(s =>
      sql`SELECT school_portal_student(${schoolId},${network},${uid},${s.studentNumber},${s.fullName},${s.className},${s.consentReference},FALSE)`
    ));
    return { success: true, message: "Import completed: " + input.students.length + " rows verified. Identical existing records were kept." };
  }
  if (input.action === "issueInvoice") {
    assertPaymentsEnabled();
    const amount = referenceUsdToPi(input.referenceUsdAmount);
    const proposedId = "EDU-" + crypto.randomUUID();
    const title = input.term ? `${input.term} — ${input.feeTitle}` : input.feeTitle;
    const rows = await sql`SELECT school_portal_categorized_invoice(${schoolId},${network},${uid},${input.studentNumber},
      ${proposedId},${input.billReference},${input.payerUid},${input.payerAuthorization},${title},
      ${input.referenceUsdAmount},${amount},${input.dueDate},${input.feeCategory}) AS invoice_number`;
    return { success: true, message: "Invoice saved: " + rows[0].invoice_number + " · " + amount + " Pi" };
  }
  if (input.action === "setInstallments") {
    await sql`SELECT school_portal_installments(${schoolId},${network},${uid},${input.invoiceNumber},${input.enabled})`;
    return { success: true, message: "Invoice installment policy saved" };
  }
  if (input.action === "acknowledgeInvoice") {
    await sql`SELECT school_portal_acknowledge(${schoolId},${network},${uid},${input.invoiceNumber},${input.reference})`;
    return { success: true, message: "School acknowledgement recorded. This does not send a payout." };
  }
  throw new ApiError("Unsupported school action");
}
