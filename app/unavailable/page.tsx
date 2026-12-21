import Link from "next/link";
import { redirect } from "next/navigation";
import { SERVICE_ROUTES } from "@/lib/service-routes";

export default async function UnavailablePage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const service = (await searchParams).service;
  const route = service ? SERVICE_ROUTES[service] : undefined;
  if (route) redirect(route);
  return <main className="mx-auto max-w-2xl space-y-5 px-5 py-12"><h1 className="text-3xl font-bold">This education service is being prepared</h1>
    <p>EduPay Africa is starting with school fee invoices and Pi payment records. Other education services will become available as their delivery and partnerships are ready.</p>
    <Link className="inline-block rounded-lg bg-primary px-5 py-3 text-primary-foreground" href="/fees">Go to school fees</Link><p><Link href="/">Back to EduPay Africa</Link></p></main>;
}
