export const INACTIVITY_TIMEOUT = 15 * 60 * 1000;
const SYNC_INTERVAL = 1000;

// Sólo la hora, separada por la versión pública del login. Si el navegador
// bloquea localStorage, usar una cookie temporal con el mismo alcance.
function withStorage(action) {
  try {
    if (window.localStorage) return action(window.localStorage);
  } catch (error) {
    if (!['SecurityError', 'QuotaExceededError'].includes(error.name)) throw error;
  }
}

function lastActivity(version) {
  const key = 'tdo_activity_' + version;
  const stored = withStorage(storage => storage.getItem(key));
  const cookie = document.cookie.split(/;\s*/).find(item => item.startsWith(key + '='));
  // Una escritura puede fallar por cuota aunque las lecturas sigan funcionando.
  const times = [stored, cookie?.slice(key.length + 1)]
    .filter(value => value != null && /^\d+$/.test(value))
    .map(Number).filter(time => time <= Date.now());
  return times.length ? Math.max(...times) : null;
}

function saveActivity(version, time) {
  const key = 'tdo_activity_' + version;
  const saved = withStorage(storage => {
    if (time === null) storage.removeItem(key);
    else storage.setItem(key, String(time));
    return true;
  });
  if (!saved || time === null) {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    const duration = time === null ? 0 : 8 * 86400;
    document.cookie = `${key}=${time ?? ''}; Path=/; Max-Age=${duration}; SameSite=Lax${secure}`;
  }
}

export function startActivity(version) {
  saveActivity(version, Date.now());
}

export function forgetActivity(version) {
  if (version) saveActivity(version, null);
}

export function isInactive(version) {
  const last = lastActivity(version);
  return last !== null && Date.now() - last >= INACTIVITY_TIMEOUT;
}

export function watchInactivity(logout, timeout, currentVersion) {
  const version = currentVersion();
  if (!version) return;
  const tab = window;
  const page = document;
  const events = ['mousemove', 'mousedown', 'click', 'wheel', 'keydown', 'touchstart', 'touchmove'];
  let last = lastActivity(version);
  // Primera apertura de una sesión anterior a la sincronización.
  if (last === null) {
    last = Date.now();
    saveActivity(version, last);
  }
  let timer;
  let trailing;
  let nextSync = 0;
  let stopped = false;

  function flush() {
    clearTimeout(trailing);
    trailing = undefined;
    if (stopped || currentVersion() !== version) return;
    const saved = lastActivity(version);
    if (saved === null || last > saved) saveActivity(version, last);
    else last = saved;
    nextSync = Date.now() + SYNC_INTERVAL;
  }

  function stop() {
    if (stopped) return;
    if (trailing !== undefined) flush();
    stopped = true;
    clearTimeout(timer);
    events.forEach(event => tab.removeEventListener(event, activity));
    tab.removeEventListener('focus', check);
    tab.removeEventListener('pageshow', check);
    tab.removeEventListener('pagehide', flush);
    page.removeEventListener('visibilitychange', visibility);
  }

  function check() {
    if (stopped) return;
    if (currentVersion() !== version) return stop();
    clearTimeout(timer);
    // Leer al decidir, incluso sin avisos entre pestañas o tras una suspensión.
    last = Math.max(last, lastActivity(version) ?? last);
    const remaining = last + timeout - Date.now();
    if (remaining <= 0) {
      stop();
      if (currentVersion() === version) logout();
    } else {
      timer = setTimeout(check, remaining);
    }
  }

  function visibility() {
    if (page.hidden && trailing !== undefined) flush();
    check();
  }

  function activity() {
    const now = Date.now();
    if (now >= last + timeout) check();
    if (stopped) return;
    last = now;
    if (now >= nextSync) flush();
    else if (trailing === undefined) trailing = setTimeout(flush, nextSync - now);
  }

  events.forEach(event => tab.addEventListener(event, activity, { passive: true }));
  tab.addEventListener('focus', check);
  tab.addEventListener('pageshow', check);
  tab.addEventListener('pagehide', flush);
  page.addEventListener('visibilitychange', visibility);
  check();
  return stop;
}
