import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Copy, LogOut, ShieldCheck } from 'lucide-react';
import { copyToClipboard } from '../lib/utils';
import type { ViewId, WhatsAppStatus } from '../types';

interface SenderAuthViewProps {
  whatsapp: WhatsAppStatus;
  onPair: (phone: string) => Promise<void>;
  onRequestDisconnect: () => void;
  onNavigate: (view: ViewId) => void;
  onCopied: (msg: string) => void;
}

export function SenderAuthView({
  whatsapp,
  onPair,
  onRequestDisconnect,
  onNavigate,
  onCopied,
}: SenderAuthViewProps) {
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const ready = whatsapp.ready && whatsapp.status === 'connected';
  const awaiting = whatsapp.status === 'awaiting_code' && Boolean(whatsapp.pairingCode);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onPair(phone.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate pairing code.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!whatsapp.pairingCode) return;
    const ok = await copyToClipboard(whatsapp.pairingCode);
    if (ok) onCopied('Pairing code copied');
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start w-full min-w-0">
      <div className="w-full min-w-0 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-xs sm:p-6">
        {ready ? (
          <div>
            <div className="flex items-start gap-4">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
                <CheckCircle2 className="size-6" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-700">
                  Connected
                </span>
                <h2 className="mt-2 text-[20px] font-bold text-zinc-900 tabular-nums">
                  {whatsapp.user?.phone || 'WhatsApp Linked'}
                </h2>
                <p className="mt-1 text-[13.5px] text-zinc-500 text-pretty">
                  {whatsapp.provider === 'meta'
                    ? 'Connected via the Official Meta WhatsApp Cloud API.'
                    : 'Session saved locally. Automatically reconnects whenever the gateway restarts.'}
                </p>
              </div>
            </div>

            <div className="my-5 h-px bg-zinc-100" />

            <div className="flex flex-wrap gap-2.5">
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => onNavigate('apps')}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                Manage Apps &amp; Keys
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={onRequestDisconnect}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-[13.5px] font-semibold text-red-600 transition-colors hover:bg-red-50"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Disconnect
              </motion.button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="m-0 text-[16px] font-semibold text-zinc-900">
                  Link WhatsApp Number
                </h2>
                <p className="mt-1 text-[13px] text-zinc-500 text-pretty">
                  Generate an 8-digit pairing code — no QR scanning needed.
                </p>
              </div>
              <span
                className={
                  awaiting
                    ? 'shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-amber-800'
                    : 'shrink-0 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-red-700'
                }
              >
                {awaiting ? 'Awaiting code' : whatsapp.status === 'connecting' ? 'Connecting' : 'Disconnected'}
              </span>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="sender-phone" className="text-[12.5px] font-semibold text-zinc-700">
                  Sender Phone Number
                </label>
                <input
                  id="sender-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="919876543210"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-[14px] text-zinc-900 tabular-nums focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                />
                <span className="text-[12px] text-zinc-500">
                  10-digit Indian numbers automatically get prefix{' '}
                  <span className="font-mono text-zinc-700">91</span>.
                </span>
              </div>

              <motion.button
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-55 sm:w-auto sm:self-start"
              >
                {busy ? 'Generating code…' : 'Generate Pairing Code'}
              </motion.button>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700"
                >
                  {error}
                </p>
              )}
            </form>

            {awaiting && whatsapp.pairingCode && (
              <div className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12.5px] text-zinc-600">
                    Code for{' '}
                    <strong className="font-semibold text-zinc-900 tabular-nums">
                      {whatsapp.pairingPhone}
                    </strong>
                  </span>
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1 text-[12px] font-semibold text-zinc-800 hover:bg-zinc-50"
                  >
                    <Copy className="size-3.5" aria-hidden="true" />
                    Copy
                  </motion.button>
                </div>

                <div className="my-3 rounded-lg border border-zinc-200 bg-white py-3.5 text-center font-mono text-[28px] font-bold text-zinc-900 tabular-nums">
                  {whatsapp.pairingCode}
                </div>

                <ol className="m-0 flex flex-col gap-1.5 pl-5 text-[13px] text-zinc-600">
                  <li>
                    Open <strong className="text-zinc-900">WhatsApp</strong> on that device.
                  </li>
                  <li>
                    Tap <strong className="text-zinc-900">Linked Devices → Link a Device</strong>.
                  </li>
                  <li>
                    Choose <strong className="text-zinc-900">Link with phone number instead</strong>{' '}
                    and enter this code.
                  </li>
                </ol>
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2 text-zinc-900">
          <ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" />
          <h3 className="m-0 text-[14.5px] font-semibold">Security notes</h3>
        </div>
        <ul className="mt-3.5 flex flex-col gap-2.5 pl-4 text-[13px] leading-relaxed text-zinc-600">
          <li>
            Credentials stay inside <span className="font-mono text-zinc-800">auth_info/</span> and
            are excluded from Git.
          </li>
          <li>The gateway reconnects automatically on server restart.</li>
          <li>Use a dedicated number for OTP delivery instead of your personal WhatsApp.</li>
          <li>
            Set <span className="font-mono text-zinc-800">WHATSAPP_PROVIDER=meta</span> in{' '}
            <span className="font-mono text-zinc-800">.env</span> to switch to the Official Cloud
            API.
          </li>
        </ul>
      </aside>
    </div>
  );
}
