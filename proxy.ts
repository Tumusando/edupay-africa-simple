import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const unavailable = new Set(["banking", "food-supplies", "accommodation", "health", "insurance", "flights", "cross-border", "coding", "jobs", "school-discovery", "transport", "marketplace", "chat", "partnerships", "payroll", "scholarships", "records"]);

export function proxy(request: NextRequest) {
  const service = request.nextUrl.pathname.slice(1);
  if (unavailable.has(service)) {
    const url = request.nextUrl.clone();
    url.pathname = "/unavailable";
    url.searchParams.set("service", service);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/banking", "/food-supplies", "/accommodation", "/health", "/insurance", "/flights", "/cross-border", "/coding", "/jobs", "/school-discovery", "/transport", "/marketplace", "/chat", "/partnerships", "/payroll", "/scholarships", "/records"] };
