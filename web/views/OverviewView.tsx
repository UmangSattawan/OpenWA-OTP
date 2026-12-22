import { motion } from 'motion/react';
import { ArrowRight, CheckCircle2, RefreshCw, Smartphone } from 'lucide-react';
import { ActivityList } from '../components/ActivityList';
import { cn } from '../lib/utils';
import type { ActivityLog, SummaryStats, ViewId, WhatsAppStatus } from '../types';

interface OverviewViewProps {
  whatsapp: WhatsAppStatus;
  stats: SummaryStats;
  logs: ActivityLog[];
  loading: boolean;
  onNavigate: (view: ViewId) => void;
  onCreateApp: () => void;
  onRefreshLogs: () => void;
}

export function OverviewView({
  whatsapp,
  stats,
  logs,
  loading,
  onNavigate,
  onCreateApp,
  onRefreshLogs,
}: OverviewViewProps) {
  const ready = whatsapp.ready && whatsapp.status === 'connected';
  const awaiting = whatsapp.status === 'awaiting_code' && Boolean(whatsapp.pairingCode);
  const phoneLabel = whatsapp.user?.phone || 'Connected';

  const metrics = [
    { label: 'Custom Apps', value: stats.appsCount },
    { label: 'OTPs Sent', value: stats.sent },
    { label: 'Verified', value: stats.verified },
    { label: 'Blocked Keys', value: stats.authDenied },
  ];

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {/* Sender Status Card */}
      <div
        className={cn(
          'flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5',
          ready
            ? 'border-emerald-200 bg-emerald-50/70'
            : 'border-amber-200 bg-amber-50/70'
        )}
      >
        <div className="flex items-start gap-3 sm:items-center">
          <div
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-xl border bg-white',
              ready
                ? 'border-emerald-200 text-emerald-600'
                : 'border-amber-200 text-amber-600'
            )}
          >
            {ready ? (
              <CheckCircle2 className="size-5" aria-hidden="true" />
            ) : (
              <Smartphone className="size-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p className="m-0 text-[14px] font-semibold text-zinc-900">
              {ready
                ? `WhatsApp sender ready · ${phoneLabel}`
                : awaiting
                  ? `Enter pairing code ${whatsapp.pairingCode}`
                  : whatsapp.status === 'connecting'
                    ? 'Connecting to WhatsApp sender…'
                    : 'Link your WhatsApp sender number'}
            </p>
            <p className="mt-0.5 text-[13px] text-zinc-600 text-pretty">
              {ready
                ? 'All custom app endpoints are live and secured with SHA-256 API keys.'
                : awaiting
                  ? `Confirm the code on ${whatsapp.pairingPhone || 'your phone'} under Linked Devices.`
                  : 'Generate an 8-digit pairing code in Sender Auth to start delivering OTPs.'}
            </p>
          </div>
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => onNavigate('auth')}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-zinc-800 shadow-xs transition-colors hover:bg-zinc-50"
        >
          <span>{ready ? 'Manage Sender' : awaiting ? 'View Code' : 'Link Sender'}</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </motion.button>
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="rounded-2xl border border-zinc-200/80 bg-white px-4 py-4 shadow-xs"
          >
            <span className="text-[12px] font-medium text-zinc-500">{m.label}</span>
            <p className="mt-1.5 text-[28px] font-bold leading-none text-zinc-900 tabular-nums">
              {m.value}
            </p>
          </div>
        ))}
      </div>

      {/* Quick Actions on mobile */}
      <div className="grid grid-cols-2 gap-2.5 sm:hidden">
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={onCreateApp}
          className="rounded-xl bg-emerald-600 px-3.5 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          + Create App
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => onNavigate('test')}
          className="rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-[13.5px] font-semibold text-zinc-800 transition-colors hover:bg-zinc-50"
        >
          Test OTP
        </motion.button>
      </div>

      {/* Recent Activity Card (ZERO horizontal scrollbar) */}
      <section className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-xs">
        <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3.5 md:px-5 md:py-4">
          <div className="min-w-0">
            <h2 className="m-0 text-[15px] font-semibold text-zinc-900">Recent Activity</h2>
            <p className="mt-0.5 truncate text-[12.5px] text-zinc-500">
              Masked recipients only — OTP codes are never logged.
            </p>
          </div>
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={onRefreshLogs}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-[12.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-100"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </motion.button>
        </div>
        <ActivityList logs={logs} loading={loading} />
      </section>
    </div>
  );
}
