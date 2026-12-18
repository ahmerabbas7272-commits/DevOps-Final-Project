import { Download, Pencil, Send, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { assignmentFields, assignmentPayload, assignmentValues, FILE_HELP } from '../components/assignmentForm';
import { DataTable } from '../components/DataTable';
import { asText } from '../components/Field';
import { FormModal } from '../components/FormModal';
import { Badge, Button, Card, Details, EmptyState, ErrorState, PageHeader, PageSkeleton, Person } from '../components/ui';
import { useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { api, download } from '../services/api';
import type { AssignmentDetail, Submission } from '../types';
import { formatDateTime, plural } from '../utils/format';
import { SubmissionState } from './AssignmentsPage';

type Entry = NonNullable<AssignmentDetail['students']>[number];

export default function AssignmentPage() {
  const { id } = useParams();
  const isStudent = useUser().role === 'STUDENT';
  const feedback = useFeedback();
  const navigate = useNavigate();
  const { data: a, error, reload } = useApi<AssignmentDetail>(`/assignments/${id}`);
  const [form, setForm] = useState<'edit' | 'submit' | null>(null);
  const [marking, setMarking] = useState<Entry | null>(null);
  if (error && !a) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!a) return <PageSkeleton />;

  const own = a.submission;
  const closed = new Date(a.dueDate) < new Date();
  const canSubmit = isStudent && !own?.gradedAt && (!closed || a.allowLate);
  const submitted = a.students?.filter((s) => s.submission) ?? [];
  const getFile = (s: Submission) => download(`/assignments/submissions/${s.id}/file`, s.fileName ?? 'submission').catch(feedback.error);
  const remove = async () => {
    const done = await feedback.confirm({
      title: 'Delete assignment', message: <>Delete <strong>{a.title}</strong>? Assignments that students have submitted work for cannot be deleted.</>,
      confirmLabel: 'Delete assignment', danger: true, action: () => api.delete(`/assignments/${a.id}`), success: 'Assignment deleted',
    });
    if (done) navigate('/assignments');
  };

  return (
    <>
      <PageHeader
        back={{ to: '/assignments', label: 'Assignments' }} title={a.title} description={`${a.course.code} ${a.course.name}`}
        badge={isStudent ? <SubmissionState assignment={a} /> : <Badge tone={closed ? 'neutral' : 'good'}>{closed ? 'Closed' : 'Open'}</Badge>}
        actions={
          isStudent ? (
            canSubmit && <Button icon={Send} onClick={() => setForm('submit')}>{own ? 'Change submission' : 'Submit work'}</Button>
          ) : (
            <>
              <Button variant="secondary" icon={Trash2} onClick={remove}>Delete</Button>
              <Button icon={Pencil} onClick={() => setForm('edit')}>Edit</Button>
            </>
          )
        }
      />
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <Card title="Instructions">
          <p className="max-w-[70ch] leading-relaxed whitespace-pre-line">{a.description}</p>
          {a.hasAttachment && (
            <Button variant="secondary" icon={Download} className="mt-5 max-w-full" onClick={() => download(`/assignments/${a.id}/attachment`, a.attachmentName ?? 'attachment').catch(feedback.error)}>
              <span className="truncate">{a.attachmentName}</span>
            </Button>
          )}
        </Card>
        <Card title="Details">
          <Details items={[['Deadline', formatDateTime(a.dueDate)], ['Maximum marks', a.maxMarks], ['Late submissions', a.allowLate ? 'Accepted' : 'Not accepted'], ['Posted by', a.createdBy?.fullName]]} />
        </Card>
      </div>
      {isStudent && (
        <Card className="mt-5" title="Your submission">
          {own ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <p className="text-ink-2 mb-3 text-[13px]">Submitted {formatDateTime(own.submittedAt)}{own.isLate && ', after the deadline'}</p>
                {own.content && <p className="leading-relaxed whitespace-pre-line">{own.content}</p>}
                {own.hasFile && <Button variant="secondary" icon={Download} className="mt-4 max-w-full" onClick={() => getFile(own)}><span className="truncate">{own.fileName}</span></Button>}
              </div>
              <div className="bg-sunken rounded-xl p-4">
                {own.gradedAt ? (
                  <>
                    <p className="text-ink-2 text-[13px]">Marks</p>
                    <p className="text-2xl font-semibold">{own.marksObtained} <span className="text-ink-2 text-base font-normal">out of {a.maxMarks}</span></p>
                    <p className="text-ink-2 mt-4 text-[13px]">Feedback{own.gradedBy && ` from ${own.gradedBy.fullName}`}</p>
                    <p className="mt-0.5 leading-relaxed whitespace-pre-line">{own.feedback ?? 'No written feedback.'}</p>
                  </>
                ) : (
                  <p className="text-ink-2">Waiting for marks. You can change your submission until it is marked{!a.allowLate && ' or the deadline passes'}.</p>
                )}
              </div>
            </div>
          ) : (
            <EmptyState icon={Send} title="Nothing submitted yet" message={canSubmit ? (closed ? 'The deadline has passed, but late work is accepted.' : 'Write your answer or attach a file before the deadline.') : 'The deadline has passed and late work is not accepted.'} />
          )}
        </Card>
      )}
      {a.students && (
        <Card className="mt-5" flush title="Submissions" description={`${submitted.length} of ${plural(a.students.length, 'student')} submitted, ${submitted.filter((s) => s.submission?.gradedAt).length} marked`}>
          <DataTable
            bare label="Submissions" rows={a.students} rowKey={(s) => s.studentId} empty={<EmptyState icon={Users} title="Nobody is enrolled in this course" />}
            columns={[
              { header: 'Student', cell: (s) => <Person name={s.fullName} detail={s.studentNo} to={`/students/${s.studentId}`} /> },
              { header: 'Submitted', cell: ({ submission: s }) => s ? <span className="flex items-center gap-2 whitespace-nowrap">{formatDateTime(s.submittedAt)}{s.isLate && <Badge tone="warn">Late</Badge>}</span> : <span className="text-ink-2">Not submitted</span> },
              { header: 'File', cell: ({ submission: s }) => s?.hasFile ? <Button variant="ghost" small icon={Download} onClick={() => getFile(s)}>Download</Button> : <span className="text-ink-2">–</span> },
              { header: 'Marks', align: 'right', cell: ({ submission: s }) => <span className="whitespace-nowrap">{s?.marksObtained ?? '–'} / {a.maxMarks}</span> },
              { header: 'Actions', hideHeader: true, align: 'right', cell: (s) => s.submission && <Button variant={s.submission.gradedAt ? 'secondary' : 'primary'} small onClick={() => setMarking(s)}>{s.submission.gradedAt ? 'Review' : 'Mark'}</Button> },
            ]}
          />
        </Card>
      )}
      {form === 'edit' && (
        <FormModal
          title="Edit assignment" fields={assignmentFields([], a)} initial={assignmentValues(a)} submitLabel="Save changes" onClose={() => setForm(null)}
          onSubmit={async (v) => { await api.patch(`/assignments/${a.id}`, assignmentPayload(v)); feedback.success('Assignment saved'); reload(); }}
        />
      )}
      {form === 'submit' && (
        <FormModal
          title={own ? 'Change submission' : 'Submit work'} description={a.title} submitLabel="Submit" initial={{ content: asText(own?.content) }} onClose={() => setForm(null)}
          fields={[
            { name: 'content', label: 'Answer', type: 'textarea', maxLength: 20_000 },
            { name: 'file', label: own?.hasFile ? 'Replace file' : 'File', type: 'file', help: own?.fileName ? `Current file: ${own.fileName}` : FILE_HELP },
          ]}
          onSubmit={async ({ content, file }) => {
            const body = new FormData();
            body.append('content', String(content ?? ''));
            if (file instanceof File) body.append('file', file);
            await api.post(`/assignments/${a.id}/submission`, body);
            feedback.success('Work submitted');
            reload();
          }}
        />
      )}
      {marking?.submission && (
        <FormModal
          title={`Mark ${marking.fullName}`} description={a.title} submitLabel="Save marks" onClose={() => setMarking(null)}
          initial={{ marksObtained: asText(marking.submission.marksObtained), feedback: asText(marking.submission.feedback) }}
          fields={[
            { name: 'marksObtained', label: `Marks out of ${a.maxMarks}`, type: 'number', required: true, min: 0, max: a.maxMarks, step: 0.5 },
            { name: 'feedback', label: 'Feedback', type: 'textarea', maxLength: 5000 },
          ]}
          onSubmit={async (v) => {
            await api.put(`/assignments/submissions/${marking.submission!.id}/grade`, { marksObtained: Number(v.marksObtained), feedback: v.feedback });
            feedback.success(`Marks saved for ${marking.fullName}`);
            reload();
          }}
        >
          <div className="bg-sunken mb-5 max-h-52 overflow-y-auto rounded-xl p-4">
            <p className="text-ink-2 mb-1 text-[13px]">Submitted answer</p>
            <p className="leading-relaxed whitespace-pre-line">{marking.submission.content ?? 'No written answer.'}</p>
            {marking.submission.hasFile && <Button variant="secondary" small icon={Download} className="mt-3" onClick={() => getFile(marking.submission!)}>{marking.submission.fileName}</Button>}
          </div>
        </FormModal>
      )}
    </>
  );
}
