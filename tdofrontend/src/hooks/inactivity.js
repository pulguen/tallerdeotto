export function watchInactivity(logout, timeout) {
  let deadline = Date.now() + timeout;
  let timer;
  let stopped = false;
  const events = ['mousemove', 'mousedown', 'click', 'scroll', 'keydown', 'touchstart', 'touchmove'];

  function stop() {
    stopped = true;
    clearTimeout(timer);
    events.forEach(event => window.removeEventListener(event, activity));
    window.removeEventListener('focus', check);
    window.removeEventListener('pageshow', check);
    document.removeEventListener('visibilitychange', check);
  }

  function check() {
    if (stopped) return;
    clearTimeout(timer);
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      stop();
      logout();
    } else {
      timer = setTimeout(check, remaining);
    }
  }

  function activity() {
    // El primer evento tras una suspensión puede preceder al temporizador.
    const now = Date.now();
    if (now < deadline) deadline = now + timeout;
    else check();
  }

  events.forEach(event => window.addEventListener(event, activity, { passive: true }));
  window.addEventListener('focus', check);
  window.addEventListener('pageshow', check);
  document.addEventListener('visibilitychange', check);
  check();
  return stop;
}
