import { CourseCatalog } from "@/components/course-catalog"
import { getCourseCatalog } from "@/lib/courses"

export default function LearningPage() {
  return <CourseCatalog courses={getCourseCatalog()} />
}
