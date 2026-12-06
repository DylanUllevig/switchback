// Backups: everything you've entered, written to a folder you pick (photos as real JPEG files).
import * as db from './db.js';

const DATA_STORES = ['kv', 'stays', 'places', 'trips', 'journal', 'expenses', 'fuel', 'maintenance', 'todos', 'news'];

export async function snapshot() {
  const out = { app: 'switchback', version: 1, exported: new Date().toISOString(), stores: {} };
  for (const s of DATA_STORES) out.stores[s] = await db.all(s);
  const photos = await db.all('photos');
  out.photos = photos.map(({ blob, thumb, ...meta }) => meta);
  return { data: out, photos };
}

export async function backupToFolder() {
  if (!window.showDirectoryPicker) throw new Error('This browser can’t write to folders. Use Edge or Chrome, or download the data file instead.');
  const dir = await window.showDirectoryPicker({ id: 'switchback-backup', mode: 'readwrite', startIn: 'documents' });
  const { data, photos } = await snapshot();
  const stamp = new Date().toISOString().slice(0, 10);
  const sub = await dir.getDirectoryHandle(`switchback-backup-${stamp}`, { create: true });
  await writeFile(sub, 'switchback-data.json', new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const pdir = await sub.getDirectoryHandle('photos', { create: true });
  for (const p of photos) await writeFile(pdir, `${p.id}.jpg`, p.blob);
  await db.kset('lastBackup', Date.now());
  return { folder: sub.name, photos: photos.length };
}

async function writeFile(dir, name, blob) {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(blob);
  await w.close();
}

export async function downloadData() {
  const { data } = await snapshot();
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `switchback-data-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  await db.kset('lastBackup', Date.now());
}

// Restore merges by id (newer "updated" wins), so restoring never deletes anything.
export async function restoreFromFolder() {
  const dir = await window.showDirectoryPicker({ id: 'switchback-backup', mode: 'read' });
  const fh = await dir.getFileHandle('switchback-data.json');
  const data = JSON.parse(await (await fh.getFile()).text());
  let pdir = null;
  try { pdir = await dir.getDirectoryHandle('photos'); } catch { /* data-only backup */ }
  return restore(data, pdir);
}
export async function restoreFromFile(file) { return restore(JSON.parse(await file.text()), null); }

async function restore(data, pdir) {
  if (data.app !== 'switchback') throw new Error('That isn’t a Switchback backup.');
  let n = 0;
  for (const [store, rows] of Object.entries(data.stores || {})) {
    if (!DATA_STORES.includes(store)) continue;
    for (const r of rows) {
      const key = store === 'kv' ? r.key : r.id;
      const cur = await db.get(store, key);
      if (store === 'kv' || !cur || (r.updated || 0) >= (cur.updated || 0)) { await db.bulkPut(store, [r]); n++; }
    }
  }
  let p = 0;
  if (pdir) {
    for (const meta of data.photos || []) {
      if (await db.get('photos', meta.id)) continue;
      try {
        const f = await (await pdir.getFileHandle(`${meta.id}.jpg`)).getFile();
        await db.bulkPut('photos', [{ ...meta, blob: f, thumb: null }]);
        p++;
      } catch { /* missing file */ }
    }
  }
  return { records: n, photos: p };
}
