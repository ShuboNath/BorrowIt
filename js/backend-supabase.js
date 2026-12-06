import { CONFIG } from './config.js';
import { TABLES } from './seed.js';

function loadScript(src, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    if (window.supabase && window.supabase.createClient) return resolve();
    const s = document.createElement('script');
    const t = setTimeout(() => reject(Object.assign(new Error('Timed out loading Supabase library'), { network: true })), timeoutMs);
    s.src = src; s.async = true;
    s.onload = () => { clearTimeout(t); resolve(); };
    s.onerror = () => { clearTimeout(t); reject(Object.assign(new Error('Could not load Supabase library'), { network: true })); };
    document.head.appendChild(s);
  });
}

function wrapError(error) {
  if (!error) return null;
  const msg = error.message || String(error);
  const network = !navigator.onLine || /fetch|network|load failed|timed out|ECONN|Failed to/i.test(msg);
  return Object.assign(new Error(msg), { code: error.code, details: error.details, hint: error.hint, network });
}

export class SupabaseBackend {
  constructor() { this.name = 'supabase'; this.isLocal = false; this.client = null; this.listeners = []; this.status = 'idle'; }

  async init() {
    await loadScript(CONFIG.SUPABASE_JS);
    this.client = window.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 20 } },
    });
  }

  async loadAll() {
    const out = {};
    const results = await Promise.all(TABLES.map((t) => this.client.from(t).select('*').limit(5000)));
    results.forEach((r, i) => {
      if (r.error) {
        const e = wrapError(r.error);
        if (/relation .* does not exist|Could not find the table/i.test(e.message)) e.missingSchema = true;
        throw e;
      }
      out[TABLES[i]] = r.data || [];
    });
    return out;
  }

  async loadTable(table) {
    const { data, error } = await this.client.from(table).select('*').limit(5000);
    if (error) throw wrapError(error);
    return data || [];
  }

  async insert(table, rows) {
    const { error } = await this.client.from(table).upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw wrapError(error);
  }

  async update(table, id, patch) {
    const { error } = await this.client.from(table).update(patch).eq('id', id);
    if (error) throw wrapError(error);
  }

  async remove(table, id) {
    const { error } = await this.client.from(table).delete().eq('id', id);
    if (error) throw wrapError(error);
  }

  async upload(path, blob) {
    const { error } = await this.client.storage.from(CONFIG.PHOTO_BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: true, cacheControl: '31536000' });
    if (error) throw wrapError(error);
  }

  photoUrl(path) {
    if (!path) return null;
    return `${CONFIG.SUPABASE_URL}/storage/v1/object/public/${CONFIG.PHOTO_BUCKET}/${path}`;
  }

  subscribe(cb, onStatus) {
    const ch = this.client.channel('borrowit-db');
    ch.on('postgres_changes', { event: '*', schema: 'public' }, (p) => {
      cb({ table: p.table, type: p.eventType, row: p.new, old: p.old });
    });
    ch.subscribe((status) => { this.status = status; onStatus && onStatus(status); });
    this.channel = ch;
  }
}
