const { test, before, beforeEach, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");
const { splitSql } = require("../scripts/school-fees.cjs");
let db;
before(async () => {
  db = new PGlite();
  for (const file of fs.readdirSync("db/migrations").sort()) {
    for (const statement of splitSql(fs.readFileSync("db/migrations/" + file, "utf8"))) await db.query(statement);
  }
  // Repeat the additive migration to ensure an interrupted rollout can be rerun.
  await db.exec(fs.readFileSync("db/migrations/004_secure_school_fees.sql", "utf8"));
  await db.exec(fs.readFileSync("db/migrations/006_student_codes_installments.sql", "utf8"));
});
beforeEach(async () => {
  await db.exec("TRUNCATE school_fee_payments, course_purchases, payments, school_fee_invoices RESTART IDENTITY CASCADE");
  await db.query("INSERT INTO school_fee_invoices(invoice_number, school_id, school_name, student_id, student_name, class_name, fee_title, total_pi_amount, due_date, payer_uid, network, school_agreement_reference) VALUES ('INV-1','S-1','Test School','ST-1','Test Student','Class','Tuition',0.0003184,'2026-12-01','payer-1','sandbox','TEST-AGREEMENT')");
});
after(async () => { await db.close(); });
const reserve = (id = "payment-1", uid = "payer-1", amount = "0.0003184", network = "sandbox") => db.query("SELECT reserve_school_fee('INV-1',$1,$2,$3,$4)", [uid, network, id, amount]);
const settle = (id = "payment-1", uid = "payer-1", amount = "0.0003184") => db.query("SELECT settle_school_fee('INV-1',$1,'sandbox',$2,$3)", [uid, id, amount]);
const record = () => db.query("INSERT INTO payments(receipt_number, pi_payment_id, txid, user_uid, username, pi_amount, service_reference, status, pricing_reference_value, pricing_reference_type, network) VALUES ('receipt-1','payment-1','tx-1','payer-1','payer',0.0003184,'INV-1','completion_pending',314159,'community_reference','sandbox')");
test("wrong payer, wrong network and tampered amount are rejected", async () => {
  await assert.rejects(reserve("payment-1", "intruder"));
  await assert.rejects(reserve("payment-1", "payer-1", "0.0003184", "mainnet"));
  await assert.rejects(reserve("payment-1", "payer-1", "0.0001"));
  await assert.rejects(reserve("payment-1", "payer-1", "-1"));
  assert.equal((await db.query("SELECT pending_payment_id FROM school_fee_invoices")).rows[0].pending_payment_id, null);
});
test("school agreement is required", async () => {
  await db.exec("UPDATE school_fee_invoices SET school_agreement_reference = NULL");
  await assert.rejects(reserve());
});
test("competing payments cannot reserve the same invoice; same payment can retry", async () => {
  const results = await Promise.allSettled([reserve("payment-1"), reserve("payment-2")]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  const id = (await db.query("SELECT pending_payment_id FROM school_fee_invoices")).rows[0].pending_payment_id;
  await reserve(id);
});
test("settlement atomically updates invoice, ledger and receipt, and retry does not double count", async () => {
  await reserve(); await record(); await settle(); await settle();
  const inv = (await db.query("SELECT * FROM school_fee_invoices")).rows[0];
  assert.equal(inv.paid_pi_amount, "0.0003184"); assert.equal(inv.status, "paid"); assert.equal(inv.pending_payment_id, null);
  assert.equal(inv.school_acknowledged_at, null);
  assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM school_fee_payments")).rows[0].n, 1);
  assert.equal((await db.query("SELECT status FROM payments")).rows[0].status, "completed");
  await assert.rejects(reserve("payment-2"));
});
test("invalid settlement rolls back without losing the reservation or issuing a receipt", async () => {
  await reserve(); await record();
  await assert.rejects(settle("payment-1", "payer-1", "0.0001"));
  await assert.rejects(settle("payment-1", "intruder"));
  const inv = (await db.query("SELECT * FROM school_fee_invoices")).rows[0];
  assert.equal(inv.paid_pi_amount, "0.0000000"); assert.equal(inv.pending_payment_id, "payment-1");
  assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM school_fee_payments")).rows[0].n, 0);
  assert.equal((await db.query("SELECT status FROM payments")).rows[0].status, "completion_pending");
});
test("missing payment record cannot settle an invoice", async () => {
  await reserve(); await assert.rejects(settle());
  assert.equal((await db.query("SELECT status FROM school_fee_invoices")).rows[0].status, "open");
});
