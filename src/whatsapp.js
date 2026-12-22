import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys';
import pino from 'pino';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const AUTH_DIR = path.join(ROOT_DIR, 'auth_info');

const DEV_MODE = process.env.DEV_MODE === 'true';
const WHATSAPP_API_VERSION = process.env.WHATSAPP_API_VERSION || 'v21.0';
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
const WHATSAPP_ACCESS_TOKEN = process.env.WHATSAPP_ACCESS_TOKEN || '';
const WHATSAPP_TEMPLATE_NAME = process.env.WHATSAPP_TEMPLATE_NAME || 'otp_verification';
const WHATSAPP_TEMPLATE_LANG = process.env.WHATSAPP_TEMPLATE_LANG || 'en_US';
const PROVIDER = DEV_MODE
  ? 'dev'
  : process.env.WHATSAPP_PROVIDER === 'meta'
    ? 'meta'
    : 'baileys';

let sock = null;
let socketGen = 0;
let reconnectTimer = null;

const state = {
  provider: PROVIDER,
  status: PROVIDER === 'baileys' ? 'disconnected' : 'connected', // disconnected | connecting | awaiting_code | connected | error
  ready: PROVIDER !== 'baileys',
  pairingCode: null,
  pairingPhone: null,
  pairingRequestedAt: null,
  user: null,
  lastError: null,
};

function hasSavedSession() {
  return fs.existsSync(path.join(AUTH_DIR, 'creds.json'));
}

function clearAuthDir() {
  if (fs.existsSync(AUTH_DIR)) {
    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  }
}

function formatJidPhone(jid) {
  if (!jid) return null;
  const digits = String(jid).split('@')[0].split(':')[0].replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return `+${digits}`;
}

function stopSocket() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  socketGen += 1;
  if (sock) {
    try {
      sock.ev.removeAllListeners();
      sock.end?.(undefined);
    } catch {
      // ignore close errors
    }
    sock = null;
  }
}

async function createBaileysSocket({ onQrReady } = {}) {
  stopSocket();
  const gen = socketGen;

  if (!fs.existsSync(AUTH_DIR)) {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
  }

  state.status = 'connecting';
  state.ready = false;
  state.lastError = null;

  const { state: authState, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  if (gen !== socketGen) return null;

  const nextSock = makeWASocket({
    version,
    auth: authState,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    browser: ['Ubuntu', 'Chrome', '20.0.04'],
  });
  sock = nextSock;

  let qrNotified = false;
  nextSock.ev.on('creds.update', () => {
    if (gen === socketGen) {
      saveCreds().catch(() => {});
    }
  });

  nextSock.ev.on('connection.update', (update) => {
    if (gen !== socketGen) return;
    const { connection, lastDisconnect, qr } = update;

    if (qr && !qrNotified) {
      qrNotified = true;
      onQrReady?.(nextSock);
    }

    if (connection === 'open') {
      state.status = 'connected';
      state.ready = true;
      state.pairingCode = null;
      state.pairingPhone = null;
      state.pairingRequestedAt = null;
      state.lastError = null;
      state.user = {
        id: nextSock.user?.id || '',
        phone: formatJidPhone(nextSock.user?.id),
        name: nextSock.user?.name || nextSock.user?.verifiedName || '',
      };
      console.log(`WhatsApp connected: ${state.user.phone || state.user.id}`);
    } else if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = code === DisconnectReason.loggedOut;
      state.ready = false;

      if (loggedOut) {
        clearAuthDir();
        state.status = 'disconnected';
        state.user = null;
        state.pairingCode = null;
        state.pairingPhone = null;
        state.lastError = 'WhatsApp logged out. Link again with a pairing code.';
        console.log('WhatsApp logged out.');
      } else if (hasSavedSession() || state.pairingCode) {
        state.status = state.pairingCode ? 'awaiting_code' : 'connecting';
        console.log(`WhatsApp reconnecting (code: ${code})...`);
        reconnectTimer = setTimeout(() => {
          if (gen === socketGen) {
            createBaileysSocket().catch((err) => {
              state.status = 'error';
              state.lastError = err?.message || 'Reconnect failed';
            });
          }
        }, 2000);
      } else {
        state.status = 'disconnected';
      }
    }
  });

  return nextSock;
}

export async function initWhatsApp() {
  if (PROVIDER !== 'baileys') return;
  if (!hasSavedSession()) {
    state.status = 'disconnected';
    state.ready = false;
    return;
  }
  try {
    await createBaileysSocket();
  } catch (err) {
    state.status = 'error';
    state.lastError = err?.message || 'Failed to initialize WhatsApp.';
    console.error('WhatsApp init error:', state.lastError);
  }
}

export function getWhatsAppStatus() {
  return {
    provider: state.provider,
    status: state.status,
    ready: state.ready,
    hasSession: hasSavedSession(),
    pairingCode: state.pairingCode,
    pairingPhone: state.pairingPhone,
    pairingRequestedAt: state.pairingRequestedAt,
    user: state.user,
    lastError: state.lastError,
  };
}

export async function requestPairingCode(rawPhone) {
  if (PROVIDER !== 'baileys') {
    const err = new Error('Pairing code is only used with the Baileys WhatsApp provider.');
    err.status = 400;
    throw err;
  }

  if (state.ready && state.status === 'connected') {
    const err = new Error('WhatsApp is already connected. Disconnect first to link a different number.');
    err.status = 409;
    throw err;
  }

  const digits = String(rawPhone || '').replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  if (phone.length < 10 || phone.length > 15) {
    const err = new Error('Enter a valid sender number with country code (e.g. 919876543210).');
    err.status = 400;
    throw err;
  }

  // Fresh unauthenticated session for a clean pairing handshake
  clearAuthDir();
  state.user = null;
  state.pairingCode = null;
  state.pairingPhone = `+${phone}`;
  state.lastError = null;

  const code = await new Promise((resolve, reject) => {
    let settled = false;
    let requested = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Timed out waiting for WhatsApp pairing handshake. Try again.'));
      }
    }, 25_000);

    const requestCodeFromSocket = async (activeSock) => {
      if (settled || requested) return;
      requested = true;
      try {
        const rawCode = await activeSock.requestPairingCode(phone);
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          resolve(rawCode);
        }
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(err);
        }
      }
    };

    createBaileysSocket({
      onQrReady: (activeSock) => {
        setTimeout(() => requestCodeFromSocket(activeSock), 800);
      },
    })
      .then((activeSock) => {
        // Fallback in case Baileys connects straight without emitting qr first
        if (activeSock) {
          setTimeout(() => requestCodeFromSocket(activeSock), 4500);
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(err);
        }
      });
  });

  const formatted = String(code || '').match(/.{1,4}/g)?.join('-') || String(code || '');
  state.pairingCode = formatted;
  state.pairingRequestedAt = new Date().toISOString();
  state.status = 'awaiting_code';

  return {
    pairingCode: formatted,
    phone: `+${phone}`,
    status: state.status,
  };
}

export async function disconnectWhatsApp() {
  if (PROVIDER !== 'baileys') {
    return getWhatsAppStatus();
  }
  const activeSock = sock;
  stopSocket();
  if (activeSock) {
    try {
      await activeSock.logout();
    } catch {
      // ignore if already closed
    }
  }
  clearAuthDir();
  state.status = 'disconnected';
  state.ready = false;
  state.pairingCode = null;
  state.pairingPhone = null;
  state.pairingRequestedAt = null;
  state.user = null;
  state.lastError = null;
  return getWhatsAppStatus();
}

export async function sendWhatsAppMessage({ to, text, otp }) {
  if (PROVIDER === 'dev') {
    console.log(`[DEV_MODE] Simulated WhatsApp send to +${to} (OTP hidden for safety)`);
    return { id: 'dev-mode' };
  }

  if (PROVIDER === 'baileys') {
    if (!sock || !state.ready) {
      throw new Error('WhatsApp sender is not connected. Open Sender Auth and link your number first.');
    }
    const jid = `${to}@s.whatsapp.net`;
    const sent = await sock.sendMessage(jid, { text });
    return { id: sent?.key?.id ?? null };
  }

  // Official Meta WhatsApp Cloud API fallback
  if (!WHATSAPP_PHONE_NUMBER_ID || !WHATSAPP_ACCESS_TOKEN) {
    throw new Error('Missing WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN in .env');
  }
  const url = `https://graph.facebook.com/${WHATSAPP_API_VERSION}/${WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: WHATSAPP_TEMPLATE_NAME,
        language: { code: WHATSAPP_TEMPLATE_LANG },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: otp }] },
          { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: otp }] },
        ],
      },
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error?.message || `Meta API error (${response.status})`);
  }
  return { id: data?.messages?.[0]?.id ?? null };
}
