# Neon read-only audit - 2026-11-09

## Scope and evidence
Inspected the Neon database referenced by the local DATABASE_URL. All database transactions explicitly used READ ONLY and RepeatableRead; PostgreSQL confirmed transaction_read_only = on. No migrations, inserts, updates or deletes were executed. No account IDs, names, payment IDs, transaction IDs or credentials are included here.

The public URL supplied by the owner is https://edupay-africa-simple.vercel.app/. The local Vercel project association has the same project name. This does NOT prove that the deployment's DATABASE_URL points to this exact database/branch. That configuration comparison remains outstanding.

## Findings
- Public application tables visible to this connection: payments and course_purchases.
- payments: 2 rows, both recorded completed; both have transaction IDs and payer IDs.
- course_purchases: 1 row.
- Existing payment and purchase indexes are present.
- No school_fee_invoices, school_fee_payments, education_schools, school_memberships, school_students or school_audit_events tables were found.
- No school payment or portal functions were found.
- payments has no network column. Schema is consistent with migrations 001 and 002; school migrations 003-005 have not been applied to this database.
- Both stored payments were independently fetched from Pi API using the configured app key. Payment identifier, payer, amount and transaction ID matched. Pi reported completed and verified transactions on Pi Testnet for both.
- No mainnet payment was found among these two records. Pi Testnet alone does not distinguish SDK sandbox mode from a testnet app.
- Test-chain payments can still contain real people's account IDs. Treat existing records as private and preserve them.
- Two payments and one purchase row do not by themselves establish missing access: purchase uniqueness is per user/course. Detailed enrollment reconciliation remains a separate check.

## Safe rollout plan
1. Confirm the database/Neon branch used by the deployed Vercel environment before changing it.
2. Create a backup or isolated Neon branch, and verify recovery. No backup of the live database was created by this audit.
3. Review migrations 003-005 on that isolated branch first. They add school tables and payment functions. Migration 004 also changes the EXISTING payments table by adding network with a sandbox default. Do not describe the rollout as affecting new tables only.
4. Explicitly classify historical records before applying that default to a shared deployment. Current evidence proves test-chain payments, not which of the app labels sandbox/testnet should be used. Never assign historical mainnet payments to sandbox merely because of a default.
5. Compare row counts and purchase relationships before/after migration, then test fee issuance, staff permissions, payer ownership, QR, payment recovery and acknowledgement.
6. Configure the canonical HTTPS app URL and matched test Pi API key/network. Onboard fictional school/student records and verified test Pi staff/payer accounts.
7. Test in Pi Browser before deploying school-fee changes against the original database. Retain the original payment history and course access.

## Reusable tools
node scripts/audit-database.cjs
node scripts/audit-payment-networks.cjs

Both scripts are read-only. The second checks up to 100 existing payment records against Pi API and prints aggregate results only. Neither script logs raw error messages that might reveal connection credentials.
