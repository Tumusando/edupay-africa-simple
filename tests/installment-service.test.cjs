const {test}=require("node:test");const assert=require("node:assert/strict");const loadTs=require("./load-ts.cjs");
const pricing=require("../lib/pricing.ts");
function moduleFor(row,onQuery=()=>{}) {return loadTs("lib/school-fees.ts",{
 "@/lib/db":{getDatabase:()=>async(strings,...values)=>{onQuery(strings.join("?"),values);return [row]}},
 "@/lib/pi-platform":{PI_PAYMENT_CONFIG:{network:"sandbox"}},"@/lib/pricing":pricing
});}
test("server requires installment memo and school permission for a smaller verified Pi payment",async()=>{
 const row={school_agreement_reference:"AG",total_pi_amount:"0.0003184",paid_pi_amount:"0",allow_installments:true,invoice_number:"INV",school_name:"School",fee_title:"Fees",already_recorded:false};
 const payment={memo:"EduPay school-fee:INV:installment",amount:0.0001,user_uid:"parent",identifier:"p1"};
 await moduleFor(row).getPaidSchoolFee(payment);
 await assert.rejects(moduleFor({...row,allow_installments:false}).getPaidSchoolFee(payment));
 await assert.rejects(moduleFor(row).getPaidSchoolFee({...payment,memo:"EduPay school-fee:INV:full"}));
 await assert.rejects(moduleFor(row).getPaidSchoolFee({...payment,amount:0.0004}));
 await moduleFor({...row,paid_pi_amount:"0.0003184",already_recorded:true}).getPaidSchoolFee(payment);
});
test("learner codes join school, network and student number while invoices stay payer scoped",async()=>{
 let query,parameters;await moduleFor({total_pi_amount:1,paid_pi_amount:0,balance_pi_amount:1,due_date:"2026-12-01"},(s,v)=>{query=s;parameters=v}).listSchoolFeeInvoices("verified-parent");
 assert.match(query,/s.school_id=i.school_id AND s.network=i.network AND s.student_number=i.student_id/);
 assert.match(query,/WHERE payer_uid = \? AND network = \?/);assert.deepEqual(parameters,["verified-parent","sandbox"]);
});
