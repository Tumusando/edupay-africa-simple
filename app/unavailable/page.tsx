import Link from "next/link";

export default function UnavailablePage() {
  return <main className="container mx-auto max-w-2xl px-4 py-12">
    <Link href="/" className="text-primary">← Back to EduPay Africa</Link>
    <h1 className="mt-5 text-3xl font-bold">Service not available yet</h1>
    <p className="mt-3 text-muted-foreground">This service is listed so Pioneers can see the EduPay Africa roadmap, but it does not currently accept Pi payments or claim to provide a live booking, delivery, or account service.</p>
    <p className="mt-3 text-muted-foreground">Only the verified Online Courses checkout is enabled in this Sandbox release.</p>
  </main>;
}
