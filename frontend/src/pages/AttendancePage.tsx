import { PageSkeleton } from '../components/ui';
import { lazy, Suspense } from 'react';
import { useUser } from '../contexts/AuthContext';

const StaffAttendance = lazy(() => import('./attendance/StaffAttendance'));
const StudentAttendance = lazy(() => import('./attendance/StudentAttendance'));

export default function AttendancePage() {
  const { role } = useUser();
  return <Suspense fallback={<PageSkeleton />}>{role === 'STUDENT' ? <StudentAttendance /> : <StaffAttendance />}</Suspense>;
}
