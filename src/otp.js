import crypto from 'node:crypto';
import { DEFAULT_TEMPLATE } from './store.js';

const DEFAULT_MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS || 5);

// In-memory store keyed by `${appId}:${phone}` -> { hash, expiresAt, attempts }
const otpStore = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, record] of otpStore.entries()) {
    if (record.expiresAt <= now) otpStore.delete(key);
  }
}, 60_000).unref();

export function normalizePhone(raw) {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function generateOtp(length = 6) {
  const len = Number(length) === 4 ? 4 : 6;
  const max = 10 ** len;
  const min = 10 ** (len - 1);
  return String(crypto.randomInt(min, max));
}

export function formatOtpValue(otp, style = 'spaced_grouped', bold = true) {
  const clean = String(otp || '');
  let formatted = clean;

  if (style === 'spaced_grouped') {
    if (clean.length === 6) {
      formatted = `${clean.slice(0, 3).split('').join(' ')}  ${clean.slice(3).split('').join(' ')}`;
    } else if (clean.length === 4) {
      formatted = `${clean.slice(0, 2).split('').join(' ')}  ${clean.slice(2).split('').join(' ')}`;
    } else {
      formatted = clean.split('').join(' ');
    }
  } else if (style === 'spaced') {
    formatted = clean.split('').join(' ');
  } else {
    formatted = clean;
  }

  return bold ? `*${formatted}*` : formatted;
}

export function renderOtpMessage({ template, appName, otp, ttlSeconds = 300, otpStyle = 'spaced_grouped', boldOtp = true }) {
  const body = (template || DEFAULT_TEMPLATE).trim();
  const formattedOtp = formatOtpValue(otp, otpStyle, boldOtp);
  const expiryMinutes = Math.max(1, Math.round(ttlSeconds / 60));

  return body
    .replaceAll('{{appName}}', String(appName || 'App'))
    .replaceAll('{{otp}}', formattedOtp)
    .replaceAll('{{expiry}}', String(expiryMinutes));
}

function hashOtp(appId, phone, otp) {
  return crypto.createHash('sha256').update(`${appId}:${phone}:${otp}`).digest('hex');
}

function verifyHash(a, b) {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function saveOtp(appId, phone, otp, ttlSeconds = 300) {
  const key = `${appId}:${phone}`;
  const expiresAt = Date.now() + ttlSeconds * 1000;
  otpStore.set(key, {
    hash: hashOtp(appId, phone, otp),
    expiresAt,
    attempts: 0,
  });
  return expiresAt;
}

export function verifyOtp(appId, phone, otp, maxAttempts = DEFAULT_MAX_ATTEMPTS) {
  const key = `${appId}:${phone}`;
  const record = otpStore.get(key);
  if (!record) {
    return { ok: false, status: 400, error: 'OTP not found or already used.' };
  }
  if (Date.now() > record.expiresAt) {
    otpStore.delete(key);
    return { ok: false, status: 400, error: 'OTP expired. Request a new one.' };
  }
  if (record.attempts >= maxAttempts) {
    otpStore.delete(key);
    return { ok: false, status: 429, error: 'Too many invalid attempts. Request a new OTP.' };
  }

  record.attempts += 1;
  const candidate = hashOtp(appId, phone, otp);
  if (!verifyHash(record.hash, candidate)) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid OTP.',
      attemptsLeft: Math.max(0, maxAttempts - record.attempts),
    };
  }

  otpStore.delete(key);
  return { ok: true };
}
