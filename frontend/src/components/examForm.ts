import type { Exam } from '../types';
import { fromLocalInput, toLocalInput } from '../utils/format';
import { asText, type FieldDef, type FormValues } from './Field';
import type { Option } from './ui';

export const EXAM_TYPES: Option[] = [
  { value: 'QUIZ', label: 'Quiz' },
  { value: 'MIDTERM', label: 'Midterm' },
  { value: 'FINAL', label: 'Final' },
  { value: 'PRACTICAL', label: 'Practical' },
];

export const examFields = (courses: Option[], editing: boolean): FieldDef[] => [
  ...(editing ? [] : [{ name: 'courseId', label: 'Course', type: 'select' as const, required: true, options: courses }]),
  { name: 'title', label: 'Title', required: true, half: true, maxLength: 150, placeholder: 'Midterm Examination' },
  { name: 'type', label: 'Type', type: 'select', required: true, half: true, options: EXAM_TYPES },
  { name: 'examDate', label: 'Date and time', type: 'datetime-local', required: true, half: true },
  { name: 'durationMinutes', label: 'Duration in minutes', type: 'number', required: true, half: true, min: 5, max: 600 },
  { name: 'room', label: 'Room', half: true, maxLength: 30 },
  { name: 'maxMarks', label: 'Maximum marks', type: 'number', required: true, half: true, min: 1, max: 1000 },
];

export const examValues = (e?: Exam): FormValues =>
  e
    ? { title: e.title, type: e.type, examDate: toLocalInput(e.examDate), durationMinutes: String(e.durationMinutes), room: asText(e.room), maxMarks: String(e.maxMarks) }
    : { durationMinutes: '60', maxMarks: '50' };

export const examPayload = (v: FormValues) => ({ ...v, examDate: fromLocalInput(String(v.examDate)) });
