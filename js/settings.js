import * as db from './db.js';

export const DEFAULTS = {
  names: ['', ''],
  vanName: 'The Van',
  country: 'US',
  units: 'imperial',
  currency: 'USD',
  basemap: 'auto',
  tanks: {
    fresh: { label: 'Fresh water', cap: 30, unit: 'gal', use: 3 },
    grey: { label: 'Grey water', cap: 20, unit: 'gal', use: 2.5 },
    battery: { label: 'House battery', cap: 100, unit: '%', use: 15 },
    propane: { label: 'Propane', cap: 20, unit: 'lb', use: 0.6 },
  },
  budget: { fuel: 600, food: 700, camping: 150, laundry: 40, gym: 60, maintenance: 150, fun: 200, phone: 120, insurance: 150, other: 100 },
  photosPerDay: 2,
  newsUrl: 'data/news/latest.json',
};

let cached = null;
export async function getSettings() {
  if (cached) return cached;
  const s = await db.kget('settings', {});
  cached = deepMerge(structuredClone(DEFAULTS), s || {});
  return cached;
}
export async function saveSettings(patch) {
  const cur = await getSettings();
  cached = deepMerge(cur, patch);
  await db.kset('settings', cached);
  return cached;
}
function deepMerge(a, b) {
  for (const [k, v] of Object.entries(b)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) deepMerge(a[k], v);
    else a[k] = v;
  }
  return a;
}
export function couple(s) {
  const [a, b] = s.names.map(n => n && n.trim()).filter(Boolean).concat([]);
  if (a && b) return `${a} & ${b}`;
  return a || 'you two';
}
