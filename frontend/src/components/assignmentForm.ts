import type { Assignment } from '../types';
import { fromLocalInput, toLocalInput } from '../utils/format';
import type { FieldDef, FormValues } from './Field';
import type { Option } from './ui';

export const FILE_HELP = 'PDF, Word, Excel, PowerPoint, text, image or ZIP. Up to 10 MB.';

export const assignmentFields = (courses: Option[], editing?: Assignment): FieldDef[] => [
  ...(editing ? [] : [{ name: 'courseId', label: 'Course', type: 'select' as const, required: true, options: courses }]),
  { name: 'title', label: 'Title', required: true, maxLength: 150 },
  { name: 'description', label: 'Description', type: 'textarea', required: true, maxLength: 10_000 },
  { name: 'dueDate', label: 'Deadline', type: 'datetime-local', required: true, half: true },
  { name: 'maxMarks', label: 'Maximum marks', type: 'number', required: true, half: true, min: 1, max: 1000 },
  { name: 'allowLate', label: 'Accept late submissions', type: 'checkbox' },
  { name: 'file', label: editing?.hasAttachment ? 'Replace attachment' : 'Attachment', type: 'file', help: editing?.attachmentName ? `Current file: ${editing.attachmentName}` : FILE_HELP },
  ...(editing?.hasAttachment ? [{ name: 'removeAttachment', label: 'Remove the current attachment', type: 'checkbox' as const }] : []),
];

export const assignmentValues = (a?: Assignment, courseId = ''): FormValues =>
  a
    ? { title: a.title, description: a.description, dueDate: toLocalInput(a.dueDate), maxMarks: String(a.maxMarks), allowLate: a.allowLate }
    : { courseId, maxMarks: '20', allowLate: false };

export const assignmentPayload = (values: FormValues) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined || value === null) continue;
    if (value instanceof File) form.append(name, value);
    else form.append(name, name === 'dueDate' ? fromLocalInput(String(value)) : String(value));
  }
  return form;
};
