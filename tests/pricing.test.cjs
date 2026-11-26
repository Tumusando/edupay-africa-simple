const { test } = require("node:test");
const assert = require("node:assert/strict");
const { referenceUsdToPi, piUnits } = require("../lib/pricing.ts");
test("community reference uses USD 314159 per Pi, with seven-place upward rounding", () => {
  assert.equal(referenceUsdToPi("314159"), "1.0000000");
  assert.equal(referenceUsdToPi("100.00"), "0.0003184");
  assert.equal(referenceUsdToPi("0.01"), "0.0000001");
});
test("bad monetary input cannot become a zero, negative or manipulated invoice", () => {
  for (const value of ["0", "-10", "1e6", "10USD", "1.001", "NaN", "", "1000000000"]) assert.throws(() => referenceUsdToPi(value));
  assert.throws(() => piUnits("0.00000001"));
  assert.throws(() => piUnits(-1));
  assert.throws(() => piUnits(0.00000001));
  assert.equal(piUnits(1e-7), BigInt(1));
  assert.equal(piUnits("0.0003184"), BigInt(3184));
});
