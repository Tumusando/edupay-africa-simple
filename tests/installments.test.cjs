const {test,before,beforeEach,after}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {PGlite}=require("@electric-sql/pglite");
let db;
before(async()=>{db=new PGlite();for(const name of fs.readdirSync("db/migrations").sort())await db.exec(fs.readFileSync("db/migrations/"+name,"utf8"));});
after(async()=>db.close());
beforeEach(async()=>{
 await db.exec("TRUNCATE school_audit_events,school_students,school_memberships,education_schools,school_fee_payments,school_fee_invoices,payments,course_purchases CASCADE");
 await db.exec(`INSERT INTO education_schools(school_id,network,school_name,country,registration_reference,agreement_reference) VALUES ('A','sandbox','School A','RW','REG','AG'),('B','sandbox','School B','RW','REG','AG');
 INSERT INTO school_memberships(school_id,network,user_uid,role) VALUES ('A','sandbox','staff','bursar'),('A','sandbox','viewer','viewer'),('B','sandbox','other','bursar');
 SELECT school_portal_student('A','sandbox','staff','001','Learner A','P1','CONSENT',false);
 SELECT school_portal_student('B','sandbox','other','001','Learner B','P1','CONSENT',false);
 SELECT school_portal_invoice('A','sandbox','staff','001','INV','BILL','parent','AUTH','Tuition',100,0.0003184,'2026-12-01');`);
});
const reserve=(id,amount,uid="parent")=>db.query("SELECT reserve_school_fee('INV',$1,'sandbox',$2,$3)",[uid,id,amount]);
const settle=(id,amount)=>db.query("SELECT settle_school_fee('INV','parent','sandbox',$1,$2)",[id,amount]);
const policy=(enabled=true,uid="staff")=>db.query("SELECT school_portal_installments('A','sandbox',$1,'INV',$2)",[uid,enabled]);
const record=(id,amount)=>db.query(`INSERT INTO payments(receipt_number,pi_payment_id,txid,user_uid,username,pi_amount,service_reference,status,pricing_reference_value,pricing_reference_type,network)
 VALUES($1,$1,$1,'parent','test',$2,'INV','completion_pending',314159,'community_reference','sandbox')`,[id,amount]);
test("identical school numbers have unique stable EduPay codes; migration reruns preserve them",async()=>{
 const before=(await db.query("SELECT school_id,edupay_code FROM school_students ORDER BY school_id")).rows;
 assert.notEqual(before[0].edupay_code,before[1].edupay_code);
 assert.match(before[0].edupay_code,/^EDU-[A-F0-9]{32}$/);
 await db.exec(fs.readFileSync("db/migrations/006_student_codes_installments.sql","utf8"));
 assert.deepEqual((await db.query("SELECT school_id,edupay_code FROM school_students ORDER BY school_id")).rows,before);
});
test("installments require school permission, reject unauthorized policy changes and invalid amounts",async()=>{
 await assert.rejects(reserve("p1","0.0001"));
 await assert.rejects(policy(true,"viewer"),{code:"42501"});
 await assert.rejects(policy(true,"other"),{code:"42501"});
 await policy();
 for(const amount of ["0","-1","0.0003185","0.00000001"])await assert.rejects(reserve("p1",amount));
 await assert.rejects(reserve("p1","0.0001","stranger"));
});
test("two installments settle exact balance; duplicate callbacks do not double charge",async()=>{
 await policy();await reserve("p1","0.0001");await record("p1","0.0001");await settle("p1","0.0001");await settle("p1","0.0001");
 let inv=(await db.query("SELECT * FROM school_fee_invoices")).rows[0];
 assert.equal(inv.status,"open");assert.equal(inv.paid_pi_amount,"0.0001000");assert.equal(inv.pending_pi_amount,null);
 await reserve("p2","0.0002184");await record("p2","0.0002184");await settle("p2","0.0002184");
 inv=(await db.query("SELECT * FROM school_fee_invoices")).rows[0];
 assert.equal(inv.status,"paid");assert.equal(inv.paid_pi_amount,inv.total_pi_amount);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM school_fee_payments")).rows[0].n,2);
 await settle("p1","0.0001");await assert.rejects(reserve("p3","0.0000001"));
});
test("reservation fixes the exact amount and blocks competing payments and policy changes",async()=>{
 await policy();await reserve("p1","0.0001");await reserve("p1","0.0001");
 await assert.rejects(reserve("p1","0.0002"));
 await assert.rejects(reserve("p2","0.0001"));
 await assert.rejects(policy(false),{code:"22023"});
 await record("p1","0.0002");await assert.rejects(settle("p1","0.0002"));
 assert.equal((await db.query("SELECT paid_pi_amount FROM school_fee_invoices")).rows[0].paid_pi_amount,"0.0000000");
});
test("legacy full-balance reservations survive the additive upgrade",async()=>{
 await db.exec("UPDATE school_fee_invoices SET pending_payment_id='legacy',pending_pi_amount=NULL");
 await db.exec(fs.readFileSync("db/migrations/006_student_codes_installments.sql","utf8"));
 await record("legacy","0.0003184");await settle("legacy","0.0003184");
 assert.equal((await db.query("SELECT status FROM school_fee_invoices")).rows[0].status,"paid");
});

test("school charge categories survive retries and cannot repurpose an existing bill",async()=>{
 const issue=(id,category,bill="UNIFORM-TERM-1")=>db.query("SELECT school_portal_categorized_invoice('A','sandbox','staff','001',$1,$2,'parent','AUTH','Term 1 uniform',100,0.0003184,'2026-12-01',$3) AS invoice",[id,bill,category]);
 assert.equal((await issue("UNI","uniform")).rows[0].invoice,"UNI");
 assert.equal((await issue("RETRY","uniform")).rows[0].invoice,"UNI");
 await assert.rejects(issue("OTHER","tuition"),{code:"23505"});
 await assert.rejects(issue("BAD","unrecognized","BAD-BILL"),{code:"22023"});
 await db.exec(fs.readFileSync("db/migrations/007_fee_categories.sql","utf8"));
 const rows=(await db.query("SELECT invoice_number,fee_category FROM school_fee_invoices ORDER BY invoice_number")).rows;
 assert.deepEqual(rows,[{invoice_number:"INV",fee_category:"other"},{invoice_number:"UNI",fee_category:"uniform"}]);
});
test("a uniform payment does not reduce the separate tuition invoice balance",async()=>{
 await db.query("SELECT school_portal_categorized_invoice('A','sandbox','staff','001','UNI','UNIFORM','parent','AUTH','Uniform',100,0.0003184,'2026-12-01','uniform')");
 await db.query("SELECT school_portal_installments('A','sandbox','staff','UNI',true)");
 await db.query("SELECT reserve_school_fee('UNI','parent','sandbox','p-uniform',0.0001)");
 await record("p-uniform","0.0001");
 await db.query("SELECT settle_school_fee('UNI','parent','sandbox','p-uniform',0.0001)");
 const rows=(await db.query("SELECT invoice_number,paid_pi_amount FROM school_fee_invoices ORDER BY invoice_number")).rows;
 assert.deepEqual(rows,[{invoice_number:"INV",paid_pi_amount:"0.0000000"},{invoice_number:"UNI",paid_pi_amount:"0.0001000"}]);
});
test("all UI categories are accepted by invoice validation; arbitrary categories are rejected",()=>{
 const {parsePortalAction}=require("../lib/school-input.ts");
 const {FEE_CATEGORIES}=require("../lib/fee-categories.ts");
 const input={action:"issueInvoice",studentNumber:"001",billReference:"T1",payerUid:"parent",payerAuthorization:"AUTH",feeTitle:"Term 1",referenceUsdAmount:"100",dueDate:"2026-12-01"};
 for(const feeCategory of Object.keys(FEE_CATEGORIES))assert.equal(parsePortalAction({...input,feeCategory}).feeCategory,feeCategory);
 assert.throws(()=>parsePortalAction({...input,feeCategory:"anything"}));
});

