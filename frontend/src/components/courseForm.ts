import type { Course, Lookups } from '../types';
import { asText, type FieldDef, type FormValues } from './Field';

export const courseFields = (lookups: Lookups): FieldDef[] => [
  { name: 'code', label: 'Course code', required: true, half: true, maxLength: 15, placeholder: 'CS-101' },
  { name: 'name', label: 'Course name', required: true, half: true, maxLength: 150 },
  { name: 'departmentId', label: 'Department', type: 'select', required: true, half: true, options: lookups.departments.map((d) => ({ value: d.id, label: d.name })) },
  { name: 'semester', label: 'Semester', type: 'number', required: true, half: true, min: 1, max: 12 },
  { name: 'creditHours', label: 'Credit hours', type: 'number', required: true, half: true, min: 1, max: 6 },
  { name: 'description', label: 'Description', type: 'textarea', maxLength: 1000 },
  { name: 'teacherIds', label: 'Teachers', type: 'multi', options: lookups.teachers.map((t) => ({ value: t.id, label: t.fullName })) },
];

export const courseValues = (c?: Course): FormValues => ({
  code: c?.code ?? '', name: c?.name ?? '', description: asText(c?.description), departmentId: asText(c?.departmentId),
  semester: asText(c?.semester ?? 1), creditHours: asText(c?.creditHours ?? 3), teacherIds: c?.teachers.map((t) => String(t.id)) ?? [],
});
