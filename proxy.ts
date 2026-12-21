import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Service pages are implemented and must remain reachable from the home
// catalogue. The previous redirect list sent them to /unavailable, whose
// recovery redirect sent them back again and caused an infinite loop.
export function proxy(_request: NextRequest) {
  return NextResponse.next();
}
