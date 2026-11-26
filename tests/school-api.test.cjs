const {test}=require("node:test");
const assert=require("node:assert/strict");
const loadTs=require("./load-ts.cjs");
const validation=require("../lib/school-input.ts");
class ApiError extends Error { constructor(message,status=400){super(message);this.status=status;} }
const errors={ApiError,apiFailure:e=>({status:e.status||500}),privateJson:data=>data};
const bounded=loadTs("lib/request-json.ts",{"@/lib/api-errors":errors});
function route(auth,read,write){
 return loadTs("app/api/schools/[schoolId]/route.ts",{
  "@/lib/payment-records":{requirePiUser:auth},
  "@/lib/school-admin":{getSchoolPortal:read,performSchoolAction:write,schoolError:e=>e},
  "@/lib/api-errors":errors,"@/lib/school-input":validation,"@/lib/request-json":bounded
 });
}
const context={params:Promise.resolve({schoolId:"A"})};
test("school routes reject unauthenticated reads and writes before accessing student data",async()=>{
 let touched=false; const api=route(async()=>{throw new ApiError("No login",401)},()=>{touched=true},()=>{touched=true});
 assert.equal((await api.GET(new Request("https://example.test/api/schools/A"),context)).status,401);
 assert.equal((await api.POST(new Request("https://example.test/api/schools/A",{method:"POST",body:"{}"}),context)).status,401);
 assert.equal(touched,false);
});
test("school actions use verified identity and validated data, never caller role or Pi amount",async()=>{
 let recorded; const api=route(async()=>({uid:"verified"}),()=>{},async(...args)=>{recorded=args;return {success:true}});
 const body={action:"issueInvoice",studentNumber:"001",billReference:"T1",payerUid:"parent",payerAuthorization:"AUTH",feeTitle:"Tuition",referenceUsdAmount:"100",dueDate:"2026-12-01",uid:"intruder",role:"admin",piAmount:"999"};
 const result=await api.POST(new Request("https://example.test/api/schools/A",{method:"POST",body:JSON.stringify(body)}),context);
 assert.equal(result.success,true);assert.equal(recorded[1],"verified");assert.equal(recorded[2].piAmount,undefined);assert.equal(recorded[2].role,undefined);
});
test("bounded JSON rejects oversized and malformed bodies",async()=>{
 await assert.rejects(bounded.boundedJson(new Request("https://example.test",{method:"POST",body:"x".repeat(65537)})),{status:413});
 await assert.rejects(bounded.boundedJson(new Request("https://example.test",{method:"POST",body:"{"})),{status:400});
});
