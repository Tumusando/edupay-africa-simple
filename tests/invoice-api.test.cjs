const { test } = require("node:test");
const assert = require("node:assert/strict");
const loadTs = require("./load-ts.cjs");
test("invoice API verifies Pi identity before reading private student information", async () => {
  let queried = false;
  const route = loadTs("app/api/school-fees/route.ts", {
    "@/lib/school-fees": { listSchoolFeeInvoices: async () => { queried = true; return []; } },
    "@/lib/payment-records": { requirePiUser: async () => { throw new Error("unauthorized"); } },
    "@/lib/api-errors": { apiFailure: () => ({ status: 401 }), privateJson: data => data },
    "@/lib/pi-platform": { PI_PAYMENT_CONFIG: { network:"sandbox" } },
  });
  assert.equal((await route.GET({})).status, 401);
  assert.equal(queried, false);
});
test("invoice query uses server-verified identity, not a client-selected student or payer", async () => {
  let queriedUid;
  const route = loadTs("app/api/school-fees/route.ts", {
    "@/lib/school-fees": { listSchoolFeeInvoices: async uid => { queriedUid = uid; return []; } },
    "@/lib/payment-records": { requirePiUser: async () => ({ uid:"verified-payer", username:"payer" }) },
    "@/lib/api-errors": { apiFailure: error => { throw error; }, privateJson: data => data },
    "@/lib/pi-platform": { PI_PAYMENT_CONFIG: { network:"sandbox" } },
  });
  const result = await route.GET({ url:"https://example.test/api/school-fees?payer=someone-else" });
  assert.equal(queriedUid, "verified-payer"); assert.deepEqual(result.invoices, []);
});
