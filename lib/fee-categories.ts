export const FEE_CATEGORIES = {
  tuition: "School fees / tuition",
  uniform: "Uniform",
  meals: "Meals",
  transport: "School transport",
  books: "Books and learning materials",
  exams: "Examination fees",
  boarding: "Boarding",
  other: "Other school charges",
} as const;
export type FeeCategory = keyof typeof FEE_CATEGORIES;
export function feeCategoryLabel(value: string) {
  return Object.prototype.hasOwnProperty.call(FEE_CATEGORIES, value) ? FEE_CATEGORIES[value as FeeCategory] : FEE_CATEGORIES.other;
}
