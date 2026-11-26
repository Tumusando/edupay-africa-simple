// Trusted operator only. Preview by default; never upload real onboarding files to Git.
const fs = require("node:fs");
const { loadEnvConfig } = require("@next/env");
const { neon } = require("@neondatabase/serverless");
const { cleanText } = require("../lib/school-input.ts");
async function main() {
  loadEnvConfig(process.cwd());
  const args = process.argv.slice(2), index = args.indexOf("--file");
  if (index < 0 || !args[index + 1]) throw new Error("Use --file <private-school.json> [--apply]");
  const input = JSON.parse(fs.readFileSync(args[index + 1], "utf8"));
  const school = {};
  for (const key of ["schoolId","schoolName","country","registrationReference","agreementReference"])
    school[key] = cleanText(input[key], key, key === "schoolId" ? 80 : 200);
  if (input.schoolAcceptsCommunityReference !== true) throw new Error("Confirm the school's agreement to the reference price");
  if (!Array.isArray(input.staff) || !input.staff.length || input.staff.length > 20) throw new Error("Supply 1-20 verified staff accounts");
  const staff = input.staff.map(s => {
    if (!["admin","bursar","viewer"].includes(s.role)) throw new Error("Invalid role");
    return { uid: cleanText(s.uid, "staff Pi UID"), role: s.role };
  });
  if (new Set(staff.map(s => s.uid)).size !== staff.length) throw new Error("Duplicate staff UID");
  const network = process.env.NEXT_PUBLIC_PI_NETWORK || "sandbox";
  if (!["sandbox","testnet","mainnet"].includes(network)) throw new Error("Invalid network");
  console.log(JSON.stringify({ schoolId: school.schoolId, schoolName: school.schoolName, network, staffCount: staff.length }, null, 2));
  if (!args.includes("--apply")) return console.log("Preview only. Verify school, representative, agreement and Pi UIDs before --apply.");
  const sql = neon(process.env.DATABASE_URL || "");
  // Plain inserts fail atomically on duplicates. Existing roles or agreements are never overwritten.
  await sql.transaction([
    sql`INSERT INTO education_schools(school_id,network,school_name,country,registration_reference,agreement_reference)
      VALUES(${school.schoolId},${network},${school.schoolName},${school.country},${school.registrationReference},${school.agreementReference})`,
    ...staff.map(s => sql`INSERT INTO school_memberships(school_id,network,user_uid,role) VALUES(${school.schoolId},${network},${s.uid},${s.role})`),
    sql`INSERT INTO school_audit_events(school_id,network,actor_uid,action,resource_id)
      VALUES(${school.schoolId},${network},'trusted-operator','school_onboarded',${school.schoolId})`
  ]);
  console.log("School and initial staff registered. Existing records were not changed.");
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
