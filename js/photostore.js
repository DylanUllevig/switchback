// Photos live in IndexedDB as resized JPEGs (2048 px long edge) plus a small thumbnail.
import * as db from './db.js';
import { localDate } from './ui.js';

async function resize(file, max, q = 0.85) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return c.convertToBlob({ type: 'image/jpeg', quality: q });
}

export async function addPhotos(files, meta = {}) {
  const out = [];
  for (const f of files) {
    if (!f.type.startsWith('image/')) continue;
    try {
      const [blob, thumb] = await Promise.all([resize(f, 2048), resize(f, 420, 0.75)]);
      const rec = await db.put('photos', { blob, thumb, name: f.name, date: meta.date || localDate(f.lastModified || Date.now()), caption: meta.caption || '', place: meta.place || '', journalId: meta.journalId || null, hidden: false });
      out.push(rec);
    } catch (e) {
      console.warn('Could not read', f.name, e);
    }
  }
  return out;
}

const urls = new Map();
export function thumbUrl(p) {
  if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.thumb || p.blob));
  return urls.get(p.id);
}
export function forgetUrls() { urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); }
