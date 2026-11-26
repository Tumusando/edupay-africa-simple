/* Operator tool. Preview is the default; --apply explicitly writes to DATABASE_URL.
 * Never put API keys, passphrases or real student data into tracked fixtures. */
const fs = require("node:fs");
const path = require("node:path");
const { loadEnvConfig } = require("@next/env");
const { neon } = require("@neondatabase/serverless");
const { referenceUsdToPi } = require("../lib/pricing.ts");
if (require.main === module) loadEnvConfig(process.cwd());
const args = process.argv.slice(2);
const mode = args[0];
const apply = args.includes("--apply");
const network = process.env.NEXT_PUBLIC_PI_NETWORK || "sandbox";
const getArg = name => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined; };
function required(input, name, max = 200) {
  const value = input[name];
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new Error("Invalid " + name);
  return value.trim();
}
function splitSql(source) {
  // Migrations use ordinary quoted strings and $ function bodies.
  let current = "", single = false, dollar = false, comment = false;
  const statements = [];
  for (let i = 0; i < source.length; i++) {
    const char = source[i], next = source[i + 1];
    if (comment) { if (char === "\n") { comment = false; current += "\n"; } continue; }
    if (!single && !dollar && char === "-" && next === "-") { comment = true; i++; continue; }
    if (!single && char === "$" && next === "$") { dollar = !dollar; current += "$$"; i++; continue; }
    if (!dollar && char === "'") {
      if (single && next === "'") { current += "''"; i++; continue; }
      single = !single;
    }
    if (!single && !dollar && char === ";") { if (current.trim()) statements.push(current.trim()); current = ""; }
    else current += char;
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}
async function main() {
  if (!["sandbox", "testnet", "mainnet"].includes(network)) throw new Error("Invalid network");
  if (mode === "migrate") {
    const names = fs.readdirSync(path.join(__dirname, "../db/migrations")).filter(name => /^\d+.*\.sql$/.test(name)).sort();
    console.log("Migration preview:", names.join(", "));
    if (!apply) return console.log("No database changes. Add --apply only after reviewing the target database and taking a backup.");
    const sql = neon(process.env.DATABASE_URL || "");
    const statements = names.flatMap(name => splitSql(fs.readFileSync(path.join(__dirname, "../db/migrations", name), "utf8")));
    await sql.transaction(statements.map(statement => sql.query(statement)));
    return console.log("Migrations applied.");
  }
  if (mode === "issue") {
    const inputPath = getArg("--file");
    if (!inputPath) throw new Error("Use issue --file <invoice.json> [--apply]");
    const input = JSON.parse(fs.readFileSync(inputPath, "utf8"));
    const invoice = {};
    for (const name of ["invoiceNumber", "schoolId", "schoolName", "studentId", "studentName", "className", "feeTitle", "payerUid", "dueDate", "schoolAgreementReference", "referenceUsdAmount"]) {
      invoice[name] = required(input, name);
    }
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(invoice.invoiceNumber)) throw new Error("Invalid invoice number");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(invoice.dueDate) || !Number.isFinite(Date.parse(invoice.dueDate)) || new Date(invoice.dueDate).toISOString().slice(0,10) !== invoice.dueDate) throw new Error("Invalid due date");
    const amount = referenceUsdToPi(invoice.referenceUsdAmount);
    if (input.schoolAcceptsCommunityReference !== true) throw new Error("School agreement to the reference price must be confirmed");
    if (network === "mainnet" && process.env.PI_MAINNET_PAYMENTS_ENABLED !== "true") throw new Error("Complete the mainnet launch checks before issuing real invoices");
    console.log("Invoice preview:", JSON.stringify({ invoiceNumber: invoice.invoiceNumber, network, referenceUsdAmount: invoice.referenceUsdAmount, piAmount: amount }, null, 2));
    if (!apply) return console.log("No invoice created. Add --apply after verifying the school agreement and payer assignment.");
    const sql = neon(process.env.DATABASE_URL || "");
    await sql`INSERT INTO school_fee_invoices
      (invoice_number, school_id, school_name, student_id, student_name, class_name, fee_title, total_pi_amount,
       due_date, payer_uid, network, reference_usd_amount, reference_usd_per_pi, school_agreement_reference)
      VALUES (${invoice.invoiceNumber}, ${invoice.schoolId}, ${invoice.schoolName}, ${invoice.studentId},
        ${invoice.studentName}, ${invoice.className}, ${invoice.feeTitle}, ${amount}, ${invoice.dueDate},
        ${invoice.payerUid}, ${network}, ${invoice.referenceUsdAmount}, 314159, ${invoice.schoolAgreementReference})`;
    return console.log("Invoice issued. It is visible only to the assigned Pi payer.");
  }
  if (mode === "acknowledge") {
    const invoiceNumber = getArg("--invoice"), reference = getArg("--reference");
    if (!invoiceNumber || !reference) throw new Error("Use acknowledge --invoice <id> --reference <school confirmation reference> [--apply]");
    if (!apply) return console.log("Preview only: acknowledge invoice", invoiceNumber, "after checking the school's confirmation.");
    const sql = neon(process.env.DATABASE_URL || "");
    const rows = await sql`UPDATE school_fee_invoices SET school_acknowledged_at = COALESCE(school_acknowledged_at, NOW()),
      school_acknowledgement_reference = ${reference}, updated_at = NOW()
      WHERE invoice_number = ${invoiceNumber} AND network = ${network} AND status = 'paid' AND school_acknowledged_at IS NULL RETURNING invoice_number`;
    if (!rows.length) throw new Error("No paid, unacknowledged invoice matched");
    return console.log("School acknowledgement recorded.");
  }
  throw new Error("Commands: migrate | issue --file <invoice.json> | acknowledge --invoice <id> --reference <ref>. Default: preview only.");
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { splitSql };
