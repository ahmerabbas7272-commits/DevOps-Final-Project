const SCALE: [minimum: number, grade: string, points: number][] = [
  [90, 'A+', 4.0],
  [85, 'A', 4.0],
  [80, 'A-', 3.7],
  [75, 'B+', 3.3],
  [70, 'B', 3.0],
  [65, 'B-', 2.7],
  [60, 'C+', 2.3],
  [55, 'C', 2.0],
  [50, 'D', 1.0],
  [0, 'F', 0.0],
];

export const PASS_PERCENTAGE = 50;

export const percentage = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;

export const gradeFor = (percent: number) => {
  const [, grade, points] = SCALE.find(([minimum]) => percent >= minimum) ?? SCALE[SCALE.length - 1];
  return { grade, points, passed: percent >= PASS_PERCENTAGE };
};

export interface CourseMarks {
  courseId: number;
  creditHours: number;
  obtained: number;
  maximum: number;
}

/** Credit-hour weighted GPA across the courses that have published marks. */
export const gpa = (courses: CourseMarks[]): number | null => {
  const credits = courses.reduce((sum, c) => sum + c.creditHours, 0);
  if (!credits) return null;
  const points = courses.reduce(
    (sum, c) => sum + gradeFor(percentage(c.obtained, c.maximum)).points * c.creditHours,
    0,
  );
  return Math.round((points / credits) * 100) / 100;
};
