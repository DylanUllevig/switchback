// Points of interest: downloaded per state/province from OpenStreetMap (Overpass API), stored on-device.
import * as db from './db.js';
import { COUNTRIES } from './data/regions.js';

export const CATS = {
  dump:      { label: 'Dump stations',      color: '#7a4a2a', icon: 'dump' },
  water:     { label: 'Potable water',      color: '#2d6e6a', icon: 'drop' },
  freecamp:  { label: 'Free / public land camping', color: '#3f6b4f', icon: 'tent' },
  camp:      { label: 'Campgrounds & RV parks', color: '#6b8f4e', icon: 'tent' },
  parking:   { label: 'Overnight parking & rest areas', color: '#5a6c8c', icon: 'parking' },
  gas:       { label: 'Gas stations',       color: '#d9622b', icon: 'fuel' },
  mechanic:  { label: 'Mechanics & tires',  color: '#8c3b4a', icon: 'wrench' },
  laundry:   { label: 'Laundromats',        color: '#4c7fa8', icon: 'wash' },
  shower:    { label: 'Public showers',     color: '#3b8fa0', icon: 'shower' },
  gym:       { label: 'Gyms (our chains)',  color: '#c2410c', icon: 'dumbbell' },
  library:   { label: 'Libraries (wifi)',   color: '#a1782c', icon: 'book' },
  mustsee:   { label: 'Must-sees (crowd-ranked)', color: '#e3a72f', icon: 'star' },
};

const GYM_RE = 'Anytime Fitness|Crunch|Planet Fitness';
export const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

function q(iso, body) {
  return `[out:json][timeout:240];area["ISO3166-2"="${iso}"]->.a;(${body});out center tags;`;
}
const QUERIES = [
  ['essentials', iso => q(iso, `
    nwr["amenity"="sanitary_dump_station"](area.a);
    nwr["amenity"="water_point"](area.a);
    nwr["amenity"="shower"]["access"!="private"](area.a);
    nwr["shop"="laundry"](area.a);
    nwr["amenity"="library"](area.a);
    nwr["leisure"="fitness_centre"]["name"~"${GYM_RE}",i](area.a);
    nwr["leisure"="fitness_centre"]["brand"~"${GYM_RE}",i](area.a);`)],
  ['fuel+repair', iso => q(iso, `
    nwr["amenity"="fuel"](area.a);
    nwr["shop"~"^(car_repair|tyres|caravan)$"](area.a);`)],
  ['overnight', iso => q(iso, `
    nwr["tourism"~"^(camp_site|caravan_site)$"]["access"!~"^(private|no)$"](area.a);
    nwr["amenity"="parking"]["overnight"~"^(yes|limited)$"](area.a);
    nwr["highway"~"^(rest_area|services)$"](area.a);`)],
  ['must-sees', iso => q(iso, `
    nwr["tourism"~"^(attraction|viewpoint)$"]["wikipedia"](area.a);
    nwr["natural"~"^(waterfall|arch|hot_spring|cave_entrance|geyser|rock|stone)$"]["wikipedia"](area.a);`)],
];

const KEEP = ['name', 'brand', 'operator', 'fee', 'charge', 'opening_hours', 'website', 'phone', 'access', 'fuel:diesel', 'fuel:propane', 'fuel:lpg', 'hgv',
  'drinking_water', 'water_point', 'potable', 'toilets', 'shower', 'power_supply', 'maxstay', 'overnight', 'camp_type', 'backcountry', 'self_service',
  'tourism', 'amenity', 'shop', 'highway', 'natural', 'wikipedia', 'wikidata', 'description', 'internet_access', 'reservation', 'capacity', 'sanitary_dump_station', 'addr:city'];

const PUBLIC_LAND = /(bureau of land management|\bblm\b|forest service|usfs|national forest|grassland|army corps|wildlife management|state trust)/i;

export function classify(t) {
  const cats = [];
  if (t.amenity === 'sanitary_dump_station') { cats.push('dump'); if (t.water_point === 'yes') cats.push('water'); }
  if (t.amenity === 'water_point') cats.push('water');
  if (t.amenity === 'shower') cats.push('shower');
  if (t.shop === 'laundry') cats.push('laundry');
  if (t.amenity === 'library') cats.push('library');
  if (t.leisure === 'fitness_centre' || new RegExp(GYM_RE, 'i').test((t.brand || '') + ' ' + (t.name || '')) && t.leisure) cats.push('gym');
  if (t.amenity === 'fuel') cats.push('gas');
  if (/^(car_repair|tyres|caravan)$/.test(t.shop || '')) cats.push('mechanic');
  if (t.tourism === 'camp_site' || t.tourism === 'caravan_site') {
    const free = t.fee === 'no' || /^(wildcamp|non_designated|basic)$/.test(t.camp_type || '') || (PUBLIC_LAND.test(t.operator || '') && t.fee !== 'yes');
    cats.push(free ? 'freecamp' : 'camp');
    if (t.sanitary_dump_station === 'yes' || t['sanitary_dump_station'] === 'customers') cats.push('dump');
  }
  if (t.amenity === 'parking' || t.highway === 'rest_area' || t.highway === 'services') cats.push('parking');
  if ((t.tourism === 'attraction' || t.tourism === 'viewpoint' || t.natural) && t.wikipedia) cats.push('mustsee');
  return [...new Set(cats)];
}

function slim(el) {
  const t = el.tags || {};
  const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
  if (lat == null) return null;
  const cats = classify({ ...t, leisure: t.leisure });
  if (!cats.length) return null;
  const tags = {};
  for (const k of KEEP) if (t[k]) tags[k] = t[k];
  if (t.leisure) tags.leisure = t.leisure;
  return { i: el.type[0] + el.id, n: t.name || t.brand || null, la: +lat.toFixed(6), lo: +lon.toFixed(6), c: cats, t: tags };
}

async function overpass(query, signal) {
  let lastErr;
  for (const url of OVERPASS) {
    try {
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal });
      if (r.status === 429 || r.status === 504) { lastErr = new Error(`Overpass is busy (${r.status}). Try again in a minute.`); continue; }
      if (!r.ok) { lastErr = new Error(`Overpass error ${r.status}`); continue; }
      return await r.json();
    } catch (e) { if (e.name === 'AbortError') throw e; lastErr = e; }
  }
  throw lastErr || new Error('Overpass unavailable');
}

// Download one subdivision. onStep(label, i, n) reports progress.
export async function downloadRegion(country, code, onStep = () => {}, signal) {
  const iso = `${country}-${code}`;
  const byId = new Map();
  for (let i = 0; i < QUERIES.length; i++) {
    const [label, make] = QUERIES[i];
    onStep(label, i, QUERIES.length + 1);
    const data = await overpass(make(iso), signal);
    for (const el of data.elements || []) {
      const s = slim(el);
      if (!s) continue;
      const prev = byId.get(s.i);
      if (prev) prev.c = [...new Set([...prev.c, ...s.c])]; else byId.set(s.i, s);
    }
  }
  const items = [...byId.values()];
  onStep('ranking must-sees', QUERIES.length, QUERIES.length + 1);
  await rankMustSees(items.filter(x => x.c.includes('mustsee')), signal);
  const counts = {};
  for (const it of items) for (const c of it.c) counts[c] = (counts[c] || 0) + 1;
  const rec = { id: iso, country, code, name: COUNTRIES[country]?.subdivisions[code]?.[0] || code, fetched: Date.now(), counts, items };
  await db.put('pois', rec);
  return rec;
}

// Crowd ranking: 12 months of Wikipedia pageviews for the place's article (keyless Wikimedia API).
async function rankMustSees(items, signal) {
  const end = new Date(); end.setDate(1);
  const start = new Date(end); start.setFullYear(start.getFullYear() - 1);
  const ym = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}01`;
  const list = items.slice(0, 400);
  let idx = 0;
  async function worker() {
    while (idx < list.length) {
      const it = list[idx++];
      const m = /^([a-z-]+):(.+)$/.exec(it.t.wikipedia || '');
      if (!m) continue;
      const title = encodeURIComponent(m[2].replace(/ /g, '_'));
      const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${m[1]}.wikipedia/all-access/user/${title}/monthly/${ym(start)}/${ym(end)}`;
      try {
        const r = await fetch(url, { signal });
        if (r.ok) { const j = await r.json(); it.v = (j.items || []).reduce((s, x) => s + x.views, 0); }
      } catch (e) { if (e.name === 'AbortError') throw e; }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
}

let cache = null;
db.on('pois', () => { cache = null; });
export async function allPois() {
  if (cache) return cache;
  const regs = await db.all('pois');
  const items = [];
  for (const r of regs) for (const it of r.items) items.push(it);
  // rank must-sees across everything we've downloaded
  const ms = items.filter(i => i.v).sort((a, b) => b.v - a.v);
  ms.forEach((it, k) => { it.rank = k + 1; it.tier = k < ms.length * 0.1 ? 3 : k < ms.length * 0.35 ? 2 : 1; });
  cache = { regions: regs, items };
  return cache;
}

export async function regionsSummary() {
  const regs = await db.all('pois');
  return regs.map(r => ({ id: r.id, name: r.name, fetched: r.fetched, counts: r.counts, total: r.items.length }));
}

export function describe(it) {
  const t = it.t || {};
  const bits = [];
  if (t.fee === 'no') bits.push('Free'); else if (t.fee === 'yes') bits.push('Fee' + (t.charge ? ` (${t.charge})` : ''));
  if (t.operator) bits.push(t.operator);
  if (t.camp_type) bits.push(t.camp_type.replace(/_/g, ' '));
  if (t.maxstay) bits.push(`Max stay ${t.maxstay}`);
  if (t.drinking_water === 'yes' || t.potable === 'yes') bits.push('Potable water');
  if (t.toilets === 'yes') bits.push('Toilets');
  if (t.shower === 'yes' || t.shower === 'hot') bits.push('Showers');
  if (t['fuel:diesel'] === 'yes') bits.push('Diesel');
  if (t['fuel:propane'] === 'yes' || t['fuel:lpg'] === 'yes') bits.push('Propane');
  if (t.internet_access && t.internet_access !== 'no') bits.push('Wi-Fi');
  if (t.self_service === 'yes') bits.push('Self-service');
  if (t.opening_hours) bits.push(t.opening_hours);
  if (t.highway === 'rest_area') bits.push('Rest area: overnight rules vary by state');
  if (it.v) bits.push(`${Math.round(it.v / 12).toLocaleString()} Wikipedia views/mo`);
  return bits;
}
