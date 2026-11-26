"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { connectPi, piRequest } from "@/lib/pi-client";
type Course = { title: string; instructor: string; lessons: { title: string; summary: string }[] };
export function CourseAccess({ courseId }: { courseId: string }) {
  const [course, setCourse] = useState<Course | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const auth = await connectPi();
        const data = await piRequest("/api/courses/" + encodeURIComponent(courseId) + "/access", auth.accessToken);
        if (active) setCourse(data.course);
      } catch (e) { if (active) setError(e instanceof Error ? e.message : "Unable to load course"); }
    })();
    return () => { active = false; };
  }, [courseId]);
  if (error) return <main className="container mx-auto max-w-3xl px-4 py-10"><p role="alert">{error}</p><Link href="/learning">Browse courses</Link></main>;
  if (!course) return <main className="container mx-auto px-4 py-10">Checking course access…</main>;
  return <main className="container mx-auto max-w-3xl px-4 py-10"><Link href="/learning" className="text-primary">← Courses</Link>
    <h1 className="mt-5 text-3xl font-bold">{course.title}</h1><p className="mt-2">Instructor: {course.instructor}</p>
    <p className="mt-4 rounded-md bg-muted p-3">Test course outline. Full lessons are still in preparation.</p>
    <ol className="mt-7 space-y-3">{course.lessons.map((lesson, i) => <li key={lesson.title} className="rounded-lg border p-4"><strong>Lesson {i + 1}: {lesson.title}</strong><p>{lesson.summary}</p></li>)}</ol></main>;
}
