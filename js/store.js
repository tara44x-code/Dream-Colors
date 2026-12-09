// Dream Colors — tiny IndexedDB wrapper (saved artworks + own drawings)

const DB_NAME = 'dream-colors';
const DB_VER = 2;
let _db = null;

function open() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('works')) db.createObjectStore('works', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('mine')) db.createObjectStore('mine', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('frames')) {
        const f = db.createObjectStore('frames', { keyPath: 'id', autoIncrement: true });
        f.createIndex('key', 'key');
      }
    };
    req.onsuccess = () => { _db = req.result; resolve(_db); };
    req.onerror = () => reject(req.error);
  });
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export const store = {
  put: (name, value) => tx(name, 'readwrite', (s) => s.put(value)),
  get: (name, key) => tx(name, 'readonly', (s) => s.get(key)),
  del: (name, key) => tx(name, 'readwrite', (s) => s.delete(key)),
  all: (name) => tx(name, 'readonly', (s) => s.getAll())
};

export function workKey(packId, itemId) { return packId + '::' + itemId; }

// ---- time-lapse frames
export function addFrame(key, blob) {
  return tx('frames', 'readwrite', (s) => s.add({ key, blob, t: Date.now() }));
}

export function frameCount(key) {
  return tx('frames', 'readonly', (s) => s.index('key').count(key));
}

export function getFrames(key) {
  return tx('frames', 'readonly', (s) => s.index('key').getAll(key))
    .then((rows) => (rows || []).sort((a, b) => a.id - b.id).map((r) => r.blob));
}

export function clearFrames(key) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction('frames', 'readwrite');
    const req = t.objectStore('frames').index('key').openKeyCursor(IDBKeyRange.only(key));
    req.onsuccess = () => {
      const c = req.result;
      if (c) { t.objectStore('frames').delete(c.primaryKey); c.continue(); }
    };
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  }));
}
