import { CalendarCheck } from 'lucide-react';
import type { Exam, TimetableSlot } from '../types';
import { clock, formatDateTime, sentence } from '../utils/format';
import { EmptyState } from './ui';

/** Today's classes, with the one in progress marked. */
export const TodayClasses = ({ classes, showTeacher }: { classes: TimetableSlot[]; showTeacher?: boolean }) => {
  const now = new Date().toTimeString().slice(0, 5);
  if (!classes.length) return <EmptyState icon={CalendarCheck} title="No classes today" message="Your full week is on the timetable page." />;
  return (
    <ul className="divide-line divide-y">
      {classes.map((c) => {
        const live = c.startTime <= now && now < c.endTime;
        return (
          <li key={c.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
            <div className="w-20 shrink-0 text-[13px] tabular-nums">
              <p className="font-medium">{clock(c.startTime)}</p>
              <p className="text-ink-2">{clock(c.endTime)}</p>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{c.course.name}</p>
              <p className="text-ink-2 truncate text-[13px]">
                {c.course.code} · {c.room}
                {showTeacher && ` · ${c.teacher.fullName}`}
              </p>
            </div>
            {live && <span className="bg-brand-600 rounded-md px-2 py-0.5 text-xs font-medium text-white">Now</span>}
          </li>
        );
      })}
    </ul>
  );
};

export const UpcomingExams = ({ exams }: { exams: Pick<Exam, 'id' | 'title' | 'type' | 'examDate' | 'room' | 'course'>[] }) =>
  exams.length ? (
    <ul className="divide-line divide-y">
      {exams.map((e) => (
        <li key={e.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
          <div className="min-w-0">
            <p className="truncate font-medium">{e.title}</p>
            <p className="text-ink-2 truncate text-[13px]">
              {e.course.code} {e.course.name}
            </p>
          </div>
          <div className="shrink-0 text-right text-[13px]">
            <p className="font-medium">{formatDateTime(e.examDate)}</p>
            <p className="text-ink-2">{e.room ? sentence(e.room) : 'Room to be announced'}</p>
          </div>
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-ink-2 py-8 text-center">No examinations are scheduled.</p>
  );
