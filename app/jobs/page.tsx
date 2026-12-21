import { JobBoard } from "@/components/job-board"
import { ServiceTestCheckout } from "@/components/service-test-checkout"

export default function JobsPage() {
  return <><JobBoard /><ServiceTestCheckout serviceId="jobs" /></>
}
