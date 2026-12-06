// Central data store: keeps every table in memory, talks to the backend,
// queues writes while offline (IndexedDB outbox) and applies realtime changes.
import { SupabaseBackend } from './backend-supabase.js';
import { LocalBackend } from './backend-local.js';
import { TABLES } from './seed.js';
import { idb } from './idb.js';
import { uuid, debounce } from './util.js';

const listeners = new Set();
const SESSION_KEY = 'borrowit_user';

export const store = {
  backend: null,
  mode: 'supabase',          // 'supabase' | 'local' | 'offline-cache'
  data: Object.fromEntries(TABLES.map((t) => [t, []])),
  byId: Object.fromEntries(TABLES.map((t) => [t, new Map()])),
  online: navigator.onLine,
  realtime: 'connecting',
  pending: 0,
  pendingPhotos: {},
  userId: null,
  bootError: null,
};

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const notify = debounce((info) => listeners.forEach((fn) => fn(info)), 60);
function changed(info = {}) { notify(info); saveSnapshot(); }

function index(table) {
  const m = new Map(); store.data[table].forEach((r) => m.set(r.id, r)); store.byId[table] = m;
}
function setAll(all) {
  TABLES.forEach((t) => { store.data[t] = all[t] || []; index(t); });
}
function upsertLocal(table, row) {
  if (!store.data[table]) return;
  const ex = store.byId[table].get(row.id);
  if (ex) Object.assign(ex, row);
  else { store.data[table].push(row); store.byId[table].set(row.id, row); }
}
function removeLocal(table, id) {
  if (!store.data[table]) return;
  store.data[table] = store.data[table].filter((r) => r.id !== id);
  store.byId[table].delete(id);
}

const saveSnapshot = debounce(() => {
  if (store.mode !== 'supabase') return;
  idb.set('cache', 'snapshot', { at: Date.now(), data: store.data }).catch(() => {});
}, 1500);

// ---------- Boot
export async function boot() {
  const params = new URLSearchParams(location.search);
  const forceLocal = params.get('mode') === 'local' || localStorage.getItem('borrowit_force_local') === '1';
  if (forceLocal) return bootLocal();
  try {
    const be = new SupabaseBackend();
    await be.init();
    const all = await be.loadAll();
    store.backend = be; store.mode = 'supabase';
    setAll(all);
    be.subscribe(onRemote, (s) => { store.realtime = s; changed({ status: true }); });
    afterBoot();
    return { ok: true };
  } catch (e) {
    store.bootError = e;
    if (e.missingSchema) return { ok: false, reason: 'schema', error: e };
    const snap = await idb.get('cache', 'snapshot').catch(() => null);
    if (snap && snap.data) {
      // Offline start: use the last snapshot, queue writes, and reconnect later.
      store.backend = new SupabaseBackend();
      store.mode = 'offline-cache';
      setAll(snap.data);
      afterBoot();
      retryConnect();
      return { ok: true, offline: true };
    }
    return { ok: false, reason: 'network', error: e };
  }
}

export async function bootLocal() {
  const be = new LocalBackend();
  await be.init();
  store.backend = be; store.mode = 'local';
  setAll(await be.loadAll());
  be.subscribe(onRemote, () => { store.realtime = 'SUBSCRIBED'; });
  store.realtime = 'SUBSCRIBED';
  afterBoot();
  return { ok: true };
}

function retryConnect() {
  const attempt = async () => {
    if (store.mode !== 'offline-cache') return;
    try {
      const be = store.backend;
      if (!be.client) await be.init();
      const all = await be.loadAll();
      store.mode = 'supabase';
      setAll(all);
      be.subscribe(onRemote, (s) => { store.realtime = s; changed({ status: true }); });
      await flushOutbox();
      changed({ status: true });
    } catch { setTimeout(attempt, 8000); }
  };
  setTimeout(attempt, 4000);
}

function afterBoot() {
  store.userId = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY) || null;
  if (store.userId && !store.byId.users.get(store.userId)) store.userId = null;
  window.addEventListener('online', () => { store.online = true; changed({ status: true }); flushOutbox().then(refreshAll); });
  window.addEventListener('offline', () => { store.online = false; changed({ status: true }); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) flushOutbox().then(refreshAll); });
  setInterval(() => { flushOutbox(); }, 15000);
  setInterval(() => { refreshAll(); }, 60000);
  // photos taken offline and not uploaded yet: show them from the queued copy
  idb.all('outbox').then((ops) => {
    ops.forEach(({ value: op }) => { if (op.op === 'upload' && op.blob && !store.pendingPhotos[op.path]) store.pendingPhotos[op.path] = URL.createObjectURL(op.blob); });
    if (ops.length) changed({ table: 'photo' });
  }).catch(() => {});
  countPending();
  flushOutbox();
}

let refreshing = false;
export async function refreshAll() {
  if (store.mode !== 'supabase' || refreshing || !navigator.onLine) return;
  refreshing = true;
  try {
    const all = await store.backend.loadAll();
    // keep optimistic rows that are still waiting in the outbox
    const queued = await idb.all('outbox').catch(() => []);
    setAll(all);
    queued.forEach(({ value: op }) => {
      if (op.op === 'insert') op.rows.forEach((r) => upsertLocal(op.table, r));
      if (op.op === 'update') { const r = store.byId[op.table].get(op.id); if (r) Object.assign(r, op.patch); }
      if (op.op === 'remove') removeLocal(op.table, op.id);
    });
    changed({ refresh: true });
  } catch { /* stay on cached data */ } finally { refreshing = false; }
}

function onRemote(evt) {
  if (evt.table === '__photo') { changed({ table: 'photo' }); return; }
  if (!store.data[evt.table]) return;
  if (evt.type === 'DELETE') removeLocal(evt.table, (evt.old || evt.row).id);
  else if (evt.row && evt.row.id) upsertLocal(evt.table, evt.row);
  changed({ table: evt.table, type: evt.type, row: evt.row, remote: true });
}

// ---------- Writes (optimistic, queued when offline)
async function enqueue(op) {
  op.qid = op.qid || `${Date.now()}-${uuid()}`;
  await idb.set('outbox', op.qid, op);
  countPending();
}
async function countPending() {
  try { store.pending = (await idb.keys('outbox')).length; } catch { store.pending = 0; }
  changed({ status: true });
}

async function send(op) {
  const be = store.backend;
  if (op.op === 'insert') return be.insert(op.table, op.rows);
  if (op.op === 'update') return be.update(op.table, op.id, op.patch);
  if (op.op === 'remove') return be.remove(op.table, op.id);
  if (op.op === 'upload') return be.upload(op.path, op.blob);
}

const canSend = () => store.mode === 'local' || (store.mode === 'supabase' && navigator.onLine);

async function run(op) {
  if (!canSend()) { await enqueue(op); return { queued: true }; }
  // keep order: if anything is already queued, queue behind it
  if (store.pending > 0 && store.mode !== 'local') { await enqueue(op); flushOutbox(); return { queued: true }; }
  try { await send(op); return { queued: false }; } catch (e) {
    if (e.network) { await enqueue(op); return { queued: true }; }
    throw e;
  }
}

export async function insert(table, rowOrRows) {
  const rows = (Array.isArray(rowOrRows) ? rowOrRows : [rowOrRows]).map((r) => ({ id: r.id || uuid(), ...r }));
  rows.forEach((r) => upsertLocal(table, r));
  changed({ table, type: 'INSERT', local: true });
  try { return await run({ op: 'insert', table, rows }); } catch (e) {
    rows.forEach((r) => removeLocal(table, r.id)); changed({ table }); throw e;
  }
}

export async function update(table, id, patch) {
  const row = store.byId[table].get(id);
  const before = row ? { ...row } : null;
  if (row) Object.assign(row, patch);
  changed({ table, type: 'UPDATE', local: true });
  try { return await run({ op: 'update', table, id, patch }); } catch (e) {
    if (row && before) { Object.keys(row).forEach((k) => delete row[k]); Object.assign(row, before); }
    changed({ table }); throw e;
  }
}

export async function remove(table, id) {
  removeLocal(table, id);
  changed({ table, type: 'DELETE', local: true });
  return run({ op: 'remove', table, id });
}

export async function uploadPhoto(blob, folder = 'misc') {
  const path = `${folder}/${uuid()}.jpg`;
  store.pendingPhotos[path] = URL.createObjectURL(blob);
  changed({ table: 'photo' });
  run({ op: 'upload', path, blob }).catch(() => {});
  return path;
}

export function photoUrl(path) {
  if (!path) return null;
  return store.pendingPhotos[path] || (store.backend && store.backend.photoUrl(path)) || null;
}

let flushing = false;
export async function flushOutbox() {
  if (flushing || !canSend()) return;
  flushing = true;
  try {
    const ops = (await idb.all('outbox')).sort((a, b) => (a.key < b.key ? -1 : 1));
    for (const { key, value: op } of ops) {
      try { await send(op); await idb.del('outbox', key); } catch (e) {
        if (e.network) break;
        await idb.del('outbox', key);
        listeners.forEach((fn) => fn({ syncError: e, op }));
      }
    }
  } catch { /* ignore */ } finally {
    flushing = false;
    await countPending();
  }
}

// ---------- Session
export function setUser(id) {
  store.userId = id;
  if (id) { sessionStorage.setItem(SESSION_KEY, id); localStorage.setItem(SESSION_KEY, id); }
  else { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); }
  changed({ session: true });
}
export const me = () => (store.userId ? store.byId.users.get(store.userId) : null);
export const get = (table, id) => store.byId[table].get(id);
export const all = (table) => store.data[table];
