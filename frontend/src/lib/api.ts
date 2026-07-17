// Shared API client / base URL for the backend.
//
// Single source of truth for the backend origin so adding a booking feature
// (or migrating TalkAgent/WhisperAgent later) doesn't keep duplicating the
// hardcoded http://localhost:8000 string across components.
//
// The frontend is served by the same FastAPI app that hosts the API (see
// Dockerfile + app/main.py static mount), so we always use the page's own
// origin. This keeps things working regardless of how the browser reaches us:
// localhost, 127.0.0.1, a docker host, or a tunnel — no CORS surprises.

export const API_BASE = window.location.origin;
export const API_PREFIX = '/api';

// WebSocket base that mirrors the page's protocol/host (ws:// or wss://).
export const WS_BASE =
  (window.location.protocol === 'https:' ? 'wss:' : 'ws:') +
  '//' +
  window.location.host;

const TOKEN_KEY = 'tta.token';

// --- Auth token storage ------------------------------------------------
// JWT lives in localStorage; sent as `Authorization: Bearer <token>` on every
// request once set. `setToken(null)` clears it (logout / 401).

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/** Loose shape for backend payloads — pragmatic typing (see plan: UI+lib strict). */
export type ApiResult<T = unknown> = T;

export interface ApiGetOptions {
  params?: Record<string, string | number | boolean | null | undefined> | null;
  auth?: boolean;
}

export interface ApiMutationOptions {
  auth?: boolean;
}

type Json = Record<string, unknown> | unknown[] | null;

/**
 * Convert the plain fetch helpers below into authenticated ones by injecting
 * the bearer token + Content-Type. Pass through extra headers per call.
 */
function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

// Thin JSON helpers — return parsed JSON or throw. Callers decide whether a
// specific endpoint needs auth (login is anonymous; admin endpoints are not).
export async function apiGet<T = unknown>(
  path: string,
  { params = null, auth = false }: ApiGetOptions = {},
): Promise<ApiResult<T>> {
  const url = new URL(`${API_BASE}${API_PREFIX}${path}`);
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    });
  }
  const res = await fetch(url, { headers: auth ? authHeaders() : {} });
  if (!res.ok) {
    const detail = await safeErrorDetail(res);
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function apiPost<T = unknown>(
  path: string,
  body: Json = null,
  // Auth header is always attached (harmless when no token is stored); `auth`
  // is kept on the signature for call-site consistency with apiGet/apiDelete.
  { auth: _auth = false }: ApiMutationOptions = {},
): Promise<ApiResult<T>> {
  const res = await fetch(`${API_BASE}${API_PREFIX}${path}`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) {
    const detail = await safeErrorDetail(res);
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function apiPatch<T = unknown>(
  path: string,
  body: Json = null,
  { auth: _auth = false }: ApiMutationOptions = {},
): Promise<ApiResult<T>> {
  const res = await fetch(`${API_BASE}${API_PREFIX}${path}`, {
    method: 'PATCH',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) {
    const detail = await safeErrorDetail(res);
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function apiPut<T = unknown>(
  path: string,
  body: Json = null,
  { auth: _auth = false }: ApiMutationOptions = {},
): Promise<ApiResult<T>> {
  const res = await fetch(`${API_BASE}${API_PREFIX}${path}`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) {
    const detail = await safeErrorDetail(res);
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export async function apiDelete<T = unknown>(
  path: string,
  { auth = false }: ApiMutationOptions = {},
): Promise<ApiResult<T | null>> {
  const res = await fetch(`${API_BASE}${API_PREFIX}${path}`, {
    method: 'DELETE',
    headers: auth ? authHeaders() : {},
  });
  if (!res.ok && res.status !== 204) {
    const detail = await safeErrorDetail(res);
    throw new Error(detail);
  }
  return (res.status === 204 ? null : await res.json()) as T | null;
}

async function safeErrorDetail(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown };
    return typeof data.detail === 'string'
      ? data.detail
      : `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}
