import { NotebookPen } from 'lucide-react';
import type { ExamResult, ResultSummary } from '../types';
import { formatDateTime, sentence } from '../utils/format';
import { DataTable, type Column } from './DataTable';
import { Badge, EmptyState } from './ui';

const Grade = ({ grade, passed }: { grade: string; passed: boolean }) => <Badge tone={passed ? 'good' : 'bad'}>{grade}</Badge>;

const examColumns: Column<ExamResult>[] = [
  { header: 'Examination', cell: (r) => <><p className="font-medium">{r.title}</p><p className="text-ink-2 text-[13px]">{sentence(r.type)}</p></> },
  { header: 'Course', cell: (r) => <><p>{r.course.code}</p><p className="text-ink-2 text-[13px]">{r.course.name}</p></> },
  { header: 'Date', cell: (r) => <span className="whitespace-nowrap">{formatDateTime(r.examDate)}</span> },
  { header: 'Marks', align: 'right', cell: (r) => <span className="whitespace-nowrap">{r.marksObtained} / {r.maxMarks}</span> },
  { header: 'Percentage', align: 'right', cell: (r) => `${r.percentage}%` },
  { header: 'Grade', cell: (r) => <Grade {...r} /> },
  { header: 'Remarks', cell: (r) => <span className="text-ink-2">{r.remarks ?? '–'}</span> },
];
const courseColumns: Column<ResultSummary['courses'][number]>[] = [
  { header: 'Course', cell: (c) => <><p className="font-medium">{c.code}</p><p className="text-ink-2 text-[13px]">{c.name}</p></> },
  { header: 'Credit hours', align: 'right', cell: (c) => c.creditHours },
  { header: 'Marks', align: 'right', cell: (c) => <span className="whitespace-nowrap">{c.obtained} / {c.maximum}</span> },
  { header: 'Percentage', align: 'right', cell: (c) => `${c.percentage}%` },
  { header: 'Grade', cell: (c) => <Grade {...c} /> },
  { header: 'Grade points', align: 'right', cell: (c) => c.points.toFixed(1) },
];
const empty = <EmptyState icon={NotebookPen} title="No published results" message="Results appear here after they are published." />;

export const ExamResultsTable = ({ results, bare }: { results: ExamResult[] | undefined; bare?: boolean }) => (
  <DataTable label="Examination results" bare={bare} columns={examColumns} rows={results} rowKey={(r) => r.id} empty={empty} />
);
export const CourseResultsTable = ({ courses, bare }: { courses: ResultSummary['courses'] | undefined; bare?: boolean }) => (
  <DataTable label="Course grades" bare={bare} columns={courseColumns} rows={courses} rowKey={(c) => c.courseId} empty={empty} />
);
