// Map engine: MapLibre + offline PMTiles basemaps stored on this device, with an online fallback.
import * as maplibregl from '../vendor/maplibre/maplibre-gl.mjs';
import { CATS } from './poi.js';
import { iconPaths } from './ui.js';
import * as db from './db.js';

export { maplibregl };
const BASE = new URL('.', location.href).href.replace(/js\/$/, '');
const GLYPHS = BASE + 'vendor/glyphs/{fontstack}/{range}.pbf';
const FONT = ['Noto Sans Regular'];

// ---------- PMTiles protocol & OPFS basemap storage ----------
const protocol = new window.pmtiles.Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);
const loaded = new Map(); // name -> {pm, header}

async function basemapDir() {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle('basemaps', { create: true });
}

export async function listBasemaps() {
  if (!navigator.storage?.getDirectory) return [];
  const dir = await basemapDir();
  const out = [];
  for await (const [name, h] of dir.entries()) {
    if (h.kind !== 'file' || !name.endsWith('.pmtiles')) continue;
    const file = await h.getFile();
    let info = loaded.get(name);
    if (!info) {
      try {
        const pm = new window.pmtiles.PMTiles(new window.pmtiles.FileSource(file));
        const header = await pm.getHeader();
        protocol.add(pm);
        info = { pm, header };
        loaded.set(name, info);
      } catch (e) { console.warn('bad basemap', name, e); continue; }
    }
    const h2 = info.header;
    out.push({ name, size: file.size, bounds: [h2.minLon, h2.minLat, h2.maxLon, h2.maxLat], minZoom: h2.minZoom, maxZoom: h2.maxZoom });
  }
  return out;
}

export async function addBasemapFile(file, onProgress = () => {}) {
  if (!file.name.endsWith('.pmtiles')) throw new Error('Pick a .pmtiles file (made by the region script).');
  const est = await navigator.storage.estimate?.();
  if (est && est.quota - est.usage < file.size * 1.05) throw new Error('Not enough browser storage for this file. Free some disk space or pick a smaller region.');
  const dir = await basemapDir();
  const fh = await dir.getFileHandle(file.name, { create: true });
  const w = await fh.createWritable();
  let done = 0;
  const reader = file.stream().getReader();
  for (;;) {
    const { value, done: end } = await reader.read();
    if (end) break;
    await w.write(value);
    done += value.byteLength;
    onProgress(done / file.size);
  }
  await w.close();
  return listBasemaps();
}

export async function removeBasemap(name) {
  const dir = await basemapDir();
  await dir.removeEntry(name);
  loaded.delete(name);
}

// ---------- styles ----------
const PALETTE = {
  background: '#efe0bd', earth: '#f2e4c4', park_a: '#bccb9b', park_b: '#b2c48f', wood_a: '#aebf8d', wood_b: '#a6b985',
  scrub_a: '#d3d6a6', scrub_b: '#cbd09c', glacier: '#f8f4ea', sand: '#ecd39d', beach: '#efd8a3', water: '#8fbcb3',
  hospital: '#ead2b8', industrial: '#e3d4b6', school: '#ead9b5', pedestrian: '#efe2c6', aerodrome: '#e4d6b9', zoo: '#d0d1a0', military: '#e2cfae',
  highway: '#d9622b', highway_casing_early: '#8a3c19', highway_casing_late: '#8a3c19',
  major: '#f2c14e', major_casing_early: '#a1782c', major_casing_late: '#a1782c',
  link: '#f2c14e', link_casing: '#a1782c', minor_a: '#fbf2dc', minor_b: '#fbf2dc', minor_casing: '#cdb994', minor_service: '#f7ecd3', minor_service_casing: '#d3c19e',
  other: '#f4e8cc', railway: '#8c6f55', boundaries: '#8c6f55', buildings: '#e2cfa9',
  city_label: '#3b2416', city_label_halo: '#f4e7c9', subplace_label: '#6b4a33', subplace_label_halo: '#f4e7c9',
  state_label: '#a8401f', state_label_halo: '#f4e7c9', country_label: '#2f4a3a',
  roads_label_major: '#3b2416', roads_label_major_halo: '#fbf2dc', roads_label_minor: '#6b4a33', roads_label_minor_halo: '#fbf2dc',
  ocean_label: '#2d6e6a', address_label: '#6b4a33', address_label_halo: '#f4e7c9',
};

function protomapsLayers(srcName) {
  const B = window.basemaps;
  const flavor = { ...B.namedFlavor('light'), ...PALETTE };
  const layers = B.layers(srcName, flavor, { lang: 'en' });
  return layers
    .filter(l => !['roads_oneway', 'roads_shields', 'pois'].includes(l.id))
    .map(l => {
      const L = { ...l, id: `${srcName}_${l.id}` };
      if (L.layout) {
        L.layout = { ...L.layout };
        delete L.layout['icon-image'];
        if (L.layout['text-font']) L.layout['text-font'] = FONT;
      }
      return L;
    });
}

// OpenMapTiles-schema layers for the keyless OpenFreeMap online basemap, in the same poster palette.
function omtLayers() {
  const s = 'ofm', P = PALETTE;
  const road = (id, filter, color, w, minzoom = 0) => ({ id, type: 'line', source: s, 'source-layer': 'transportation', minzoom, filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 5, w[0], 12, w[1], 18, w[2]] } });
  const label = (id, filter, size, color, halo, minzoom = 0, extra = {}) => ({ id, type: 'symbol', source: s, 'source-layer': 'place', minzoom, filter, layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': FONT, 'text-size': size, ...extra }, paint: { 'text-color': color, 'text-halo-color': halo, 'text-halo-width': 1.6 } });
  return [
    { id: 'ofm_bg', type: 'background', paint: { 'background-color': P.earth } },
    { id: 'ofm_landcover_wood', type: 'fill', source: s, 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': P.wood_a, 'fill-opacity': .7 } },
    { id: 'ofm_landcover_grass', type: 'fill', source: s, 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'wetland']]], paint: { 'fill-color': P.scrub_a, 'fill-opacity': .6 } },
    { id: 'ofm_landcover_sand', type: 'fill', source: s, 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'sand'], paint: { 'fill-color': P.sand } },
    { id: 'ofm_landcover_ice', type: 'fill', source: s, 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'ice'], paint: { 'fill-color': P.glacier } },
    { id: 'ofm_park', type: 'fill', source: s, 'source-layer': 'park', paint: { 'fill-color': P.park_a, 'fill-opacity': .55 } },
    { id: 'ofm_landuse', type: 'fill', source: s, 'source-layer': 'landuse', filter: ['in', ['get', 'class'], ['literal', ['residential', 'commercial', 'industrial']]], paint: { 'fill-color': P.industrial, 'fill-opacity': .5 } },
    { id: 'ofm_water', type: 'fill', source: s, 'source-layer': 'water', paint: { 'fill-color': P.water } },
    { id: 'ofm_waterway', type: 'line', source: s, 'source-layer': 'waterway', paint: { 'line-color': P.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .5, 14, 2] } },
    { id: 'ofm_building', type: 'fill', source: s, 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': P.buildings } },
    { id: 'ofm_boundary_state', type: 'line', source: s, 'source-layer': 'boundary', filter: ['==', ['get', 'admin_level'], 4], paint: { 'line-color': P.boundaries, 'line-dasharray': [3, 2], 'line-width': 1.2 } },
    { id: 'ofm_boundary_country', type: 'line', source: s, 'source-layer': 'boundary', filter: ['==', ['get', 'admin_level'], 2], paint: { 'line-color': P.boundaries, 'line-width': 2 } },
    road('ofm_minor', ['in', ['get', 'class'], ['literal', ['minor', 'service', 'track']]], P.minor_a, [.2, 1.5, 10], 11),
    road('ofm_secondary', ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]], P.minor_a, [.4, 2.5, 14], 8),
    road('ofm_primary_case', ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]], P.major_casing_early, [.8, 5, 20], 5),
    road('ofm_primary', ['in', ['get', 'class'], ['literal', ['primary', 'trunk']]], P.major, [.5, 3.5, 17], 5),
    road('ofm_motorway_case', ['==', ['get', 'class'], 'motorway'], P.highway_casing_early, [1.4, 6, 24]),
    road('ofm_motorway', ['==', ['get', 'class'], 'motorway'], P.highway, [1, 4.5, 20]),
    road('ofm_rail', ['==', ['get', 'class'], 'rail'], P.railway, [.3, 1, 2], 10),
    { id: 'ofm_road_label', type: 'symbol', source: s, 'source-layer': 'transportation_name', minzoom: 12, layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': FONT, 'text-size': 11 }, paint: { 'text-color': P.roads_label_minor, 'text-halo-color': P.roads_label_minor_halo, 'text-halo-width': 1.5 } },
    { id: 'ofm_water_label', type: 'symbol', source: s, 'source-layer': 'water_name', layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': FONT, 'text-size': 12 }, paint: { 'text-color': P.ocean_label, 'text-halo-color': '#f4e7c9', 'text-halo-width': 1 } },
    label('ofm_village', ['in', ['get', 'class'], ['literal', ['village', 'hamlet']]], 11, P.subplace_label, P.subplace_label_halo, 10),
    label('ofm_town', ['==', ['get', 'class'], 'town'], 13, P.city_label, P.city_label_halo, 7),
    label('ofm_city', ['==', ['get', 'class'], 'city'], ['interpolate', ['linear'], ['zoom'], 4, 12, 10, 18], P.city_label, P.city_label_halo, 3),
    label('ofm_state', ['==', ['get', 'class'], 'state'], 13, P.state_label, P.state_label_halo, 3, { 'text-transform': 'uppercase', 'text-letter-spacing': .15 }),
  ];
}

// pref: 'auto' (offline files if you have any, else online), 'online', or 'offline'
export async function buildStyle(pref = 'auto') {
  const bms = await listBasemaps().catch(() => []);
  const sources = {}, layers = [];
  const net = navigator.onLine;
  let mode = pref === 'online' ? (net ? 'online' : (bms.length ? 'offline' : 'none'))
    : pref === 'offline' ? (bms.length ? 'offline' : 'none')
    : (bms.length ? 'offline' : (net ? 'online' : 'none'));
  layers.push({ id: 'bg', type: 'background', paint: { 'background-color': PALETTE.background } });
  if (mode === 'online') {
    sources.ofm = { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' };
    layers.push(...omtLayers());
  } else if (mode === 'offline') {
    bms.forEach((b, i) => {
      const name = 'pm' + i;
      sources[name] = { type: 'vector', url: 'pmtiles://' + b.name, attribution: '<a href="https://protomaps.com" target="_blank">Protomaps</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' };
      layers.push(...protomapsLayers(name).filter(l => l.type !== 'background'));
    });
  }
  return { style: { version: 8, glyphs: GLYPHS, sources, layers }, mode, basemaps: bms };
}

// ---------- marker images ----------
function svgToImage(svg, size) {
  return new Promise((res, rej) => {
    const img = new Image(size, size);
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}
function pinSvg(color, iconName, { ring = '#3b2416', fg = '#fbf2dc', shape = 'circle' } = {}) {
  const ic = `<svg x="13" y="13" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="${fg}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${iconPaths(iconName)}</svg>`;
  const bg = shape === 'diamond'
    ? `<rect x="9" y="9" width="30" height="30" rx="5" transform="rotate(45 24 24)" fill="${color}" stroke="${ring}" stroke-width="3"/>`
    : shape === 'square'
      ? `<rect x="5" y="5" width="38" height="38" rx="9" fill="${color}" stroke="${ring}" stroke-width="3"/>`
      : `<circle cx="24" cy="24" r="19" fill="${color}" stroke="${ring}" stroke-width="3"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">${bg}${ic}</svg>`;
}
export async function addImages(map) {
  const defs = Object.entries(CATS).map(([k, c]) => ['cat-' + k, pinSvg(c.color, c.icon)]);
  defs.push(['park', pinSvg('#2f4a3a', 'tree', { shape: 'square', fg: '#f2c14e' })]);
  defs.push(['curated', pinSvg('#f2c14e', 'star', { shape: 'diamond', fg: '#3b2416' })]);
  defs.push(['stay', pinSvg('#a8401f', 'van', { shape: 'square' })]);
  defs.push(['visited', pinSvg('#8c3b4a', 'heart')]);
  defs.push(['stop', pinSvg('#2d6e6a', 'flag', { shape: 'square' })]);
  await Promise.all(defs.map(async ([id, svg]) => {
    if (map.hasImage(id)) return;
    const img = await svgToImage(svg, 96);
    if (!map.hasImage(id)) map.addImage(id, img, { pixelRatio: 2 });
  }));
}

export function createMap(container, opts = {}) {
  return buildStyle(opts.basemap || 'auto').then(({ style, mode, basemaps }) => {
    const map = new maplibregl.Map({
      container, style,
      center: opts.center || [-98.6, 39.8], zoom: opts.zoom ?? 3.6,
      attributionControl: { compact: true },
      maxPitch: 60,
      transformRequest: (url) => ({ url }),
    });
    if (opts.controls !== false) {
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: opts.units === 'metric' ? 'metric' : 'imperial' }), 'bottom-right');
    }
    const ready = new Promise(res => map.on('load', async () => { await addImages(map); res(); }));
    map.on('styleimagemissing', () => {}); // stay quiet if a style asks for an icon we dropped
    return { map, ready, mode, basemaps };
  });
}

// ---------- OSRM routing (online only), cached on device ----------
export async function routeBetween(points) {
  const key = 'route:' + points.map(p => `${p.lon.toFixed(4)},${p.lat.toFixed(4)}`).join(';');
  const hit = await db.get('cache', key);
  if (hit) return hit.value;
  if (!navigator.onLine) return null;
  const url = `https://router.project-osrm.org/route/v1/driving/${points.map(p => `${p.lon},${p.lat}`).join(';')}?overview=full&geometries=geojson&steps=false`;
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const j = await r.json();
    if (!j.routes?.length) return null;
    const rt = j.routes[0];
    const value = { km: rt.distance / 1000, hours: rt.duration / 3600, legs: rt.legs.map(l => ({ km: l.distance / 1000, hours: l.duration / 3600 })), geometry: simplify(rt.geometry) };
    await db.put('cache', { key, value });
    return value;
  } catch { return null; }
}
// keep stored geometries light: drop points closer than ~100 m
function simplify(g) {
  const out = [];
  let last;
  for (const c of g.coordinates) {
    if (!last || Math.abs(c[0] - last[0]) + Math.abs(c[1] - last[1]) > 0.001) { out.push([+c[0].toFixed(5), +c[1].toFixed(5)]); last = c; }
  }
  const end = g.coordinates[g.coordinates.length - 1];
  if (end && out[out.length - 1] !== end) out.push(end);
  return { type: 'LineString', coordinates: out };
}
