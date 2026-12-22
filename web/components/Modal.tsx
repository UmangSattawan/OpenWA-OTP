import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '../lib/utils';

interface ModalProps {
  open: boolean;
  onClose?: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  dismissable?: boolean;
  children: ReactNode;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'md:max-w-sm',
  md: 'md:max-w-xl',
  lg: 'md:max-w-4xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  dismissable = true,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open || !dismissable || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, dismissable, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-zinc-950/45"
            onClick={dismissable ? onClose : undefined}
            aria-hidden="true"
          />

          {/* Dialog / Mobile Bottom Sheet */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={cn(
              'relative z-10 flex w-full flex-col bg-white border border-zinc-200 shadow-xl',
              'rounded-t-2xl border-b-0 max-h-[92dvh] md:rounded-2xl md:border-b md:max-h-[calc(100dvh-2rem)]',
              SIZE_CLASSES[size]
            )}
          >
            {/* Mobile Sheet Handle */}
            <div className="flex justify-center pt-2.5 pb-1 md:hidden" aria-hidden="true">
              <div className="h-1 w-9 rounded-full bg-zinc-300" />
            </div>

            {/* Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-zinc-100 px-5 py-3.5 md:px-6 md:py-4">
              <div className="min-w-0">
                <h2 className="m-0 text-[16px] font-semibold text-zinc-900 text-balance">{title}</h2>
                {description && (
                  <p className="mt-0.5 text-[13px] text-zinc-500 text-pretty">{description}</p>
                )}
              </div>
              {dismissable && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="grid size-8 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 active:scale-95"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:px-6 md:py-5 md:pb-5">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
