// Tiny IndexedDB key-value helper. Stores: 'outbox' (queued writes), 'photos' (local blobs), 'cache' (last data snapshot).
const DB_NAME = 'borrowit';
const STORES = ['outbox', 'photos', 'cache'];
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      STORES.forEach((s) => { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s); });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result && result.result !== undefined ? result.result : result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export const idb = {
  get: (store, key) => tx(store, 'readonly', (s) => s.get(key)),
  set: (store, key, val) => tx(store, 'readwrite', (s) => { s.put(val, key); }),
  del: (store, key) => tx(store, 'readwrite', (s) => { s.delete(key); }),
  keys: (store) => tx(store, 'readonly', (s) => s.getAllKeys()),
  all: (store) => open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, 'readonly'); const s = t.objectStore(store);
    const out = []; const req = s.openCursor();
    req.onsuccess = () => { const c = req.result; if (c) { out.push({ key: c.key, value: c.value }); c.continue(); } else resolve(out); };
    req.onerror = () => reject(req.error);
  })),
};
