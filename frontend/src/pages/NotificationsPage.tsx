import { Bell, CheckCheck, Megaphone, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Pagination } from '../components/DataTable';
import { FormModal } from '../components/FormModal';
import { NotificationItem } from '../components/NotificationItem';
import { Badge, Button, Card, EmptyState, ErrorState, FilterBar, FilterSelect, IconButton, PageHeader, SearchInput, Skeleton, Tabs } from '../components/ui';
import { useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { useListParams } from '../hooks/useListParams';
import { useLookups } from '../hooks/useLookups';
import { NOTIFICATIONS_CHANGED } from '../layouts/AppLayout';
import { api } from '../services/api';
import type { Notification, Role } from '../types';
import { formatDateTime, plural, sentence } from '../utils/format';

interface Announcement {
  id: number;
  title: string;
  message: string;
  audience: 'ALL' | 'STUDENTS' | 'TEACHERS' | 'DEPARTMENT' | 'COURSE';
  createdAt: string;
  createdBy: { fullName: string; role: Role } | null;
  department: { name: string } | null;
  course: { code: string; name: string } | null;
  _count: { notifications: number };
}

const audienceName = (a: Announcement) =>
  a.audience === 'DEPARTMENT' ? (a.department?.name ?? 'Department') : a.audience === 'COURSE' ? (a.course ? `${a.course.code} students` : 'Course') : a.audience === 'ALL' ? 'Everyone' : sentence(a.audience);

type List = ReturnType<typeof useListParams<'view' | 'search' | 'unread'>>;

const Inbox = ({ list, version }: { list: List; version: number }) => {
  const { search, unread } = list.filters;
  const inbox = useApi<Notification[]>('/notifications', { search, unread, page: list.page, pageSize: 10, version });
  const changed = () => { inbox.reload(); window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED)); };
  return (
    <>
      <FilterBar>
        <SearchInput value={search} onChange={(v) => list.set('search', v)} placeholder="Search notifications" />
        <FilterSelect label="Show" all="Read and unread" options={[{ value: 'true', label: 'Unread only' }]} value={unread} onChange={(v) => list.set('unread', v)} />
      </FilterBar>
      {inbox.error ? <Card><ErrorState message={inbox.error} onRetry={inbox.reload} /></Card> : !inbox.data ? <Skeleton className="h-80 rounded-xl" /> : (
        <Card flush className="overflow-hidden">
          {!inbox.data.length && <EmptyState icon={Bell} title={search || unread ? 'Nothing matches' : 'No notifications'} message={search || unread ? 'Try a different search, or show read notifications too.' : 'Announcements and updates appear here.'} />}
          {inbox.data.map((n) => <NotificationItem key={n.id} notification={n} onChanged={changed} />)}
          {inbox.meta && inbox.meta.total > 0 && <Pagination meta={inbox.meta} onPage={list.setPage} />}
        </Card>
      )}
    </>
  );
};

const Announcements = ({ list, version, isAdmin }: { list: List; version: number; isAdmin: boolean }) => {
  const feedback = useFeedback();
  const sent = useApi<Announcement[]>('/announcements', { page: list.page, pageSize: 10, version });
  const withdraw = async (a: Announcement) => {
    const done = await feedback.confirm({
      title: 'Withdraw announcement', message: <>Withdraw <strong>{a.title}</strong>? It disappears from the notifications of everyone who received it.</>,
      confirmLabel: 'Withdraw', danger: true, action: () => api.delete(`/announcements/${a.id}`), success: 'Announcement withdrawn',
    });
    if (done) sent.reload();
  };
  if (sent.error) return <Card><ErrorState message={sent.error} onRetry={sent.reload} /></Card>;
  if (!sent.data) return <Skeleton className="h-80 rounded-xl" />;
  return (
    <Card flush>
      {!sent.data.length && <EmptyState icon={Megaphone} title="No announcements yet" message={isAdmin ? 'Send one to everyone, a department or a course.' : 'Send one to the students in your courses.'} />}
      <ul>
        {sent.data.map((a) => (
          <li key={a.id} className="border-line flex items-start gap-4 border-b px-5 py-4 last:border-0">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-medium">{a.title} <Badge>{audienceName(a)}</Badge></p>
              <p className="mt-1 max-w-[75ch] leading-relaxed whitespace-pre-line">{a.message}</p>
              <p className="text-ink-2 mt-1.5 text-[13px]">{a.createdBy?.fullName ?? 'Unknown'} · {formatDateTime(a.createdAt)} · in {plural(a._count.notifications, 'inbox', 'inboxes')}</p>
            </div>
            <IconButton label={`Withdraw ${a.title}`} icon={Trash2} danger onClick={() => withdraw(a)} />
          </li>
        ))}
      </ul>
      {sent.meta && sent.meta.total > 0 && <Pagination meta={sent.meta} onPage={list.setPage} />}
    </Card>
  );
};

export default function NotificationsPage() {
  const { role } = useUser();
  const isAdmin = role === 'ADMIN';
  const feedback = useFeedback();
  const lookups = useLookups();
  const list = useListParams(['view', 'search', 'unread'] as const);
  const [version, setVersion] = useState(0);
  const [writing, setWriting] = useState(false);
  const view = role !== 'STUDENT' && list.filters.view === 'sent' ? 'sent' : 'inbox';
  const readAll = async () => {
    try {
      await api.post('/notifications/read-all');
      setVersion((v) => v + 1);
      window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    } catch (error) {
      feedback.error(error);
    }
  };
  return (
    <>
      <PageHeader
        title="Notifications" description={role === 'STUDENT' ? 'Announcements, deadlines, results and fee updates.' : 'Your updates, and announcements you can send.'}
        actions={
          <>
            {view === 'inbox' && <Button variant="secondary" icon={CheckCheck} onClick={readAll}>Mark all read</Button>}
            {role !== 'STUDENT' && <Button icon={Megaphone} onClick={() => setWriting(true)}>New announcement</Button>}
          </>
        }
      />
      {role !== 'STUDENT' && <Tabs<'inbox' | 'sent'> label="Notification views" value={view} onChange={(v) => list.set('view', v === 'inbox' ? '' : v)} tabs={[{ id: 'inbox', label: 'Inbox' }, { id: 'sent', label: 'Announcements' }]} />}
      {view === 'inbox' ? <Inbox list={list} version={version} /> : <Announcements list={list} version={version} isAdmin={isAdmin} />}
      {writing && (
        <FormModal
          title="New announcement" description="It is sent to everyone in the audience straight away." submitLabel="Send announcement"
          initial={{ audience: isAdmin ? 'ALL' : 'COURSE' }} onClose={() => setWriting(false)}
          fields={(v) => [
            ...(isAdmin ? [{ name: 'audience', label: 'Audience', type: 'select' as const, required: true, options: [{ value: 'ALL', label: 'Everyone' }, { value: 'STUDENTS', label: 'All students' }, { value: 'TEACHERS', label: 'All teachers' }, { value: 'DEPARTMENT', label: 'A department' }, { value: 'COURSE', label: 'Students in a course' }] }] : []),
            ...(v.audience === 'DEPARTMENT' ? [{ name: 'departmentId', label: 'Department', type: 'select' as const, required: true, options: lookups.departmentOptions }] : []),
            ...(v.audience === 'COURSE' ? [{ name: 'courseId', label: 'Course', type: 'select' as const, required: true, options: lookups.courseOptions }] : []),
            { name: 'title', label: 'Title', required: true, maxLength: 150 },
            { name: 'message', label: 'Message', type: 'textarea', required: true, maxLength: 5000 },
          ]}
          onSubmit={async ({ departmentId, courseId, ...v }) => {
            const { recipients } = await api.post<{ recipients: number }>('/announcements', { ...v, ...(v.audience === 'DEPARTMENT' && { departmentId }), ...(v.audience === 'COURSE' && { courseId }) });
            feedback.success(`Announcement sent to ${plural(recipients, 'person', 'people')}`);
            setVersion((n) => n + 1);
          }}
        />
      )}
    </>
  );
}
