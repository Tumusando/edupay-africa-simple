import { BankingConsultation } from "@/components/banking-consultation"
import { ServiceTestCheckout } from "@/components/service-test-checkout"

export default function BankingPage() {
  return <><BankingConsultation /><ServiceTestCheckout serviceId="banking" /></>
}
