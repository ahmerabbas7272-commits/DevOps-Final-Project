import { describe, expect, it } from 'vitest';
import { toCsv } from '../src/utils/csv';
import { startOfLocalDay } from '../src/utils/dates';
import { gpa, gradeFor, percentage } from '../src/utils/grades';
import { temporaryPassword } from '../src/utils/passwords';
import { password } from '../src/validators/common';

describe('grades', () => {
  it('applies each boundary of the grading scale', () => {
    expect([100, 90, 89.9, 85, 80, 75, 70, 65, 60, 55, 50, 49.9, 0].map((p) => gradeFor(p).grade)).toEqual([
      'A+', 'A+', 'A', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'F', 'F',
    ]);
    expect(gradeFor(50).passed).toBe(true);
    expect(gradeFor(49.9).passed).toBe(false);
  });

  it('weights the GPA by credit hours', () => {
    expect(
      gpa([
        { courseId: 1, creditHours: 3, obtained: 90, maximum: 100 },
        { courseId: 2, creditHours: 1, obtained: 50, maximum: 100 },
      ]),
    ).toBe(3.25);
    expect(gpa([])).toBeNull();
  });

  it('does not divide by zero', () => expect(percentage(0, 0)).toBe(0));
});

describe('csv', () => {
  it('quotes special characters and neutralises formulas', () => {
    const csv = toCsv(
      [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }],
      [{ a: 'x, "y"', b: '=SUM(1,2)' }, { a: -5, b: null }],
    );
    expect(csv).toBe('\uFEFFA,B\r\n"x, ""y""","\'=SUM(1,2)"\r\n-5,\r\n');
  });
});

describe('dates and passwords', () => {
  it('finds the start of a day in the university time zone', () => {
    expect(startOfLocalDay(new Date('2026-12-18T00:00:00Z')).toISOString()).toBe('2026-12-17T19:00:00.000Z');
  });

  it('generates temporary passwords that satisfy the policy', () => {
    for (let i = 0; i < 50; i++) expect(password.safeParse(temporaryPassword()).success).toBe(true);
  });
});
