const assert = require("node:assert/strict");
const origin = "http://127.0.0.1:3100";
(async () => {
  for (const route of ["/", "/fees", "/schools", "/privacy", "/terms", "/support", "/fees?invoice=unknown"]) {
    const response = await fetch(origin + route, { redirect: "manual", signal: AbortSignal.timeout(30000) });
    assert.equal(response.status, 200, route);
    const html = await response.text();
    assert.ok(!html.includes("Test student"), "No student fixture in public HTML");
    console.log("Public page OK:", route);
  }
  for (const route of ["/api/schools", "/api/schools/unknown", "/api/school-fees", "/api/payments/history", "/api/payments/unknown", "/api/courses/python-programming/access"]) {
    const response = await fetch(origin + route, { signal: AbortSignal.timeout(30000) });
    assert.equal(response.status, 401, route);
    console.log("Private endpoint rejects unauthenticated request:", route);
  }
  for (const route of ["/api/schools/unknown", "/api/school-fees/qr", "/api/payments/approve", "/api/payments/complete", "/api/payments/reconcile", "/api/payments/cancel"]) {
    const response = await fetch(origin + route, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentId: "untrusted", txid: "untrusted", invoiceNumber: "unknown" }),
      signal: AbortSignal.timeout(30000) });
    assert.equal(response.status, 401, route);
    console.log("Private action rejects unauthenticated request:", route);
  }
  console.log("19 HTTP smoke checks passed. No authenticated Pi calls or database mutations.");
})().catch(error => { console.error(error); process.exitCode = 1; });
