/**
 * Pi's Platform API is distinct from the blockchain/Horizon endpoints.
 * Sandbox mode is selected by Pi.init on the client; approval and completion
 * still use the Platform API host below.
 */
export const PI_PLATFORM_API_BASE_URL = "https://api.minepi.com/v2";

export const PI_PAYMENT_CONFIG = {
  sandbox: true,
  sdkVersion: "2.0",
} as const;
