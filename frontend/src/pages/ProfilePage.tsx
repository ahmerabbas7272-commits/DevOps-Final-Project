import { KeyRound, Pencil } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { asText, PASSWORD_RULE, passwordProblem } from '../components/Field';
import { FormModal } from '../components/FormModal';
import { Avatar, Button, Card, Details, PageHeader } from '../components/ui';
import { useAuth, useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { api } from '../services/api';
import type { Profile } from '../types';
import { formatDate, formatDateTime, sentence } from '../utils/format';

export default function ProfilePage() {
  const user = useUser();
  const { setUser } = useAuth();
  const feedback = useFeedback();
  const [form, setForm] = useState<'contact' | 'password' | null>(null);
  const { student, teacher } = user;
  const record: [string, ReactNode][] = student
    ? [['Student ID', student.studentNo], ['Program', student.program.name], ['Department', student.program.department.name], ['Semester', student.semester], ['Enrolled on', formatDate(student.enrollmentDate)]]
    : teacher
      ? [['Employee ID', teacher.employeeNo], ['Designation', teacher.designation], ['Department', teacher.department.name], ['Qualification', teacher.qualification], ['Joined on', formatDate(teacher.joiningDate)]]
      : [['Role', 'Administrator'], ['Account created', formatDate(user.createdAt)]];
  return (
    <>
      <PageHeader title="My profile" description="Your details and sign-in settings." />
      <Card>
        <div className="flex items-center gap-4">
          <Avatar name={user.fullName} size="lg" />
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{user.fullName}</h2>
            <p className="text-ink-2 truncate">{sentence(user.role)} · {user.email}</p>
          </div>
        </div>
      </Card>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
        <Card title="Contact details" description="Your name and email are managed by the administration." action={<Button variant="secondary" small icon={Pencil} onClick={() => setForm('contact')}>Edit</Button>}>
          <Details items={[['Email', user.email], ['Phone', user.phone], ['Address', user.address]]} />
        </Card>
        <Card title="University record"><Details items={record} /></Card>
        <Card title="Password and sign-in" description={`Last signed in ${formatDateTime(user.lastLoginAt)}`} action={<Button variant="secondary" small icon={KeyRound} onClick={() => setForm('password')}>Change password</Button>}>
          <p className="text-ink-2">Changing your password signs you out on every other device.</p>
        </Card>
      </div>
      {form === 'contact' && (
        <FormModal
          title="Edit contact details" submitLabel="Save changes" initial={{ phone: asText(user.phone), address: asText(user.address) }} onClose={() => setForm(null)}
          fields={[{ name: 'phone', label: 'Phone', type: 'tel', maxLength: 20, autoComplete: 'tel' }, { name: 'address', label: 'Address', type: 'textarea', maxLength: 255 }]}
          onSubmit={async (v) => { setUser(await api.patch<Profile>('/auth/me', v)); feedback.success('Contact details saved'); }}
        />
      )}
      {form === 'password' && (
        <FormModal
          title="Change password" submitLabel="Change password" initial={{}} onClose={() => setForm(null)}
          fields={[
            { name: 'currentPassword', label: 'Current password', type: 'password', required: true, autoComplete: 'current-password' },
            { name: 'newPassword', label: 'New password', type: 'password', required: true, autoComplete: 'new-password', help: PASSWORD_RULE, validate: passwordProblem },
            { name: 'confirm', label: 'Repeat the new password', type: 'password', required: true, autoComplete: 'new-password', validate: (v, all) => (v === all.newPassword ? undefined : 'The passwords do not match') },
          ]}
          onSubmit={async ({ currentPassword, newPassword }) => { await api.post('/auth/change-password', { currentPassword, newPassword }); feedback.success('Password changed'); }}
        />
      )}
    </>
  );
}
