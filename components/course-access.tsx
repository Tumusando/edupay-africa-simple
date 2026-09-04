"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
type Course = { title: string; instructor: string; lessons: { title: string; summary: string }[] };
export function CourseAccess({ courseId }: { courseId: string }) {
  const [course, setCourse] = useState<Course | null>(null); const [error, setError] = useState<string | null>(null);
  useEffect(() => { (async () => { try { if (!window.Pi) throw new Error("Open this course in Pi Browser."); await window.Pi.init({ version: "2.0", sandbox: true }); const auth = await window.Pi.authenticate(["username", "payments"], () => {}); const res = await fetch(`/api/courses/${encodeURIComponent(courseId)}/access`, { headers: { Authorization: `Bearer ${auth.accessToken}` } }); const data = await res.json(); if (!res.ok) throw new Error(data.error); setCourse(data.course); } catch (e) { setError(e instanceof Error ? e.message : "Unable to load course."); } })(); }, [courseId]);
  if (error) return <main className="container mx-auto max-w-3xl px-4 py-10"><p role="alert">{error}</p><Link href="/learning" className="mt-4 inline-block text-primary">Browse courses</Link></main>;
  if (!course) return <main className="container mx-auto px-4 py-10">Checking your verified course access…</main>;
  return <main className="container mx-auto max-w-3xl px-4 py-10"><Link href="/learning" className="text-primary">← My courses</Link><h1 className="mt-5 text-3xl font-bold">{course.title}</h1><p className="mt-2">Instructor: {course.instructor}</p><p className="mt-4 rounded-md bg-green-50 p-3 text-green-900">Pi confirmed your payment and EduPay has unlocked this course.</p><ol className="mt-7 space-y-3">{course.lessons.map((lesson, i) => <li key={lesson.title} className="rounded-lg border p-4"><strong>Lesson {i + 1}: {lesson.title}</strong><p className="mt-1 text-muted-foreground">{lesson.summary}</p></li>)}</ol></main>;
}
