export type Course = {
  id: string;
  title: string;
  instructor: string;
  level: string;
  duration: string;
  piAmount: number;
  lessons: { title: string; summary: string }[];
};

// This is the authoritative catalogue. The browser may display these values,
// but payment routes validate against this module again on the server.
export const COURSES: Course[] = [
  {
    id: "web-development-fundamentals",
    title: "Web Development Fundamentals",
    instructor: "Yves Habimana",
    level: "Beginner",
    duration: "8 weeks",
    piAmount: 12,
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
    piAmount: 14,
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
    piAmount: 15,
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
