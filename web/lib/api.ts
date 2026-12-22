export class ApiError extends Error {
  status: number;
  authRequired: boolean;
  data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.authRequired = Boolean(data.authRequired);
    this.data = data;
  }
}

const PASSWORD_STORAGE_KEY = 'wa_otp_admin_pw';

export function getStoredAdminPassword(): string {
  return sessionStorage.getItem(PASSWORD_STORAGE_KEY) || '';
}

export function setStoredAdminPassword(password: string): void {
  sessionStorage.setItem(PASSWORD_STORAGE_KEY, password);
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  adminPassword?: string
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const pw = adminPassword ?? getStoredAdminPassword();
  if (pw) {
    headers.set('x-admin-password', pw);
  }

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : `Request failed (${res.status})`,
      res.status,
      data
    );
  }

  return data as T;
}
