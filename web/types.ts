export type OtpStyle = 'spaced_grouped' | 'spaced' | 'compact';

export type ViewId = 'overview' | 'auth' | 'apps' | 'test' | 'docs';

export interface AppStats {
  sent: number;
  verified: number;
  failed: number;
}

export interface OtpApp {
  id: string;
  name: string;
  slug: string;
  apiKeyPrefix: string;
  messageTemplate: string;
  otpLength: 4 | 6;
  otpTtlSeconds: number;
  otpStyle: OtpStyle;
  boldOtp: boolean;
  stats: AppStats;
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string | null;
}

export interface AppPayload {
  name: string;
  slug: string;
  otpLength: 4 | 6;
  otpTtlSeconds: number;
  otpStyle: OtpStyle;
  boldOtp: boolean;
  messageTemplate: string;
}

export interface WhatsAppUser {
  id: string;
  phone: string | null;
  name: string;
}

export interface WhatsAppStatus {
  provider: 'baileys' | 'meta' | 'dev';
  status: 'disconnected' | 'connecting' | 'awaiting_code' | 'connected' | 'error';
  ready: boolean;
  hasSession?: boolean;
  pairingCode?: string | null;
  pairingPhone?: string | null;
  pairingRequestedAt?: string | null;
  user?: WhatsAppUser | null;
  lastError?: string | null;
}

export interface SummaryStats {
  appsCount: number;
  sent: number;
  verified: number;
  failed: number;
  authDenied: number;
}

export interface ActivityLog {
  id: string;
  ts: string;
  appId: string | null;
  appName: string;
  event: string;
  status: 'ok' | 'warn' | 'err';
  phone: string;
  detail: string;
}

export interface OverviewResponse {
  ok: boolean;
  baseUrl: string;
  passwordProtected: boolean;
  defaultTemplate: string;
  whatsapp: WhatsAppStatus;
  stats: SummaryStats;
  apps: OtpApp[];
  logs: ActivityLog[];
}
