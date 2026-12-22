import { motion } from 'motion/react';
import { Modal } from './Modal';
import { cn } from '../lib/utils';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'danger' | 'warn';
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'danger',
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm" dismissable={!busy}>
      <p className="text-[13.5px] leading-relaxed text-zinc-600 text-pretty">{description}</p>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <motion.button
          whileTap={{ scale: 0.98 }}
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="inline-flex items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-[13.5px] font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 disabled:opacity-50"
        >
          Cancel
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.98 }}
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={cn(
            'inline-flex items-center justify-center rounded-lg px-4 py-2 text-[13.5px] font-semibold text-white transition-colors disabled:opacity-50',
            tone === 'danger' ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'
          )}
        >
          {busy ? 'Working…' : confirmLabel}
        </motion.button>
      </div>
    </Modal>
  );
}
