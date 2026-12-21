import { FlightTickets } from "@/components/flight-tickets"
import { ServiceTestCheckout } from "@/components/service-test-checkout"

export default function FlightsPage() {
  return <><FlightTickets /><ServiceTestCheckout serviceId="flights" /></>
}
