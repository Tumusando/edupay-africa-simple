// Shared, side-effect-free validation. Student numbers are strings: preserve leading zeroes.
export function cleanText(value: unknown, label: string, max = 200): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max || /[\u0000-\u001f\u007f]/.test(value)) throw new Error("Invalid " + label);
  return value.trim();
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object");
  return value as Record<string, unknown>;
}
function student(input: Record<string, unknown>) {
  return { studentNumber: cleanText(input.studentNumber, "student number", 80), fullName: cleanText(input.fullName, "student name", 160),
    className: cleanText(input.className, "class", 80), consentReference: cleanText(input.consentReference, "student data authorization reference") };
}
export function parseSchoolCsv(text: unknown) {
  if (typeof text !== "string" || text.length > 60000) throw new Error("CSV must be at most 60,000 characters");
  const rows: string[][] = []; let row: string[] = [], field = "", quoted = false, closed = false;
  const source = text.replace(/^\uFEFF/, "");
  const cell = () => { row.push(field); field = ""; closed = false; };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') { quoted = false; closed = true; }
      else field += ch;
    } else if (ch === '"' && !field && !closed) quoted = true;
    else if (ch === ",") cell();
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      cell(); if (row.some(value => value.length)) rows.push(row); row = [];
    } else {
      if (ch === '"' || closed) throw new Error("Invalid CSV quoting");
      field += ch;
    }
  }
  if (quoted) throw new Error("Unclosed CSV quote");
  cell(); if (row.some(value => value.length)) rows.push(row);
  const headers = ["studentNumber","fullName","className","consentReference"];
  if (!rows[0] || rows[0].map(value => value.trim()).join(",") !== headers.join(",")) throw new Error("CSV header must be: " + headers.join(","));
  if (rows.length < 2 || rows.length > 101) throw new Error("Import between 1 and 100 students at a time");
  const seen = new Set<string>();
  return rows.slice(1).map((values, index) => {
    if (values.length !== 4) throw new Error("CSV row " + (index + 2) + " must have four columns");
    const parsed = student(Object.fromEntries(headers.map((key, n) => [key, values[n]])));
    if (seen.has(parsed.studentNumber)) throw new Error("Duplicate student number in CSV");
    seen.add(parsed.studentNumber); return parsed;
  });
}
export function parsePortalAction(value: unknown) {
  const input = object(value);
  if (input.action === "registerStudent" || input.action === "updateStudent") return { action: input.action, student: student(input) } as { action: "registerStudent" | "updateStudent"; student: ReturnType<typeof student> };
  if (input.action === "importStudents") return { action: "importStudents" as const, students: parseSchoolCsv(input.csv) };
  if (input.action === "setInstallments") {
    if (input.enabled !== "true" && input.enabled !== "false") throw new Error("Choose an installment policy");
    return { action: "setInstallments" as const, invoiceNumber: cleanText(input.invoiceNumber, "invoice number", 80), enabled: input.enabled === "true" };
  }
  if (input.action === "acknowledgeInvoice") return { action: "acknowledgeInvoice" as const,
    invoiceNumber: cleanText(input.invoiceNumber, "invoice number", 80), reference: cleanText(input.reference, "school confirmation reference") };
  if (input.action === "issueInvoice") {
    const feeCategory = input.feeCategory ?? "tuition";
    if (typeof feeCategory !== "string" || !["tuition","uniform","meals","transport","books","exams","boarding","other"].includes(feeCategory)) throw new Error("Invalid fee category");
    const term = input.term === undefined ? "" : cleanText(input.term, "academic term", 20);
    if (term && !["Term 1", "Term 2", "Term 3"].includes(term)) throw new Error("Choose Term 1, Term 2 or Term 3");
    const usd = cleanText(input.referenceUsdAmount, "USD reference amount", 12);
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(usd) || Number(usd) <= 0) throw new Error("Invalid USD reference amount");
    const date = cleanText(input.dueDate, "due date", 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) throw new Error("Invalid due date");
    return { action: "issueInvoice" as const, studentNumber: cleanText(input.studentNumber, "student number", 80),
      billReference: cleanText(input.billReference, "school bill reference", 100),
      payerUid: cleanText(input.payerUid, "payer Pi account reference"),
      payerAuthorization: cleanText(input.payerAuthorization, "payer authorization reference"),
      feeCategory, term, feeTitle: cleanText(input.feeTitle, "fee title", 160), referenceUsdAmount: usd, dueDate: date };
  }
  throw new Error("Unsupported school action");
}
export type PortalAction = ReturnType<typeof parsePortalAction>;
