import test from 'node:test';
import assert from 'node:assert/strict';
import { AxiosError } from 'axios';
import { getAccess } from '../src/context/access.js';
import { watchInactivity } from '../src/hooks/inactivity.js';

const token = 'users/token/';
const refresh = token + 'refresh/';
const logout = 'users/logout/';
const profile = { id: 1, groups: ['Staff'] };
let serial = 0;
let shared;
function issue(kind, user = shared.user, version = shared.version) {
  const claims = btoa(JSON.stringify({ user_id: user, session_version: version }));
  return `${kind}.${claims}.test`;
}

function reject(config, status, code) {
  throw new AxiosError('Falló la solicitud', undefined, config, {}, status && {
    status, data: { code }, config,
  });
}

async function client(options = {}) {
  const session = await import('../src/context/customAxios.js?test=' + serial++);
  const api = session.default;
  const calls = [];
  api.defaults.adapter = async config => {
    const { method, url, headers } = config;
    calls.push(url);
    const ok = data => ({ status: 200, config, data });
    if (url === token && method === 'get') {
      return ok({ csrfToken: 'csrf', hasRefresh: options.cookie ?? true });
    }
    if ([refresh, logout, token].includes(url)) {
      assert.equal(headers.Authorization, undefined);
      assert.equal(headers['X-CSRFToken'], 'csrf');
      const body = JSON.parse(config.data);
      if (url === token) {
        if (options.invalid) reject(config, 401);
        shared = { user: body.username === 'B' ? 2 : 1, version: crypto.randomUUID().replaceAll('-', '') };
        return ok({ access: issue('first') });
      }
      if (body.sessionVersion && body.sessionVersion !== shared.version) reject(config, 409);
      if (url === logout) {
        assert.equal(body.sessionVersion, shared.version);
        if (options.offline) reject(config);
        shared = null;
        return ok({});
      }
      const access = issue('second', options.wrongUser, options.wrongVersion);
      await options.wait?.();
      if (options.failure !== undefined) return reject(config, options.failure);
      return ok({ access });
    }
    if (url === 'users/me/') {
      assert.ok(headers.Authorization);
      return ok({ ...profile, id: shared.user });
    }
    return ok(await options.handle(config));
  };
  return { ...session, api, calls, count: url => calls.filter(call => call === url).length };
}

test.beforeEach(() => {
  globalThis.location = { protocol: 'https:' };
  globalThis.window = new EventTarget();
  globalThis.document = new EventTarget();
  shared = { user: 1, version: 'a'.repeat(32) };
  const cookies = new Map();
  Object.defineProperty(document, 'cookie', {
    get: () => [...cookies].map(([key, value]) => key + '=' + value).join('; '),
    set: value => {
      const [key, content] = value.split(';')[0].split('=');
      if (value.includes('Max-Age=0')) cookies.delete(key);
      else cookies.set(key, content);
    },
  });
});

test('público sin cookie, login inválido sin reintento ni credenciales en errores', async () => {
  const c = await client({ cookie: false, invalid: true, handle: config => {
    assert.equal(config.headers.Authorization, undefined);
    if (config.url === 'private') reject(config, 401);
  } });
  assert.equal(await c.recoverSession(), null);
  await c.api.get('public');
  await assert.rejects(c.api.get('private'));
  await assert.rejects(c.signIn('test', 'test'), e =>
    e.response.status === 401 && !e.config && !e.response.config && !e.request);
  assert.equal(c.count(token), 2);
  assert.equal(c.count(refresh), 0);
});

test('recuperación simultánea comparte rotación', async () => {
  const c = await client();
  assert.deepEqual(await Promise.all([c.recoverSession(), c.recoverSession()]), [profile, profile]);
  assert.equal(c.count(refresh), 1);
});

test('401 simultáneos y tardíos, una renovación y una sola escritura efectiva', async () => {
  const slow = Promise.withResolvers();
  let writes = 0;
  const c = await client({ handle: async config => {
    if (config.headers.Authorization === `Bearer ${issue('first')}`) {
      if (config.url === 'slow') await slow.promise;
      reject(config, 401, 'token_not_valid');
    }
    assert.equal(config.headers.Authorization, `Bearer ${issue('second')}`);
    if (config.method === 'post') {
      assert.deepEqual(JSON.parse(config.data), { value: 1 });
      writes++;
    }
  } });
  assert.deepEqual(await c.signIn('test', 'test'), profile);
  const late = c.api.get('slow');
  await Promise.all([c.api.post('write', { value: 1 }), c.api.get('read')]);
  slow.resolve();
  await late;
  assert.equal(writes, 1);
  assert.equal(c.count(refresh), 1);
  for (const url of ['slow', 'read', 'write']) assert.equal(c.count(url), 2);
});

test('403, red y escritura con 401 ambiguo no se repiten. Segundo 401 corta el ciclo', async () => {
  const c = await client({ handle: config => reject(config, { forbidden: 403, write: 401, read: 401 }[config.url]) });
  await c.signIn('test', 'test');
  for (const url of ['forbidden', 'network', 'write']) {
    await assert.rejects(c.api.post(url));
    assert.equal(c.count(url), 1);
  }
  assert.equal(c.count(refresh), 0);
  await assert.rejects(c.api.get('read'));
  assert.equal(c.count(refresh), 1);
  assert.equal(c.count('read'), 2);
});

test('si JWT rechaza también el access nuevo, corta la sesión una sola vez', async () => {
  const c = await client({ handle: config => reject(config, 401, 'token_not_valid') });
  await c.signIn('test', 'test');
  let ended = 0;
  c.onSessionEnd(() => ended++);
  await assert.rejects(c.api.get('read'));
  assert.equal(ended, 1);
  assert.equal(c.count(refresh), 1);
  assert.equal(c.count('read'), 2);
});

test('sólo el rechazo de credenciales en refresh invalida el estado', async () => {
  for (const failure of [401, 403, 503, null]) {
    let ended = 0;
    const c = await client({ failure, handle: config => reject(config, 401) });
    await c.signIn('test', 'test');
    c.onSessionEnd(() => ended++);
    await assert.rejects(c.api.get('read'));
    assert.equal(ended, Number(failure === 401));
    assert.equal(c.count(refresh), 1);
  }
});

test('logout sin conexión, recarga con cookie residual y nuevo login', async () => {
  const c = await client({ offline: true, handle: config => assert.equal(config.headers.Authorization, undefined) });
  await c.signIn('test', 'test');
  await assert.rejects(c.signOut());
  await c.api.get('public');
  const next = await client();
  assert.equal(await next.recoverSession(), null);
  assert.equal(next.calls.length, 0);
  assert.deepEqual(await next.signIn('test', 'test'), profile);
  assert.ok(!document.cookie.includes('tdo_closed'));
});

test('logout espera la rotación y descarta la respuesta pendiente', async () => {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const c = await client({
    wait: () => { started.resolve(); return finish.promise; },
    handle: config => {
      if (config.url === 'private') reject(config, 401);
      assert.equal(config.headers.Authorization, undefined);
    },
  });
  await c.signIn('test', 'test');
  const request = assert.rejects(c.api.get('private'));
  await started.promise;
  const closing = c.signOut();
  assert.equal(c.count(logout), 0);
  finish.resolve();
  await Promise.all([request, closing]);
  await c.api.get('public');
  assert.deepEqual(c.calls.slice(-3), [refresh, logout, 'public']);
  assert.equal(c.count('private'), 1);
});

test('inactividad, limpieza, teclado, mouse, táctil y suspensión', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const minute = 60000;
  let exits = 0;
  let version = 'first';
  const start = () => watchInactivity(() => exits++, 15 * minute, () => version);
  start()();
  start();
  for (const type of ['keydown', 'mousemove', 'touchstart']) {
    t.mock.timers.tick(14 * minute);
    window.dispatchEvent(new Event(type));
  }
  t.mock.timers.tick(15 * minute - 1);
  assert.equal(exits, 0);
  t.mock.timers.tick(1);
  assert.equal(exits, 1);
  version = 'second';
  start();
  t.mock.timers.setTime(Date.now() + 16 * minute);
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('focus'));
  t.mock.timers.tick(20 * minute);
  assert.equal(exits, 2);
});

test('destinos y permisos de los siete perfiles TDO-003C', () => {
  for (const user of [null, { groups: ['Cliente'] }, { groups: [] }, { is_staff: true }]) {
    assert.deepEqual(getAccess(user), { home: '/', isAdmin: false, canManageMessages: false });
  }
  assert.deepEqual(getAccess(profile), { home: '/mensajes', isAdmin: false, canManageMessages: true });
  for (const user of [{ groups: ['Admin'] }, { is_superuser: true }]) {
    assert.deepEqual(getAccess(user), { home: '/admin', isAdmin: true, canManageMessages: true });
  }
});


test('dos pestañas conservan la misma sesión y sincronizan logout por storage', async () => {
  window.localStorage = {
    getItem() { return null; },
    setItem(key) { window.dispatchEvent(Object.assign(new Event('storage'), { key })); },
    removeItem() {},
  };
  const a = await client({ handle: config => assert.ok(config.headers.Authorization) });
  const b = await client();
  await a.signIn('A', 'test');
  let ended = 0;
  const stop = a.onSessionEnd(() => ended++);
  assert.deepEqual(await b.recoverSession(), profile);
  await a.api.get('read');
  assert.equal(ended, 0);
  await b.signOut();
  assert.equal(ended, 1);
  await a.signOut();
  assert.equal(a.count(logout), 0);
  stop();
});

test('BroadcastChannel invalida la pestaña anterior al cambiar de cuenta', async () => {
  const channels = new Set();
  window.BroadcastChannel = class {
    constructor() { channels.add(this); }
    postMessage(message) {
      assert.equal(message, 'changed');
      for (const tab of channels) if (tab !== this) tab.onmessage();
    }
    close() { channels.delete(this); }
  };
  const a = await client();
  const b = await client();
  await a.signIn('A', 'test');
  let ended = 0;
  const stopA = a.onSessionEnd(() => ended++);
  const stopB = b.onSessionEnd(() => {});
  await b.recoverSession();
  assert.equal((await b.signIn('B', 'test')).id, 2);
  assert.equal(ended, 1);
  stopA();
  stopB();
  assert.equal(channels.size, 0);
});

test('H-004 sin eventos: ni reintento de escritura ni respuesta vieja ni logout de B', async () => {
  const gate = Promise.withResolvers();
  const a = await client({ handle: async config => {
    await gate.promise;
    if (config.method === 'post') reject(config, 401, 'token_not_valid');
    return 'anterior';
  } });
  const b = await client();
  await a.signIn('A', 'test');
  await b.recoverSession();
  const write = assert.rejects(a.api.post('write', { value: 1 }), { code: 'ERR_CANCELED' });
  const read = assert.rejects(a.api.get('read'), { code: 'ERR_CANCELED' });
  await b.signOut();
  await b.signIn('B', 'test');
  gate.resolve();
  await Promise.all([write, read]);
  await a.signOut();
  assert.equal(a.count('write'), 1);
  assert.equal(a.count(refresh), 0);
  assert.equal(a.count(logout), 0);
  assert.equal((await (await client()).recoverSession()).id, 2);
});

test('una renovación de otra cuenta o de otro login se descarta incluso sin avisos', async () => {
  for (const mismatch of [{ wrongUser: 2 }, { wrongVersion: 'f'.repeat(32) }]) {
    const a = await client({ ...mismatch, handle: config => reject(config, 401, 'token_not_valid') });
    await a.signIn('A', 'test');
    let ended = 0;
    a.onSessionEnd(() => ended++);
    await assert.rejects(a.api.post('write'), { code: 'ERR_CANCELED' });
    assert.equal(a.count('write'), 1);
    assert.equal(ended, 1);
  }
});

test('logout en otra pestaña con renovación pendiente sin eventos', async () => {
  const gate = Promise.withResolvers();
  const started = Promise.withResolvers();
  const a = await client({
    wait: () => { started.resolve(); return gate.promise; },
    handle: config => reject(config, 401, 'token_not_valid'),
  });
  const b = await client();
  await a.signIn('A', 'test');
  await b.recoverSession();
  const write = assert.rejects(a.api.post('write'), { code: 'ERR_CANCELED' });
  await started.promise;
  await b.signOut();
  gate.resolve();
  await write;
  assert.equal(a.count('write'), 1);
  assert.equal(await a.recoverSession(), null);
});

test('al volver de suspensión se detecta incluso un nuevo login del mismo usuario', async () => {
  const a = await client();
  const b = await client();
  await a.signIn('A', 'test');
  let ended = 0;
  a.onSessionEnd(() => ended++);
  await b.signIn('A', 'test');
  assert.equal(ended, 0);
  window.dispatchEvent(new Event('pageshow'));
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(ended, 1);
  await a.signOut();
  assert.equal(a.count(logout), 0);
});

test('Web Locks ordena la rotación y el cierre entre pestañas', async () => {
  let queue = Promise.resolve();
  window.navigator = { locks: {
    request(name, run) {
      assert.equal(name, 'tdo-session');
      queue = queue.then(run, run);
      return queue;
    },
  } };
  const gate = Promise.withResolvers();
  const started = Promise.withResolvers();
  const a = await client({
    wait: () => { started.resolve(); return gate.promise; },
    handle: config => reject(config, 401),
  });
  const b = await client();
  await a.signIn('A', 'test');
  await b.recoverSession();
  const pending = assert.rejects(a.api.get('read'), { code: 'ERR_CANCELED' });
  await started.promise;
  const closing = b.signOut();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(b.count(logout), 0);
  gate.resolve();
  await Promise.all([pending, closing]);
  assert.equal(b.count(logout), 1);
  assert.equal(shared, null);
});


const minute = 60000;

function clock(t, storage = true) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const saved = new Map();
  let writes = 0;
  if (storage) window.localStorage = {
    getItem: key => saved.get(key) ?? null,
    setItem(key, value) {
      if (key.startsWith('tdo_activity_')) writes++;
      saved.set(key, value);
    },
    removeItem: key => saved.delete(key),
  };
  return {
    tick: minutes => t.mock.timers.tick(minutes * minute),
    sleep: minutes => t.mock.timers.setTime(Date.now() + minutes * minute),
    writes: () => writes,
  };
}

function monitor(session) {
  const tab = new EventTarget();
  tab.localStorage = window.localStorage;
  globalThis.window = tab;
  const exits = [];
  const stop = watchInactivity(() => exits.push(session.signOut()), 15 * minute,
    session.currentSessionVersion);
  return { exits, stop, fire: type => tab.dispatchEvent(new Event(type)) };
}

async function pair() {
  const a = await client();
  const b = await client();
  await a.signIn('A', 'test');
  await b.recoverSession();
  return { a, b, first: monitor(a), second: monitor(b) };
}

test('H-005 sin BroadcastChannel: A activa impide el cierre desde B y sólo hay un logout global', async t => {
  const { tick } = clock(t);
  const { a, b, first, second } = await pair();
  assert.equal(window.BroadcastChannel, undefined);
  tick(14);
  first.fire('mousemove');
  tick(1);
  assert.ok(b.currentSessionVersion());
  tick(13);
  first.fire('keydown');
  tick(14);
  assert.equal(first.exits.length + second.exits.length, 0);
  tick(1);
  await Promise.all([...first.exits, ...second.exits]);
  assert.equal(a.count(logout) + b.count(logout), 1);
  assert.equal(a.currentSessionVersion(), null);
  assert.equal(b.currentSessionVersion(), null);
});

test('actividad alternada con almacenamiento bloqueado y sin canal', async t => {
  const { tick } = clock(t, false);
  const { first, second } = await pair();
  for (const tab of [first, second, first, second]) {
    tick(14);
    tab.fire('touchstart');
  }
  tick(14);
  assert.equal(first.exits.length + second.exits.length, 0);
  tick(1);
  assert.equal(first.exits.length + second.exits.length, 1);
  await Promise.all([...first.exits, ...second.exits]);
});

test('si se agota la cuota, otra pestaña lee la actividad más reciente de la cookie', async t => {
  const { tick } = clock(t);
  const { first, second } = await pair();
  window.localStorage.setItem = () => { throw new DOMException('', 'QuotaExceededError'); };
  tick(12);
  first.fire('keydown');
  tick(3);
  assert.equal(second.exits.length, 0);
  first.stop();
  tick(12);
  assert.equal(second.exits.length, 1);
  await second.exits[0];
  assert.ok(!document.cookie.includes('tdo_activity_'));
});

test('suspensión consulta la actividad de otra pestaña antes de aceptar el primer evento', async t => {
  const { tick, sleep } = clock(t);
  const { first, second } = await pair();
  tick(12);
  first.fire('keydown');
  sleep(6);
  second.fire('pageshow');
  assert.equal(second.exits.length, 0);
  sleep(9);
  second.fire('mousemove');
  assert.equal(second.exits.length, 1);
  await second.exits[0];
});

test('recarga, consultas y renovación automática conservan el plazo original', async t => {
  const { tick } = clock(t);
  const a = await client();
  await a.signIn('A', 'test');
  const before = monitor(a);
  tick(10);
  before.stop();
  const b = await client({ handle: config => {
    if (!config.retried) reject(config, 401);
  } });
  await b.recoverSession();
  const after = monitor(b);
  tick(4);
  await b.api.get('automatic');
  assert.equal(b.count(refresh), 2);
  assert.equal(after.exits.length, 0);
  tick(1);
  assert.equal(after.exits.length, 1);
  await after.exits[0];
});

test('recargar luego del vencimiento no recupera el perfil ni rota la cookie', async t => {
  const { tick } = clock(t);
  const a = await client();
  await a.signIn('A', 'test');
  tick(16);
  const b = await client();
  assert.equal(await b.recoverSession(), null);
  assert.equal(b.count(refresh), 0);
  assert.equal(b.count('users/me/'), 0);
  assert.equal(b.count(logout), 1);
});

test('una pestaña anterior y su sincronización pendiente no prolongan otro login', async t => {
  const { tick } = clock(t);
  const { first, b } = await pair();
  tick(1);
  first.fire('mousemove');
  t.mock.timers.tick(50);
  first.fire('mousemove');
  await b.signIn('B', 'test');
  const active = monitor(b);
  tick(14);
  first.fire('keydown');
  tick(1);
  assert.equal(first.exits.length, 0);
  assert.equal(active.exits.length, 1);
  await active.exits[0];
});

test('cierre manual desde cualquiera cancela los dos temporizadores sin otro logout', async t => {
  const { tick } = clock(t);
  for (const side of ['a', 'b']) {
    const tabs = await pair();
    tick(10);
    await tabs[side].signOut();
    tabs.first.fire('focus');
    tabs.second.fire('pageshow');
    tick(20);
    assert.equal(tabs.first.exits.length + tabs.second.exits.length, 0);
    assert.equal(tabs[side].count(logout), 1);
  }
});

test('limita movimientos, conserva el último al ocultar y limpia la escritura pendiente', async t => {
  const { tick, writes } = clock(t);
  const { first, second } = await pair();
  tick(1);
  const initial = writes();
  for (let i = 0; i < 100; i++) {
    t.mock.timers.tick(5);
    first.fire('mousemove');
  }
  assert.equal(writes() - initial, 1);
  first.fire('pagehide');
  first.stop();
  first.fire('mousemove');
  assert.equal(writes() - initial, 2);
  t.mock.timers.tick(15 * minute - 1);
  assert.equal(second.exits.length, 0);
  t.mock.timers.tick(1);
  assert.equal(second.exits.length, 1);
  await second.exits[0];
  assert.equal(writes() - initial, 2);
});
