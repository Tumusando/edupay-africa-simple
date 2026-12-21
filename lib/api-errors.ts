import { NextResponse } from "next/server";
export class ApiError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export function apiFailure(error: unknown) {
  if (error instanceof ApiError) return NextResponse.json({ error: error.message }, { status: error.status, headers: { "Cache-Control": "no-store" } });
  console.error("[edupay] request failed", { type: error instanceof Error ? error.name : "Unknown", message: error instanceof Error ? error.message : String(error) });
  return NextResponse.json({ error: "Unable to verify this request. Please retry; contact support with your payment ID if it persists." }, { status: 503, headers: { "Cache-Control": "no-store" } });
}
export function privateJson(data: unknown) {
  return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
}
