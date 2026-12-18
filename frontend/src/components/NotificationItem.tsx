import { Bell, FileText, Megaphone, NotebookPen, Trash2, Wallet, type LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useFeedback } from '../contexts/FeedbackContext';
import { api } from '../services/api';
import type { Notification } from '../types';
import { cx, timeAgo } from '../utils/format';
import { Button, IconButton } from './ui';

const ICONS: Record<Notification['type'], LucideIcon> = {
  ANNOUNCEMENT: Megaphone,
  ASSIGNMENT: FileText,
  EXAMINATION: NotebookPen,
  FEE: Wallet,
  SYSTEM: Bell,
};

export const NotificationItem = ({ notification: n, compact, onOpened, onChanged }: { notification: Notification; compact?: boolean; onOpened?: () => void; onChanged?: () => void }) => {
  const navigate = useNavigate();
  const feedback = useFeedback();
  const Icon = ICONS[n.type];
  const unread = !n.readAt;

  const open = async () => {
    try {
      if (unread) await api.post(`/notifications/${n.id}/read`);
      onOpened?.();
      onChanged?.();
      if (n.link) navigate(n.link);
    } catch (error) {
      feedback.error(error);
    }
  };
  const act = (work: () => Promise<unknown>) => async () => {
    try {
      await work();
      onChanged?.();
    } catch (error) {
      feedback.error(error);
    }
  };

  return (
    <div className={cx('border-line flex items-start gap-3 border-b last:border-0', compact ? 'px-4 py-3' : 'px-5 py-4', unread && 'bg-brand-50/60')}>
      <span className="bg-brand-100 text-brand-700 mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg">
        <Icon className="size-4" aria-hidden />
      </span>
      <button type="button" onClick={open} className="min-w-0 flex-1 text-left">
        <span className="flex items-baseline justify-between gap-3">
          <span className={cx('min-w-0 truncate', unread ? 'font-semibold' : 'font-medium')}>
            {unread && <span className="sr-only">Unread: </span>}
            {n.title}
          </span>
          <span className="text-ink-2 shrink-0 text-xs">{timeAgo(n.createdAt)}</span>
        </span>
        <span className={cx('text-ink-2 mt-0.5 block leading-relaxed', compact ? 'line-clamp-2 text-[13px]' : 'whitespace-pre-line')}>{n.message}</span>
        {!compact && n.announcement?.createdBy && <span className="text-ink-2 mt-1 block text-[13px]">From {n.announcement.createdBy.fullName}</span>}
      </button>
      {!compact && (
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" small onClick={act(() => api.post(`/notifications/${n.id}/${unread ? 'read' : 'unread'}`))}>
            {unread ? 'Mark read' : 'Mark unread'}
          </Button>
          <IconButton label="Delete notification" icon={Trash2} danger onClick={act(() => api.delete(`/notifications/${n.id}`))} />
        </div>
      )}
    </div>
  );
};
