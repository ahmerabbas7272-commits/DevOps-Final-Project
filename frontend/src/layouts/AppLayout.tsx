import { Bell, ChevronDown, LogOut, Menu, UserRound, X } from 'lucide-react';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { NotificationItem } from '../components/NotificationItem';
import { Avatar, PageSkeleton } from '../components/ui';
import { useAuth, useUser } from '../contexts/AuthContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { useApi } from '../hooks/useApi';
import { api } from '../services/api';
import type { Notification } from '../types';
import { cx, sentence } from '../utils/format';
import { NAVIGATION } from './navigation';

/** Pages fire this after changing read state, so the bell updates straight away. */
export const NOTIFICATIONS_CHANGED = 'susms:notifications-changed';

const Sidebar = ({ onNavigate }: { onNavigate?: () => void }) => {
  const user = useUser();
  return (
    <div className="bg-brand-950 flex h-full flex-col text-white">
      <Link to="/" onClick={onNavigate} className="flex items-center gap-3 px-5 pt-5 pb-4">
        <Logo />
        <span>
          <span className="block text-[17px] leading-tight font-semibold tracking-tight">SUSMS</span>
          <span className="block text-xs text-white/65">Smart University</span>
        </span>
      </Link>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-6">
        {NAVIGATION[user.role].map((group, i) => (
          <div key={group.title ?? i} className="mt-4 first:mt-1">
            {group.title && <p className="px-3 pb-1.5 text-xs font-medium text-white/55">{group.title}</p>}
            <ul className="space-y-0.5">
              {group.items.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cx(
                        'flex min-h-10 items-center gap-3 rounded-lg px-3 font-medium transition-colors',
                        isActive ? 'bg-white/14 text-white' : 'text-white/75 hover:bg-white/7 hover:text-white',
                      )
                    }
                  >
                    <Icon className="size-[18px]" aria-hidden />
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
};

/** Closes a menu on an outside click, Escape, or a page change. */
const useDismiss = (open: boolean, close: () => void) => {
  const ref = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    latest.current();
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && latest.current();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && latest.current();
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return ref;
};

const PANEL = 'animate-rise border-line bg-surface absolute right-0 z-30 mt-2 rounded-xl border shadow-(--shadow-pop)';

const NotificationBell = () => {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const count = useApi<{ unread: number }>('/notifications/unread-count');
  const latest = useApi<Notification[]>(open ? '/notifications' : null, { pageSize: 5 });
  const feedback = useFeedback();
  const { reload } = count;

  useEffect(() => {
    const timer = setInterval(reload, 60_000);
    window.addEventListener(NOTIFICATIONS_CHANGED, reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener(NOTIFICATIONS_CHANGED, reload);
    };
  }, [reload]);

  const unread = count.data?.unread ?? 0;
  const readAll = async () => {
    try {
      await api.post('/notifications/read-all');
      reload();
      latest.reload();
    } catch (error) {
      feedback.error(error);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        className="text-ink-2 hover:bg-sunken hover:text-ink relative flex size-10 items-center justify-center rounded-lg"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span className="bg-bad absolute top-1 right-1 min-w-4.5 rounded-full px-1 text-center text-[11px] leading-4.5 font-semibold text-white" aria-hidden>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className={cx(PANEL, '-right-12 w-[min(24rem,calc(100vw-2rem))] sm:right-0')}>
          <div className="border-line flex items-center justify-between border-b px-4 py-3">
            <p className="font-semibold">Notifications</p>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="text-brand-700 text-[13px] font-medium hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {latest.error && <p className="text-bad p-4">{latest.error}</p>}
            {latest.loading && <p className="text-ink-2 p-4">Loading…</p>}
            {latest.data?.length === 0 && <p className="text-ink-2 p-6 text-center">You have no notifications.</p>}
            {latest.data?.map((n) => (
              <NotificationItem key={n.id} notification={n} compact onOpened={() => { setOpen(false); reload(); }} />
            ))}
          </div>
          <Link to="/notifications" className="border-line text-brand-700 hover:bg-canvas block rounded-b-xl border-t px-4 py-3 text-center font-medium">
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
};

const UserMenu = () => {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  const user = useUser();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const feedback = useFeedback();
  const signOut = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      feedback.error(error);
    }
  };
  const row = 'hover:bg-sunken flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left font-medium';
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Account menu" className="hover:bg-sunken flex items-center gap-3 rounded-lg py-1 pr-2 pl-1">
        <Avatar name={user.fullName} />
        <span className="hidden max-w-44 text-left sm:block">
          <span className="block truncate leading-tight font-medium">{user.fullName}</span>
          <span className="text-ink-2 block text-[13px]">{sentence(user.role)}</span>
        </span>
        <ChevronDown className="text-ink-2 hidden size-4 sm:block" aria-hidden />
      </button>
      {open && (
        <div className={cx(PANEL, 'w-60 p-1.5')}>
          <p className="text-ink-2 truncate px-3 py-2 text-[13px]">{user.email}</p>
          <Link to="/profile" className={row}>
            <UserRound className="text-ink-2 size-4" aria-hidden /> Your profile
          </Link>
          <button type="button" onClick={signOut} className={row}>
            <LogOut className="text-ink-2 size-4" aria-hidden /> Sign out
          </button>
        </div>
      )}
    </div>
  );
};

const MobileNav = ({ onClose }: { onClose: () => void }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label="Menu"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-0 h-dvh max-h-none w-72 max-w-[85vw] p-0"
    >
      <Sidebar onNavigate={onClose} />
      <button type="button" onClick={onClose} aria-label="Close menu" className="absolute top-5 right-3 flex size-10 items-center justify-center rounded-lg text-white/80 hover:bg-white/10">
        <X className="size-5" aria-hidden />
      </button>
    </dialog>
  );
};

export const AppLayout = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    // Braces matter: scrollTo returns a promise in current browsers, and React would call it as a cleanup.
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-dvh lg:pl-64">
      <a href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }} className="bg-surface sr-only z-50 rounded-lg px-4 py-2 font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 lg:block">
        <Sidebar />
      </aside>
      {menuOpen && <MobileNav onClose={() => setMenuOpen(false)} />}
      <header className="border-line bg-surface sticky top-0 z-10 flex h-16 items-center gap-2 border-b px-4 sm:px-6">
        <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" className="text-ink-2 hover:bg-sunken -ml-2 flex size-10 items-center justify-center rounded-lg lg:hidden">
          <Menu className="size-5" aria-hidden />
        </button>
        <p className="text-ink-2 hidden md:block">
          {new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}
        </p>
        <div className="ml-auto flex items-center gap-2">
          <NotificationBell />
          <UserMenu />
        </div>
      </header>
      <main id="main" ref={main} tabIndex={-1} className="mx-auto max-w-7xl px-4 py-6 outline-none sm:px-6 lg:py-8">
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
};
