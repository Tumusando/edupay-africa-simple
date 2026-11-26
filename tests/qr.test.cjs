const { test } = require("node:test");
const assert = require("node:assert/strict");
const loadTs = require("./load-ts.cjs");
class ApiError extends Error { constructor(message, status) { super(message); this.status = status; } }
test("QR contains only the invoice locator, never student identity or authorization", async () => {
  const original = process.env.NEXT_PUBLIC_APP_URL;
  process.env.NEXT_PUBLIC_APP_URL = "https://edupay.example";
  let encoded;
  try {
    const route = loadTs("app/api/school-fees/qr/route.ts", {
      qrcode: { default: { toDataURL: async url => { encoded = url; return "data:image/png;base64,test"; } } },
      "@/lib/payment-records": { requirePiUser: async () => ({ uid:"payer-1" }) },
      "@/lib/school-fees": { listSchoolFeeInvoices: async () => [{ invoiceNumber:"INV-1", studentName:"Private Student" }] },
      "@/lib/api-errors": { ApiError, privateJson: data => data, apiFailure: error => ({ status: error.status }) },
      "@/lib/pi-platform": { PI_PAYMENT_CONFIG: { network:"sandbox" } },
    });
    const result = await route.POST({ json: async () => ({ invoiceNumber:"INV-1" }) });
    assert.equal(encoded, "https://edupay.example/fees?invoice=INV-1");
    assert.equal(result.url, encoded);
    const forbidden = await route.POST({ json: async () => ({ invoiceNumber:"ANOTHER-INVOICE" }) });
    assert.equal(forbidden.status, 404);
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_APP_URL; else process.env.NEXT_PUBLIC_APP_URL = original;
  }
});
