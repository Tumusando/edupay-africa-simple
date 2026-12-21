import { HealthServices } from "@/components/health-services"
import { ServiceTestCheckout } from "@/components/service-test-checkout"

export default function HealthPage() {
  return <><HealthServices /><ServiceTestCheckout serviceId="health" /></>
}
