// Travel stats derived from stays, places and the fuel log.
import * as db from './db.js';
import { haversineKm, ROAD_FACTOR, kmToMi } from './geo.js';
import { routeBetween } from './mapcore.js';
import { PARKS, parkById } from './data/parks.js';
import { whereIs } from './data/regions.js';
import { today, daysBetween } from './ui.js';

export function nearestPark(lat, lon) {
  let best = null;
  for (const p of PARKS) {
    const d = haversineKm({ lat, lon }, p);
    if (d <= p.r * 1.15 && (!best || d < best.d)) best = { park: p, d };
  }
  return best?.park || null;
}

// chronological legs between stays (the routes you've actually driven)
export async function legs() {
  const stays = (await db.all('stays')).filter(s => s.start).sort((a, b) => a.start.localeCompare(b.start) || (a.created - b.created));
  const out = [];
  for (let i = 1; i < stays.length; i++) {
    const a = stays[i - 1], b = stays[i];
    const key = 'route:' + [a, b].map(p => `${p.lon.toFixed(4)},${p.lat.toFixed(4)}`).join(';');
    const hit = await db.get('cache', key);
    const straight = haversineKm(a, b);
    if (straight < 0.2) continue;
    out.push({ from: a, to: b, date: b.start, km: hit ? hit.value.km : straight * ROAD_FACTOR, routed: !!hit, geometry: hit?.value.geometry || null, key });
  }
  return out;
}

// fetch real road routes for legs we only estimated (online only, polite pace)
let routing = false;
export async function routeMissingLegs(limit = 8) {
  if (routing || !navigator.onLine) return 0;
  routing = true;
  let n = 0;
  try {
    for (const l of await legs()) {
      if (l.routed) continue;
      if (n >= limit) break;
      const r = await routeBetween([l.from, l.to]);
      if (r) n++;
      await new Promise(res => setTimeout(res, 1100));
    }
  } finally { routing = false; }
  return n;
}

export async function computeStats() {
  const t = today();
  const [stays, places, fuel] = await Promise.all([db.all('stays'), db.all('places'), db.all('fuel')]);
  const L = await legs();
  const legKm = L.reduce((s, l) => s + l.km, 0);
  const odos = fuel.map(f => f.odometer).filter(x => x > 0).sort((a, b) => a - b);
  const odoMi = odos.length >= 2 ? odos[odos.length - 1] - odos[0] : 0;
  const legMi = kmToMi(legKm);
  const useOdo = odoMi > legMi;
  let nights = 0, freeNights = 0;
  for (const s of stays) {
    if (!s.start || s.start > t) continue;
    const n = stayNights(s, t);
    nights += n;
    if (!s.cost) freeNights += n;
  }
  const parks = new Set();
  const states = new Set();
  for (const x of [...stays.filter(s => s.start <= t), ...places]) {
    if (x.parkId && parkById[x.parkId]) parks.add(x.parkId);
    const st = x.state || whereIs(x.lat, x.lon)?.code;
    if (st) states.add(st);
  }
  return {
    miles: useOdo ? odoMi : legMi,
    milesSource: useOdo ? 'odometer' : (L.every(l => l.routed) ? 'routes' : 'estimated'),
    legs: L.length,
    nights, freeNights,
    stays: stays.length,
    places: places.length,
    parks, states,
    firstDay: stays.map(s => s.start).filter(Boolean).sort()[0] || null,
  };
}

// A stay is {start, nights} once you've left, or {start, ongoing: true} while you're there.
export function stayNights(s, t = today()) {
  if (!s.start || s.start > t) return 0;
  if (s.ongoing) return Math.max(0, daysBetween(s.start, t));
  return Math.max(0, Number(s.nights) || 0);
}
export function stayEnd(s) {
  if (s.ongoing || !s.start) return null;
  const d = new Date(s.start + 'T12:00:00'); d.setDate(d.getDate() + (Number(s.nights) || 0));
  return d.toISOString().slice(0, 10);
}
