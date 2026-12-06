// Local demo backend: same interface as SupabaseBackend, data kept in this browser.
// Used when ?mode=local is in the URL, or as a fallback when Supabase is not reachable.
import { buildSeed, TABLES } from './seed.js';
import { todayStr, dueAt } from './util.js';
import { idb } from './idb.js';

const KEY = 'borrowit_local_db_v1';

export function resolveMarkers(v) {
  if (Array.isArray(v)) return v.map(resolveMarkers);
  if (v && typeof v === 'object') {
    if ('d' in v && Object.keys(v).length === 1) return todayStr(v.d);
    if ('t' in v && Object.keys(v).length === 1) return new Date(Date.now() + v.t * 3600000).toISOString();
    if ('due' in v && Object.keys(v).length === 1) return dueAt(todayStr(v.due));
    const o = {}; for (const k in v) o[k] = resolveMarkers(v[k]); return o;
  }
  return v;
}

const ACTIVE_BOOKING = ['approved', 'active'];
function overlaps(a, b) { return a.start_date <= b.end_date && b.start_date <= a.end_date; }

export class LocalBackend {
  constructor() { this.name = 'local'; this.isLocal = true; this.db = null; this.cbs = []; this.urls = {}; }

  async init() {
    try { this.db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { this.db = null; }
    if (!this.db) { this.db = resolveMarkers(buildSeed()); this.save(); }
    TABLES.forEach((t) => { if (!this.db[t]) this.db[t] = []; });
    try {
      const photos = await idb.all('photos');
      photos.forEach(({ key, value }) => { this.urls[key] = URL.createObjectURL(value); });
    } catch { /* ignore */ }
    if ('BroadcastChannel' in window) {
      this.bc = new BroadcastChannel('borrowit-local');
      this.bc.onmessage = async (e) => {
        const evt = e.data;
        try { this.db = JSON.parse(localStorage.getItem(KEY)); } catch { /* keep */ }
        if (evt.photo) {
          const blob = await idb.get('photos', evt.photo);
          if (blob) this.urls[evt.photo] = URL.createObjectURL(blob);
          this.cbs.forEach((cb) => cb({ table: '__photo', type: 'UPDATE', row: { path: evt.photo } }));
          return;
        }
        this.cbs.forEach((cb) => cb(evt));
      };
    }
  }

  // Always start a write from the latest saved copy, so two tabs never overwrite each other's changes.
  fresh() { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d) { this.db = d; TABLES.forEach((t) => { if (!this.db[t]) this.db[t] = []; }); } } catch { /* keep */ } }
  save() { localStorage.setItem(KEY, JSON.stringify(this.db)); }
  emit(evt) { if (this.bc) this.bc.postMessage(evt); }

  async loadAll() { return JSON.parse(JSON.stringify(this.db)); }
  async loadTable(t) { return JSON.parse(JSON.stringify(this.db[t] || [])); }

  checkBooking(row) {
    if (!ACTIVE_BOOKING.includes(row.status)) return;
    const clash = this.db.bookings.find((b) => b.id !== row.id && b.item_id === row.item_id && ACTIVE_BOOKING.includes(b.status) && overlaps(b, row));
    if (clash) throw Object.assign(new Error('conflicting key value violates exclusion constraint "bookings_no_overlap"'), { code: '23P01' });
  }

  async insert(table, rows) {
    this.fresh();
    const list = this.db[table];
    for (const r of rows) {
      if (list.some((x) => x.id === r.id)) continue; // idempotent
      if (table === 'bookings') this.checkBooking(r);
      if (table === 'users' && list.some((x) => x.username === r.username)) throw Object.assign(new Error('duplicate key value violates unique constraint "users_username_key"'), { code: '23505' });
      if (table === 'checklists' && list.some((x) => x.booking_id === r.booking_id && x.phase === r.phase)) continue;
      list.push(r);
      this.save();
      this.emit({ table, type: 'INSERT', row: r });
    }
  }

  async update(table, id, patch) {
    this.fresh();
    const row = this.db[table].find((x) => x.id === id);
    if (!row) return;
    const next = { ...row, ...patch };
    if (table === 'bookings') this.checkBooking(next);
    Object.assign(row, patch);
    this.save();
    this.emit({ table, type: 'UPDATE', row: { ...row } });
  }

  async remove(table, id) {
    this.fresh();
    this.db[table] = this.db[table].filter((x) => x.id !== id);
    this.save();
    this.emit({ table, type: 'DELETE', row: {}, old: { id } });
  }

  async upload(path, blob) {
    await idb.set('photos', path, blob);
    this.urls[path] = URL.createObjectURL(blob);
    this.emit({ photo: path });
  }

  photoUrl(path) { return path ? this.urls[path] || null : null; }

  subscribe(cb, onStatus) { this.cbs.push(cb); onStatus && onStatus('SUBSCRIBED'); }
}
