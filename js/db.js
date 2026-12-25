// Acesso ao IndexedDB. Só este módulo fala com o banco.
export const DB_NAME = 'estudo-offline';
export const DB_VERSION = 1;

const STORES = {
  books: { keyPath: 'id' },
  pdfs: { keyPath: 'bookId' },
  pages: { keyPath: ['bookId', 'page'], index: ['bookId', 'bookId'] },
  items: { keyPath: 'id', index: ['bookId', 'bookId'] },
  srs: { keyPath: 'itemId' },
  quizlog: { keyPath: 'id', autoIncrement: true, index: ['bookId', 'bookId'] },
  notes: { keyPath: ['bookId', 'chapter'], index: ['bookId', 'bookId'] },
  reading: { keyPath: 'bookId' },
  meta: { keyPath: 'key' },
};

let dbp = null;

export function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [name, def] of Object.entries(STORES)) {
        if (db.objectStoreNames.contains(name)) continue;
        const st = db.createObjectStore(name, { keyPath: def.keyPath, autoIncrement: !!def.autoIncrement });
        if (def.index) st.createIndex(def.index[0], def.index[1]);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Banco bloqueado por outra aba do app'));
  });
  return dbp;
}

const done = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

export async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let out;
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transação cancelada'));
    Promise.resolve(fn(t)).then(v => { out = v; }, e => { try { t.abort(); } catch (_) {} reject(e); });
  });
}

export async function get(store, key) {
  const db = await open();
  return done(db.transaction(store).objectStore(store).get(key));
}
export async function getAll(store) {
  const db = await open();
  return done(db.transaction(store).objectStore(store).getAll());
}
export async function getByBook(store, bookId) {
  const db = await open();
  return done(db.transaction(store).objectStore(store).index('bookId').getAll(bookId));
}
export async function put(store, value) {
  return tx([store], 'readwrite', t => { t.objectStore(store).put(value); });
}
export async function putMany(store, values) {
  return tx([store], 'readwrite', t => { const s = t.objectStore(store); for (const v of values) s.put(v); });
}
export async function del(store, key) {
  return tx([store], 'readwrite', t => { t.objectStore(store).delete(key); });
}

export async function getMeta(key, fallback = null) {
  const r = await get('meta', key);
  return r ? r.value : fallback;
}
export async function setMeta(key, value) {
  return put('meta', { key, value });
}

// Substitui as tabelas de dados de uma vez (restauração). Tudo ou nada.
export async function replaceAll(dados, tables) {
  return tx(tables, 'readwrite', t => {
    for (const name of tables) {
      const s = t.objectStore(name);
      s.clear();
      for (const row of dados[name] || []) s.put(row);
    }
  });
}

export async function dumpTables(tables) {
  const out = {};
  for (const name of tables) out[name] = await getAll(name);
  return out;
}

export async function wipe() {
  return tx(Object.keys(STORES), 'readwrite', t => { for (const n of Object.keys(STORES)) t.objectStore(n).clear(); });
}
