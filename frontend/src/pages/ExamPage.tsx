import { CircleCheck, Pencil, Save, Send, Target, Trash2, TrendingUp, Undo2, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChartCard, ColumnChart } from '../components/charts';
import { examFields, examPayload, examValues } from '../components/examForm';
import { FormModal } from '../components/FormModal';
import { Badge, Button, Card, Details, EmptyState, ErrorState, PageHeader, PageSkeleton, Person, StatCard } from '../components/ui';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import type { ExamDetail } from '../types';
import { formatDateTime, plural, sentence } from '../utils/format';

/** Remounted whenever the saved marks change, so inputs always start from what is stored. */
const MarkSheet = ({ exam, onSaved }: { exam: ExamDetail; onSaved: () => void }) => {
  const feedback = useFeedback();
  const [marks, setMarks] = useState(() => Object.fromEntries(exam.sheet.map((s) => [s.studentId, { marks: s.marksObtained === null ? '' : String(s.marksObtained), remarks: s.remarks ?? '' }])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const locked = exam.isPublished || new Date(exam.examDate) > new Date();
  const set = (id: number, change: Partial<{ marks: string; remarks: string }>) => {
    setMarks((old) => ({ ...old, [id]: { ...old[id], ...change } }));
    setErrors(({ [`student-${id}`]: _cleared, ...rest }) => rest);
  };

  const save = async () => {
    const problems: Record<string, string> = {};
    for (const s of exam.sheet) {
      const value = marks[s.studentId].marks;
      if (value && !(Number(value) >= 0 && Number(value) <= exam.maxMarks)) problems[`student-${s.studentId}`] = `0 to ${exam.maxMarks}`;
    }
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setSaving(true);
    try {
      await api.put(`/exams/${exam.id}/results`, {
        results: exam.sheet.map((s) => ({ studentId: s.studentId, marksObtained: marks[s.studentId].marks === '' ? null : Number(marks[s.studentId].marks), remarks: marks[s.studentId].remarks })),
      });
      feedback.success('Marks saved');
      onSaved();
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields);
      feedback.error(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      flush title="Marks"
      description={exam.isPublished ? 'Published results are locked. Withdraw them to make changes.' : locked ? 'Marks can be entered after the examination takes place.' : 'Leave a mark empty if the student did not sit the examination.'}
      action={!locked && <Button icon={Save} onClick={save} loading={saving}>Save marks</Button>}
    >
      {!exam.sheet.length ? <EmptyState icon={Users} title="Nobody is enrolled in this course" /> : (
        <div className="relative overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-line text-ink-2 border-b text-[13px]">
                {['Student', `Marks out of ${exam.maxMarks}`, 'Percentage', 'Grade', 'Remarks'].map((h) => <th key={h} scope="col" className="px-5 py-3 font-medium whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {exam.sheet.map((s) => {
                const problem = errors[`student-${s.studentId}`];
                return (
                  <tr key={s.studentId} className="border-line border-b last:border-0">
                    <td className="px-5 py-2.5"><Person name={s.fullName} detail={s.studentNo} /></td>
                    <td className="px-5 py-2.5">
                      <input type="number" min={0} max={exam.maxMarks} step={0.5} disabled={locked} value={marks[s.studentId].marks} onChange={(e) => set(s.studentId, { marks: e.target.value })} aria-label={`Marks for ${s.fullName}`} aria-invalid={problem ? true : undefined} className="field w-24 tabular-nums" />
                      {problem && <p className="text-bad mt-1 text-[13px]">{problem}</p>}
                    </td>
                    <td className="px-5 py-2.5 tabular-nums">{s.percentage === null ? '–' : `${s.percentage}%`}</td>
                    <td className="px-5 py-2.5">{s.grade ? <Badge tone={s.passed ? 'good' : 'bad'}>{s.grade}</Badge> : <span className="text-ink-2">–</span>}</td>
                    <td className="px-5 py-2.5"><input type="text" maxLength={255} disabled={locked} value={marks[s.studentId].remarks} onChange={(e) => set(s.studentId, { remarks: e.target.value })} aria-label={`Remarks for ${s.fullName}`} className="field min-w-44" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};

export default function ExamPage() {
  const { id } = useParams();
  const feedback = useFeedback();
  const navigate = useNavigate();
  const { data: exam, error, reload } = useApi<ExamDetail>(`/exams/${id}`);
  const [editing, setEditing] = useState(false);
  if (error && !exam) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!exam) return <PageSkeleton />;
  const { stats } = exam;
  const missing = stats.students - stats.marked;

  const togglePublished = async () => {
    const publish = !exam.isPublished;
    const done = await feedback.confirm({
      title: publish ? 'Publish results' : 'Withdraw results',
      message: publish ? <>Students will see their marks and be notified.{missing > 0 && <> <strong>{plural(missing, 'student')}</strong> {missing === 1 ? 'has' : 'have'} no marks yet.</>}</> : <>Students will no longer see these marks until you publish them again.</>,
      confirmLabel: publish ? 'Publish results' : 'Withdraw results', danger: !publish,
      action: () => api.post(`/exams/${exam.id}/${publish ? 'publish' : 'withdraw'}`), success: publish ? 'Results published' : 'Results withdrawn',
    });
    if (done) reload();
  };
  const remove = async () => {
    const done = await feedback.confirm({
      title: 'Delete examination', message: <>Delete <strong>{exam.title}</strong>? Examinations with marks cannot be deleted.</>,
      confirmLabel: 'Delete examination', danger: true, action: () => api.delete(`/exams/${exam.id}`), success: 'Examination deleted',
    });
    if (done) navigate('/exams');
  };

  return (
    <>
      <PageHeader
        back={{ to: '/exams', label: 'Examinations' }} title={exam.title} description={`${exam.course.code} ${exam.course.name}`}
        badge={exam.isPublished ? <Badge tone="good">Published</Badge> : <Badge tone="warn">Not published</Badge>}
        actions={
          <>
            <Button variant="secondary" icon={Trash2} onClick={remove}>Delete</Button>
            <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>Edit</Button>
            {exam.isPublished ? <Button variant="secondary" icon={Undo2} onClick={togglePublished}>Withdraw results</Button> : <Button icon={Send} onClick={togglePublished} disabled={!stats.marked}>Publish results</Button>}
          </>
        }
      />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Marked" value={`${stats.marked} of ${stats.students}`} detail={missing ? `${missing} without marks` : 'Every student marked'} icon={Users} />
        <StatCard label="Average" value={stats.average === null ? '–' : `${stats.average}%`} detail="Across marked students" icon={Target} />
        <StatCard label="Highest" value={stats.highest === null ? '–' : `${stats.highest}%`} detail={stats.lowest === null ? 'No marks yet' : `Lowest ${stats.lowest}%`} icon={TrendingUp} />
        <StatCard label="Pass rate" value={stats.passRate === null ? '–' : `${stats.passRate}%`} detail="50% is the pass mark" icon={CircleCheck} />
      </div>
      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Card title="Details"><Details items={[['Type', sentence(exam.type)], ['Date and time', formatDateTime(exam.examDate)], ['Duration', `${exam.durationMinutes} minutes`], ['Room', exam.room], ['Maximum marks', exam.maxMarks], ['Published', exam.publishedAt ? formatDateTime(exam.publishedAt) : 'Not yet']]} /></Card>
        <ChartCard title="Grades" description="Students at each grade" empty="Enter marks to see how grades are spread." table={{ headers: ['Grade', 'Students'], rows: stats.marked ? stats.grades.map((g) => [g.grade, g.count]) : [] }}>
          <ColumnChart data={stats.grades} x="grade" y="count" />
        </ChartCard>
      </div>
      <MarkSheet key={JSON.stringify([exam.maxMarks, exam.sheet.map((s) => [s.studentId, s.marksObtained, s.remarks])])} exam={exam} onSaved={reload} />
      {editing && (
        <FormModal
          title="Edit examination" fields={examFields([], true)} initial={examValues(exam)} submitLabel="Save changes" onClose={() => setEditing(false)}
          onSubmit={async (v) => { await api.patch(`/exams/${exam.id}`, examPayload(v)); feedback.success('Examination saved'); reload(); }}
        />
      )}
    </>
  );
}
