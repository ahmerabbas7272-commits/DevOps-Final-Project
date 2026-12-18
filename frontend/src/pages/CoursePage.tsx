import { CalendarDays, GraduationCap, Pencil, UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { courseFields, courseValues } from '../components/courseForm';
import { DataTable, type Column } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { Button, ButtonLink, Card, Details, EmptyState, ErrorState, IconButton, Meter, PageHeader, PageSkeleton, Person, StatusBadge } from '../components/ui';
import { useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useLookups } from '../hooks/useLookups';
import { api } from '../services/api';
import type { CourseDetail, Student } from '../types';
import { clock, plural, sentence } from '../utils/format';

type Enrolled = NonNullable<CourseDetail['enrollments']>[number];

export default function CoursePage() {
  const { id } = useParams();
  const { role } = useUser();
  const isAdmin = role === 'ADMIN';
  const feedback = useFeedback();
  const lookups = useLookups();
  const { data: c, error, reload } = useApi<CourseDetail>(`/courses/${id}`);
  const [form, setForm] = useState<'edit' | 'enroll' | null>(null);
  const eligible = useApi<Student[]>(form === 'enroll' ? '/students' : null, { notInCourseId: id, status: 'ACTIVE', pageSize: 200, sort: 'name' });
  if (error && !c) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!c) return <PageSkeleton />;

  const drop = async (s: Enrolled) => {
    const done = await feedback.confirm({
      title: 'Remove from course', message: <>Remove <strong>{s.fullName}</strong> from {c.code}? Attendance and marks already recorded are kept.</>,
      confirmLabel: 'Remove student', danger: true, action: () => api.delete(`/courses/${c.id}/enrollments/${s.id}`), success: `${s.fullName} was removed from ${c.code}`,
    });
    if (done) reload();
  };
  const columns: Column<Enrolled>[] = [
    { header: 'Student', cell: (s) => <Person name={s.fullName} detail={s.email} to={`/students/${s.id}`} /> },
    { header: 'Student ID', cell: (s) => <span className="whitespace-nowrap tabular-nums">{s.studentNo}</span> },
    { header: 'Program', cell: (s) => `${s.program}, sem. ${s.semester}` },
    { header: 'Attendance', cell: (s) => <Meter value={s.attendance.percentage} label={`${s.fullName} attendance`} /> },
    { header: 'Status', cell: (s) => <StatusBadge status={s.status} /> },
  ];
  if (isAdmin) columns.push({ header: 'Actions', hideHeader: true, align: 'right', cell: (s) => <IconButton label={`Remove ${s.fullName}`} icon={UserMinus} danger onClick={() => drop(s)} /> });

  return (
    <>
      <PageHeader
        back={{ to: '/courses', label: isAdmin ? 'Courses' : 'My courses' }} title={c.name} description={`${c.code} · ${c.department.name}, semester ${c.semester}`}
        actions={
          isAdmin ? (
            <>
              <Button variant="secondary" icon={Pencil} onClick={() => setForm('edit')} disabled={lookups.loading}>Edit</Button>
              <Button icon={UserPlus} onClick={() => setForm('enroll')}>Enrol students</Button>
            </>
          ) : role === 'TEACHER' ? (
            <ButtonLink to={`/attendance?courseId=${c.id}`}>Mark attendance</ButtonLink>
          ) : (
            <ButtonLink to={`/assignments?courseId=${c.id}`}>View assignments</ButtonLink>
          )
        }
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="About this course">
          <p className="text-ink-2 mb-5 leading-relaxed">{c.description ?? 'No description has been added.'}</p>
          <Details items={[['Credit hours', c.creditHours], ['Students', c.students], ['Teachers', c.teachers.length ? c.teachers.map((t) => <span key={t.id} className="block">{t.fullName}<span className="text-ink-2 block text-[13px] font-normal">{t.email}</span></span>) : 'Not assigned']]} />
        </Card>
        <Card title="Weekly classes">
          {c.timetables.length ? (
            <ul className="divide-line divide-y">
              {c.timetables.map((t) => (
                <li key={t.id} className="flex justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div><p className="font-medium">{sentence(t.dayOfWeek)}</p><p className="text-ink-2 text-[13px]">{t.teacherName}</p></div>
                  <div className="text-right"><p className="tabular-nums">{clock(t.startTime)} to {clock(t.endTime)}</p><p className="text-ink-2 text-[13px]">{t.room}</p></div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={CalendarDays} title="Not on the timetable yet" />
          )}
        </Card>
      </div>
      {c.enrollments && (
        <Card className="mt-5" title="Enrolled students" description={plural(c.enrollments.length, 'student')} flush>
          <DataTable bare label="Enrolled students" rows={c.enrollments} columns={columns} rowKey={(s) => s.id} empty={<EmptyState icon={GraduationCap} title="Nobody is enrolled yet" message={isAdmin ? 'Enrol students to build the class list.' : undefined} />} />
        </Card>
      )}
      {form === 'edit' && (
        <FormModal
          title={`Edit ${c.code}`} fields={courseFields(lookups)} initial={courseValues(c)} submitLabel="Save changes" onClose={() => setForm(null)}
          onSubmit={async (values) => { await api.patch(`/courses/${c.id}`, values); feedback.success('Course saved'); reload(); }}
        />
      )}
      {form === 'enroll' && eligible.data && (
        <FormModal
          title="Enrol students" description={`${c.code} ${c.name}`} submitLabel="Enrol students" initial={{ studentIds: [] }} onClose={() => setForm(null)}
          fields={[{ name: 'studentIds', label: 'Students', type: 'multi', required: true, options: eligible.data.map((s) => ({ value: s.id, label: `${s.fullName} (${s.studentNo}, ${s.program.code} sem. ${s.semester})` })) }]}
          onSubmit={async (values) => { await api.post(`/courses/${c.id}/enrollments`, values); feedback.success('Students enrolled'); reload(); }}
        />
      )}
    </>
  );
}
