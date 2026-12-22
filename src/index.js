import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_TEMPLATE,
  listApps,
  getAppById,
  getAppBySlug,
  findAppByApiKey,
  verifyApiKeyHash,
  createApp,
  updateApp,
  rotateApiKey,
  deleteApp,
  recordAppStat,
  addLog,
  listLogs,
  getSummaryStats,
  sanitizeApp,
} from './store.js';
import {
  normalizePhone,
  generateOtp,
  renderOtpMessage,
  saveOtp,
  verifyOtp,
} from './otp.js';
import {
  initWhatsApp,
  getWhatsAppStatus,
  requestPairingCode,
  disconnectWhatsApp,
  sendWhatsAppMessage,
} from './whatsapp.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '');

const DIST_DIR = path.join(ROOT_DIR, 'dist');

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '128kb' }));
app.use(express.static(DIST_DIR));

// Constant-time string check for optional dashboard password
function safeCompare(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function extractApiKey(req) {
  const direct = req.get('x-api-key');
  if (direct) return direct.trim();
  const auth = req.get('authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function requireAdminAuth(req, res, next) {
  if (!ADMIN_PASSWORD) return next();
  const provided = req.get('x-admin-password') || '';
  if (!provided || !safeCompare(provided, ADMIN_PASSWORD)) {
    return res.status(401).json({
      ok: false,
      authRequired: true,
      error: 'Dashboard password required.',
    });
  }
  return next();
}

const sendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many OTP requests. Please try again later.' },
});

const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many verification attempts. Please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many pairing requests. Wait a moment and try again.' },
});

function getBaseUrl(req) {
  if (PUBLIC_BASE_URL) return PUBLIC_BASE_URL;
  return `${req.protocol}://${req.get('host')}`;
}

async function handleSendOtpForApp(targetApp, rawPhone, res) {
  const phone = normalizePhone(rawPhone);
  if (phone.length < 10 || phone.length > 15) {
    return res.status(400).json({
      ok: false,
      error: 'Provide a valid mobile number (e.g. 9876543210 or 919876543210).',
    });
  }

  const otp = generateOtp(targetApp.otpLength);
  const text = renderOtpMessage({
    template: targetApp.messageTemplate,
    appName: targetApp.name,
    otp,
    ttlSeconds: targetApp.otpTtlSeconds,
    otpStyle: targetApp.otpStyle,
    boldOtp: targetApp.boldOtp,
  });

  try {
    const result = await sendWhatsAppMessage({ to: phone, text, otp });
    saveOtp(targetApp.id, phone, otp, targetApp.otpTtlSeconds);
    recordAppStat(targetApp.id, 'sent');
    addLog({
      appId: targetApp.id,
      appName: targetApp.name,
      event: 'otp_sent',
      status: 'ok',
      phone,
      detail: `Expires in ${Math.round(targetApp.otpTtlSeconds / 60)}m`,
    });

    // Security: NEVER expose the OTP in the API response
    return res.json({
      ok: true,
      app: targetApp.slug,
      message: `OTP sent to +${phone} on WhatsApp.`,
      expiresIn: targetApp.otpTtlSeconds,
      messageId: result.id,
    });
  } catch (err) {
    recordAppStat(targetApp.id, 'failed');
    addLog({
      appId: targetApp.id,
      appName: targetApp.name,
      event: 'send_failed',
      status: 'err',
      phone,
      detail: err?.message || 'Send error',
    });
    return res.status(502).json({
      ok: false,
      error: err?.message || 'Failed to send WhatsApp OTP.',
    });
  }
}

function handleVerifyOtpForApp(targetApp, rawPhone, rawOtp, res) {
  const phone = normalizePhone(rawPhone);
  const otp = String(rawOtp ?? '').replace(/\s+/g, '');

  if (!phone || !otp) {
    return res.status(400).json({ ok: false, error: 'Phone number and OTP are required.' });
  }

  const check = verifyOtp(targetApp.id, phone, otp);
  if (!check.ok) {
    recordAppStat(targetApp.id, 'failed');
    addLog({
      appId: targetApp.id,
      appName: targetApp.name,
      event: 'verify_failed',
      status: 'warn',
      phone,
      detail: check.error,
    });
    return res.status(check.status).json({
      ok: false,
      verified: false,
      error: check.error,
      ...(check.attemptsLeft !== undefined ? { attemptsLeft: check.attemptsLeft } : {}),
    });
  }

  recordAppStat(targetApp.id, 'verified');
  addLog({
    appId: targetApp.id,
    appName: targetApp.name,
    event: 'otp_verified',
    status: 'ok',
    phone,
    detail: 'Verified successfully',
  });
  return res.json({
    ok: true,
    app: targetApp.slug,
    verified: true,
    message: 'OTP verified successfully.',
  });
}

// ---------- Health Endpoints (for Render / monitoring) ----------
function healthHandler(_req, res) {
  const wa = getWhatsAppStatus();
  res.json({
    ok: true,
    service: 'wa-otp-gateway',
    provider: wa.provider,
    whatsappReady: wa.ready,
    status: wa.status,
  });
}
app.get('/health', healthHandler);
app.get('/api/health', healthHandler);

// ---------- Public Protected API v1 (Strictly requires x-api-key) ----------
function authenticateAppSlug(req, res, next) {
  const providedKey = extractApiKey(req);
  const targetApp = getAppBySlug(req.params.slug);

  if (!providedKey || !targetApp || !verifyApiKeyHash(providedKey, targetApp.apiKeyHash)) {
    addLog({
      appId: targetApp?.id || null,
      appName: targetApp?.name || req.params.slug || 'Unknown',
      event: 'invalid_key',
      status: 'err',
      detail: providedKey ? 'Invalid API key' : 'Missing API key',
    });
    return res.status(401).json({
      ok: false,
      error: 'Unauthorized: invalid or missing API key for this endpoint.',
    });
  }

  req.targetApp = targetApp;
  return next();
}

function authenticateByKeyOnly(req, res, next) {
  const providedKey = extractApiKey(req);
  const targetApp = findAppByApiKey(providedKey);

  if (!targetApp) {
    addLog({
      appName: 'Gateway',
      event: 'invalid_key',
      status: 'err',
      detail: providedKey ? 'Invalid API key' : 'Missing API key',
    });
    return res.status(401).json({
      ok: false,
      error: 'Unauthorized: invalid or missing x-api-key.',
    });
  }

  req.targetApp = targetApp;
  return next();
}

app.post('/api/v1/apps/:slug/send-otp', sendLimiter, authenticateAppSlug, (req, res) => {
  handleSendOtpForApp(req.targetApp, req.body?.phone, res);
});

app.post('/api/v1/apps/:slug/verify-otp', verifyLimiter, authenticateAppSlug, (req, res) => {
  handleVerifyOtpForApp(req.targetApp, req.body?.phone, req.body?.otp, res);
});

app.post('/api/v1/send-otp', sendLimiter, authenticateByKeyOnly, (req, res) => {
  handleSendOtpForApp(req.targetApp, req.body?.phone, res);
});

app.post('/api/v1/verify-otp', verifyLimiter, authenticateByKeyOnly, (req, res) => {
  handleVerifyOtpForApp(req.targetApp, req.body?.phone, req.body?.otp, res);
});

// ---------- Admin Dashboard API ----------
app.get('/api/admin/overview', requireAdminAuth, (req, res) => {
  res.json({
    ok: true,
    baseUrl: getBaseUrl(req),
    passwordProtected: Boolean(ADMIN_PASSWORD),
    defaultTemplate: DEFAULT_TEMPLATE,
    whatsapp: getWhatsAppStatus(),
    stats: getSummaryStats(),
    apps: listApps(),
    logs: listLogs(40),
  });
});

app.get('/api/admin/whatsapp/status', requireAdminAuth, (_req, res) => {
  res.json({ ok: true, whatsapp: getWhatsAppStatus() });
});

app.post('/api/admin/whatsapp/pair', requireAdminAuth, authLimiter, async (req, res) => {
  try {
    const result = await requestPairingCode(req.body?.phone);
    addLog({
      appName: 'Sender Auth',
      event: 'pairing_requested',
      status: 'ok',
      phone: req.body?.phone,
      detail: '8-digit pairing code generated',
    });
    res.json({ ok: true, ...result, whatsapp: getWhatsAppStatus() });
  } catch (err) {
    res.status(err.status || 500).json({
      ok: false,
      error: err?.message || 'Failed to generate pairing code.',
    });
  }
});

app.post('/api/admin/whatsapp/disconnect', requireAdminAuth, async (_req, res) => {
  try {
    const whatsapp = await disconnectWhatsApp();
    addLog({
      appName: 'Sender Auth',
      event: 'disconnected',
      status: 'warn',
      detail: 'WhatsApp sender logged out',
    });
    res.json({ ok: true, whatsapp });
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.message || 'Failed to disconnect.' });
  }
});

app.get('/api/admin/apps', requireAdminAuth, (_req, res) => {
  res.json({ ok: true, apps: listApps() });
});

app.post('/api/admin/apps', requireAdminAuth, (req, res) => {
  try {
    const result = createApp(req.body);
    addLog({
      appId: result.app.id,
      appName: result.app.name,
      event: 'app_created',
      status: 'ok',
      detail: `Endpoint /api/v1/apps/${result.app.slug}`,
    });
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    res.status(err.status || 400).json({ ok: false, error: err.message });
  }
});

app.patch('/api/admin/apps/:id', requireAdminAuth, (req, res) => {
  try {
    const updated = updateApp(req.params.id, req.body);
    addLog({
      appId: updated.id,
      appName: updated.name,
      event: 'app_updated',
      status: 'ok',
      detail: 'Updated settings or message template',
    });
    res.json({ ok: true, app: updated });
  } catch (err) {
    res.status(err.status || 400).json({ ok: false, error: err.message });
  }
});

app.post('/api/admin/apps/:id/rotate-key', requireAdminAuth, (req, res) => {
  try {
    const result = rotateApiKey(req.params.id);
    addLog({
      appId: result.app.id,
      appName: result.app.name,
      event: 'key_rotated',
      status: 'warn',
      detail: 'Previous API key revoked',
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(err.status || 400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/admin/apps/:id', requireAdminAuth, (req, res) => {
  try {
    const removed = deleteApp(req.params.id);
    addLog({
      appName: removed.name,
      event: 'app_deleted',
      status: 'warn',
      detail: `Removed /api/v1/apps/${removed.slug}`,
    });
    res.json({ ok: true, app: removed });
  } catch (err) {
    res.status(err.status || 400).json({ ok: false, error: err.message });
  }
});

// Internal test endpoints for the Dashboard Test Console (avoids exposing secret key in browser)
app.post('/api/admin/apps/:id/test-send-otp', requireAdminAuth, sendLimiter, (req, res) => {
  const targetApp = getAppById(req.params.id);
  if (!targetApp) {
    return res.status(404).json({ ok: false, error: 'App not found.' });
  }
  handleSendOtpForApp(targetApp, req.body?.phone, res);
});

app.post('/api/admin/apps/:id/test-verify-otp', requireAdminAuth, verifyLimiter, (req, res) => {
  const targetApp = getAppById(req.params.id);
  if (!targetApp) {
    return res.status(404).json({ ok: false, error: 'App not found.' });
  }
  handleVerifyOtpForApp(targetApp, req.body?.phone, req.body?.otp, res);
});

app.get('/api/admin/logs', requireAdminAuth, (_req, res) => {
  res.json({ ok: true, logs: listLogs(50), stats: getSummaryStats() });
});

// Catch-all for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, error: 'API route not found.' });
});

// SPA fallback for React dashboard
app.get('*', (_req, res) => {
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`wa-otp-gateway dashboard running on http://localhost:${PORT}`);
  initWhatsApp().catch((err) => console.error('WhatsApp startup failed:', err));
});
