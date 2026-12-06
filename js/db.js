// Tiny IndexedDB wrapper. Everything the app knows about you lives here, on this device.
const DB_NAME = 'switchback';
const VERSION = 1;
export const STORES = ['kv', 'stays', 'places', 'trips', 'journal', 'photos', 'expenses', 'fuel', 'maintenance', 'todos', 'pois', 'news', 'cache'];

let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: s === 'kv' || s === 'cache' ? 'key' : 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    fn(t.objectStore(store));
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

function reqP(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export async function all(store) {
  const db = await open();
  return reqP(db.transaction(store).objectStore(store).getAll());
}
export async function get(store, key) {
  const db = await open();
  return reqP(db.transaction(store).objectStore(store).get(key));
}
export async function put(store, obj) {
  if (store !== 'kv' && store !== 'cache' && !obj.id) obj.id = uid();
  if (store !== 'kv' && store !== 'cache') { obj.updated = Date.now(); if (!obj.created) obj.created = obj.updated; }
  await tx(store, 'readwrite', s => s.put(obj));
  emit(store);
  return obj;
}
export async function del(store, key) {
  await tx(store, 'readwrite', s => s.delete(key));
  emit(store);
}
export async function clear(store) {
  await tx(store, 'readwrite', s => s.clear());
  emit(store);
}
export async function bulkPut(store, arr) {
  await tx(store, 'readwrite', s => { for (const o of arr) s.put(o); });
  emit(store);
}
export async function keys(store) {
  const db = await open();
  return reqP(db.transaction(store).objectStore(store).getAllKeys());
}

// key/value helpers
export async function kget(key, fallback = null) {
  const r = await get('kv', key);
  return r ? r.value : fallback;
}
export async function kset(key, value) {
  await tx('kv', 'readwrite', s => s.put({ key, value }));
  emit('kv:' + key);
  emit('kv');
}

// change notifications so views can refresh
const listeners = new Map();
export function on(topic, fn) {
  if (!listeners.has(topic)) listeners.set(topic, new Set());
  listeners.get(topic).add(fn);
  return () => listeners.get(topic).delete(fn);
}
function emit(topic) {
  (listeners.get(topic) || []).forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
}

export async function persist() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch { /* ignore */ }
  return false;
}
