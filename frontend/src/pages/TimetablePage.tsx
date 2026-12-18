import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { FieldDef, FormValues } from '../components/Field';
import { FormModal } from '../components/FormModal';
import { Button, Card, EmptyState, ErrorState, FilterBar, FilterSelect, PageHeader, PageSkeleton } from '../components/ui';
import { useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { semesterOptions, useLookups } from '../hooks/useLookups';
import { api } from '../services/api';
import type { TimetableSlot } from '../types';
import { clock, cx, DAYS, sentence } from '../utils/format';

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const HOUR_HEIGHT = 68;
// A colour per department, always the same one, with the code printed on every class.
const TINTS = ['border-l-[#00897b] bg-[#e5f4f2]', 'border-l-[#f47230] bg-[#fdeee6]', 'border-l-[#257de0] bg-[#e7f1fc]', 'border-l-[#f2a600] bg-[#fdf4df]', 'border-l-[#6a4ce2] bg-[#eeebfc]'];

type Placed = TimetableSlot & { lane: number; lanes: number };

/** Puts classes that overlap side by side: each gets a lane within its overlapping group. */
const arrange = (slots: TimetableSlot[]): Placed[] => {
  const placed: Placed[] = [];
  let group: Placed[] = [];
  let groupEnd = '';
  const close = () => {
    const lanes = Math.max(0, ...group.map((s) => s.lane)) + 1;
    for (const s of group) s.lanes = lanes;
    placed.push(...group);
    group = [];
  };
  for (const slot of [...slots].sort((a, b) => a.startTime.localeCompare(b.startTime))) {
    if (group.length && slot.startTime >= groupEnd) close();
    let lane = 0;
    while (group.some((s) => s.lane === lane && s.endTime > slot.startTime)) lane++;
    group.push({ ...slot, lane, lanes: 1 });
    groupEnd = group.reduce((end, s) => (s.endTime > end ? s.endTime : end), '');
  }
  close();
  return placed;
};

export default function TimetablePage() {
  const { role } = useUser();
  const isAdmin = role === 'ADMIN';
  const feedback = useFeedback();
  const lookups = useLookups();
  const list = useListParams(['departmentId', 'semester', 'teacherId'] as const);
  const { data, error, reload } = useApi<TimetableSlot[]>('/timetable', isAdmin ? list.filters : undefined);
  const [editing, setEditing] = useState<TimetableSlot | 'new' | null>(null);

  if (error && !data) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!data) return <PageSkeleton />;

  const days = DAYS.filter((d) => d !== 'SATURDAY' || data.some((s) => s.dayOfWeek === d));
  const firstHour = Math.min(9, ...data.map((s) => Math.floor(minutes(s.startTime) / 60)));
  const lastHour = Math.max(16, ...data.map((s) => Math.ceil(minutes(s.endTime) / 60)));
  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i);
  const departments = [...new Set(data.map((s) => s.course.department.id))].sort((a, b) => a - b);
  const tint = (s: TimetableSlot) => TINTS[departments.indexOf(s.course.department.id) % TINTS.length];
  const weekday = DAYS[new Date().getDay() - 1];

  const remove = async (s: TimetableSlot) => {
    const done = await feedback.confirm({
      title: 'Remove class', message: <>Remove {s.course.code} on {sentence(s.dayOfWeek)} at {clock(s.startTime)} from the timetable?</>,
      confirmLabel: 'Remove class', danger: true, action: () => api.delete(`/timetable/${s.id}`), success: 'Class removed',
    });
    if (done) { setEditing(null); reload(); }
  };

  const fields = (values: FormValues): FieldDef[] => {
    const course = lookups.courses.find((c) => String(c.id) === values.courseId);
    const teachers = lookups.teachers.filter((t) => course?.teachers.some((a) => a.teacherId === t.id));
    return [
      { name: 'courseId', label: 'Course', type: 'select', required: true, options: lookups.courseOptions, onPick: () => ({ teacherId: '' }) },
      {
        name: 'teacherId', label: 'Teacher', type: 'select', required: true, half: true, disabled: !course, options: teachers.map((t) => ({ value: t.id, label: t.fullName })),
        placeholder: course ? 'Choose…' : 'Choose a course first', help: course && !teachers.length ? 'Assign a teacher on the course page first.' : undefined,
      },
      { name: 'room', label: 'Room', required: true, half: true, maxLength: 30, placeholder: 'R-201' },
      { name: 'dayOfWeek', label: 'Day', type: 'select', required: true, options: DAYS.map((d) => ({ value: d, label: sentence(d) })) },
      { name: 'startTime', label: 'Starts', type: 'time', required: true, half: true },
      { name: 'endTime', label: 'Ends', type: 'time', required: true, half: true, validate: (v, all) => (String(v) > String(all.startTime) ? undefined : 'The end must be after the start') },
    ];
  };

  const block = (s: TimetableSlot) => (
    <>
      <span className="block truncate font-semibold">{s.course.code}</span>
      <span className="block truncate">{s.course.name}</span>
      <span className="text-ink-2 block truncate">{s.room}{role !== 'TEACHER' && ` · ${s.teacher.fullName}`}</span>
    </>
  );

  return (
    <>
      <PageHeader
        title="Timetable"
        description={isAdmin ? 'Every weekly class. Rooms, teachers and class groups cannot be double-booked. Select a class to change it.' : 'Your classes for the week.'}
        actions={isAdmin && <Button icon={Plus} onClick={() => setEditing('new')} disabled={lookups.loading}>Add class</Button>}
      />
      {isAdmin && (
        <FilterBar onClear={list.active ? list.clear : undefined}>
          <FilterSelect label="Department" all="All departments" options={lookups.departmentOptions} value={list.filters.departmentId} onChange={(v) => list.set('departmentId', v)} />
          <FilterSelect label="Semester" all="All semesters" options={semesterOptions()} value={list.filters.semester} onChange={(v) => list.set('semester', v)} />
          <FilterSelect label="Teacher" all="All teachers" options={lookups.teacherOptions} value={list.filters.teacherId} onChange={(v) => list.set('teacherId', v)} />
        </FilterBar>
      )}
      {!data.length ? (
        <Card><EmptyState icon={CalendarDays} title="No classes to show" message={isAdmin ? 'Add a class, or clear the filters.' : 'Your classes appear here once they are scheduled.'} /></Card>
      ) : (
        <>
          {/* Week grid on wide screens */}
          <div className="border-line bg-surface hidden rounded-xl border shadow-(--shadow-card) lg:block">
            <div className="border-line grid border-b" style={{ gridTemplateColumns: `4.5rem repeat(${days.length}, minmax(0, 1fr))` }}>
              <span />
              {days.map((d) => (
                <p key={d} className={cx('border-line border-l px-3 py-3 font-medium', d === weekday && 'text-brand-700 bg-brand-50')}>
                  {sentence(d)}{d === weekday && <span className="sr-only"> (today)</span>}
                </p>
              ))}
            </div>
            <div className="grid" style={{ gridTemplateColumns: `4.5rem repeat(${days.length}, minmax(0, 1fr))`, height: (lastHour - firstHour) * HOUR_HEIGHT + 24 }}>
              <div className="relative">
                {hours.map((h) => (
                  <span key={h} className="text-ink-2 absolute right-3 text-xs tabular-nums" style={{ top: (h - firstHour) * HOUR_HEIGHT + 4 }}>
                    {clock(`${h}:00`).replace(':00', '')}
                  </span>
                ))}
              </div>
              {days.map((d) => (
                <div key={d} className={cx('border-line relative border-l', d === weekday && 'bg-brand-50/40')}>
                  {hours.map((h) => <div key={h} className="border-line/70 absolute inset-x-0 border-t" style={{ top: (h - firstHour) * HOUR_HEIGHT + 12 }} />)}
                  {arrange(data.filter((s) => s.dayOfWeek === d)).map((s) => {
                    const style = {
                      top: ((minutes(s.startTime) - firstHour * 60) / 60) * HOUR_HEIGHT + 13,
                      height: ((minutes(s.endTime) - minutes(s.startTime)) / 60) * HOUR_HEIGHT - 2,
                      left: `calc(${(s.lane / s.lanes) * 100}% + 4px)`,
                      width: `calc(${100 / s.lanes}% - 8px)`,
                    };
                    const look = cx('absolute overflow-hidden rounded-md border-l-4 px-2.5 py-1.5 text-left text-xs leading-snug', tint(s));
                    const title = `${s.course.code}, ${clock(s.startTime)} to ${clock(s.endTime)}`;
                    return isAdmin ? (
                      <button key={s.id} type="button" title={title} onClick={() => setEditing(s)} style={style} className={cx(look, 'transition hover:brightness-95')}>
                        {block(s)}
                      </button>
                    ) : (
                      <div key={s.id} title={title} style={style} className={look}>{block(s)}</div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          {/* Day by day on small screens */}
          <div className="space-y-5 lg:hidden">
            {days.filter((d) => data.some((s) => s.dayOfWeek === d)).map((d) => (
              <Card key={d} title={sentence(d)}>
                <ul className="space-y-2">
                  {data.filter((s) => s.dayOfWeek === d).map((s) => (
                    <li key={s.id} className={cx('flex items-center gap-4 rounded-lg border-l-4 px-3 py-2.5', tint(s))}>
                      <div className="w-19 shrink-0 text-[13px] tabular-nums"><p className="font-medium">{clock(s.startTime)}</p><p className="text-ink-2">{clock(s.endTime)}</p></div>
                      <div className="min-w-0 flex-1 text-[13px]">{block(s)}</div>
                      {isAdmin && <Button variant="ghost" small onClick={() => setEditing(s)}>Edit</Button>}
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </>
      )}
      {editing && (
        <FormModal
          title={editing === 'new' ? 'Add class' : 'Change class'} fields={fields} submitLabel={editing === 'new' ? 'Add class' : 'Save changes'} onClose={() => setEditing(null)}
          initial={editing === 'new' ? {} : { courseId: String(editing.courseId), teacherId: String(editing.teacherId), room: editing.room, dayOfWeek: editing.dayOfWeek, startTime: editing.startTime, endTime: editing.endTime }}
          onSubmit={async (values) => {
            if (editing === 'new') await api.post('/timetable', values);
            else await api.put(`/timetable/${editing.id}`, values);
            feedback.success('Timetable saved');
            reload();
          }}
        >
          {editing !== 'new' && <Button variant="secondary" small icon={Trash2} className="mb-5" onClick={() => remove(editing)}>Remove this class</Button>}
        </FormModal>
      )}
    </>
  );
}
