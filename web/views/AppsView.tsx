import { motion } from 'motion/react';
import { Code2, KeyRound, Pencil, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { copyToClipboard } from '../lib/utils';
import type { OtpApp } from '../types';

interface AppsViewProps {
  apps: OtpApp[];
  baseUrl: string;
  loading: boolean;
  onCreate: () => void;
  onEdit: (app: OtpApp) => void;
  onTest: (app: OtpApp) => void;
  onShowCurl: (app: OtpApp) => void;
  onRotateKey: (app: OtpApp) => void;
  onDelete: (app: OtpApp) => void;
  onCopied: (msg: string) => void;
}

export function AppsView({
  apps,
  baseUrl,
  loading,
  onCreate,
  onEdit,
  onTest,
  onShowCurl,
  onRotateKey,
  onDelete,
  onCopied,
}: AppsViewProps) {
  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-52 rounded-2xl border border-zinc-200 bg-zinc-100" />
        <div className="h-52 rounded-2xl border border-zinc-200 bg-zinc-100" />
      </div>
    );
  }

  if (!apps.length) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
        <div className="grid size-12 place-items-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-600">
          <KeyRound className="size-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-[17px] font-semibold text-zinc-900">No custom apps yet</h2>
        <p className="mt-1.5 max-w-sm text-[13.5px] text-zinc-500 text-pretty">
          Create your first app to get a dedicated endpoint path, a unique secret API key, and a
          custom WhatsApp OTP template.
        </p>
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={onCreate}
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          <Plus className="size-4" aria-hidden="true" />
          Create First App
        </motion.button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 w-full min-w-0">
      {apps.map((app) => {
        const endpoint = `/api/v1/apps/${app.slug}/send-otp`;
        const mins = Math.max(1, Math.round((app.otpTtlSeconds || 300) / 60));

        return (
          <article
            key={app.id}
            className="flex w-full min-w-0 flex-col gap-4 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-xs sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="m-0 truncate text-[16px] font-semibold text-zinc-900">{app.name}</h3>
                <p className="mt-0.5 truncate font-mono text-[12px] text-zinc-500">
                  /api/v1/apps/{app.slug}
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11.5px] font-medium text-zinc-700 tabular-nums">
                {app.otpLength}-digit · {mins}m{app.boldOtp ? ' · Bold' : ''}
              </span>
            </div>

            <div className="flex flex-col gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50 px-3.5 py-3">
              <div className="flex items-center justify-between gap-3 text-[12px]">
                <span className="shrink-0 text-zinc-500">Endpoint</span>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyToClipboard(`${baseUrl}${endpoint}`);
                    if (ok) onCopied('Endpoint URL copied');
                  }}
                  title="Click to copy full endpoint URL"
                  className="truncate font-mono font-medium text-zinc-800 transition-colors hover:text-emerald-700"
                >
                  {endpoint}
                </button>
              </div>
              <div className="flex items-center justify-between gap-3 text-[12px]">
                <span className="shrink-0 text-zinc-500">API Key</span>
                <span className="truncate font-mono font-medium text-zinc-700">
                  {app.apiKeyPrefix}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-5 text-[12.5px] text-zinc-500 tabular-nums">
              <span>
                Sent <strong className="font-semibold text-zinc-900">{app.stats?.sent || 0}</strong>
              </span>
              <span>
                Verified{' '}
                <strong className="font-semibold text-zinc-900">{app.stats?.verified || 0}</strong>
              </span>
              <span>
                Failed{' '}
                <strong className="font-semibold text-zinc-900">{app.stats?.failed || 0}</strong>
              </span>
            </div>

            <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3.5">
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => onTest(app)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <Send className="size-3.5" aria-hidden="true" />
                Test
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => onShowCurl(app)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-[12.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50"
              >
                <Code2 className="size-3.5" aria-hidden="true" />
                cURL
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => onEdit(app)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-[12.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50"
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                Edit
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => onRotateKey(app)}
                aria-label={`Rotate API key for ${app.name}`}
                title="Rotate API key"
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => onDelete(app)}
                aria-label={`Delete ${app.name}`}
                title="Delete app"
                className="ml-auto inline-flex items-center rounded-lg border border-red-200 bg-white p-1.5 text-red-600 transition-colors hover:bg-red-50"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </motion.button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
