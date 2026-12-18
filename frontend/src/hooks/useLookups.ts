import type { Lookups } from '../types';
import { useApi } from './useApi';

const EMPTY: Lookups = { courses: [], departments: [], programs: [], teachers: [] };

const named = (list: { id: number; code: string; name: string }[]) =>
  list.map((x) => ({ value: x.id, label: `${x.code} – ${x.name}` }));

/** The choices for dropdowns, limited by the server to what this person may see. */
export const useLookups = () => {
  const { data = EMPTY, loading } = useApi<Lookups>('/lookups');
  return {
    ...data,
    loading,
    courseOptions: named(data.courses),
    departmentOptions: data.departments.map((d) => ({ value: d.id, label: d.name })),
    programOptions: named(data.programs),
    teacherOptions: data.teachers.map((t) => ({ value: t.id, label: t.fullName })),
  };
};

export const semesterOptions = (count = 8) =>
  Array.from({ length: count }, (_, i) => ({ value: i + 1, label: `Semester ${i + 1}` }));
