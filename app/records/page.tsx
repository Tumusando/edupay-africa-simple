import { DigitalRecords } from "@/components/digital-records"
import { ServiceTestCheckout } from "@/components/service-test-checkout"

export default function RecordsPage() {
  return <><DigitalRecords /><ServiceTestCheckout serviceId="records" /></>
}
