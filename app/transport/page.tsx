import { StudentTransport } from "@/components/student-transport"
import { ServiceTestCheckout } from "@/components/service-test-checkout"

export default function TransportPage() {
  return <><StudentTransport /><ServiceTestCheckout serviceId="transport" /></>
}
