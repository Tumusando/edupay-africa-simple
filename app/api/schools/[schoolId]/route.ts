import { requirePiUser } from "@/lib/payment-records";
import { getSchoolPortal, performSchoolAction, schoolError } from "@/lib/school-admin";
import { privateJson, apiFailure, ApiError } from "@/lib/api-errors";
import { parsePortalAction, cleanText } from "@/lib/school-input";
import { boundedJson } from "@/lib/request-json";
type Context = { params: Promise<{ schoolId: string }> };
export async function GET(req: Request, context: Context) {
  try {
    const user = await requirePiUser(req); const { schoolId } = await context.params;
    const search = new URL(req.url).searchParams.get("student")?.trim() || "";
    if (search.length > 80) throw new ApiError("Student number is too long");
    return privateJson(await getSchoolPortal(schoolId, user.uid, search));
  } catch (error) { return apiFailure(schoolError(error)); }
}
export async function POST(req: Request, context: Context) {
  try {
    const user = await requirePiUser(req); const { schoolId } = await context.params;
    const body = await boundedJson(req); let action;
    try { cleanText(schoolId, "school ID", 80); action = parsePortalAction(body); }
    catch (error) { throw new ApiError(error instanceof Error ? error.message : "Invalid school details"); }
    return privateJson(await performSchoolAction(schoolId, user.uid, action));
  } catch (error) { return apiFailure(schoolError(error)); }
}
