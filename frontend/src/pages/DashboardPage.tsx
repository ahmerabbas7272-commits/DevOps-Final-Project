import { PageSkeleton } from '../components/ui';
import { lazy, Suspense } from 'react';
import { useUser } from '../contexts/AuthContext';

const DASHBOARDS = {
  ADMIN: lazy(() => import('./dashboards/AdminDashboard')),
  TEACHER: lazy(() => import('./dashboards/TeacherDashboard')),
  STUDENT: lazy(() => import('./dashboards/StudentDashboard')),
};

export default function DashboardPage() {
  const Dashboard = DASHBOARDS[useUser().role];
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}
