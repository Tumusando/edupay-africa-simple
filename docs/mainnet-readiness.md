# EduPay Africa: school fees pilot

Updated 2026-11-09. This repository is a pilot implementation, not a statement of Pi approval, school partnership or permission to operate a payment business.

## Product boundary

School-issued invoices and Pi payments are the first service. An invoice belongs to one assigned Pi payer (parent, adult student or authorized sponsor). A sponsor can receive several invoices. Split funding, public scholarship applications and multi-payer contributions are future work; they are not advertised as implemented.

Schools must be verified and expressly agree to the Pi price and settlement arrangement before invoices are issued. Public accreditation records are due-diligence sources, not evidence that a school accepts Pi. Do not list institutions as partners or collect fees on their behalf without agreement.

Invoice QR codes contain an app URL and invoice identifier only. Scanning is not authorization. Pi login and payer ownership checks remain mandatory. Students' names and identifiers must not be placed in public QR payloads or public scholarship pages.

## Pricing

Reference: USD 314,159 per Pi, chosen by EduPay as a community reference. It is not an official Pi price, market quote, government-backed conversion or guaranteed redemption value. Each school must explicitly accept it. USD reference amounts are converted using integer arithmetic and rounded upward to 7 Pi decimal places. No implicit RWF/USD conversion is performed.

OUSD is not integrated. Stripe's September 30, 2026 announcement describes Open USD as a stablecoin from Open Standard, not US government currency. It does not establish a Pi/OUSD market or a USD 314,159 Pi exchange rate.

- https://stripe.com/blog/ousd-now-live-on-stripe
- https://developers.minepi.com/docs/build-first-app/MainnetListing

## Local configuration

Use Node.js 22.18 or newer for the operator CLI and tests, and npm with package-lock.json. The empty pnpm lock was removed to avoid deploying from an unrelated lockfile.

Copy .env.example to a private local environment. Set DATABASE_URL and the Pi Server API key for the corresponding app. NEXT_PUBLIC_PI_NETWORK is sandbox (default), testnet or mainnet. Public variables are build-time settings: rebuild when changing the network or public app URL. Use separate deployments, Pi apps and databases for testing and production.

PI_MAINNET_PAYMENTS_ENABLED defaults off. PI_APP_WALLET must match the app's approved incoming wallet for mainnet verification. Do not enable mainnet just to hide the test banner. Completion/reconciliation stays available even when new approvals are disabled.

NEXT_PUBLIC_APP_URL must be the canonical public HTTPS origin for QR links. Local HTTP is allowed only for localhost in test environments.

## Database and invoices

No live database is modified by implementing this code. Review the target database and back it up before applying migrations. Migrations are additive; old demo invoices remain unassigned and therefore invisible through the payer API.

Preview:
```
node scripts/school-fees.cjs migrate
node scripts/school-fees.cjs issue --file tests/fixtures/invoice.example.json
```

Explicitly apply only to the intended database:
```
node scripts/school-fees.cjs migrate --apply
node scripts/school-fees.cjs issue --file private-invoices/invoice.json --apply
```

The example fixture is test data. Replace its payer UID with an authenticated test Pi account and use test school data only. Keep real invoice files in the ignored private-invoices directory. A school agreement reference and explicit acceptance of the reference price are required. Issuing an invoice with an existing number fails instead of overwriting a bill or paid balance.

The additive /schools portal now supports school-scoped staff roles, students, CSV import, invoice issuance and an audit trail. Initial school/staff onboarding uses a preview-first trusted operator CLI. See school-portal.md for setup and limitations. Real school agreements and authorization evidence are still required; adding a reference field does not establish consent.

## Payment guarantees and limits

- Identity is verified with Pi /me; payment user, direction, network, amount and mainnet recipient are checked server-side.
- One payment reserves an exact amount on an invoice. Full balance is required unless school staff explicitly enable installments; concurrent payments cannot both reserve an invoice.
- Reservations never expire merely because a browser or network times out. Check Pi first.
- Pi-confirmed cancellation with no transaction releases the reservation.
- After verified completion, a database function atomically records the school ledger entry, invoice balance and receipt status.
- Retries are idempotent. A Pi-completed payment can be recorded after a local database failure.
- The client recovers Pi incomplete payments and keeps payment ID hints in session storage. Those hints are not proof of payment.
- Proactive server reconciliation/monitoring across users is still needed before mainnet. Lost client sessions and already-completed Pi payments must be recoverable operationally using reserved payment IDs.
- Pi receipt confirmation and school acknowledgement are separate. No automatic payout or fiat conversion is implemented.

To record a school's actual acknowledgement after checking its evidence:
```
node scripts/school-fees.cjs acknowledge --invoice EDU-TEST-0001 --reference SCHOOL-CONFIRMATION-REFERENCE
```
Add --apply only after review. Acknowledgement requires a paid invoice and retains the school's confirmation reference. It is not a payout operation.

## Launch gates still requiring real-world work

1. Select one to three willing pilot schools; confirm registration/accreditation, authorized representative and school approval.
2. Agree the voluntarily accepted reference price, who receives Pi, how the school is paid, and who bears conversion/liquidity risk. The current U2A flow pays the app wallet; it is not automatic routing to individual school wallets.
3. Finalize refunds, incorrect-invoice disputes, service fees (none separately implemented), safeguarding and student-data consent with the actual operator.
4. Establish the operating entity, applicable obligations and country-specific arrangements with qualified local advisers, particularly if holding or converting money for schools.
5. Confirm the real support address, named operator, retention periods, hosting/database disclosures and access controls. Current policy text is a pilot description.
6. Apply migrations to a separate test database and run full Pi Browser testing: pay, cancel, duplicate callbacks, disconnect after signing, failed database write, refresh, receipt, wrong user, QR and sponsor account.
7. Complete Pi Developer Portal mainnet registration, URL verification, developer KYC and approved incoming wallet connection. Any A2U payout has its own eligibility/wallet requirements.
8. Review and resolve dependency advisories, secure deployment credentials, back up the database, and add monitoring and reconciliation operations.
9. Deploy only after the above are reviewed. Pi ecosystem listing is a separate review, not guaranteed by code changes.

## School discovery sources

Start in Rwanda with a small pilot and expand based on signed partnerships, not an unverified bulk list.

- Rwanda NESA / IREME accreditation information: https://www.nesa.gov.rw/ and https://qamis.nesa.gov.rw/
- Kenya TVETA licensed training institutions: https://www.tveta.go.ke/accredited-tvet-institutions/
- Uganda EMIS public search: https://emis.go.ug/emis/public-search

These registers cover different institution categories; verify the relevant regulator for each school or university. None implies Pi acceptance.

## Verification commands

```
npm test
npm run typecheck
npm run build
```

Tests use PGlite in memory, never DATABASE_URL. They cover pricing, ownership, network separation, competing reservations, atomic settlement, retries and recovery. Live Pi API, Pi Browser, production database and partner-school acceptance are separate integration checks.

Official Pi references:
- https://developers.minepi.com/docs/build-first-app/Launch
- https://developers.minepi.com/docs/build-first-app/MainnetListing
- https://github.com/pi-apps/pi-platform-docs/blob/master/platform_API.md

## Recorded verification — 2026-11-08

- 16 automated tests passed, including PostgreSQL-compatible functions in an isolated in-memory PGlite database.
- Production build passed with `npm run build -- --webpack`, including TypeScript and all 35 static pages. Turbopack compilation also passed; that run was stopped before the full build finished.
- 15 HTTP smoke checks passed against a temporary localhost production server: public pages returned 200, and private read/payment/QR endpoints rejected unauthenticated requests with 401.
- Invoice issuance and migration CLI previews passed without database mutations. USD 100.00 reference produced 0.0003184 Pi.
- Next.js updated to 16.4.5; `npm audit fix` finished with 0 reported vulnerabilities. React 18 remains supported in Next 16 but should be upgraded before Next 17.
- Live Pi Browser login/payment/signing, physical QR scanning, real school acceptance, production migrations, payouts and mainnet approval have NOT been verified or performed.
- `NEXT_PUBLIC_APP_URL` must be configured before generating usable QR links. Actual invoices require the additive migrations and explicit operator issuance for the correct authenticated Pi UID.

The test server was bound to localhost only and stopped after verification. No public deployment was made.

## Recorded verification - 2026-11-09

- Added the school office portal and additive migration 005; existing payer/payment flows and prototype service source were retained. See school-portal.md.
- 26 distinct automated tests passed across the full existing suite and the added school API/portal checks. The portal checks were rerun after tightening SQL null validation.
- Production build passed with npm run build -- --webpack, including TypeScript and 37 prerendered pages.
- 19 localhost production HTTP smoke checks passed, including /schools and unauthenticated read/write rejection for the new school APIs.
- School onboarding CLI preview passed using fictional fixture data; no live database changes.
- git diff --check passed (only existing Windows line-ending notices).
- Local production server left available at http://127.0.0.1:3100 for review. An app browser-panel open request was queued; visual rendering was not observed because browser automation initialization timed out.
- No actual Pi Browser authentication/signing, live migrations, school onboarding, deployment or listing submission was performed.
- NEXT_PUBLIC_APP_URL is not configured locally. Before device testing, confirm the actual Sandbox URL and that the target database is test-only.
- Online courses still need actual lessons and reviewed USD base prices; the owner confirmed working videos were never supplied. The existing sandbox course amount remains a test amount, not an approved production price. Course content/price decisions and live test configuration are pending owner input.

