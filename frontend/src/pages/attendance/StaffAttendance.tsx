import { PageHeader, Tabs } from '../../components/ui';
import { useUser } from '../../contexts/AuthContext';
import { useListParams } from '../../hooks/useListParams';
import { useLookups } from '../../hooks/useLookups';
import { AttendanceHistory } from './AttendanceHistory';
import { AttendanceOverview } from './AttendanceOverview';
import { MarkSheet } from './MarkSheet';

type View = 'mark' | 'history' | 'overview';

export default function StaffAttendance() {
  const isAdmin = useUser().role === 'ADMIN';
  const lookups = useLookups();
  const list = useListParams(['view', 'courseId', 'date', 'departmentId', 'from', 'to'] as const);
  const view = (list.filters.view || (isAdmin ? 'overview' : 'mark')) as View;
  const tabs: { id: View; label: string }[] = [{ id: 'mark', label: 'Mark attendance' }, { id: 'history', label: 'History' }, { id: 'overview', label: 'Overview' }];
  const props = { list, lookups, isAdmin };
  return (
    <>
      <PageHeader title="Attendance" description={isAdmin ? 'Attendance across every course and department.' : 'Mark your classes and review past attendance.'} />
      <Tabs<View> label="Attendance views" value={view} onChange={(v) => list.set('view', v)} tabs={isAdmin ? [...tabs].reverse() : tabs} />
      {view === 'mark' && <MarkSheet {...props} />}
      {view === 'history' && <AttendanceHistory {...props} />}
      {view === 'overview' && <AttendanceOverview {...props} />}
    </>
  );
}

export interface AttendanceViewProps {
  list: ReturnType<typeof useListParams<'view' | 'courseId' | 'date' | 'departmentId' | 'from' | 'to'>>;
  lookups: ReturnType<typeof useLookups>;
  isAdmin: boolean;
}
