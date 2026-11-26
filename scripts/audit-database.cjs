// Read-only audit: no row identities, credentials or payment identifiers are printed.
const {loadEnvConfig}=require("@next/env");
const {neon}=require("@neondatabase/serverless");
loadEnvConfig(process.cwd());
async function main(){
 const url=process.env.DATABASE_URL;
 if(!url) throw new Error("DATABASE_URL missing");
 const sql=neon(url,{fetchOptions:{signal:AbortSignal.timeout(30000)}});
 const options={readOnly:true,isolationLevel:"RepeatableRead"};
 const metadata=await sql.transaction([
 sql.query("SELECT current_setting('transaction_read_only') AS read_only"),
 sql.query("SELECT table_name,column_name,data_type,is_nullable FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position"),
 sql.query("SELECT routine_name FROM information_schema.routines WHERE routine_schema='public' AND (routine_name LIKE 'school_portal_%' OR routine_name IN ('reserve_school_fee','settle_school_fee','release_school_fee')) ORDER BY routine_name"),
 sql.query("SELECT tablename,indexname FROM pg_indexes WHERE schemaname='public' ORDER BY tablename,indexname")
 ],options);
 const columns=metadata[1]; const names=[...new Set(columns.map(c=>c.table_name))];
 const known=["payments","course_purchases","school_fee_invoices","school_fee_payments","education_schools","school_memberships","school_students","school_audit_events"];
 const queries=[],labels=[];
 for(const name of known.filter(n=>names.includes(n))){
  labels.push(name); queries.push(sql.query('SELECT count(*)::text AS rows FROM public."'+name+'"'));
 }
 const has=(table,column)=>columns.some(c=>c.table_name===table&&c.column_name===column);
 if(has("payments","status")){
  labels.push("payment_status");
  queries.push(sql.query("SELECT CASE WHEN status IN ('completed','completion_pending','failed') THEN status ELSE 'other' END AS status,count(*)::text AS rows FROM payments GROUP BY 1"));
 }
 if(has("payments","network")){
  labels.push("payment_network");
  queries.push(sql.query("SELECT CASE WHEN network IN ('sandbox','testnet','mainnet') THEN network ELSE 'unknown' END AS network,count(*)::text AS rows FROM payments GROUP BY 1"));
 }
 if(has("payments","txid")){
  labels.push("payment_evidence_presence");
  queries.push(sql.query("SELECT count(*) FILTER (WHERE txid IS NOT NULL)::text AS with_transaction_id,count(*) FILTER (WHERE user_uid IS NOT NULL)::text AS with_payer_id FROM payments"));
 }
 if(has("school_fee_invoices","payer_uid")){
  labels.push("invoice_assignment");
  queries.push(sql.query("SELECT count(*) FILTER (WHERE payer_uid IS NOT NULL)::text AS assigned,count(*) FILTER (WHERE school_agreement_reference IS NOT NULL)::text AS with_agreement FROM school_fee_invoices"));
 }
 const results=queries.length?await sql.transaction(queries,options):[];
 console.log(JSON.stringify({scope:"Local DATABASE_URL; deployment database not yet matched",readOnly:metadata[0][0].read_only,columns,functions:metadata[2],indexes:metadata[3],aggregates:Object.fromEntries(labels.map((label,i)=>[label,results[i]]))},null,2));
}
main().catch(error=>{console.error("Read-only audit failed",{name:error.name,code:error.code||error.cause?.code||"unavailable"});process.exitCode=1});
