const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");
const { parseSchoolCsv, parsePortalAction } = require("../lib/school-input.ts");
let db;
before(async () => {
  db = new PGlite();
  for (const file of fs.readdirSync("db/migrations").sort()) await db.exec(fs.readFileSync("db/migrations/" + file, "utf8"));
  await db.exec(fs.readFileSync("db/migrations/005_school_portal.sql", "utf8"));
  await db.exec(`INSERT INTO education_schools VALUES ('A','sandbox','School A','RW','REG-A','AG-A',true,now()),('B','sandbox','School B','RW','REG-B','AG-B',true,now());
    INSERT INTO school_memberships(school_id,network,user_uid,role) VALUES ('A','sandbox','office-a','bursar'),('B','sandbox','office-b','admin'),('A','sandbox','reader','viewer');`);
});
after(async () => { await db.close(); });
const student = (school="A", uid="office-a", number="001", name="Test Learner") => db.query("SELECT school_portal_student($1,'sandbox',$2,$3,$4,'Class 1','CONSENT',false)",[school,uid,number,name]);
const issue = (id="INV-A",bill="TERM-1", amount="0.0003184",payer="parent") => db.query("SELECT school_portal_invoice('A','sandbox','office-a','001',$1,$2,$3,'AUTH','Tuition',100,$4,'2026-12-01') AS invoice",[id,bill,payer,amount]);
test("school access requires active membership in the correct school and network", async () => {
  await assert.rejects(db.query("SELECT school_portal_authorize('A','sandbox','office-b',false)"),{code:"42501"});
  await assert.rejects(db.query("SELECT school_portal_authorize('A','mainnet','office-a',false)"),{code:"42501"});
  await db.query("SELECT school_portal_authorize('A','sandbox','reader',false)");
  await assert.rejects(student("A","reader"),{code:"42501"});
  await db.exec("UPDATE school_memberships SET active=false WHERE user_uid='reader'");
  await assert.rejects(db.query("SELECT school_portal_authorize('A','sandbox','reader',false)"),{code:"42501"});
});
test("student numbers preserve zeroes and are scoped to schools; retries do not duplicate audit", async () => {
  await student(); await student(); await student("B","office-b");
  assert.equal((await db.query("SELECT count(*)::int AS n FROM school_students WHERE student_number='001'")).rows[0].n,2);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM school_audit_events WHERE action='student_registered' AND school_id='A'")).rows[0].n,1);
  await assert.rejects(student("A","office-a","001","Conflicting name"),{code:"23505"});
});
test("batch import rolls back the whole batch on a conflicting student", async () => {
  await assert.rejects(db.transaction(async tx => {
    await tx.query("SELECT school_portal_student('A','sandbox','office-a','002','Another Learner','Class 1','CONSENT',false)");
    await tx.query("SELECT school_portal_student('A','sandbox','office-a','001','Wrong Name','Class 1','CONSENT',false)");
  }));
  assert.equal((await db.query("SELECT count(*)::int AS n FROM school_students WHERE student_number='002'")).rows[0].n,0);
});
test("invoice price is enforced, bill retry is idempotent, edits preserve invoice snapshots", async () => {
  await assert.rejects(issue("BAD","BAD","1"),{code:"22023"});
  assert.equal((await issue()).rows[0].invoice,"INV-A");
  assert.equal((await issue("NEW-ID")).rows[0].invoice,"INV-A");
  await assert.rejects(issue("OTHER","TERM-1","0.0003184","different-parent"),{code:"23505"});
  await db.query("SELECT school_portal_student('A','sandbox','office-a','001','Updated Name','Class 2','CONSENT',true)");
  assert.equal((await db.query("SELECT student_name FROM school_fee_invoices WHERE invoice_number='INV-A'")).rows[0].student_name,"Test Learner");
  assert.equal((await db.query("SELECT count(*)::int AS n FROM school_fee_invoices")).rows[0].n,1);
});
test("school acknowledgement requires paid scoped invoice and retains original evidence on retries", async () => {
  const ack = (school,uid,ref) => db.query("SELECT school_portal_acknowledge($1,'sandbox',$2,'INV-A',$3)",[school,uid,ref]);
  await assert.rejects(ack("A","office-a","RECEIPT"),{code:"22023"});
  await db.exec("UPDATE school_fee_invoices SET status='paid',paid_pi_amount=total_pi_amount WHERE invoice_number='INV-A'");
  await assert.rejects(ack("B","office-b","RECEIPT"),{code:"22023"});
  await ack("A","office-a","RECEIPT"); await ack("A","office-a","RECEIPT");
  await assert.rejects(ack("A","office-a","OTHER"),{code:"23505"});
  assert.equal((await db.query("SELECT count(*)::int AS n FROM school_audit_events WHERE action='school_acknowledged'")).rows[0].n,1);
});
test("CSV handles quoted commas and zeroes, rejects duplicates, malformed input and controls", () => {
  const header="studentNumber,fullName,className,consentReference\n";
  assert.equal(parseSchoolCsv(header+'001,"Learner, Test",P1,CONSENT')[0].studentNumber,"001");
  for (const body of ['001,A,P1,C\n001,B,P1,C','001,"Unclosed,P1,C','001,A,P1','001,A\u0000,P1,C']) assert.throws(()=>parseSchoolCsv(header+body));
  assert.throws(()=>parseSchoolCsv(header+Array.from({length:101},(_,i)=>i+",A,P1,C").join("\n")));
});
test("invoice validation rejects impossible dates and fractional cents, ignores client Pi amount", () => {
  const input={action:"issueInvoice",studentNumber:"001",billReference:"T1",payerUid:"parent",payerAuthorization:"AUTH",feeTitle:"Tuition",referenceUsdAmount:"100",dueDate:"2026-12-01",piAmount:"999"};
  assert.equal(parsePortalAction(input).piAmount,undefined);
  assert.throws(()=>parsePortalAction({...input,dueDate:"2026-02-30"}));
  assert.throws(()=>parsePortalAction({...input,referenceUsdAmount:"1.001"}));
});
