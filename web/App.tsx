import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { AppEditorModal } from './components/AppEditorModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Toast } from './components/Toast';
import { ApiError, apiRequest, setAdminToken } from './lib/api';
import { TEMPLATE_PRESETS, cn } from './lib/utils';
import { AppsView } from './views/AppsView';
import { DocsView } from './views/DocsView';
import { OverviewView } from './views/OverviewView';
import { SenderAuthView } from './views/SenderAuthView';
import { TestConsoleView } from './views/TestConsoleView';
import type {
  ActivityLog,
  AppPayload,
  AuthStatusResponse,
  GatewaySettings,
  OtpApp,
  OverviewResponse,
  SenderInfo,
  SenderPoolSnapshot,
  SummaryStats,
  ViewId,
  WhatsAppStatus,
} from './types';

const NAV_ITEMS: Array<{
  id: ViewId;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: typeof LayoutGrid;
}> = [
  {
    id: 'overview',
    label: 'Overview',
    shortLabel: 'Home',
    subtitle: 'Pool health, metrics & delivery logs',
    icon: LayoutGrid,
  },
  {
    id: 'auth',
    label: 'Senders',
    shortLabel: 'Senders',
    subtitle: 'Multi-number pool, rotation & anti-ban rules',
    icon: Smartphone,
  },
  {
    id: 'apps',
    label: 'Apps & Keys',
    shortLabel: 'Apps',
    subtitle: 'Custom endpoints & SHA-256 API keys',
    icon: KeyRound,
  },
  {
    id: 'test',
    label: 'Test Console',
    shortLabel: 'Test',
    subtitle: 'Send and verify OTPs safely',
    icon: Send,
  },
  {
    id: 'docs',
    label: 'API Docs',
    shortLabel: 'Docs',
    subtitle: 'Integration guide, endpoints & code examples',
    icon: BookOpen,
  },
];

const DEFAULT_SETTINGS: GatewaySettings = {
  ipAllowlistEnabled: false,
  ipAllowlist: [],
  spintaxEnabled: true,
  recipientCooldownSeconds: 60,
  minDelayMs: 2500,
  maxDelayMs: 7500,
  maxPerHour: 30,
  dailyCap: 150,
};

const EMPTY_POOL: SenderPoolSnapshot = {
  provider: 'baileys',
  ready: false,
  activeCount: 0,
  cooldownCount: 0,
  bannedCount: 0,
  totalCount: 0,
  rotationMode: 'lru-round-robin',
  senders: [],
};

interface KeyModalState {
  open: boolean;
  title: string;
  appName: string;
  slug: string;
  apiKey: string | null;
}

interface ConfirmState {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'danger' | 'warn';
  action: (() => Promise<void>) | null;
}

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [productionMissingPassword, setProductionMissingPassword] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [view, setView] = useState<ViewId>('overview');
  const [loading, setLoading] = useState(true);
  const [baseUrl, setBaseUrl] = useState(window.location.origin);
  const [defaultTemplate, setDefaultTemplate] = useState(TEMPLATE_PRESETS.clean);
  const [whatsapp, setWhatsapp] = useState<WhatsAppStatus>({
    provider: 'baileys',
    status: 'disconnected',
    ready: false,
    activeCount: 0,
    totalCount: 0,
    cooldownCount: 0,
    bannedCount: 0,
    rotationMode: 'lru-round-robin',
  });
  const [pool, setPool] = useState<SenderPoolSnapshot>(EMPTY_POOL);
  const [settings, setSettings] = useState<GatewaySettings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<SummaryStats>({
    appsCount: 0,
    sendersTotal: 0,
    sendersActive: 0,
    sent: 0,
    verified: 0,
    failed: 0,
    authDenied: 0,
  });
  const [apps, setApps] = useState<OtpApp[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [testAppId, setTestAppId] = useState('');

  // Modals
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<OtpApp | null>(null);
  const [keyModal, setKeyModal] = useState<KeyModalState>({
    open: false,
    title: '',
    appName: '',
    slug: '',
    apiKey: null,
  });
  const [confirmState, setConfirmState] = useState<ConfirmState>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    tone: 'danger',
    action: null,
  });
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const loadOverview = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await apiRequest<OverviewResponse>('/api/admin/overview');
        setBaseUrl(data.baseUrl || window.location.origin);
        setDefaultTemplate(data.defaultTemplate || TEMPLATE_PRESETS.clean);
        setWhatsapp(data.whatsapp);
        setPool(data.pool || EMPTY_POOL);
        setSettings(data.settings || DEFAULT_SETTINGS);
        setStats(data.stats);
        setApps(data.apps || []);
        setLogs(data.logs || []);
        setAuthRequired(Boolean(data.passwordProtected));
        setAuthenticated(true);
      } catch (err) {
        if (err instanceof ApiError && err.authRequired) {
          setAuthRequired(true);
          setAuthenticated(false);
          setProductionMissingPassword(err.productionMissingPassword);
        } else if (!silent) {
          showToast(err instanceof Error ? err.message : 'Failed to load dashboard');
        }
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  // Initial auth check
  useEffect(() => {
    (async () => {
      try {
        const status = await apiRequest<AuthStatusResponse>('/api/admin/auth/status');
        setAuthRequired(status.required);
        setAuthenticated(status.authenticated);
        setProductionMissingPassword(status.productionMissingPassword);
        if (status.authenticated) {
          await loadOverview();
        }
      } catch {
        setLoginError('Unable to reach gateway backend.');
      } finally {
        setAuthChecking(false);
      }
    })();
  }, [loadOverview]);

  // Poll senders while any sender is awaiting pairing code or connecting
  useEffect(() => {
    if (!authenticated) return;
    const shouldPoll = pool.senders.some(
      (s) => s.status === 'awaiting_code' || s.status === 'connecting'
    );
    if (!shouldPoll) return;

    const timer = window.setInterval(async () => {
      try {
        const res = await apiRequest<{
          ok: boolean;
          pool: SenderPoolSnapshot;
          whatsapp: WhatsAppStatus;
        }>('/api/admin/senders');
        const prevActive = pool.activeCount;
        setPool(res.pool);
        setWhatsapp(res.whatsapp);
        if (res.pool.activeCount > prevActive) {
          showToast('WhatsApp sender connected');
          loadOverview(true);
        }
      } catch {
        // ignore transient poll failures
      }
    }, 2500);

    return () => window.clearInterval(timer);
  }, [authenticated, pool.senders, pool.activeCount, loadOverview, showToast]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; token?: string }>('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ password: passwordInput }),
      });
      if (res.token) setAdminToken(res.token);
      setPasswordInput('');
      setAuthenticated(true);
      await loadOverview();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/admin/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout network error
    }
    setAdminToken('');
    setAuthenticated(false);
    showToast('Signed out');
  };

  const navigate = useCallback((next: ViewId) => {
    setView(next);
    scrollRef.current?.scrollTo({ top: 0 });
  }, []);

  const handleOpenCreate = () => {
    setEditingApp(null);
    setEditorOpen(true);
  };

  const handleSaveApp = async (payload: AppPayload, editingId: string | null) => {
    if (editingId) {
      await apiRequest(`/api/admin/apps/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditorOpen(false);
      showToast('App updated');
      await loadOverview(true);
    } else {
      const res = await apiRequest<{ ok: boolean; app: OtpApp; apiKey: string }>(
        '/api/admin/apps',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setEditorOpen(false);
      await loadOverview(true);
      setKeyModal({
        open: true,
        title: 'App & API Key Created',
        appName: res.app.name,
        slug: res.app.slug,
        apiKey: res.apiKey,
      });
    }
  };

  const handleAddSender = async (label: string, phone: string) => {
    const res = await apiRequest<{
      ok: boolean;
      pool: SenderPoolSnapshot;
      whatsapp: WhatsAppStatus;
    }>('/api/admin/senders', {
      method: 'POST',
      body: JSON.stringify({ label, phone }),
    });
    setPool(res.pool);
    setWhatsapp(res.whatsapp);
    showToast('Pairing code generated');
  };

  const handleRepairSender = async (senderId: string, phone: string) => {
    try {
      const res = await apiRequest<{
        ok: boolean;
        pool: SenderPoolSnapshot;
        whatsapp: WhatsAppStatus;
      }>(`/api/admin/senders/${senderId}/pair`, {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setPool(res.pool);
      setWhatsapp(res.whatsapp);
      showToast('New pairing code ready');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to re-pair');
    }
  };

  const handleTogglePause = async (sender: SenderInfo) => {
    try {
      const res = await apiRequest<{
        ok: boolean;
        pool: SenderPoolSnapshot;
        whatsapp: WhatsAppStatus;
      }>(`/api/admin/senders/${sender.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ paused: !sender.paused }),
      });
      setPool(res.pool);
      setWhatsapp(res.whatsapp);
      showToast(sender.paused ? `${sender.label} resumed` : `${sender.label} paused`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update sender');
    }
  };

  const handleRequestDeleteSender = (sender: SenderInfo) => {
    setConfirmState({
      open: true,
      title: `Remove ${sender.label}?`,
      description: 'Logs out this WhatsApp sender session and removes its local auth directory.',
      confirmLabel: 'Remove Sender',
      tone: 'danger',
      action: async () => {
        const res = await apiRequest<{
          ok: boolean;
          pool: SenderPoolSnapshot;
          whatsapp: WhatsAppStatus;
        }>(`/api/admin/senders/${sender.id}`, { method: 'DELETE' });
        setPool(res.pool);
        setWhatsapp(res.whatsapp);
        showToast('Sender removed');
      },
    });
  };

  const handleSaveSettings = async (patch: Partial<GatewaySettings>) => {
    try {
      const res = await apiRequest<{ ok: boolean; settings: GatewaySettings }>(
        '/api/admin/settings',
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );
      setSettings(res.settings);
      showToast('Security settings saved');
      loadOverview(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings');
    }
  };

  const handleRotateKey = (app: OtpApp) => {
    setConfirmState({
      open: true,
      title: `Rotate key for ${app.name}?`,
      description:
        'The current secret key will stop working immediately. Any client using it will get 401 Unauthorized.',
      confirmLabel: 'Rotate Key',
      tone: 'warn',
      action: async () => {
        const res = await apiRequest<{ ok: boolean; app: OtpApp; apiKey: string }>(
          `/api/admin/apps/${app.id}/rotate-key`,
          { method: 'POST' }
        );
        await loadOverview(true);
        setKeyModal({
          open: true,
          title: 'New API Key Generated',
          appName: res.app.name,
          slug: res.app.slug,
          apiKey: res.apiKey,
        });
      },
    });
  };

  const handleDeleteApp = (app: OtpApp) => {
    setConfirmState({
      open: true,
      title: `Delete ${app.name}?`,
      description: `This permanently deletes /api/v1/apps/${app.slug} and revokes its API key.`,
      confirmLabel: 'Delete App',
      tone: 'danger',
      action: async () => {
        await apiRequest(`/api/admin/apps/${app.id}`, { method: 'DELETE' });
        showToast('App deleted');
        await loadOverview(true);
      },
    });
  };

  const runConfirmedAction = async () => {
    if (!confirmState.action) return;
    setConfirmBusy(true);
    try {
      await confirmState.action();
      setConfirmState((prev) => ({ ...prev, open: false, action: null }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setConfirmBusy(false);
    }
  };

  // Loading auth state
  if (authChecking) {
    return (
      <div className="grid h-dvh w-full place-items-center bg-[#f6f7f9]">
        <div className="text-[13.5px] font-medium text-zinc-500">Checking session…</div>
      </div>
    );
  }

  // Strict Admin Login Screen (never exposes dashboard before JWT auth)
  if (!authenticated) {
    return (
      <div className="grid h-dvh w-full place-items-center bg-[#f6f7f9] p-4">
        <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-emerald-600 text-white">
              <Lock className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="m-0 text-[18px] font-bold text-zinc-900">OpenWA-OTP</h1>
              <p className="m-0 text-[12.5px] text-zinc-500">Protected Admin Console</p>
            </div>
          </div>

          {productionMissingPassword ? (
            <p className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] font-medium text-red-700">
              Server misconfigured: set <span className="font-mono">ADMIN_PASSWORD</span> in your
              environment variables to unlock the admin panel.
            </p>
          ) : (
            <form onSubmit={handleLogin} className="mt-5 flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="admin-pw" className="text-[12.5px] font-semibold text-zinc-700">
                  Admin Password
                </label>
                <input
                  id="admin-pw"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter ADMIN_PASSWORD"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-[14px] text-zinc-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <motion.button
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={loginBusy}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-55"
              >
                {loginBusy ? 'Signing in…' : 'Sign In'}
              </motion.button>

              {loginError && (
                <p
                  role="alert"
                  className="m-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700"
                >
                  {loginError}
                </p>
              )}
            </form>
          )}
        </div>
        <Toast message={toast} />
      </div>
    );
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === view) || NAV_ITEMS[0];
  const waReady = whatsapp.ready;
  const waLabel =
    whatsapp.provider === 'meta'
      ? 'Meta API'
      : waReady
        ? `${whatsapp.activeCount}/${whatsapp.totalCount} online`
        : 'No sender';

  return (
    <div className="grid h-dvh w-full overflow-hidden bg-[#f6f7f9] md:grid-cols-[248px_minmax(0,1fr)]">
      {/* Desktop Sidebar */}
      <aside className="hidden h-dvh flex-col border-r border-zinc-200/80 bg-white px-3.5 py-5 md:flex">
        <div className="flex items-center gap-2.5 px-2">
          <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-600 text-white">
            <ShieldCheck className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-[14.5px] font-bold leading-tight text-zinc-900">OpenWA-OTP</div>
            <div className="text-[11px] text-zinc-500">Gateway Console</div>
          </div>
        </div>

        <nav className="mt-6 flex flex-col gap-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={cn(
                  'relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px] font-medium transition-colors active:scale-[0.98]',
                  active
                    ? 'font-semibold text-emerald-800'
                    : 'text-zinc-600 hover:bg-zinc-100/70 hover:text-zinc-900'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="desktopActiveNav"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-lg border border-emerald-200/70 bg-emerald-50"
                    aria-hidden="true"
                  />
                )}
                <Icon className="relative z-10 size-4 shrink-0" aria-hidden="true" />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-2">
          <button
            type="button"
            onClick={() => navigate('auth')}
            className="flex w-full items-center gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-left transition-colors hover:bg-zinc-100 active:scale-[0.98]"
          >
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                waReady ? 'bg-emerald-500' : 'bg-amber-500'
              )}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="truncate text-[12px] font-semibold text-zinc-900 tabular-nums">
                {waLabel}
              </div>
              <div className="truncate text-[11px] text-zinc-500">
                {whatsapp.provider === 'meta' ? 'Direct Cloud API' : 'LRU Round-Robin'}
              </div>
            </div>
          </button>

          {authRequired && (
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-[12.5px] font-medium text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              Sign Out
            </button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex h-dvh min-w-0 flex-col overflow-hidden">
        <main
          ref={scrollRef}
          className="scroll-pane flex-1 min-h-0 w-full min-w-0 pt-[env(safe-area-inset-top)] md:pt-0"
        >
          <div className="mx-auto w-full min-w-0 max-w-5xl px-4 pt-5 pb-6 md:px-8 md:pt-8 md:pb-10">
            {/* Minimal Inline Page Header */}
            <div className="mb-5 flex items-start justify-between gap-3 md:mb-6">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h1 className="m-0 text-[24px] font-bold leading-tight text-zinc-900 text-balance md:text-[26px]">
                    {activeNav.label}
                  </h1>
                  <button
                    type="button"
                    onClick={() => navigate('auth')}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-50 active:scale-95 md:hidden"
                  >
                    <span
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        waReady ? 'bg-emerald-500' : 'bg-amber-500'
                      )}
                    />
                    <span className="tabular-nums">{waLabel}</span>
                  </button>
                </div>
                <p className="mt-1 text-[13.5px] text-zinc-500 text-pretty">
                  {activeNav.subtitle}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2 pt-0.5">
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  aria-label="Refresh dashboard"
                  onClick={async () => {
                    await loadOverview(true);
                    showToast('Synced');
                  }}
                  className="grid size-9 shrink-0 place-items-center rounded-full border border-zinc-200/80 bg-white text-zinc-600 shadow-2xs transition-colors hover:bg-zinc-50 hover:text-zinc-900"
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                </motion.button>

                {authRequired && (
                  <motion.button
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    aria-label="Sign out"
                    onClick={handleLogout}
                    className="grid size-9 shrink-0 place-items-center rounded-full border border-zinc-200/80 bg-white text-zinc-600 shadow-2xs transition-colors hover:bg-zinc-50 hover:text-zinc-900 md:hidden"
                  >
                    <LogOut className="size-4" aria-hidden="true" />
                  </motion.button>
                )}

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={handleOpenCreate}
                  className="hidden items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-[13px] font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700 md:inline-flex"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Create App
                </motion.button>
              </div>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={view}
                className="w-full min-w-0"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
              >
                {view === 'overview' && (
                  <OverviewView
                    whatsapp={whatsapp}
                    stats={stats}
                    logs={logs}
                    loading={loading}
                    onNavigate={navigate}
                    onCreateApp={handleOpenCreate}
                    onRefreshLogs={async () => {
                      await loadOverview(true);
                      showToast('Logs refreshed');
                    }}
                  />
                )}

                {view === 'auth' && (
                  <SenderAuthView
                    pool={pool}
                    settings={settings}
                    onAddSender={handleAddSender}
                    onRepairSender={handleRepairSender}
                    onTogglePause={handleTogglePause}
                    onRequestDeleteSender={handleRequestDeleteSender}
                    onSaveSettings={handleSaveSettings}
                    onCopied={showToast}
                  />
                )}

                {view === 'apps' && (
                  <AppsView
                    apps={apps}
                    baseUrl={baseUrl}
                    loading={loading}
                    onCreate={handleOpenCreate}
                    onEdit={(app) => {
                      setEditingApp(app);
                      setEditorOpen(true);
                    }}
                    onTest={(app) => {
                      setTestAppId(app.id);
                      navigate('test');
                    }}
                    onShowCurl={(app) =>
                      setKeyModal({
                        open: true,
                        title: `Integration — ${app.name}`,
                        appName: app.name,
                        slug: app.slug,
                        apiKey: null,
                      })
                    }
                    onRotateKey={handleRotateKey}
                    onDelete={handleDeleteApp}
                    onCopied={showToast}
                  />
                )}

                {view === 'test' && (
                  <TestConsoleView
                    apps={apps}
                    selectedAppId={testAppId}
                    onSelectApp={setTestAppId}
                    onCreateApp={handleOpenCreate}
                    onActivityChanged={() => loadOverview(true)}
                  />
                )}

                {view === 'docs' && (
                  <DocsView apps={apps} baseUrl={baseUrl} onCopied={showToast} />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        {/* Mobile Fixed Bottom Navigation Bar */}
        <nav
          aria-label="Mobile navigation"
          className="z-20 grid shrink-0 grid-cols-5 border-t border-zinc-200/80 bg-white px-1.5 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors active:scale-95',
                  active ? 'font-semibold text-emerald-700' : 'text-zinc-500'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="mobileActiveNav"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-x-1 inset-y-0 rounded-xl bg-emerald-50"
                    aria-hidden="true"
                  />
                )}
                <Icon className="relative z-10 size-5" aria-hidden="true" />
                <span className="relative z-10">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Modals */}
      <AppEditorModal
        open={editorOpen}
        editingApp={editingApp}
        defaultTemplate={defaultTemplate}
        onClose={() => setEditorOpen(false)}
        onSubmit={handleSaveApp}
      />

      <ApiKeyModal
        open={keyModal.open}
        title={keyModal.title}
        appName={keyModal.appName}
        slug={keyModal.slug}
        apiKey={keyModal.apiKey}
        baseUrl={baseUrl}
        onClose={() => setKeyModal((prev) => ({ ...prev, open: false }))}
        onCopied={showToast}
      />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        tone={confirmState.tone}
        busy={confirmBusy}
        onCancel={() => setConfirmState((prev) => ({ ...prev, open: false, action: null }))}
        onConfirm={runConfirmedAction}
      />

      <Toast message={toast} />
    </div>
  );
}
