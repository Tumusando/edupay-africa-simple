# School office pilot
The additive /schools portal preserves the existing payer /fees workflow. No live migration or real school onboarding is performed by installing source code.

## Initial setup
1. Back up the target database. Preview migrations with node scripts/school-fees.cjs migrate. Review migration 005 along with preceding migrations. Use --apply only against the intended database.
2. Verify the school's registration, representative, agreement to the voluntary community reference and actual settlement arrangements. A registry entry alone is not a partnership.
3. Copy tests/fixtures/school.example.json to a private location outside Git. Replace fictional data with verified references and staff Pi UIDs. Never put passwords, passphrases, API keys or identity-document scans in this file.
4. Preview node scripts/school-onboarding.cjs --file <private-school.json>. --apply creates the school and initial memberships atomically. It deliberately fails if records already exist; it never overwrites existing roles or agreements. Later role changes/revocation require a trusted operator database change, not a public signup.
5. Staff open /schools in the configured Pi Browser/Sandbox environment, connect their assigned Pi account and choose their school.

## Staff tasks
Admin and bursar can register/edit students, import CSV, issue invoices and acknowledge paid invoices. Viewer can read only. Active membership and school are verified inside each database transaction.
Student numbers are school-scoped strings; 001 stays 001. No global assumption that all schools share a numbering system.
CSV header: studentNumber,fullName,className,consentReference
Import up to 100 rows. Identical rows are idempotent; one conflicting row rolls back the batch.
Invoice amount is calculated on the server using USD 314159 per Pi and rounded upward to seven decimals. This is a voluntary reference, not a market or redemption guarantee.
Use a unique school bill reference (including student and term as appropriate). A repeated identical request returns the existing invoice. Reusing the bill reference with different details fails.
Assign the invoice to the payer's verified Pi UID and retain a reference to authorization. Never give a sponsor access merely because they guessed a student number.
The payer uses /fees, verifies details, pays, and can generate the protected QR link. The school office records separate acknowledgement only after it has checked its own receipt/settlement evidence. No automatic school payout is implemented.
Editing a student does not rewrite existing invoice snapshots. Corrections to issued invoices, refunds, payer reassignment are not implemented in this portal; resolve these through the operator before real-money rollout.

## Display limits and data
Lists show latest 200 records; exact student-number search locates older students/invoices. Dashboard totals include all invoices. Activity shows latest 50 events.
Keep authorization evidence in the school's approved records; the portal stores references only. Agree retention/deletion procedures before production.
Source backup: .local-backups/before-school-portal-20261109-090342.zip (excluded from Git; no environment secrets).

## Acceptance trial
Use fictional records in a separate test database first. Test two schools sharing student number 001, a parent, a sponsor, bursar and read-only account. Verify registration, CSV rollback, invoice retry, GCV amount, wrong-account denial, QR access, payment cancellation, disconnection/recovery, receipt, and separate school acknowledgement.
Then conduct a small real-user pilot with willing school representatives, parents and sponsors. Keep mainnet disabled until live Pi integration and operational launch gates in mainnet-readiness.md pass.

## Payer journeys and connectivity - 2026-11-09
The /fees page now asks Student (own fees), Parent / guardian (child's fees), or Sponsor (authorized learner support). This is guidance, not a verified role or access grant. All invoice access remains scoped to the server-verified payer Pi UID. A guardian can pay a nursery learner's invoice using the guardian's account; no learner Pi account is required by this flow. A payer may have several assigned invoices.

Browser online/offline events show an offline notice and disable network actions. Action guards check navigator.onLine again before starting requests. This browser signal is a hint, not proof of server reachability; request errors and payment recovery still apply. Details already on screen may be stale. No private student data is newly persisted for offline use, no payment is queued for background submission, and reconnecting does not initiate a payment.

Pi's documented payment flow requires server approval, blockchain submission and server completion: https://developers.minepi.com/docs/accept-payment/Payments
Therefore fully offline Pi payment is not implemented or promised. Recovery checks an interrupted payment when connectivity returns.

SMS receipts are not implemented. A future integration requires a provider, verified phone numbers and recipient consent, server-verified completion before sending, minimal student information, an idempotent delivery outbox and retry/delivery tracking. SMS may work without mobile data but still requires cellular service; an SMS is a notification, not the payment itself.


## Unique learner codes and installments
Migration 006 adds a random, unique EduPay code to each school enrollment, retaining the school's existing student number. Codes remain stable across migration retries and student edits. An enrollment in another school has its own code; no cross-school personal identity matching is implied.
Staff see the code in the school student list. Authenticated payers can enter it on /fees or choose among assigned learners. The school name and learner details come from assigned invoices. This code is a locator, never authorization: unknown and unassigned codes produce the same no-match message. Existing invoice QR access remains unchanged; no public student directory or student-code QR endpoint was added.
Older invoices without a corresponding registered school student remain payable but have no EduPay code until their enrollment is created.

Staff can enable partial payments per open invoice through School office. Defaults remain full-balance-only. Viewer accounts cannot change this policy, and policy changes are blocked while a payment is pending.
Payers enter the Pi amount to pay now; the invoice total still uses the agreed USD 314159/Pi reference. Amounts must be positive, at most seven decimal places, and no more than the outstanding balance. This is not a fiat conversion service.
Server approval reserves both payment ID and exact Pi amount. Settlement atomically adds that amount to the paid balance, creates the ledger record and completes the receipt. Retries do not double count. The invoice stays open until the balance is zero. Every completed partial payment has its own payment receipt; school acknowledgement remains an invoice-level confirmation after full payment.
Migration 006 preserves legacy full-balance reservations by backfilling their reserved amount. It does not change existing totals or paid amounts. Existing student rows gain a code when the migration is applied.
These changes have not been applied to live Neon or deployed to Vercel. Review migrations 003-006 on an isolated database branch before rollout.

