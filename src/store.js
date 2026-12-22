import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

const MAX_LOGS = 80;

export const DEFAULT_TEMPLATE = [
  '*{{appName}}* — Verification Code',
  '',
  'Your one-time password (OTP) is:',
  '',
  '{{otp}}',
  '',
  'Valid for *{{expiry}} minutes*.',
  'Do not share this code with anyone.',
].join('\n');

const EMPTY_DB = {
  apps: [],
  logs: [],
  createdAt: new Date().toISOString(),
};

function ensureDbDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadDb() {
  ensureDbDir();
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(EMPTY_DB, null, 2), 'utf8');
    return structuredClone(EMPTY_DB);
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      apps: Array.isArray(parsed.apps) ? parsed.apps : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      createdAt: parsed.createdAt || new Date().toISOString(),
    };
  } catch {
    return structuredClone(EMPTY_DB);
  }
}

let db = loadDb();

function saveDb() {
  ensureDbDir();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export function generateApiKey() {
  const token = crypto.randomBytes(24).toString('base64url');
  return `wa_live_${token}`;
}

export function hashApiKey(key) {
  return crypto.createHash('sha256').update(String(key || '')).digest('hex');
}

export function maskApiKey(key) {
  if (!key || key.length < 16) return 'wa_live_••••••••';
  return `${key.slice(0, 12)}••••••••${key.slice(-4)}`;
}

export function verifyApiKeyHash(providedKey, storedHash) {
  if (!providedKey || !storedHash) return false;
  const candidate = Buffer.from(hashApiKey(providedKey), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export function sanitizeApp(app) {
  return {
    id: app.id,
    name: app.name,
    slug: app.slug,
    apiKeyPrefix: app.apiKeyPrefix,
    messageTemplate: app.messageTemplate,
    otpLength: app.otpLength,
    otpTtlSeconds: app.otpTtlSeconds,
    otpStyle: app.otpStyle,
    boldOtp: app.boldOtp,
    stats: app.stats || { sent: 0, verified: 0, failed: 0 },
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
    lastUsedAt: app.lastUsedAt || null,
  };
}

export function listApps() {
  return db.apps.map(sanitizeApp);
}

export function getAppById(id) {
  return db.apps.find((a) => a.id === id) || null;
}

export function getAppBySlug(slug) {
  const normalized = slugify(slug);
  return db.apps.find((a) => a.slug === normalized) || null;
}

export function findAppByApiKey(apiKey) {
  if (!apiKey) return null;
  for (const app of db.apps) {
    if (verifyApiKeyHash(apiKey, app.apiKeyHash)) {
      return app;
    }
  }
  return null;
}

function normalizeAppConfig(input = {}, fallback = {}) {
  const otpLength = Number(input.otpLength ?? fallback.otpLength ?? 6) === 4 ? 4 : 6;
  const rawTtl = Number(input.otpTtlSeconds ?? fallback.otpTtlSeconds ?? 300);
  const otpTtlSeconds = Number.isFinite(rawTtl)
    ? Math.min(Math.max(Math.round(rawTtl), 60), 1800)
    : 300;
  const allowedStyles = ['spaced_grouped', 'spaced', 'compact'];
  const otpStyle = allowedStyles.includes(input.otpStyle)
    ? input.otpStyle
    : fallback.otpStyle || 'spaced_grouped';
  const boldOtp = typeof input.boldOtp === 'boolean'
    ? input.boldOtp
    : fallback.boldOtp ?? true;
  const rawTemplate = typeof input.messageTemplate === 'string'
    ? input.messageTemplate.trim()
    : fallback.messageTemplate || DEFAULT_TEMPLATE;
  const messageTemplate = (rawTemplate || DEFAULT_TEMPLATE).slice(0, 800);

  return { otpLength, otpTtlSeconds, otpStyle, boldOtp, messageTemplate };
}

export function createApp(input) {
  const name = String(input?.name || '').trim().slice(0, 40);
  if (name.length < 2) {
    const err = new Error('App name must be at least 2 characters.');
    err.status = 400;
    throw err;
  }

  const slug = slugify(input?.slug || name);
  if (slug.length < 2) {
    const err = new Error('Endpoint slug must contain at least 2 letters or numbers.');
    err.status = 400;
    throw err;
  }

  if (db.apps.some((a) => a.slug === slug)) {
    const err = new Error(`An app with endpoint slug "${slug}" already exists.`);
    err.status = 409;
    throw err;
  }

  const rawKey = generateApiKey();
  const config = normalizeAppConfig(input);
  const now = new Date().toISOString();

  const app = {
    id: crypto.randomUUID(),
    name,
    slug,
    apiKeyHash: hashApiKey(rawKey),
    apiKeyPrefix: maskApiKey(rawKey),
    ...config,
    stats: { sent: 0, verified: 0, failed: 0 },
    createdAt: now,
    updatedAt: now,
    lastUsedAt: null,
  };

  db.apps.unshift(app);
  saveDb();

  return { app: sanitizeApp(app), apiKey: rawKey };
}

export function updateApp(id, input) {
  const app = getAppById(id);
  if (!app) {
    const err = new Error('App not found.');
    err.status = 404;
    throw err;
  }

  if (input?.name !== undefined) {
    const name = String(input.name).trim().slice(0, 40);
    if (name.length < 2) {
      const err = new Error('App name must be at least 2 characters.');
      err.status = 400;
      throw err;
    }
    app.name = name;
  }

  if (input?.slug !== undefined) {
    const slug = slugify(input.slug);
    if (slug.length < 2) {
      const err = new Error('Endpoint slug must contain at least 2 letters or numbers.');
      err.status = 400;
      throw err;
    }
    if (db.apps.some((a) => a.slug === slug && a.id !== id)) {
      const err = new Error(`Endpoint slug "${slug}" is already in use.`);
      err.status = 409;
      throw err;
    }
    app.slug = slug;
  }

  const config = normalizeAppConfig(input, app);
  Object.assign(app, config);
  app.updatedAt = new Date().toISOString();
  saveDb();

  return sanitizeApp(app);
}

export function rotateApiKey(id) {
  const app = getAppById(id);
  if (!app) {
    const err = new Error('App not found.');
    err.status = 404;
    throw err;
  }

  const rawKey = generateApiKey();
  app.apiKeyHash = hashApiKey(rawKey);
  app.apiKeyPrefix = maskApiKey(rawKey);
  app.updatedAt = new Date().toISOString();
  saveDb();

  return { app: sanitizeApp(app), apiKey: rawKey };
}

export function deleteApp(id) {
  const idx = db.apps.findIndex((a) => a.id === id);
  if (idx === -1) {
    const err = new Error('App not found.');
    err.status = 404;
    throw err;
  }
  const [removed] = db.apps.splice(idx, 1);
  saveDb();
  return sanitizeApp(removed);
}

export function recordAppStat(id, field) {
  const app = getAppById(id);
  if (!app) return;
  if (!app.stats) app.stats = { sent: 0, verified: 0, failed: 0 };
  if (field in app.stats) {
    app.stats[field] += 1;
  }
  app.lastUsedAt = new Date().toISOString();
  saveDb();
}

export function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length <= 4) return '••••';
  const last4 = digits.slice(-4);
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ••••••${last4}`;
  }
  return `+${digits.slice(0, Math.min(2, digits.length - 4))} ••••••${last4}`;
}

export function addLog({ appId = null, appName = 'Gateway', event, status, phone = '', detail = '' }) {
  const entry = {
    id: crypto.randomUUID(),
    ts: new Date().toISOString(),
    appId,
    appName,
    event,
    status, // 'ok' | 'warn' | 'err'
    phone: phone ? maskPhone(phone) : '',
    detail: String(detail || '').slice(0, 140),
  };
  db.logs.unshift(entry);
  if (db.logs.length > MAX_LOGS) {
    db.logs = db.logs.slice(0, MAX_LOGS);
  }
  saveDb();
  return entry;
}

export function listLogs(limit = 40) {
  return db.logs.slice(0, limit);
}

export function getSummaryStats() {
  const totals = db.apps.reduce(
    (acc, a) => {
      acc.sent += a.stats?.sent || 0;
      acc.verified += a.stats?.verified || 0;
      acc.failed += a.stats?.failed || 0;
      return acc;
    },
    { sent: 0, verified: 0, failed: 0 }
  );
  const authDenied = db.logs.filter((l) => l.event === 'invalid_key').length;
  return {
    appsCount: db.apps.length,
    ...totals,
    authDenied,
  };
}
