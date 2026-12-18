import { lazy, Suspense } from 'react';
import { PageSkeleton } from '../components/ui';
import { useUser } from '../contexts/AuthContext';

const AdminFees = lazy(() => import('./fees/AdminFees'));
const StudentFees = lazy(() => import('./fees/StudentFees'));

export default function FeesPage() {
  const { role } = useUser();
  return <Suspense fallback={<PageSkeleton />}>{role === 'ADMIN' ? <AdminFees /> : <StudentFees />}</Suspense>;
}
