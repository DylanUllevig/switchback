// Daily world bulletin. A scheduled Claude task writes data/news/YYYY-MM-DD.json + latest.json + index.json
// into the repo each morning; GitHub Pages serves them. The app keeps every bulletin it has seen on-device,
// and backfills days you missed while off-grid the next time it's online.
import * as db from './db.js';
import { getSettings } from './settings.js';

const base = () => new URL('.', location.href).href;

export async function syncNews() {
  const s = await getSettings();
  if (!navigator.onLine) return { ok: false, reason: 'offline' };
  try {
    const r = await fetch(new URL(s.newsUrl, base()), { cache: 'no-store' });
    if (!r.ok) throw new Error('No bulletin published yet (' + r.status + ')');
    const latest = await r.json();
    await save(latest);
    // backfill: grab up to 30 recent days we don't have
    try {
      const ir = await fetch(new URL('data/news/index.json', base()), { cache: 'no-store' });
      if (ir.ok) {
        const idx = await ir.json();
        const have = new Set(await db.keys('news'));
        const missing = (idx.dates || []).filter(d => !have.has(d)).slice(0, 30);
        for (const d of missing) {
          const x = await fetch(new URL(`data/news/${d}.json`, base()));
          if (x.ok) await save(await x.json());
        }
      }
    } catch (e) { console.warn('backfill failed', e); }
    await db.kset('newsSynced', Date.now());
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
}

async function save(b) {
  if (!b || !b.date || !Array.isArray(b.items)) return;
  const prev = await db.get('news', b.date);
  await db.put('news', { ...b, id: b.date, read: prev?.read || false });
}

export async function bulletins() {
  const list = await db.all('news');
  return list.sort((a, b) => b.date.localeCompare(a.date));
}

export async function markRead(date) {
  const b = await db.get('news', date);
  if (b && !b.read) { b.read = true; await db.put('news', b); }
}
