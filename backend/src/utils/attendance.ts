import type { AttendanceStatus } from '@prisma/client';
import { percentage } from './grades';

export interface AttendanceTally {
  total: number;
  present: number;
  late: number;
  absent: number;
  percentage: number;
}

/** Rolls grouped status counts into one tally. A late arrival counts as attended. */
export const tally = (groups: { status: AttendanceStatus; _count: { _all: number } }[]): AttendanceTally => {
  const count = (status: AttendanceStatus) =>
    groups.filter((g) => g.status === status).reduce((sum, g) => sum + g._count._all, 0);
  const present = count('PRESENT');
  const late = count('LATE');
  const absent = count('ABSENT');
  const total = present + late + absent;
  return { total, present, late, absent, percentage: percentage(present + late, total) };
};

/** Splits grouped rows by a key and tallies each group. */
export const tallyBy = <K, G extends { status: AttendanceStatus; _count: { _all: number } }>(
  groups: G[],
  key: (group: G) => K,
): Map<K, AttendanceTally> => {
  const buckets = new Map<K, G[]>();
  for (const group of groups) {
    const k = key(group);
    buckets.set(k, [...(buckets.get(k) ?? []), group]);
  }
  return new Map([...buckets].map(([k, rows]) => [k, tally(rows)]));
};

export const emptyTally = (): AttendanceTally => ({ total: 0, present: 0, late: 0, absent: 0, percentage: 0 });
