import { BookOpen, GraduationCap, NotebookPen } from 'lucide-react';
import { CourseResultsTable, ExamResultsTable } from '../components/ResultsTables';
import { Card, ErrorState, PageHeader, PageSkeleton, StatCard } from '../components/ui';
import { useApi } from '../hooks/useApi';
import type { ResultSummary } from '../types';

export default function ResultsPage() {
  const { data, error, reload } = useApi<ResultSummary>('/exams/my-results');
  if (error && !data) return <Card><ErrorState message={error} onRetry={reload} /></Card>;
  if (!data) return <PageSkeleton />;
  const credits = data.courses.reduce((sum, c) => sum + c.creditHours, 0);
  return (
    <>
      <PageHeader title="My results" description="Published results only. Course grades combine every published examination in the course." />
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="GPA" value={data.gpa?.toFixed(2) ?? '–'} detail={data.gpa === null ? 'No published results yet' : `Out of 4.00, across ${credits} credit hours`} icon={GraduationCap} />
        <StatCard label="Courses graded" value={data.courses.length} detail={`${data.courses.filter((c) => c.passed).length} passing`} icon={BookOpen} />
        <StatCard label="Examinations" value={data.exams.length} detail="With published marks" icon={NotebookPen} />
      </div>
      <div className="space-y-5">
        <Card title="Course grades" flush><CourseResultsTable bare courses={data.courses} /></Card>
        <Card title="Examinations" flush><ExamResultsTable bare results={data.exams} /></Card>
      </div>
    </>
  );
}
