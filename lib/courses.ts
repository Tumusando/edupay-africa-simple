import "server-only";

export const GCV_COMMUNITY_REFERENCE_VALUE = 314_159;
export const SANDBOX_COURSE_PI_AMOUNT = 0.01;

export type Course = {
  id: string;
  title: string;
  instructor: string;
  level: string;
  duration: string;
  piAmount: number;
  lessons: { title: string; summary: string }[];
};

// This is the authoritative, server-only course catalogue. Pi Sandbox course
// access is intentionally priced at the single verified test amount below;
// production service USD values have not yet been approved.
export const COURSES: Course[] = [
  {
    id: "web-development-fundamentals",
    title: "Web Development Fundamentals",
    instructor: "Yves Habimana",
    level: "Beginner",
    duration: "8 weeks",
    piAmount: SANDBOX_COURSE_PI_AMOUNT,
    lessons: [
      { title: "Welcome and learning plan", summary: "Set up your study routine and course workspace." },
      { title: "HTML foundations", summary: "Build a structured, accessible web page." },
      { title: "CSS layouts", summary: "Create responsive layouts for mobile and desktop." },
      { title: "JavaScript essentials", summary: "Add safe, useful interactivity to a page." },
    ],
  },
  {
    id: "python-programming",
    title: "Python Programming",
    instructor: "Patrick Muhire",
    level: "Beginner",
    duration: "10 weeks",
    piAmount: SANDBOX_COURSE_PI_AMOUNT,
    lessons: [
      { title: "Python setup", summary: "Prepare a local learning environment." },
      { title: "Variables and data", summary: "Work with Python values and collections." },
      { title: "Control flow", summary: "Use conditions and loops to solve problems." },
      { title: "Functions", summary: "Organize reusable program logic." },
    ],
  },
  {
    id: "blockchain-web3-fundamentals",
    title: "Blockchain & Web3 Fundamentals",
    instructor: "Dr. Patrick Nsengimana",
    level: "Beginner",
    duration: "10 weeks",
    piAmount: SANDBOX_COURSE_PI_AMOUNT,
    lessons: [
      { title: "Blockchain basics", summary: "Understand distributed ledgers and wallets." },
      { title: "Transactions and consensus", summary: "Learn how networks validate transactions." },
      { title: "Web3 applications", summary: "Explore practical decentralized applications." },
      { title: "Responsible participation", summary: "Recognize security and financial risks." },
    ],
  },
];

export function getCourse(courseId: string) {
  return COURSES.find((course) => course.id === courseId);
}

export function courseMemo(course: Course) {
  return `EduPay course:${course.id}`;
}

export function getCourseCatalog() {
  return COURSES.map(({ id, title, instructor, level, duration, piAmount }) => ({
    id,
    title,
    instructor,
    level,
    duration,
    piAmount,
  }));
}
