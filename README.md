<div align="center">
  <img src="./assets/logo.jpg" alt="WA OTP Gateway Logo" width="88" height="88" />
  <h1>WA OTP Gateway</h1>
  <p>
    <strong>Self-hosted, open-source WhatsApp OTP Gateway &amp; React Console.</strong><br />
    Send clean, bold, spaced verification codes over WhatsApp with per-app endpoints and SHA-256 API key protection.
  </p>

  <p>
    <img src="https://img.shields.io/badge/license-MIT-16a34a?style=flat-square" alt="MIT License" />
    <img src="https://img.shields.io/badge/React-19-0f172a?style=flat-square&logo=react&logoColor=61DAFB" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-Ready-0f172a?style=flat-square&logo=typescript&logoColor=3178C6" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind-v4-0f172a?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Node.js-Express-0f172a?style=flat-square&logo=node.js&logoColor=22c55e" alt="Node.js" />
  </p>

  <p>
    <a href="#quick-start">Quick Start</a> ·
    <a href="#api-reference">API Reference</a> ·
    <a href="#security">Security</a> ·
    <a href="#deploy-on-render">Deploy on Render</a>
  </p>
</div>

<p align="center">
  <img src="./assets/poster-1-hero.jpg" alt="WA OTP Gateway Hero Banner" width="100%" />
</p>

---

## Why WA OTP Gateway?

Skip DLT registrations, slow SMS deliveries, and messy boilerplate. **WA OTP Gateway** gives you a clean, self-hosted API and a native-feeling React dashboard to manage multiple apps, customize WhatsApp OTP messages, and verify codes securely.

| Feature | Details |
| --- | --- |
| **8-Digit Pairing Auth** | Link a WhatsApp sender straight from the dashboard — zero QR scanning needed |
| **Custom App Endpoints** | Create isolated endpoints like `/api/v1/apps/mystore/send-otp` per project |
| **API Key Protection** | Unique `wa_live_...` keys stored strictly as SHA-256 hashes (cross-app isolated) |
| **Live Message Designer** | Customize app name, 4/6-digit OTP, expiry, spacing (`4 8 2  9 1 5`), bold style & preview live |
| **Built-in API Docs** | Ready-to-copy snippets for **cURL**, **JavaScript**, **Node.js**, and **Python** |
| **Dual Provider Support** | Use **Baileys** for fast testing/self-hosting or switch to **Official Meta Cloud API** |
| **Safe by Design** | OTPs are never logged, never returned in API responses, and verified via timing-safe hashing |

---

## Modern React Dashboard

Built with **React 19**, **TypeScript**, **Tailwind CSS v4**, and **Motion (`motion/react`)** — designed to feel native and responsive on both desktop and mobile.

<p align="center">
  <img src="./assets/poster-2-dashboard.jpg" alt="Modern React Dashboard on Desktop and Mobile" width="100%" />
</p>

- **Overview** — Sender status strip, live KPI counters (`Custom Apps`, `OTPs Sent`, `Verified`, `Blocked Keys`), and masked activity logs
- **Sender Auth** — 8-digit pairing code login with automatic reconnect & safe disconnect dialog
- **Apps & Keys** — Create, edit, test, rotate keys, and delete custom app endpoints
- **Test Console** — Trigger real WhatsApp OTP delivery and verify codes safely
- **API Docs** — Interactive docs tab with auto-detected base URL and app slug snippets

---

## 8-Digit Pairing Code Auth

Link any WhatsApp sender number directly from the **Sender Auth** tab — no terminal QR codes required.

<p align="center">
  <img src="./assets/poster-3-pairing.jpg" alt="8-Digit Pairing Code Auth" width="100%" />
</p>

1. Open **Sender Auth** in the dashboard
2. Enter your sender phone number with country code (e.g. `919876543210`)
3. Copy the generated 8-digit pairing code
4. On WhatsApp: **Settings / Menu → Linked Devices → Link a Device → Link with phone number instead**
5. Enter the code — the dashboard updates automatically to **Connected** and persists the session locally in `auth_info/`

---

## Zero-Trust API Key Security

Every public API request is authenticated and isolated per app. Requests without a valid key — or using another app's key — are rejected immediately with `401 Unauthorized`.

<p align="center">
  <img src="./assets/poster-4-security.jpg" alt="Zero-Trust API Key Protection" width="100%" />
</p>

- Secret API keys (`wa_live_...`) are shown **once** on create/rotate and stored as **SHA-256 hashes**
- Cross-app key reuse is blocked (`App A` key cannot call `App B` endpoint)
- OTPs are hashed with SHA-256 and checked using `crypto.timingSafeEqual`
- Max **5 verification attempts** per OTP, auto-expired and deleted upon success
- Built-in rate limiting on `/send-otp`, `/verify-otp`, and pairing routes
- Optional `ADMIN_PASSWORD` locks the entire dashboard UI on public deployments

---

## Custom Endpoints & Live Message Preview

Design unique verification messages for each app with live WhatsApp markdown preview (`*bold*`, `_italic_`, `~strike~`) and clickable variables (`{{appName}}`, `{{otp}}`, `{{expiry}}`).

<p align="center">
  <img src="./assets/poster-5-templates.jpg" alt="Custom Endpoints and Live Preview" width="100%" />
</p>

---

## Architecture

```mermaid
flowchart LR
    A["Your App / Backend"] -- "POST + x-api-key" --> B["WA OTP Gateway (Express API)"]
    B --> C["SHA-256 Auth & Rate Limiter"]
    C --> D["OTP Store (Hashed + TTL)"]
    C --> E{"Provider"}
    E -- "baileys" --> F["WhatsApp Web Session"]
    E -- "meta" --> G["Meta WhatsApp Cloud API"]
    F --> H["User WhatsApp"]
    G --> H
```

---

## Important Warning & Disclaimer

> [!WARNING]
> **Read before using in production:**
> - **Unofficial Session Risk (`baileys`):** Linking a personal WhatsApp number via pairing code uses the unofficial WhatsApp Web protocol. Sending high volumes of OTPs to unknown numbers can trigger **temporary or permanent account bans**. Always use a **dedicated secondary number** for testing/self-hosting.
> - **Production Recommendation:** For real apps and high-volume traffic, switch to the **Official Meta WhatsApp Business Cloud API** (`WHATSAPP_PROVIDER=meta` in `.env`).
> - **Security Responsibility:** Keep your `wa_live_...` API keys strictly on your backend server using environment variables. Never embed API keys inside public websites, React bundles, or Android APKs.
> - **Educational / Developer Tool:** This project is provided under the MIT License for legitimate verification workflows only. Do not use it for spam or unsolicited messaging.

---

## What You Need (Prerequisites)

- **Node.js `20+`** and **`pnpm`**
- **One of the following WhatsApp providers:**
  - **Option A — Baileys (Free / Quick Setup):** A dedicated WhatsApp phone number (linked via an 8-digit pairing code directly inside the dashboard)
  - **Option B — Official Meta Cloud API (Production):** A Meta Business account, Phone Number ID, Permanent Access Token, and an approved Authentication template
- **Hosting (Optional):** Local PC / Termux, any Linux VPS, or **Render** (`render.yaml` included)

---

## Quick Start

```bash
# 1. Clone the repository
git clone https://github.com/UmangSattawan/wa-otp-gateway.git
cd wa-otp-gateway

# 2. Install dependencies
pnpm install

# 3. Configure environment
cp .env.example .env

# 4. Build the React dashboard & start the server
pnpm build
pnpm start
```

Open **`http://localhost:3000`** in your browser.

---

## API Reference

Your dashboard automatically detects the live server URL (`PUBLIC_BASE_URL` or the incoming request host). Every protected endpoint accepts either:

- `x-api-key: wa_live_YOUR_SECRET_KEY`
- `Authorization: Bearer wa_live_YOUR_SECRET_KEY`

### 1. Send OTP
```
POST /api/v1/apps/:slug/send-otp
```

#### cURL
```bash
curl -X POST "http://localhost:3000/api/v1/apps/my-app/send-otp" \
  -H "Content-Type: application/json" \
  -H "x-api-key: wa_live_YOUR_SECRET_KEY" \
  -d '{"phone": "919876543210"}'
```

#### JavaScript (`fetch`)
```js
async function sendOtp(phone) {
  const res = await fetch("http://localhost:3000/api/v1/apps/my-app/send-otp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": "wa_live_YOUR_SECRET_KEY",
    },
    body: JSON.stringify({ phone }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Send failed");
  return data;
}
```

#### Node.js
```js
const res = await fetch("http://localhost:3000/api/v1/apps/my-app/send-otp", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-api-key": process.env.WA_OTP_API_KEY,
  },
  body: JSON.stringify({ phone: "919876543210" }),
});
const data = await res.json();
console.log(data);
```

#### Python
```python
import os, requests

res = requests.post(
    "http://localhost:3000/api/v1/apps/my-app/send-otp",
    headers={"x-api-key": os.environ["WA_OTP_API_KEY"]},
    json={"phone": "919876543210"},
)
print(res.json())
```

**Response (`200 OK`):**
```json
{
  "ok": true,
  "app": "my-app",
  "message": "OTP sent to +919876543210 on WhatsApp.",
  "expiresIn": 300,
  "messageId": "3EB0A1B2C3D4..."
}
```

### 2. Verify OTP
```
POST /api/v1/apps/:slug/verify-otp
```

```json
{
  "phone": "919876543210",
  "otp": "482915"
}
```

**Response (`200 OK`):**
```json
{
  "ok": true,
  "app": "my-app",
  "verified": true,
  "message": "OTP verified successfully."
}
```

### Other Endpoints
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/send-otp` | `x-api-key` | Auto-resolves app from API key |
| `POST` | `/api/v1/verify-otp` | `x-api-key` | Auto-resolves app from API key |
| `GET` | `/health` | Public | Health check for Render / uptime monitors |

---

## Deploy on Render

<p align="center">
  <img src="./assets/poster-6-deploy.jpg" alt="Deploy Anywhere in Minutes" width="100%" />
</p>

`render.yaml` is included in the repository root:

- **Build command:** `pnpm install && pnpm build`
- **Start command:** `pnpm start`
- **Health check path:** `/health`
- **Recommended env vars:**
  - `ADMIN_PASSWORD` — locks the dashboard UI
  - `PUBLIC_BASE_URL` — optional override (auto-detected if omitted)
  - `WHATSAPP_PROVIDER` — `baileys` or `meta`

> **Note:** On Render's free tier, the filesystem resets on redeploy. Attach a **Persistent Disk** (for `auth_info/` and `data/`) if you want your linked WhatsApp session and custom apps to persist across restarts.

---

## Switching to Official Meta Cloud API

For high-volume production traffic, switch to the official Meta WhatsApp Business Cloud API in `.env`:

```env
WHATSAPP_PROVIDER=meta
WHATSAPP_API_VERSION=v21.0
WHATSAPP_PHONE_NUMBER_ID=your_phone_number_id
WHATSAPP_ACCESS_TOKEN=your_permanent_token
WHATSAPP_TEMPLATE_NAME=otp_verification
WHATSAPP_TEMPLATE_LANG=en_US
```

---

## Security Warning

- Always call `/api/v1/*` from your **backend server** using environment variables (`WA_OTP_API_KEY`).
- Never embed `wa_live_...` keys inside public browser JS, React apps, or compiled APKs.
- `auth_info/`, `data/`, and `.env` are automatically gitignored so no session credentials or app hashes are ever committed.

---

## License

Released under the [MIT License](./LICENSE).
