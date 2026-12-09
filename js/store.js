// Dream Colors — tiny IndexedDB wrapper (saved artworks + own drawings)

const DB_NAME = 'dream-colors';
const DB_VER = 1;
let _db = null;

function open() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('works')) db.createObjectStore('works', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('mine')) db.createObjectStore('mine', { keyPath: 'id' });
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
