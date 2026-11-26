const {loadEnvConfig}=require("@next/env");
const {neon}=require("@neondatabase/serverless");
loadEnvConfig(process.cwd());
async function main(){
 if(!process.env.DATABASE_URL||!process.env.PI_API_KEY) throw new Error("Configuration missing");
 const sql=neon(process.env.DATABASE_URL);
 const [rows]=await sql.transaction([sql.query("SELECT pi_payment_id,user_uid,pi_amount,txid FROM payments ORDER BY id LIMIT 101")],{readOnly:true,isolationLevel:"RepeatableRead"});
 if(rows.length>100) throw new Error("Audit exceeds bounded sample");
 const counts={checked:rows.length,verifiedTestnet:0,verifiedMainnet:0,unresolved:0,mismatched:0,notCompleted:0};
 for(const row of rows){
  try{
   const response=await fetch("https://api.minepi.com/v2/payments/"+encodeURIComponent(row.pi_payment_id),{headers:{Authorization:"Key "+process.env.PI_API_KEY.trim()},signal:AbortSignal.timeout(20000)});
   if(!response.ok){counts.unresolved++;continue}
   const p=await response.json();
   if(p.identifier!==row.pi_payment_id||p.user_uid!==row.user_uid||Number(p.amount)!==Number(row.pi_amount)||p.transaction?.txid!==row.txid){counts.mismatched++;continue}
   if(!p.status?.developer_completed||!p.status?.transaction_verified||!p.transaction?.verified){counts.notCompleted++;continue}
   if(p.network==="Pi Testnet") counts.verifiedTestnet++;
   else if(p.network==="Pi Network") counts.verifiedMainnet++;
   else counts.unresolved++;
  }catch{counts.unresolved++}
 }
 console.log(JSON.stringify({...counts,note:"Pi Testnet proves test-chain activity; it does not distinguish sandbox from a testnet app deployment. No records updated."},null,2));
}
main().catch(e=>{console.error("Verification could not complete",{name:e.name});process.exitCode=1});
