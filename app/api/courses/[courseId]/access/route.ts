import { NextResponse } from "next/server";
import { getCourse } from "@/lib/courses";
import { hasCourseAccess, verifyPiAccessToken } from "@/lib/payment-records";

export async function GET(req: Request, { params }: { params: Promise<{ courseId: string }> }) {
  try {
    const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
    if (!token) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    const user = await verifyPiAccessToken(token);
    const { courseId } = await params;
    const course = getCourse(courseId);
    if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
    if (!(await hasCourseAccess(user.uid, courseId, course.title))) {
      return NextResponse.json({ error: "Purchase this course to unlock its lessons" }, { status: 403 });
    }
    return NextResponse.json({ course });
  } catch (error) {
    console.error("[course-access] request failed", { message: error instanceof Error ? error.message : "Unknown error" });
    return NextResponse.json({ error: "Unable to verify course access" }, { status: 500 });
  }
}
