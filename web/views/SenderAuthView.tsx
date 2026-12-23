import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  Copy,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { cn, copyToClipboard, formatRelativeTime } from '../lib/utils';
import type { GatewaySettings, SenderInfo, SenderPoolSnapshot } from '../types';

interface SenderAuthViewProps {
  pool: SenderPoolSnapshot;
  settings: GatewaySettings;
  onAddSender: (label: string, phone: string) => Promise<void>;
  onRepairSender: (senderId: string, phone: string) => Promise<void>;
  onTogglePause: (sender: SenderInfo) => Promise<void>;
  onRequestDeleteSender: (sender: SenderInfo) => void;
  onSaveSettings: (patch: Partial<GatewaySettings>) => Promise<void>;
  onCopied: (msg: string) => void;
}

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  cooldown: { label: 'Cooldown', cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  paused: { label: 'Paused', cls: 'border-zinc-200 bg-zinc-100 text-zinc-600' },
  awaiting_code: { label: 'Awaiting code', cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  connecting: { label: 'Connecting', cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  disconnected: { label: 'Disconnected', cls: 'border-zinc-200 bg-zinc-50 text-zinc-600' },
  banned: { label: 'Banned', cls: 'border-red-200 bg-red-50 text-red-700' },
};

export function SenderAuthView({
  pool,
  settings,
  onAddSender,
  onRepairSender,
  onTogglePause,
  onRequestDeleteSender,
  onSaveSettings,
  onCopied,
}: SenderAuthViewProps) {
  const [label, setLabel] = useState('');
  const [phone, setPhone] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState('');

  const [repairingId, setRepairingId] = useState<string | null>(null);
  const [repairPhone, setRepairPhone] = useState('');
  const [repairBusy, setRepairBusy] = useState(false);

  // Settings form state
  const [spintaxEnabled, setSpintaxEnabled] = useState(settings.spintaxEnabled);
  const [minDelayMs, setMinDelayMs] = useState(String(settings.minDelayMs));
  const [maxDelayMs, setMaxDelayMs] = useState(String(settings.maxDelayMs));
  const [maxPerHour, setMaxPerHour] = useState(String(settings.maxPerHour));
  const [dailyCap, setDailyCap] = useState(String(settings.dailyCap));
  const [recipientCooldownSeconds, setRecipientCooldownSeconds] = useState(
    String(settings.recipientCooldownSeconds)
  );
  const [ipAllowlistEnabled, setIpAllowlistEnabled] = useState(settings.ipAllowlistEnabled);
  const [ipAllowlistText, setIpAllowlistText] = useState(settings.ipAllowlist.join('\n'));
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setSpintaxEnabled(settings.spintaxEnabled);
    setMinDelayMs(String(settings.minDelayMs));
    setMaxDelayMs(String(settings.maxDelayMs));
    setMaxPerHour(String(settings.maxPerHour));
    setDailyCap(String(settings.dailyCap));
    setRecipientCooldownSeconds(String(settings.recipientCooldownSeconds));
    setIpAllowlistEnabled(settings.ipAllowlistEnabled);
    setIpAllowlistText(settings.ipAllowlist.join('\n'));
  }, [settings]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setAddError('');
    setAdding(true);
    try {
      await onAddSender(label.trim(), phone.trim());
      setLabel('');
      setPhone('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to generate pairing code.');
    } finally {
      setAdding(false);
    }
  };

  const handleRepairSubmit = async (e: FormEvent, senderId: string) => {
    e.preventDefault();
    setRepairBusy(true);
    try {
      await onRepairSender(senderId, repairPhone.trim());
      setRepairingId(null);
      setRepairPhone('');
    } finally {
      setRepairBusy(false);
    }
  };

  const handleSettingsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onSaveSettings({
        spintaxEnabled,
        minDelayMs: Number(minDelayMs),
        maxDelayMs: Number(maxDelayMs),
        maxPerHour: Number(maxPerHour),
        dailyCap: Number(dailyCap),
        recipientCooldownSeconds: Number(recipientCooldownSeconds),
        ipAllowlistEnabled,
        ipAllowlist: ipAllowlistText
          .split(/[\n,]/)
          .map((x) => x.trim())
          .filter(Boolean),
      });
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {/* Pool Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200/80 bg-white px-4 py-3.5 shadow-xs">
          <span className="text-[11.5px] font-medium text-zinc-500">Active</span>
          <p className="mt-1 text-[22px] font-bold leading-none text-emerald-700 tabular-nums">
            {pool.activeCount}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white px-4 py-3.5 shadow-xs">
          <span className="text-[11.5px] font-medium text-zinc-500">Cooldown</span>
          <p className="mt-1 text-[22px] font-bold leading-none text-amber-700 tabular-nums">
            {pool.cooldownCount}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white px-4 py-3.5 shadow-xs">
          <span className="text-[11.5px] font-medium text-zinc-500">Banned</span>
          <p className="mt-1 text-[22px] font-bold leading-none text-red-600 tabular-nums">
            {pool.bannedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-zinc-200/80 bg-white px-4 py-3.5 shadow-xs">
          <span className="text-[11.5px] font-medium text-zinc-500">Rotation</span>
          <p className="mt-1 text-[13px] font-semibold leading-tight text-zinc-900">
            {pool.provider === 'meta' ? 'Meta Direct' : 'LRU Round-Robin'}
          </p>
        </div>
      </div>

      {/* Add New Sender Form */}
      {pool.provider === 'baileys' && (
        <section className="w-full min-w-0 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="m-0 text-[15px] font-semibold text-zinc-900">
                Add WhatsApp Sender
              </h2>
              <p className="mt-0.5 text-[13px] text-zinc-500">
                Link multiple numbers with 8-digit pairing codes. Traffic rotates automatically.
              </p>
            </div>
          </div>

          <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <input
              type="text"
              maxLength={40}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Label (e.g. Sender 2)"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-[14px] text-zinc-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
            />
            <input
              type="tel"
              inputMode="numeric"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone with code (919876543210)"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-[14px] text-zinc-900 tabular-nums focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
            />
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="submit"
              disabled={adding}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-55"
            >
              <Plus className="size-4" aria-hidden="true" />
              {adding ? 'Generating…' : 'Add & Pair'}
            </motion.button>
          </form>

          {addError && (
            <p
              role="alert"
              className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700"
            >
              {addError}
            </p>
          )}
        </section>
      )}

      {/* Sender Cards */}
      <section className="flex w-full min-w-0 flex-col gap-3">
        {pool.senders.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center">
            <div className="grid size-11 place-items-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-500">
              <Smartphone className="size-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-[15px] font-semibold text-zinc-900">No senders linked yet</h3>
            <p className="mt-1 max-w-sm text-[13px] text-zinc-500">
              Add your first WhatsApp number above to generate an 8-digit pairing code.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 w-full min-w-0">
            {pool.senders.map((sender) => {
              const st = STATUS_STYLE[sender.status] || STATUS_STYLE.disconnected;
              const dayPct = Math.min(100, Math.round((sender.dayCount / Math.max(1, sender.dailyCap)) * 100));
              const hourPct = Math.min(100, Math.round((sender.hourCount / Math.max(1, sender.maxPerHour)) * 100));

              return (
                <article
                  key={sender.id}
                  className="flex w-full min-w-0 flex-col gap-3 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <h3 className="m-0 truncate text-[15px] font-semibold text-zinc-900">
                        {sender.label}
                      </h3>
                      <p className="mt-0.5 truncate font-mono text-[12px] text-zinc-500 tabular-nums">
                        {sender.phone || 'Not linked'} · Last used: {formatRelativeTime(sender.lastUsedAt)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                        st.cls
                      )}
                    >
                      {st.label}
                    </span>
                  </div>

                  {/* Active Pairing Code Box */}
                  {sender.pairingCode && sender.status === 'awaiting_code' && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-amber-900">
                          Enter code in WhatsApp Linked Devices
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyToClipboard(sender.pairingCode || '');
                            if (ok) onCopied('Pairing code copied');
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                        >
                          <Copy className="size-3" />
                          Copy
                        </button>
                      </div>
                      <div className="mt-2 rounded-lg border border-amber-200 bg-white py-2 text-center font-mono text-[22px] font-bold text-zinc-900 tabular-nums">
                        {sender.pairingCode}
                      </div>
                    </div>
                  )}

                  {sender.lastError && (
                    <p className="m-0 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[12px] text-zinc-600">
                      {sender.lastError}
                    </p>
                  )}

                  {/* Warm-up Usage Meters */}
                  <div className="grid grid-cols-2 gap-3 text-[11.5px] text-zinc-500">
                    <div>
                      <div className="flex justify-between tabular-nums">
                        <span>Today</span>
                        <span className="font-semibold text-zinc-800">
                          {sender.dayCount}/{sender.dailyCap}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-100">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            dayPct >= 90 ? 'bg-amber-500' : 'bg-emerald-500'
                          )}
                          style={{ width: `${dayPct}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between tabular-nums">
                        <span>This hour</span>
                        <span className="font-semibold text-zinc-800">
                          {sender.hourCount}/{sender.maxPerHour}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-100">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            hourPct >= 90 ? 'bg-amber-500' : 'bg-emerald-500'
                          )}
                          style={{ width: `${hourPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Inline Re-pair Form */}
                  {repairingId === sender.id && (
                    <form
                      onSubmit={(e) => handleRepairSubmit(e, sender.id)}
                      className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 sm:flex-row"
                    >
                      <input
                        type="tel"
                        inputMode="numeric"
                        required
                        value={repairPhone}
                        onChange={(e) => setRepairPhone(e.target.value)}
                        placeholder="919876543210"
                        className="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-[13px] tabular-nums"
                      />
                      <button
                        type="submit"
                        disabled={repairBusy}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {repairBusy ? 'Pairing…' : 'Get Code'}
                      </button>
                    </form>
                  )}

                  {/* Actions */}
                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3">
                    {sender.status !== 'banned' && (
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        onClick={() => onTogglePause(sender)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-[12.5px] font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        {sender.paused ? (
                          <>
                            <Play className="size-3.5 text-emerald-600" />
                            Resume
                          </>
                        ) : (
                          <>
                            <Pause className="size-3.5" />
                            Pause
                          </>
                        )}
                      </motion.button>
                    )}

                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      type="button"
                      onClick={() => {
                        setRepairingId(repairingId === sender.id ? null : sender.id);
                        setRepairPhone((sender.phone || '').replace(/\D/g, ''));
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-[12.5px] font-medium text-zinc-700 hover:bg-zinc-50"
                    >
                      <RefreshCw className="size-3.5" />
                      Re-pair
                    </motion.button>

                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      type="button"
                      onClick={() => onRequestDeleteSender(sender)}
                      aria-label={`Remove ${sender.label}`}
                      className="ml-auto inline-flex items-center rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="size-3.5" />
                    </motion.button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Anti-Ban & Security Settings */}
      <section className="w-full min-w-0 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex items-center gap-2">
          <Shield className="size-4 text-emerald-600" aria-hidden="true" />
          <h2 className="m-0 text-[15px] font-semibold text-zinc-900">
            Anti-Ban &amp; Firewall Settings
          </h2>
        </div>
        <p className="mt-1 text-[13px] text-zinc-500">
          Applies to Baileys sends (Meta Cloud API stays direct &amp; fast). Changes persist across restarts.
        </p>

        <form onSubmit={handleSettingsSubmit} className="mt-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-zinc-700">
              Min Delay (ms)
              <input
                type="number"
                min={0}
                max={30000}
                value={minDelayMs}
                onChange={(e) => setMinDelayMs(e.target.value)}
                className="rounded-lg border border-zinc-300 px-2.5 py-2 text-[13.5px] font-normal tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-zinc-700">
              Max Delay (ms)
              <input
                type="number"
                min={0}
                max={60000}
                value={maxDelayMs}
                onChange={(e) => setMaxDelayMs(e.target.value)}
                className="rounded-lg border border-zinc-300 px-2.5 py-2 text-[13.5px] font-normal tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-zinc-700">
              Hourly Cap
              <input
                type="number"
                min={1}
                max={1000}
                value={maxPerHour}
                onChange={(e) => setMaxPerHour(e.target.value)}
                className="rounded-lg border border-zinc-300 px-2.5 py-2 text-[13.5px] font-normal tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-zinc-700">
              Daily Cap
              <input
                type="number"
                min={1}
                max={5000}
                value={dailyCap}
                onChange={(e) => setDailyCap(e.target.value)}
                className="rounded-lg border border-zinc-300 px-2.5 py-2 text-[13.5px] font-normal tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1 text-[12px] font-semibold text-zinc-700">
              Phone Cooldown (s)
              <input
                type="number"
                min={0}
                max={600}
                value={recipientCooldownSeconds}
                onChange={(e) => setRecipientCooldownSeconds(e.target.value)}
                className="rounded-lg border border-zinc-300 px-2.5 py-2 text-[13.5px] font-normal tabular-nums"
              />
            </label>
          </div>

          <div className="flex flex-col gap-2.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] text-zinc-800">
              <input
                type="checkbox"
                checked={spintaxEnabled}
                onChange={(e) => setSpintaxEnabled(e.target.checked)}
                className="size-4 rounded accent-emerald-600"
              />
              <span>Enable subtle message spin-tax variation (reduces identical-message spam flags)</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] text-zinc-800">
              <input
                type="checkbox"
                checked={ipAllowlistEnabled}
                onChange={(e) => setIpAllowlistEnabled(e.target.checked)}
                className="size-4 rounded accent-emerald-600"
              />
              <span>Restrict <span className="font-mono">/api/v1/*</span> endpoints to IP Allowlist</span>
            </label>

            {ipAllowlistEnabled && (
              <textarea
                rows={3}
                value={ipAllowlistText}
                onChange={(e) => setIpAllowlistText(e.target.value)}
                placeholder={'203.0.113.10\n198.51.100.0/24'}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-[12.5px] text-zinc-900"
              />
            )}
          </div>

          <div>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="submit"
              disabled={savingSettings}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-55"
            >
              {savingSettings ? 'Saving…' : 'Save Security Settings'}
            </motion.button>
          </div>
        </form>
      </section>
    </div>
  );
}
