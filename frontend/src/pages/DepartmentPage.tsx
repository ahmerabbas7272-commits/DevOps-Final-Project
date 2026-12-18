import { BookOpen, GraduationCap, Library, Pencil, Plus, Presentation, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DataTable } from '../components/DataTable';
import type { FieldDef, FormValues } from '../components/Field';
import { FormModal } from '../components/FormModal';
import { Button, Card, EmptyState, ErrorState, IconButton, PageHeader, PageSkeleton, Person, StatusBadge, Tabs } from '../components/ui';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useLookups } from '../hooks/useLookups';
import { api } from '../services/api';
import type { DepartmentDetail, Program, Student } from '../types';

type Tab = 'programs' | 'students' | 'teachers' | 'courses';
const programFields: FieldDef[] = [
  { name: 'code', label: 'Code', required: true, half: true, maxLength: 15, placeholder: 'BSCS' },
  { name: 'totalSemesters', label: 'Semesters', type: 'number', required: true, half: true, min: 1, max: 12 },
  { name: 'name', label: 'Name', required: true, maxLength: 120, placeholder: 'BS Computer Science' },
];

export default function DepartmentPage() {
  const { id } = useParams();
  const feedback = useFeedback();
  const lookups = useLookups();
  const { data: d, error, reload } = useApi<DepartmentDetail>(`/departments/${id}`);
  const [tab, setTab] = useState<Tab>('programs');
  const [program, setProgram] = useState<Program | 'new' | null>(null);
  const [moving, setMoving] = useState<'students' | 'teachers' | null>(null);
  const everyone = useApi<Student[]>(moving === 'students' ? '/students' : null, { pageSize: 200, sort: 'name' });
  if (error && !d) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!d) return <PageSkeleton />;

  const removeProgram = async (p: Program) => {
    const done = await feedback.confirm({
      title: 'Delete program', message: <>Delete <strong>{p.name}</strong> and its fee structure? Programs with students cannot be deleted.</>,
      confirmLabel: 'Delete program', danger: true, action: () => api.delete(`/programs/${p.id}`), success: 'Program deleted',
    });
    if (done) reload();
  };
  const save = (message: string, work: () => Promise<unknown>) => async () => {
    await work();
    feedback.success(message);
    reload();
  };
  const action = {
    programs: <Button icon={Plus} onClick={() => setProgram('new')}>Add program</Button>,
    students: <Button icon={UserPlus} onClick={() => setMoving('students')} disabled={!d.programs.length}>Assign students</Button>,
    teachers: <Button icon={UserPlus} onClick={() => setMoving('teachers')}>Assign teachers</Button>,
    courses: null,
  }[tab];

  return (
    <>
      <PageHeader back={{ to: '/departments', label: 'Departments' }} title={d.name} description={d.description ?? undefined} actions={action} />
      <Tabs<Tab>
        label="Department records" value={tab} onChange={setTab}
        tabs={[{ id: 'programs', label: 'Programs', count: d.programs.length }, { id: 'students', label: 'Students', count: d.students.length }, { id: 'teachers', label: 'Teachers', count: d.teachers.length }, { id: 'courses', label: 'Courses', count: d.courses.length }]}
      />
      {tab === 'programs' && (
        <DataTable
          label="Programs" rows={d.programs} rowKey={(p) => p.id}
          empty={<EmptyState icon={Library} title="No programs yet" message="Students join a department through one of its programs." />}
          columns={[
            { header: 'Program', cell: (p) => <><p className="font-medium">{p.name}</p><p className="text-ink-2 text-[13px]">{p.code}</p></> },
            { header: 'Semesters', align: 'right', cell: (p) => p.totalSemesters },
            { header: 'Students', align: 'right', cell: (p) => p.students },
            { header: 'Actions', hideHeader: true, align: 'right', cell: (p) => (
              <div className="flex justify-end">
                <IconButton label={`Edit ${p.name}`} icon={Pencil} onClick={() => setProgram(p)} />
                <IconButton label={`Delete ${p.name}`} icon={Trash2} danger onClick={() => removeProgram(p)} />
              </div>
            ) },
          ]}
        />
      )}
      {tab === 'students' && (
        <DataTable
          label="Students" rows={d.students} rowKey={(s) => s.id} empty={<EmptyState icon={GraduationCap} title="No students in this department" />}
          columns={[
            { header: 'Student', cell: (s) => <Person name={s.fullName} detail={s.email} to={`/students/${s.id}`} /> },
            { header: 'Student ID', cell: (s) => <span className="tabular-nums">{s.studentNo}</span> },
            { header: 'Program', cell: (s) => s.program },
            { header: 'Semester', align: 'right', cell: (s) => s.semester },
            { header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
          ]}
        />
      )}
      {tab === 'teachers' && (
        <DataTable
          label="Teachers" rows={d.teachers} rowKey={(t) => t.id} empty={<EmptyState icon={Presentation} title="No teachers in this department" />}
          columns={[
            { header: 'Teacher', cell: (t) => <Person name={t.fullName} detail={t.email} to={`/teachers/${t.id}`} /> },
            { header: 'Employee ID', cell: (t) => <span className="tabular-nums">{t.employeeNo}</span> },
            { header: 'Designation', cell: (t) => t.designation },
            { header: 'Status', cell: (t) => <StatusBadge status={t.status} /> },
          ]}
        />
      )}
      {tab === 'courses' && (
        <DataTable
          label="Courses" rows={d.courses} rowKey={(c) => c.id} empty={<EmptyState icon={BookOpen} title="No courses in this department" message="Add courses from the Courses page." />}
          columns={[
            { header: 'Course', cell: (c) => <><Link to={`/courses/${c.id}`} className="hover:text-brand-700 font-medium hover:underline">{c.name}</Link><p className="text-ink-2 text-[13px]">{c.code}</p></> },
            { header: 'Semester', align: 'right', cell: (c) => c.semester },
            { header: 'Credit hours', align: 'right', cell: (c) => c.creditHours },
          ]}
        />
      )}
      {program && (
        <FormModal
          title={program === 'new' ? 'Add program' : `Edit ${program.name}`} description={d.name} fields={programFields}
          initial={program === 'new' ? { totalSemesters: '8' } : { code: program.code, name: program.name, totalSemesters: String(program.totalSemesters) }}
          submitLabel={program === 'new' ? 'Add program' : 'Save changes'} onClose={() => setProgram(null)}
          onSubmit={(v: FormValues) => save('Program saved', () => program === 'new' ? api.post('/programs', { ...v, departmentId: d.id }) : api.patch(`/programs/${program.id}`, v))()}
        />
      )}
      {moving === 'teachers' && (
        <FormModal
          title="Assign teachers" description={`They will move to ${d.name}.`} submitLabel="Assign teachers" initial={{ teacherIds: [] }} onClose={() => setMoving(null)}
          fields={[{ name: 'teacherIds', label: 'Teachers', type: 'multi', required: true, options: lookups.teachers.filter((t) => t.departmentId !== d.id).map((t) => ({ value: t.id, label: t.fullName })) }]}
          onSubmit={(v) => save('Teachers assigned', () => api.post(`/departments/${d.id}/teachers`, v))()}
        />
      )}
      {moving === 'students' && everyone.data && (
        <FormModal
          title="Assign students" description={`They will move to the chosen program in ${d.name}.`} submitLabel="Assign students" onClose={() => setMoving(null)}
          initial={{ programId: d.programs.length === 1 ? String(d.programs[0].id) : '', studentIds: [] }}
          fields={[
            { name: 'programId', label: 'Program', type: 'select', required: true, options: d.programs.map((p) => ({ value: p.id, label: p.name })) },
            { name: 'studentIds', label: 'Students', type: 'multi', required: true, options: everyone.data.filter((s) => s.department.id !== d.id).map((s) => ({ value: s.id, label: `${s.fullName} (${s.studentNo}, ${s.program.code})` })) },
          ]}
          onSubmit={(v) => save('Students assigned', () => api.post(`/departments/${d.id}/students`, v))()}
        />
      )}
    </>
  );
}
