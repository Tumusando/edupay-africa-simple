export const PI_PLATFORM_API_BASE_URL = "https://api.minepi.com/v2";
const network = process.env.NEXT_PUBLIC_PI_NETWORK || "sandbox";
if (!["sandbox", "testnet", "mainnet"].includes(network)) throw new Error("Invalid NEXT_PUBLIC_PI_NETWORK");
export const PI_PAYMENT_CONFIG = { network, sandbox: network === "sandbox", sdkVersion: "2.0" } as const;
export function assertPaymentsEnabled() {
  if (network === "mainnet" && process.env.PI_MAINNET_PAYMENTS_ENABLED !== "true") {
    throw new Error("Mainnet payments are not enabled. Complete school and wallet launch checks first.");
  }
}
