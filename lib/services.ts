export const SANDBOX_SERVICE_PI_AMOUNT = 0.01;

export type PaidService = {
  id: string;
  title: string;
  description: string;
  piAmount: number;
};

// These are explicitly test checkout products until the corresponding provider,
// pricing and fulfilment agreements are verified for production.
export const PAID_SERVICES: PaidService[] = [
  ["banking", "Banking consultation", "Request a consultation review"],
  ["suppliers", "Food & supplies", "Request a school supply service"],
  ["accommodation", "Accommodation", "Request accommodation support"],
  ["health", "Health services", "Request a health service referral"],
  ["insurance", "Health insurance", "Request an insurance quote"],
  ["flights", "Flight tickets", "Request a travel booking review"],
  ["cross-border", "Cross-border services", "Request travel documentation support"],
  ["coding", "Coding & tech training", "Request a coding training enrolment"],
  ["jobs", "Job board & recruitment", "Submit a recruitment service request"],
  ["transport", "Student transport", "Request a transport pass review"],
  ["marketplace", "Education marketplace", "Create a test marketplace order"],
  ["partnerships", "Partnerships & sponsors", "Request a partnership review"],
  ["payroll", "Payroll system", "Request a payroll setup review"],
  ["scholarships", "Scholarships", "Submit a scholarship processing request"],
  ["records", "Digital records", "Request a digital records service"],
].map(([id, title, description]) => ({ id, title, description, piAmount: SANDBOX_SERVICE_PI_AMOUNT }));

export function getPaidServiceById(id: string) {
  return PAID_SERVICES.find(service => service.id === id);
}

export function serviceMemo(service: PaidService) {
  return `EduPay service:${service.id}`;
}
