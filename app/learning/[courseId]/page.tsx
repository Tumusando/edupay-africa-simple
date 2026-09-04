import { CourseAccess } from "@/components/course-access";
export default async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) { const { courseId } = await params; return <CourseAccess courseId={courseId} />; }
