import { BookOpen, KeyRound, Pencil, UserCheck, UserX, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DataTable } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { personPayload, studentFields, studentValues } from '../components/personForms';
import { CourseResultsTable, ExamResultsTable } from '../components/ResultsTables';
import { TemporaryPassword, type NewCredentials } from '../components/TemporaryPassword';
import { Avatar, Button, Card, Details, EmptyState, ErrorState, Meter, PageHeader, PageSkeleton, StatCard, StatusBadge, Tabs } from '../components/ui';
import { useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useLookups } from '../hooks/useLookups';
import { api } from '../services/api';
import type { StudentDetail } from '../types';
import { formatDate, formatDateTime, formatMoney } from '../utils/format';

type Tab = 'overview' | 'courses' | 'results' | 'fees';

export default function StudentProfilePage() {
  const { id } = useParams();
  const isAdmin = useUser().role === 'ADMIN';
  const feedback = useFeedback();
  const lookups = useLookups();
  const { data: s, error, reload } = useApi<StudentDetail>(`/students/${id}`);
  const [tab, setTab] = useState<Tab>('overview');
  const [editing, setEditing] = useState(false);
  const [credentials, setCredentials] = useState<NewCredentials | null>(null);

  if (error && !s) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!s) return <PageSkeleton />;

  const active = s.status === 'ACTIVE';
  const toggleStatus = async () => {
    const done = await feedback.confirm({
      title: active ? 'Deactivate account' : 'Activate account',
      message: active
        ? <>{s.fullName} will be signed out and unable to sign in. Their records are kept.</>
        : <>{s.fullName} will be able to sign in again.</>,
      confirmLabel: active ? 'Deactivate' : 'Activate',
      danger: active,
      action: () => api.patch(`/students/${s.id}`, { status: active ? 'INACTIVE' : 'ACTIVE' }),
      success: active ? 'Account deactivated' : 'Account activated',
    });
    if (done) reload();
  };
  const resetPassword = () =>
    feedback.confirm({
      title: 'Reset password',
      message: <>Create a temporary password for {s.fullName}? Their current password stops working and they are signed out.</>,
      confirmLabel: 'Reset password',
      action: async () => {
        const { temporaryPassword } = await api.post<{ temporaryPassword: string }>(`/students/${s.id}/reset-password`);
        setCredentials({ name: s.fullName, email: s.email, password: temporaryPassword });
      },
    });

  return (
    <>
      <PageHeader
        back={{ to: '/students', label: isAdmin ? 'Students' : 'My students' }}
        title={s.fullName}
        badge={<StatusBadge status={s.status} />}
        description={`${s.studentNo} · ${s.program.name}, semester ${s.semester}`}
        actions={isAdmin && (
          <>
            <Button variant="secondary" icon={KeyRound} onClick={resetPassword}>Reset password</Button>
            <Button variant="secondary" icon={active ? UserX : UserCheck} onClick={toggleStatus}>{active ? 'Deactivate' : 'Activate'}</Button>
            <Button icon={Pencil} onClick={() => setEditing(true)} disabled={lookups.loading}>Edit</Button>
          </>
        )}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Attendance" value={`${s.attendance.percentage}%`} detail={`${s.attendance.absent} absences in ${s.attendance.total} classes`} icon={UserCheck} />
        <StatCard label="GPA" value={s.results.gpa?.toFixed(2) ?? '–'} detail="From published results" icon={BookOpen} />
        {s.fees ? (
          <StatCard label="Outstanding fees" value={formatMoney(s.fees.outstanding)} detail={`${formatMoney(s.fees.paid)} paid`} icon={Wallet} />
        ) : (
          <StatCard label="Courses with you" value={s.courses.length} detail="This semester" icon={BookOpen} />
        )}
      </div>
      <Tabs<Tab>
        label="Student record"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'courses', label: 'Courses', count: s.courses.length },
          { id: 'results', label: 'Results', count: s.results.exams.length },
          ...(s.fees ? [{ id: 'fees' as const, label: 'Fees', count: s.fees.records.length }] : []),
        ]}
      />
      {tab === 'overview' && (
        <Card title="Personal and academic details">
          <div className="flex flex-col gap-6 sm:flex-row">
            <Avatar name={s.fullName} size="lg" />
            <div className="flex-1">
              <Details
                items={[
                  ['Student ID', s.studentNo], ['Email', s.email], ['Phone', s.phone], ['Address', s.address],
                  ['Department', s.department.name], ['Program', s.program.name], ['Semester', `${s.semester} of ${s.program.totalSemesters}`],
                  ['Enrolment date', formatDate(s.enrollmentDate)], ['Last sign-in', s.lastLoginAt ? formatDateTime(s.lastLoginAt) : 'Never'],
                ]}
              />
            </div>
          </div>
        </Card>
      )}
      {tab === 'courses' && (
        <DataTable
          label="Courses"
          rows={s.courses}
          rowKey={(c) => c.id}
          empty={<EmptyState icon={BookOpen} title="Not enrolled in any courses" message="Enrol the student from a course page." />}
          columns={[
            { header: 'Course', cell: (c) => <><Link to={`/courses/${c.id}`} className="hover:text-brand-700 font-medium hover:underline">{c.name}</Link><p className="text-ink-2 text-[13px]">{c.code}</p></> },
            { header: 'Credit hours', align: 'right', cell: (c) => c.creditHours },
            { header: 'Enrolled', cell: (c) => <span className="whitespace-nowrap">{formatDateTime(c.enrolledAt)}</span> },
            { header: 'Attendance', cell: (c) => <Meter value={c.attendance.percentage} label={`${c.code} attendance`} /> },
          ]}
        />
      )}
      {tab === 'results' && (
        <div className="space-y-5">
          <Card title="Course grades" flush><CourseResultsTable bare courses={s.results.courses} /></Card>
          <Card title="Examinations" flush><ExamResultsTable bare results={s.results.exams} /></Card>
        </div>
      )}
      {tab === 'fees' && s.fees && (
        <DataTable
          label="Fees"
          rows={s.fees.records}
          rowKey={(f) => f.id}
          empty={<EmptyState icon={Wallet} title="No invoices" />}
          columns={[
            { header: 'Invoice', cell: (f) => <><p className="font-medium">{f.title}</p><p className="text-ink-2 text-[13px]">{f.invoiceNo}</p></> },
            { header: 'Due', cell: (f) => <span className="whitespace-nowrap">{formatDate(f.dueDate)}</span> },
            { header: 'Amount', align: 'right', cell: (f) => formatMoney(f.amount) },
            { header: 'Paid', align: 'right', cell: (f) => formatMoney(f.paid) },
            { header: 'Balance', align: 'right', cell: (f) => formatMoney(f.balance) },
            { header: 'Status', cell: (f) => <StatusBadge status={f.overdue ? 'OVERDUE' : f.status} /> },
          ]}
        />
      )}
      {editing && (
        <FormModal
          title={`Edit ${s.fullName}`}
          description={s.studentNo}
          fields={studentFields(lookups, true)}
          initial={studentValues(s)}
          submitLabel="Save changes"
          onClose={() => setEditing(false)}
          onSubmit={async (values) => {
            await api.patch(`/students/${s.id}`, personPayload(values, false));
            feedback.success('Student saved');
            reload();
          }}
        />
      )}
      {credentials && <TemporaryPassword credentials={credentials} onClose={() => setCredentials(null)} />}
    </>
  );
}
