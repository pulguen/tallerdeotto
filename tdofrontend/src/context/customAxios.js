import axios from 'axios';
import { forgetActivity, isInactive, startActivity } from '../hooks/inactivity.js';

const api = axios.create({
  baseURL: (import.meta.env?.VITE_API_BASE_URL || '/api/').replace(/\/?$/, '/'),
  withCredentials: true,
});

const loginUrl = 'users/token/';
const refreshUrl = 'users/token/refresh/';
const logoutUrl = 'users/logout/';
const authConfig = { skipAuth: true, timeout: 15000 };
let access = null;
let identity = null;
let channel;
let generation = 0;
let renewal;
let pending = Promise.resolve();
let csrf;
const listeners = new Set();

export function onSessionEnd(listener) {
  listeners.add(listener);
  if (listeners.size === 1) {
    if (window.BroadcastChannel) {
      channel = new window.BroadcastChannel('tdo-session');
      channel.onmessage = synchronize;
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', synchronize);
    window.addEventListener('pageshow', synchronize);
    document.addEventListener('visibilitychange', synchronize);
    synchronize();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    channel?.close();
    channel = null;
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('focus', synchronize);
    window.removeEventListener('pageshow', synchronize);
    document.removeEventListener('visibilitychange', synchronize);
  };
}

function clearSession() {
  generation++;
  access = null;
  identity = null;
  listeners.forEach(listener => listener());
}

function onStorage(event) {
  if (event.key === 'tdo-session') synchronize();
}

function notifyTabs() {
  channel?.postMessage('changed');
  try {
    // Pulso sin identidad ni credenciales para navegadores sin BroadcastChannel.
    window.localStorage?.setItem('tdo-session', 'changed');
    window.localStorage?.removeItem('tdo-session');
  } catch (error) {
    // El almacenamiento puede estar bloqueado. Se comprueba la cookie igualmente.
    if (!['SecurityError', 'QuotaExceededError'].includes(error.name)) throw error;
  }
}

function revision() {
  return document.cookie.match(/(?:^|;\s*)tdo_revision=([^;]+)/)?.[1] ?? null;
}

function synchronize() {
  if (identity && (closed() || revision() !== identity.version)) clearSession();
}

export function currentSessionVersion() {
  return identity && !closed() && revision() === identity.version ? identity.version : null;
}

// El servidor valida la firma. Aquí sólo comparamos la continuidad del access.
function acceptAccess(token, expected) {
  let claims;
  try {
    const payload = token.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
    claims = JSON.parse(atob(payload));
  } catch {
    throw new axios.CanceledError('Access inválido');
  }
  const { user_id: user, session_version: version } = claims ?? {};
  if (user == null || !/^[a-f0-9]{32}$/.test(version) ||
      (expected && expected !== version) ||
      (identity && (identity.user !== user || identity.version !== version))) {
    throw new axios.CanceledError('Cambió la identidad de la sesión');
  }
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `tdo_revision=${version}; Path=/; Max-Age=691200; SameSite=Lax${secure}`;
  identity = { user, version };
  access = token;
}

// Sólo una marca, sin datos de la cuenta. Sobrevive a un cierre sin red.
function markLogout(closed) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  // Un día de margen sobre el refresh por si había una rotación en vuelo.
  const duration = closed ? 8 * 86400 : 0;
  document.cookie = `tdo_closed=1; Path=/; Max-Age=${duration}; SameSite=Lax${secure}`;
}

function closed() {
  return document.cookie.split(/;\s*/).includes('tdo_closed=1');
}

// Ordenar Set-Cookie incluso si llega un logout mientras rota el refresh.
function enqueue(operation) {
  const result = pending.then(() => window.navigator?.locks
    ? window.navigator.locks.request('tdo-session', operation)
    : operation());
  pending = result.then(() => undefined, () => undefined);
  return result;
}

async function sessionPost(url, body = {}) {
  if (!csrf) csrf = (await api.get(loginUrl, authConfig)).data.csrfToken;
  try {
    return await api.post(url, body, { ...authConfig, headers: { 'X-CSRFToken': csrf } });
  } catch (error) {
    if (error.response?.status === 403) csrf = null;
    throw error;
  }
}

function renew(recovering = false) {
  const id = generation;
  if (renewal?.id === id) return renewal.promise;
  const expected = identity?.version ?? revision();
  const valid = () => id === generation && !closed() && revision() === expected;
  const promise = enqueue(async () => {
    if (!valid()) return synchronize();
    if (recovering) {
      const { data } = await api.get(loginUrl, authConfig);
      csrf = data.csrfToken;
      if (!data.hasRefresh || !valid()) return synchronize();
    }
    try {
      const { data } = await sessionPost(refreshUrl, { sessionVersion: expected });
      if (!valid()) return synchronize();
      acceptAccess(data.access, expected);
    } catch (error) {
      const invalid = [401, 409].includes(error.response?.status) || axios.isCancel(error);
      if (id === generation && invalid) clearSession();
      throw error;
    }
  }).finally(() => {
    if (renewal?.id === id) renewal = null;
  });
  renewal = { id, promise };
  return promise;
}

async function profile(id) {
  if (id !== generation || !access) return null;
  try {
    const { data } = await api.get('users/me/');
    synchronize();
    if (id !== generation) return null;
    if (String(data.id) !== String(identity.user)) throw new axios.CanceledError();
    return data;
  } catch (error) {
    if (id === generation) clearSession();
    throw error;
  }
}

export async function recoverSession() {
  const version = revision();
  if (version && !closed() && isInactive(version)) {
    await closeVersion(version);
    return null;
  }
  const id = generation;
  await renew(true);
  return profile(id);
}

export async function signIn(username, password) {
  clearSession();
  const id = generation;
  await enqueue(async () => {
    if (id !== generation) return;
    const { data } = await sessionPost(loginUrl, { username, password });
    if (id !== generation) return;
    const previous = revision();
    acceptAccess(data.access);
    if (previous !== identity.version) forgetActivity(previous);
    startActivity(identity.version);
    markLogout(false);
    notifyTabs();
  });
  return profile(id);
}

export function signOut() {
  synchronize();
  if (!identity) return Promise.resolve();
  return closeVersion(identity.version);
}

function closeVersion(sessionVersion) {
  if (revision() !== sessionVersion || closed()) return Promise.resolve();
  clearSession();
  markLogout(true);
  forgetActivity(sessionVersion);
  notifyTabs();
  return enqueue(async () => {
    if (revision() !== sessionVersion || !closed()) return;
    try {
      await sessionPost(logoutUrl, { sessionVersion });
    } catch (error) {
      if (error.response?.status !== 409) throw error;
      if (revision() === sessionVersion) markLogout(false);
    }
  });
}

api.interceptors.request.use(config => {
  if (config.skipAuth || /(?:^|\/)users\/(?:token(?:\/refresh)?|logout)\/?(?:\?|$)/.test(config.url)) {
    return config;
  }
  if (access) {
    synchronize();
    if (!access) throw new axios.CanceledError('Sesión anterior');
    config.sessionId = generation;
    config.headers.Authorization = `Bearer ${access}`;
  }
  return config;
}, error => { throw error; }, { synchronous: true });

function checkResponse(config) {
  if (config?.sessionId == null) return;
  synchronize();
  if (config.sessionId !== generation) throw new axios.CanceledError('Sesión anterior');
}

api.interceptors.response.use(response => {
  checkResponse(response.config);
  return response;
}, async error => {
  const { config, response } = error;
  checkResponse(config);
  if (!access || config?.sessionId !== generation ||
      response?.status !== 401 || config.signal?.aborted) throw error;

  const rejectedByJwt = response.data?.code === 'token_not_valid';
  const current = config.headers.Authorization === `Bearer ${access}`;
  if (config.retried && rejectedByJwt && current) {
    clearSession();
    throw error;
  }
  if (config.retried) throw error;

  // Sólo repetir escrituras rechazadas por JWT antes de ejecutar la vista.
  if (!['get', 'head', 'options'].includes(config.method) && !rejectedByJwt) throw error;

  config.retried = true;
  if (current) await renew();
  checkResponse(config);
  if (!access) throw error;
  return api.request(config);
});

// Los consumidores pueden registrar errores. No exponer headers ni payloads de Axios.
api.interceptors.response.use(undefined, error => {
  delete error.config;
  delete error.request;
  if (error.response) {
    delete error.response.config;
    delete error.response.request;
    delete error.response.headers;
  }
  throw error;
});

export default api;
