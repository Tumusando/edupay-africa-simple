import { PayrollSystem } from "@/components/payroll-system"
import { ServiceTestCheckout } from "@/components/service-test-checkout"

export default function PayrollPage() {
  return <><PayrollSystem /><ServiceTestCheckout serviceId="payroll" /></>
}
