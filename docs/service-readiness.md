# Education service readiness
Reviewed 2026-11-09. Existing prototype source is retained.

| Service | Observed implementation | Remaining work |
| --- | --- | --- |
| School fees | Private payer invoices, Pi callbacks/recovery, server pricing, QR, receipts; additive school office with membership checks, students/CSV, bills and acknowledgement | Test DB rollout, actual school onboarding, live Pi Browser test, refunds/corrections, reconciliation operations, settlement agreement and mainnet review |
| Online learning | Canonical lib/courses.ts has three courses with four short lesson summaries each; authenticated access route exists | Actual teaching content, exercises/assessment, progress, reviewed course prices and content quality; no functioning lesson videos supplied |
| Older learning prototype | components/online-learning-platform.tsx enroll/continue opens the student's camera; recording toggles state and alert only | Replace simulated teaching behavior before activating this component; camera capture is not a lesson video |
| Other education services | Kept in original source; public availability remains gated | Review each provider/service workflow, fulfillment, pricing, support and real tests before enabling |

The owner confirmed there are no working course videos and learners previously received no actual lessons after payment. Do not advertise video lessons, accredited certificates, live teaching or verified instructors without supporting content/agreements.
The current course checkout test amount is 0.01 Pi; it is not a computed course price under the requested GCV model. Final course USD prices and content format must be decided before publishing course sales. Existing sandbox purchases must remain accessible and existing payment recovery must not be broken by a price change.
Listing is a separate Pi review, not something source code can guarantee. No listing submission or mainnet deployment has been performed.

Additional observations: components/scholarships.tsx contains hardcoded 2024 deadlines and an unverified 'Pi Foundation' provider claim; components/school-discovery.tsx contains hardcoded ratings, fee figures and verified flags. Keep these routes gated until data and partnerships are verified. These source examples are not proof of actual scholarships or Pi acceptance.
