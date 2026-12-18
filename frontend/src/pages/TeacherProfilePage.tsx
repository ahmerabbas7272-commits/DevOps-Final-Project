import { BookOpen, KeyRound, Pencil, UserCheck, UserX } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DataTable } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { personPayload, teacherFields, teacherValues } from '../components/personForms';
import { TemporaryPassword, type NewCredentials } from '../components/TemporaryPassword';
import { Avatar, Button, Card, Details, EmptyState, ErrorState, PageHeader, PageSkeleton, StatusBadge } from '../components/ui';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useLookups } from '../hooks/useLookups';
import { api } from '../services/api';
import type { TeacherDetail } from '../types';
import { clock, DAYS, formatDate, formatDateTime, sentence } from '../utils/format';

export default function TeacherProfilePage() {
  const { id } = useParams();
  const feedback = useFeedback();
  const lookups = useLookups();
  const { data: t, error, reload } = useApi<TeacherDetail>(`/teachers/${id}`);
  const [form, setForm] = useState<'edit' | 'courses' | null>(null);
  const [credentials, setCredentials] = useState<NewCredentials | null>(null);
  if (error && !t) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!t) return <PageSkeleton />;

  const active = t.status === 'ACTIVE';
  const toggleStatus = async () => {
    const done = await feedback.confirm({
      title: active ? 'Deactivate account' : 'Activate account',
      message: active ? <>{t.fullName} will be signed out and unable to sign in. Their records are kept.</> : <>{t.fullName} will be able to sign in again.</>,
      confirmLabel: active ? 'Deactivate' : 'Activate',
      danger: active,
      action: () => api.patch(`/teachers/${t.id}`, { status: active ? 'INACTIVE' : 'ACTIVE' }),
      success: active ? 'Account deactivated' : 'Account activated',
    });
    if (done) reload();
  };
  const resetPassword = () =>
    feedback.confirm({
      title: 'Reset password',
      message: <>Create a temporary password for {t.fullName}? Their current password stops working and they are signed out.</>,
      confirmLabel: 'Reset password',
      action: async () => {
        const { temporaryPassword } = await api.post<{ temporaryPassword: string }>(`/teachers/${t.id}/reset-password`);
        setCredentials({ name: t.fullName, email: t.email, password: temporaryPassword });
      },
    });

  return (
    <>
      <PageHeader
        back={{ to: '/teachers', label: 'Teachers' }}
        title={t.fullName}
        badge={<StatusBadge status={t.status} />}
        description={`${t.employeeNo} · ${t.designation}, ${t.department.name}`}
        actions={
          <>
            <Button variant="secondary" icon={KeyRound} onClick={resetPassword}>Reset password</Button>
            <Button variant="secondary" icon={active ? UserX : UserCheck} onClick={toggleStatus}>{active ? 'Deactivate' : 'Activate'}</Button>
            <Button icon={Pencil} onClick={() => setForm('edit')} disabled={lookups.loading}>Edit</Button>
          </>
        }
      />
      <div className="grid gap-5 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-5">
          <Card title="Details">
            <div className="flex flex-col gap-6 sm:flex-row">
              <Avatar name={t.fullName} size="lg" />
              <div className="flex-1">
                <Details items={[['Employee ID', t.employeeNo], ['Email', t.email], ['Phone', t.phone], ['Address', t.address], ['Qualification', t.qualification], ['Joining date', formatDate(t.joiningDate)], ['Last sign-in', t.lastLoginAt ? formatDateTime(t.lastLoginAt) : 'Never']]} />
              </div>
            </div>
          </Card>
          <Card title="Courses" flush action={<Button variant="secondary" small icon={BookOpen} onClick={() => setForm('courses')} disabled={lookups.loading}>Assign courses</Button>}>
            <DataTable
              bare
              label="Assigned courses"
              rows={t.courses}
              rowKey={(c) => c.id}
              empty={<EmptyState icon={BookOpen} title="No courses assigned" message="Assign courses so this teacher can mark attendance and set work." />}
              columns={[
                { header: 'Course', cell: (c) => <><Link to={`/courses/${c.id}`} className="hover:text-brand-700 font-medium hover:underline">{c.name}</Link><p className="text-ink-2 text-[13px]">{c.code}</p></> },
                { header: 'Semester', align: 'right', cell: (c) => c.semester },
                { header: 'Students', align: 'right', cell: (c) => c.students },
              ]}
            />
          </Card>
        </div>
        <Card title="Weekly classes" action={<Link to={`/timetable?teacherId=${t.id}`} className="text-brand-700 text-[13px] font-medium hover:underline">Open timetable</Link>}>
          {t.timetables.length ? (
            <div className="space-y-4">
              {DAYS.filter((d) => t.timetables.some((s) => s.dayOfWeek === d)).map((d) => (
                <div key={d}>
                  <p className="text-ink-2 mb-1 text-[13px] font-medium">{sentence(d)}</p>
                  {t.timetables.filter((s) => s.dayOfWeek === d).map((s) => (
                    <div key={s.id} className="border-line flex justify-between gap-3 border-b py-2 last:border-0">
                      <span className="font-medium">{s.course.code} <span className="text-ink-2 font-normal">{s.room}</span></span>
                      <span className="text-ink-2 tabular-nums">{clock(s.startTime)} to {clock(s.endTime)}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-ink-2 py-8 text-center">No classes on the timetable.</p>
          )}
        </Card>
      </div>
      {form === 'edit' && (
        <FormModal
          title={`Edit ${t.fullName}`}
          description={t.employeeNo}
          fields={teacherFields(lookups, true)}
          initial={teacherValues(t)}
          submitLabel="Save changes"
          onClose={() => setForm(null)}
          onSubmit={async (values) => {
            await api.patch(`/teachers/${t.id}`, personPayload(values, true));
            feedback.success('Teacher saved');
            reload();
          }}
        />
      )}
      {form === 'courses' && (
        <FormModal
          title="Assign courses"
          description={t.fullName}
          fields={[{ name: 'courseIds', label: 'Courses', type: 'multi', options: lookups.courseOptions }]}
          initial={{ courseIds: t.courses.map((c) => String(c.id)) }}
          submitLabel="Save courses"
          onClose={() => setForm(null)}
          onSubmit={async ({ courseIds }) => {
            await api.put(`/teachers/${t.id}/courses`, { courseIds });
            feedback.success('Courses saved');
            reload();
          }}
        />
      )}
      {credentials && <TemporaryPassword credentials={credentials} onClose={() => setCredentials(null)} />}
    </>
  );
}
