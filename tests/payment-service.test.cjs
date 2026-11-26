const { test } = require("node:test");
const assert = require("node:assert/strict");
const loadTs = require("./load-ts.cjs");
class ApiError extends Error { constructor(message, status) { super(message); this.status = status; } }
function setup(overrides = {}) {
  const state = { completed: 0, pending: 0, settled: 0, released: 0, actions: 0, failSettlement: false };
  const payment = { identifier:"p-1", user_uid:"u-1", amount:0.0003184, memo:"EduPay school-fee:INV-1:full",
    status:{ developer_completed:true, transaction_verified:true, developer_approved:true, cancelled:false, user_cancelled:false },
    transaction:{ txid:"tx-1", verified:true }, ...overrides };
  const service = loadTs("lib/payment-service.ts", {
    "@/lib/api-errors": { ApiError },
    "@/lib/pi-platform": { PI_PLATFORM_API_BASE_URL: "https://example.invalid", assertPaymentsEnabled() {} },
    "@/lib/payment-records": {
      piApiKey: () => "test", getPiPayment: async () => payment,
      getPaidService: async () => ({ kind:"school-fee", invoiceNumber:"INV-1", serviceReference:"INV-1" }),
      markCompletionPending: async () => { state.pending++; },
      markCompleted: async () => { state.completed++; }, unlockCourse: async () => {},
    },
    "@/lib/school-fees": { reserveSchoolFee: async () => {}, recordSchoolFeePayment: async () => {
      if (state.failSettlement) throw new Error("Database unavailable"); state.settled++;
    }, releaseSchoolFee: async () => { state.released++; } },
  });
  return { service, state, payment };
}
test("recovery finishes local recording even when Pi already completed", async () => {
  const { service, state } = setup();
  state.failSettlement = true;
  await assert.rejects(service.completePayment("p-1", { uid:"u-1" }));
  assert.equal(state.settled, 0);
  state.failSettlement = false;
  assert.equal((await service.completePayment("p-1", { uid:"u-1" })).status, "completed");
  assert.equal(state.settled, 1);
});
test("an unrelated Pi user cannot reconcile another payer's payment", async () => {
  const { service, state } = setup();
  await assert.rejects(service.completePayment("p-1", { uid:"intruder" }), error => error.status === 403);
  assert.equal(state.pending, 0); assert.equal(state.settled, 0);
});
test("unverified transactions and mismatched transaction IDs never settle", async () => {
  const { service, state } = setup({ transaction: { txid:"tx-1", verified:false } });
  await assert.rejects(service.completePayment("p-1", { uid:"u-1" }));
  assert.equal(state.settled, 0);
  const other = setup();
  await assert.rejects(other.service.completePayment("p-1", { uid:"u-1" }, "wrong-tx"));
  assert.equal(other.state.settled, 0);
});
test("a payment with a transaction cannot be cancelled", async () => {
  const { service, state } = setup();
  await assert.rejects(service.cancelPayment("p-1", { uid:"u-1" }), error => error.status === 409);
  assert.equal(state.released, 0);
});
test("payments without a transaction remain pending instead of marked failed", async () => {
  const { service, state } = setup({ transaction:null, status:{ developer_completed:false } });
  assert.equal((await service.completePayment("p-1", { uid:"u-1" })).status, "pending");
  assert.equal(state.pending, 0); assert.equal(state.settled, 0);
});
