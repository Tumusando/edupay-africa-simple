// An agreed invoice reference, not a market quote or redemption promise.
export const COMMUNITY_REFERENCE_USD_PER_PI = 314159;
export const PRICING_NOTICE = "EduPay community reference: 1 Pi = USD 314,159. This is not an official Pi Network price, market exchange rate or redemption guarantee. A participating school must agree to the invoice price. Payments are in Pi only.";
export function piUnits(value: string | number): bigint {
  const text = typeof value === "number" && Number.isFinite(value) ? value.toFixed(7) : String(value);
  if (typeof value === "number" && (value < 0 || Math.abs(Number(text) - value) > 1e-12)) throw new Error("Invalid Pi precision");
  if (!/^\d+(\.\d{1,7})?$/.test(text)) throw new Error("Use a Pi amount with at most 7 decimal places");
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * BigInt(10000000) + BigInt(fraction.padEnd(7, "0"));
}
export function formatPiUnits(units: bigint): string {
  if (units < BigInt(0)) throw new Error("Pi amount cannot be negative");
  return String(units / BigInt(10000000)) + "." + String(units % BigInt(10000000)).padStart(7, "0");
}
export function referenceUsdToPi(usd: string): string {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(usd)) throw new Error("Use a positive USD reference amount with at most two decimals");
  const [whole, fraction = ""] = usd.split(".");
  const cents = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
  if (cents <= BigInt(0)) throw new Error("Invoice amount must be positive");
  const denominator = BigInt(COMMUNITY_REFERENCE_USD_PER_PI);
  // Round up to the next stroop, so a small invoice never becomes zero.
  return formatPiUnits((cents * BigInt(100000) + denominator - BigInt(1)) / denominator);
}
