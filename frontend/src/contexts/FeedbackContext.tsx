import { CircleCheck, CircleX, X } from 'lucide-react';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '../components/ui';
import { Modal } from '../components/Modal';
import { errorMessage } from '../services/api';

interface ToastItem {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** The work to do. The dialog stays open, showing progress, until it finishes. */
  action: () => Promise<unknown>;
  /** Shown as a toast once the work is done. */
  success?: string;
}

interface Feedback {
  success: (text: string) => void;
  error: (error: unknown) => void;
  /** Resolves to true if the person confirmed and the action succeeded. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<Feedback | null>(null);
let nextId = 1;

export const FeedbackProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const region = useRef<HTMLDivElement>(null);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (kind: ToastItem['kind'], text: string) => {
      const id = nextId++;
      setToasts((all) => [...all.slice(-2), { id, kind, text }]);
      setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 4000);
    },
    [dismiss],
  );

  // Re-entering the top layer puts toasts above any dialog that is open.
  useEffect(() => {
    const el = region.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);

  const close = (ok: boolean) => {
    dialog?.resolve(ok);
    setDialog(null);
    setFailure(undefined);
  };
  const run = async () => {
    if (!dialog) return;
    setBusy(true);
    setFailure(undefined);
    try {
      await dialog.action();
      if (dialog.success) push('success', dialog.success);
      close(true);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const value = useMemo<Feedback>(
    () => ({
      success: (text) => push('success', text),
      error: (error) => push('error', typeof error === 'string' ? error : errorMessage(error)),
      confirm: (options) => new Promise((resolve) => setDialog({ ...options, resolve })),
    }),
    [push],
  );

  return (
    <FeedbackContext value={value}>
      {children}
      {dialog && (
        <Modal
          title={dialog.title}
          size="sm"
          onClose={() => !busy && close(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => close(false)} disabled={busy}>
                Cancel
              </Button>
              <Button variant={dialog.danger ? 'danger' : 'primary'} onClick={run} loading={busy}>
                {dialog.confirmLabel}
              </Button>
            </>
          }
        >
          <div className="text-ink-2 leading-relaxed">{dialog.message}</div>
          {failure && (
            <p role="alert" className="bg-bad-bg text-bad mt-4 rounded-lg px-3 py-2">
              {failure}
            </p>
          )}
        </Modal>
      )}
      <div
        ref={region}
        popover="manual"
        role="status"
        aria-live="polite"
        className="inset-auto right-4 bottom-4 m-0 w-[min(22rem,calc(100vw-2rem))] space-y-2 overflow-visible bg-transparent p-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="animate-rise bg-ink flex items-start gap-3 rounded-xl px-4 py-3 text-white shadow-(--shadow-pop)"
          >
            {t.kind === 'success' ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden />
            ) : (
              <CircleX className="mt-0.5 size-4 shrink-0 text-red-300" aria-hidden />
            )}
            <p className="flex-1 leading-snug">{t.text}</p>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="-m-1 rounded p-1 text-white/70 hover:text-white">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </FeedbackContext>
  );
};

export const useFeedback = () => {
  const feedback = use(FeedbackContext);
  if (!feedback) throw new Error('useFeedback must be used inside FeedbackProvider');
  return feedback;
};
