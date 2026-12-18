import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx } from '../utils/format';

const WIDTH = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl' };

/** Built on the native dialog element, which handles focus, Escape and the page behind it. */
export const Modal = ({
  title,
  description,
  size = 'md',
  onClose,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  size?: keyof typeof WIDTH;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog?.close();
      if (!document.querySelector('dialog[open]')) document.body.style.overflow = '';
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={cx(
        'animate-rise bg-surface max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] rounded-2xl p-0 shadow-(--shadow-pop)',
        WIDTH[size],
      )}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <header className="border-line flex items-start gap-4 border-b px-6 py-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            {description && <p className="text-ink-2 mt-0.5">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-ink-2 hover:bg-sunken -mr-2 rounded-lg p-2">
            <X className="size-5" aria-hidden />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="border-line flex flex-wrap justify-end gap-3 border-t px-6 py-4">{footer}</footer>}
      </div>
    </dialog>
  );
};
