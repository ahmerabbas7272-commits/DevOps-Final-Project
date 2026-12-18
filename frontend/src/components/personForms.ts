import type { Lookups, Student, Teacher } from '../types';
import { todayIso } from '../utils/format';
import { asText, PASSWORD_RULE, passwordProblem, type FieldDef, type FormValues } from './Field';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'SUSPENDED', label: 'Suspended' },
];

const contact: FieldDef[] = [
  { name: 'fullName', label: 'Full name', required: true, half: true, maxLength: 120 },
  { name: 'email', label: 'Email', type: 'email', required: true, half: true, maxLength: 190 },
  {
    name: 'phone', label: 'Phone', type: 'tel', half: true, maxLength: 20, placeholder: '+92 300 1234567',
    validate: (v) => (/^\+?[\d\s()-]{7,20}$/.test(String(v)) ? undefined : 'Enter a valid phone number'),
  },
];
const address: FieldDef = { name: 'address', label: 'Address', maxLength: 255 };
const status: FieldDef = { name: 'status', label: 'Account status', type: 'select', required: true, half: true, options: STATUS_OPTIONS };
const password: FieldDef = {
  name: 'password', label: 'Password', type: 'password', autoComplete: 'new-password',
  help: `Leave empty to create a temporary password. Otherwise: ${PASSWORD_RULE.toLowerCase()}`, validate: passwordProblem,
};

const contactValues = (p?: Student | Teacher): FormValues => ({
  fullName: p?.fullName ?? '', email: p?.email ?? '', phone: asText(p?.phone), address: asText(p?.address), status: p?.status ?? 'ACTIVE',
});

export const studentValues = (s?: Student): FormValues => ({
  ...contactValues(s),
  departmentId: asText(s?.department.id), programId: asText(s?.program.id), semester: asText(s?.semester ?? 1),
  enrollmentDate: s?.enrollmentDate.slice(0, 10) ?? todayIso(),
});

export const studentFields = (lookups: Lookups, editing: boolean) => (values: FormValues): FieldDef[] => {
  const programs = lookups.programs.filter((p) => String(p.departmentId) === values.departmentId);
  const semesters = programs.find((p) => String(p.id) === values.programId)?.totalSemesters ?? 8;
  return [
    ...contact,
    { name: 'enrollmentDate', label: 'Enrolment date', type: 'date', required: true, half: true },
    {
      name: 'departmentId', label: 'Department', type: 'select', required: true, half: true,
      options: lookups.departments.map((d) => ({ value: d.id, label: d.name })),
      onPick: () => ({ programId: '' }),
    },
    {
      name: 'programId', label: 'Program', type: 'select', required: true, half: true, disabled: !values.departmentId,
      placeholder: values.departmentId ? 'Choose…' : 'Choose a department first',
      options: programs.map((p) => ({ value: p.id, label: p.name })),
    },
    { name: 'semester', label: 'Semester', type: 'number', required: true, half: true, min: 1, max: semesters },
    status,
    address,
    ...(editing ? [] : [password]),
  ];
};

export const teacherValues = (t?: Teacher): FormValues => ({
  ...contactValues(t),
  departmentId: asText(t?.department.id), designation: t?.designation ?? '', qualification: asText(t?.qualification),
  joiningDate: t?.joiningDate.slice(0, 10) ?? todayIso(),
});

export const teacherFields = (lookups: Lookups, editing: boolean): FieldDef[] => [
  ...contact,
  { name: 'joiningDate', label: 'Joining date', type: 'date', required: true, half: true },
  { name: 'departmentId', label: 'Department', type: 'select', required: true, half: true, options: lookups.departments.map((d) => ({ value: d.id, label: d.name })) },
  { name: 'designation', label: 'Designation', required: true, half: true, maxLength: 80, placeholder: 'Assistant Professor' },
  { name: 'qualification', label: 'Qualification', half: true, maxLength: 120 },
  status,
  address,
  ...(editing ? [] : [password]),
];

/** Removes form-only values before sending. An empty password means "generate one". */
export const personPayload = ({ password: pw, departmentId, ...values }: FormValues, keepDepartment: boolean) => ({
  ...values,
  ...(keepDepartment && { departmentId }),
  ...(pw && { password: pw }),
});
