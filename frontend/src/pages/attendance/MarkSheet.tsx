import { CheckCheck, ClipboardCheck, Save } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, EmptyState, ErrorState, FilterSelect, Person, Skeleton } from '../../components/ui';
import { useFeedback } from '../../contexts/FeedbackContext';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import type { AttendanceStatus } from '../../types';
import { cx, formatDate, plural, sentence, todayIso } from '../../utils/format';
import type { AttendanceViewProps } from './StaffAttendance';

interface Sheet {
  course: { id: number; code: string; name: string };
  date: string;
  saved: boolean;
  students: { studentId: number; studentNo: string; fullName: string; status: AttendanceStatus | null; remarks: string | null }[];
}

const CHOICES: [AttendanceStatus, string][] = [
  ['PRESENT', 'peer-checked:bg-good peer-checked:border-good'],
  ['LATE', 'peer-checked:bg-warn peer-checked:border-warn'],
  ['ABSENT', 'peer-checked:bg-bad peer-checked:border-bad'],
];

/** Holds the marks for one loaded sheet. It is remounted for every course and date. */
const SheetForm = ({ sheet, onSaved }: { sheet: Sheet; onSaved: () => void }) => {
  const feedback = useFeedback();
  const [marks, setMarks] = useState<Record<number, AttendanceStatus | null>>(() => Object.fromEntries(sheet.students.map((s) => [s.studentId, s.status])));
  const [saving, setSaving] = useState(false);
  const values = sheet.students.map((s) => marks[s.studentId]);
  const left = values.filter((v) => !v).length;
  const count = (status: AttendanceStatus) => values.filter((v) => v === status).length;

  const save = async () => {
    setSaving(true);
    try {
      await api.put('/attendance/sheet', {
        courseId: sheet.course.id,
        date: sheet.date.slice(0, 10),
        entries: sheet.students.map((s) => ({ studentId: s.studentId, status: marks[s.studentId], remarks: s.remarks })),
      });
      feedback.success(`Attendance saved for ${sheet.course.code}`);
      onSaved();
    } catch (error) {
      feedback.error(error);
    } finally {
      setSaving(false);
    }
  };

  if (!sheet.students.length) return <Card><EmptyState icon={ClipboardCheck} title="Nobody is enrolled in this course" message="The administration enrols students from the course page." /></Card>;
  return (
    <Card
      flush
      title={`${sheet.course.code} ${sheet.course.name}`}
      description={`${formatDate(sheet.date)} · ${sheet.saved ? 'Saved earlier. Changes update the existing record.' : 'Not marked yet'}`}
      action={<Button variant="secondary" small icon={CheckCheck} onClick={() => setMarks(Object.fromEntries(sheet.students.map((s) => [s.studentId, 'PRESENT'])))}>Mark all present</Button>}
    >
      <ul className="border-line border-t">
        {sheet.students.map((s) => (
          <li key={s.studentId} className="border-line flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b px-5 py-3">
            <Person name={s.fullName} detail={s.studentNo} />
            <fieldset className="flex gap-1.5">
              <legend className="sr-only">Attendance for {s.fullName}</legend>
              {CHOICES.map(([status, colour]) => (
                <label key={status} className="cursor-pointer">
                  <input type="radio" name={`student-${s.studentId}`} value={status} checked={marks[s.studentId] === status} onChange={() => setMarks((old) => ({ ...old, [s.studentId]: status }))} className="peer sr-only" />
                  <span className={cx('border-line-strong hover:bg-sunken peer-focus-visible:outline-brand-500 inline-flex min-h-9 items-center rounded-lg border px-3.5 font-medium transition-colors peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2', colour)}>
                    {sentence(status)}
                  </span>
                </label>
              ))}
            </fieldset>
          </li>
        ))}
      </ul>
      <div className="bg-surface sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-b-xl px-5 py-4">
        <p className="text-ink-2" aria-live="polite">
          {count('PRESENT')} present, {count('LATE')} late, {count('ABSENT')} absent{left > 0 && `, ${left} not marked`}
        </p>
        <Button icon={Save} onClick={save} loading={saving} disabled={left > 0}>{left > 0 ? `Mark ${plural(left, 'more student')}` : 'Save attendance'}</Button>
      </div>
    </Card>
  );
};

export const MarkSheet = ({ list, lookups }: AttendanceViewProps) => {
  const { courseId } = list.filters;
  const date = list.filters.date || todayIso();
  const sheet = useApi<Sheet>(courseId ? '/attendance/sheet' : null, { courseId, date });
  const current = sheet.data && String(sheet.data.course.id) === courseId && sheet.data.date.slice(0, 10) === date ? sheet.data : undefined;
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-3">
        <FilterSelect label="Course" all="Choose a course" options={lookups.courseOptions} value={courseId} onChange={(v) => list.set('courseId', v)} />
        <input type="date" aria-label="Class date" value={date} max={todayIso()} onChange={(e) => list.set('date', e.target.value)} className="field w-full sm:w-44" />
      </div>
      {!courseId ? (
        <Card><EmptyState icon={ClipboardCheck} title="Choose a course" message="Pick a course and date to open the class list." /></Card>
      ) : sheet.error ? (
        <Card><ErrorState message={sheet.error} onRetry={sheet.reload} /></Card>
      ) : !current ? (
        <Skeleton className="h-80 rounded-xl" />
      ) : (
        <SheetForm key={`${courseId}-${date}`} sheet={current} onSaved={sheet.reload} />
      )}
    </>
  );
};
