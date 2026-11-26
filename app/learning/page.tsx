import Link from "next/link";
import { CourseCatalog } from "@/components/course-catalog";
import { getCourseCatalog } from "@/lib/courses";
import { PI_PAYMENT_CONFIG } from "@/lib/pi-platform";
export default function LearningPage() {
  if (PI_PAYMENT_CONFIG.network === "mainnet") return <main className="mx-auto max-w-2xl space-y-4 px-5 py-12"><h1 className="text-2xl font-bold">Education services</h1><p>Courses are still being prepared. School fees are our first service.</p><Link href="/fees">View school fees</Link></main>;
  return <CourseCatalog courses={getCourseCatalog()} />;
}
