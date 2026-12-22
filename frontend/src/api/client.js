const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const USER_KEY = 'rra_user';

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

export async function apiFetch(path, options = {}) {
  const isForm = options.body instanceof FormData;
  const headers = { ...(options.headers || {}) };
  if (!isForm && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  let res;
  try {
    res = await fetch(apiUrl(path), {
      ...options,
      credentials: 'include',
      headers,
      body: isForm || typeof options.body === 'string' || !options.body
        ? options.body
        : JSON.stringify(options.body),
    });
  } catch {
    throw new Error(
      API_BASE
        ? 'Could not reach the backend server. Please wait 30 seconds if Render is waking up and try again.'
        : 'Could not reach the backend server. Make sure the backend API is running on port 5000.'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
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
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    // Clear local cached state even if server is offline
  }
  clearSession();
}
