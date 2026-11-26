import { requirePiUser } from "@/lib/payment-records";
import { listManagedSchools, schoolError } from "@/lib/school-admin";
import { privateJson, apiFailure } from "@/lib/api-errors";
export async function GET(req: Request) {
  try { const user = await requirePiUser(req); return privateJson({ user, schools: await listManagedSchools(user.uid) }); }
  catch (error) { return apiFailure(schoolError(error)); }
}
