import { HealthInsurance } from "@/components/health-insurance"
import { ServiceTestCheckout } from "@/components/service-test-checkout"

export default function InsurancePage() {
  return <><HealthInsurance /><ServiceTestCheckout serviceId="insurance" /></>
}
