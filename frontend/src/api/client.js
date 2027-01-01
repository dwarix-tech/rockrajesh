const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const RENDER_ORIGIN = 'https://rock-rajesh-academy-api.onrender.com';
const USER_KEY = 'rra_user';
const KEEP_ALIVE_MS = 10 * 60 * 1000;
const GATEWAY_RETRY_STATUSES = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [2500, 4500, 6500];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function apiUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getStoredUser() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user) {
  if (typeof window === 'undefined') return;
  if (user) window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  else window.localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event('rra-auth-change'));
}

export function clearSession() {
  setStoredUser(null);
}

let lastPingAt = 0;

export async function wakeBackend(force = false) {
  if (typeof window === 'undefined') return false;
  const now = Date.now();
  if (!force && now - lastPingAt < 60_000) return true;
  lastPingAt = now;

  const isLocal = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
  const pingTarget = API_BASE
    ? `${API_BASE}/api/ping`
    : isLocal
      ? '/api/ping'
      : `${RENDER_ORIGIN}/api/ping`;

  try {
    const res = await fetch(pingTarget, { method: 'GET', mode: 'cors', cache: 'no-store' });
    return res.ok;
  } catch {
    return false;
  }
}

export function startBackendKeepAlive() {
  if (typeof window === 'undefined') return () => {};

  wakeBackend(true);

  const onVisible = () => {
    if (document.visibilityState === 'visible') {
      wakeBackend(false);
    }
  };

  document.addEventListener('visibilitychange', onVisible);
  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      wakeBackend(true);
    }
  }, KEEP_ALIVE_MS);

  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.clearInterval(timer);
  };
}

export async function apiFetch(path, options = {}) {
  const isForm = options.body instanceof FormData;
  const headers = { ...(options.headers || {}) };
  if (!isForm && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const targetUrl = apiUrl(path);
  const fetchInit = {
    ...options,
    credentials: 'include',
    headers,
    body: isForm || typeof options.body === 'string' || !options.body
      ? options.body
      : JSON.stringify(options.body),
  };

  const maxAttempts = options.noRetry ? 1 : RETRY_DELAYS_MS.length + 1;
  let res = null;
  let networkError = false;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    networkError = false;
    try {
      res = await fetch(targetUrl, fetchInit);
      if (!GATEWAY_RETRY_STATUSES.has(res.status) || attempt === maxAttempts - 1) {
        break;
      }
    } catch {
      networkError = true;
      if (attempt === maxAttempts - 1) break;
    }

    wakeBackend(true);
    await sleep(RETRY_DELAYS_MS[attempt] || 4000);
  }

  if (networkError || !res) {
    throw new Error(
      API_BASE
        ? 'Could not reach the backend server. Render may still be waking up—please wait a few seconds and try again.'
        : 'Could not reach the backend server. Make sure the backend API is running or check Render status.'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const defaultMsg = GATEWAY_RETRY_STATUSES.has(res.status)
      ? 'Backend server is currently waking up or unavailable (502/503). Please try again in a few seconds.'
      : `Request failed (${res.status})`;
    const err = new Error(data.error || defaultMsg);
    err.status = res.status;
    err.fields = data.fields || null;
    throw err;
  }
  return data;
}

export async function fetchCurrentUser() {
  try {
    const data = await apiFetch('/api/auth/me');
    setStoredUser(data.user || null);
    return data.user || null;
  } catch (err) {
    if (err.status === 401) {
      setStoredUser(null);
      return null;
    }
    throw err;
  }
}

export async function logoutSession() {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST', noRetry: true });
  } catch {
    // Clear local cached state even if server is offline
  }
  clearSession();
}
