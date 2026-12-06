// The map: offline basemap + every layer that matters for van life, all filterable.
import * as db from '../db.js';
import { esc, icon, toast, fmtDate, el } from '../ui.js';
import { createMap, maplibregl } from '../mapcore.js';
import { CATS, allPois, describe } from '../poi.js';
import { PARKS } from '../data/parks.js';
import { CURATED } from '../data/mustsees.js';
import { getHere, setHere, locateMe, haversineKm, fmtDist } from '../geo.js';
import { getSettings, saveSettings } from '../settings.js';
import { legs, stayNights } from '../stats.js';
import { stayForm, placeForm, addToTrip } from '../forms.js';

const LAYERS = {
  parks: 'National parks', curated: 'Curated must-sees', stays: 'Our stays', places: 'Places visited', driven: 'Routes driven', trips: 'Trip plans',
};
const LAYER_COLORS = { parks: '#2f4a3a', curated: '#f2c14e', stays: '#a8401f', places: '#8c3b4a', driven: '#a8401f', trips: '#2d6e6a' };

const fc = (features) => ({ type: 'FeatureCollection', features });
const pt = (lon, lat, props) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: props });

async function userData() {
  const [stays, places, trips, L] = await Promise.all([db.all('stays'), db.all('places'), db.all('trips'), legs()]);
  return { stays, places, trips, legs: L };
}

function addSourcesAndLayers(map) {
  const empty = fc([]);
  map.addSource('pois', { type: 'geojson', data: empty, cluster: true, clusterRadius: 44, clusterMaxZoom: 10 });
  map.addSource('parks', { type: 'geojson', data: empty });
  map.addSource('curated', { type: 'geojson', data: empty });
  map.addSource('driven', { type: 'geojson', data: empty });
  map.addSource('trips', { type: 'geojson', data: empty });
  map.addSource('stays', { type: 'geojson', data: empty });
  map.addSource('places', { type: 'geojson', data: empty });

  map.addLayer({ id: 'driven-case', type: 'line', source: 'driven', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#3b2416', 'line-width': 6 } });
  map.addLayer({ id: 'driven', type: 'line', source: 'driven', filter: ['==', ['get', 'routed'], true], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#d9622b', 'line-width': 3.5 } });
  map.addLayer({ id: 'driven-est', type: 'line', source: 'driven', filter: ['!=', ['get', 'routed'], true], layout: { 'line-join': 'round' }, paint: { 'line-color': '#d9622b', 'line-width': 3.5, 'line-dasharray': [2, 1.5] } });
  map.addLayer({ id: 'trips-line', type: 'line', source: 'trips', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round' }, paint: { 'line-color': '#2d6e6a', 'line-width': 3.5, 'line-dasharray': [1.5, 1.5] } });
  map.addLayer({ id: 'clusters', type: 'circle', source: 'pois', filter: ['has', 'point_count'], paint: { 'circle-color': '#fbf2dc', 'circle-stroke-color': '#3b2416', 'circle-stroke-width': 2.5, 'circle-radius': ['step', ['get', 'point_count'], 14, 25, 18, 100, 23, 500, 28] } });
  map.addLayer({ id: 'cluster-count', type: 'symbol', source: 'pois', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': '#3b2416' } });
  map.addLayer({ id: 'pois', type: 'symbol', source: 'pois', filter: ['!', ['has', 'point_count']], layout: { 'icon-image': ['concat', 'cat-', ['get', 'cat']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, .55, 14, .85], 'icon-allow-overlap': true, 'symbol-sort-key': ['get', 'sort'] } });
  map.addLayer({ id: 'pois-label', type: 'symbol', source: 'pois', minzoom: 12.5, filter: ['!', ['has', 'point_count']], layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#3b2416', 'text-halo-color': '#fbf2dc', 'text-halo-width': 1.6 } });
  map.addLayer({ id: 'parks', type: 'symbol', source: 'parks', layout: { 'icon-image': 'park', 'icon-size': ['interpolate', ['linear'], ['zoom'], 3, .55, 9, .9], 'icon-allow-overlap': true, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#2f4a3a', 'text-halo-color': '#fbf2dc', 'text-halo-width': 1.8, 'icon-opacity': ['case', ['get', 'visited'], 1, .85] } });
  map.addLayer({ id: 'curated', type: 'symbol', source: 'curated', layout: { 'icon-image': 'curated', 'icon-size': ['interpolate', ['linear'], ['zoom'], 3, .5, 9, .85], 'icon-allow-overlap': true, 'text-field': ['step', ['zoom'], '', 6, ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#3b2416', 'text-halo-color': '#fbf2dc', 'text-halo-width': 1.8 } });
  map.addLayer({ id: 'trips-stops', type: 'symbol', source: 'trips', filter: ['==', ['geometry-type'], 'Point'], layout: { 'icon-image': 'stop', 'icon-size': .75, 'icon-allow-overlap': true, 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#2d6e6a', 'text-halo-color': '#fbf2dc', 'text-halo-width': 1.8 } });
  map.addLayer({ id: 'places', type: 'symbol', source: 'places', layout: { 'icon-image': 'visited', 'icon-size': .7, 'icon-allow-overlap': true } });
  map.addLayer({ id: 'stays', type: 'symbol', source: 'stays', layout: { 'icon-image': 'stay', 'icon-size': ['case', ['get', 'ongoing'], 1, .8], 'icon-allow-overlap': true, 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#a8401f', 'text-halo-color': '#fbf2dc', 'text-halo-width': 1.8 } });
}

async function refreshUser(map, ud) {
  const visitedParks = new Set([...ud.stays, ...ud.places].map(x => x.parkId).filter(Boolean));
  map.getSource('parks').setData(fc(PARKS.map(p => pt(p.lon, p.lat, { kind: 'park', id: p.id, name: p.name, visited: visitedParks.has(p.id) }))));
  map.getSource('curated').setData(fc(CURATED.map(c => pt(c.lon, c.lat, { kind: 'curated', id: c.id, name: c.name }))));
  map.getSource('stays').setData(fc(ud.stays.map(s => pt(s.lon, s.lat, { kind: 'stay', id: s.id, label: s.ongoing ? s.name : '', ongoing: !!s.ongoing }))));
  map.getSource('places').setData(fc(ud.places.map(s => pt(s.lon, s.lat, { kind: 'place', id: s.id, name: s.name }))));
  map.getSource('driven').setData(fc(ud.legs.map(l => ({ type: 'Feature', geometry: l.geometry || { type: 'LineString', coordinates: [[l.from.lon, l.from.lat], [l.to.lon, l.to.lat]] }, properties: { routed: !!l.geometry } }))));
  const tf = [];
  for (const t of ud.trips.filter(t => t.status !== 'done')) {
    const stops = t.stops || [];
    if (t.route?.geometry) tf.push({ type: 'Feature', geometry: t.route.geometry, properties: { trip: t.id } });
    else if (stops.length > 1) tf.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: stops.map(s => [s.lon, s.lat]) }, properties: { trip: t.id } });
    stops.forEach((s, i) => tf.push(pt(s.lon, s.lat, { kind: 'stop', trip: t.id, stop: s.id, label: `${i + 1}. ${s.name}` })));
  }
  map.getSource('trips').setData(fc(tf));
}

function poiFeatures(items, on, tierMin) {
  const feats = [];
  for (const it of items) {
    const cat = it.c.find(c => on.has(c));
    if (!cat) continue;
    if (cat === 'mustsee' && tierMin > 1 && (it.tier || 1) < tierMin) continue;
    feats.push(pt(it.lo, it.la, { kind: 'poi', i: it.i, cat, name: it.n || CATS[cat].label.replace(/s$/, ''), sort: cat === 'mustsee' ? -(it.v || 0) : 0 }));
  }
  return fc(feats);
}

function setLayerVis(map, key, vis) {
  const ids = { parks: ['parks'], curated: ['curated'], stays: ['stays'], places: ['places'], driven: ['driven', 'driven-est', 'driven-case'], trips: ['trips-line', 'trips-stops'] }[key] || [];
  ids.forEach(id => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', vis ? 'visible' : 'none'));
}

// ---------- popups ----------
function popupHtml(kind, data, here, units) {
  const dist = here ? `<span class="tag">${fmtDist(haversineKm(here, data), units)} away</span>` : '';
  const actions = (extra = '') => `<div class="row">${extra}
      <button class="btn sm" data-act="stay">${icon('van')} Stayed here</button>
      <button class="btn sm ghost" data-act="visit">${icon('heart')} Visited</button>
      <button class="btn sm ghost" data-act="trip">${icon('flag')} Add to trip</button>
      <button class="btn sm ghost" data-act="here">${icon('locate')} We're here</button>
      <a class="btn sm ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${data.lat},${data.lon}">Directions</a></div>`;
  if (kind === 'poi') {
    const it = data.it;
    const cats = it.c.map(c => `<span class="tag" style="background:${CATS[c].color};color:#fbf2dc">${esc(CATS[c].label)}</span>`).join(' ');
    const bits = describe(it);
    const link = it.t.website ? `<a href="${esc(it.t.website)}" target="_blank" rel="noopener">website</a>` : '';
    const wiki = it.t.wikipedia ? `<a href="https://${esc(it.t.wikipedia.split(':')[0])}.wikipedia.org/wiki/${esc(encodeURIComponent(it.t.wikipedia.split(':').slice(1).join(':')))}" target="_blank" rel="noopener">Wikipedia</a>` : '';
    return `<div class="pop"><h3>${esc(it.n || CATS[it.c[0]].label)}</h3><div class="row" style="margin:0 0 6px">${cats} ${dist}</div>
      ${it.tier ? `<div class="kv">Crowd rank #${it.rank} ${'★'.repeat(it.tier)}</div>` : ''}
      ${bits.length ? `<div class="kv">${bits.map(esc).join(' · ')}</div>` : ''}
      <div class="kv">${[link, wiki, `<a href="https://www.openstreetmap.org/${{ n: 'node', w: 'way', r: 'relation' }[it.i[0]]}/${it.i.slice(1)}" target="_blank" rel="noopener">OSM</a>`].filter(Boolean).join(' · ')}</div>
      ${actions()}</div>`;
  }
  if (kind === 'park') {
    const p = data.p;
    return `<div class="pop"><span class="eyebrow">National park · ${esc(p.state)}</span><h3>${esc(p.name)}</h3><div class="row" style="margin:0">${dist}${data.visited ? '<span class="tag forest">badge earned</span>' : ''}</div>
      <div class="kv">Established ${p.est}. <a href="https://www.nps.gov/${p.id}/" target="_blank" rel="noopener">nps.gov</a> for alerts & closures.</div>${actions()}</div>`;
  }
  if (kind === 'curated') {
    const c = data.c;
    return `<div class="pop"><span class="eyebrow">Curated must-see · ${esc(c.state)}</span><h3>${esc(c.name)}</h3>${dist}<p class="kv">${esc(c.note)}</p>${actions()}</div>`;
  }
  if (kind === 'stay') {
    const s = data.s;
    return `<div class="pop"><span class="eyebrow">Our stay${s.ongoing ? ' · current' : ''}</span><h3>${esc(s.name)}</h3>
      <div class="kv">${esc(fmtDate(s.start))} · ${stayNights(s)} night${stayNights(s) === 1 ? '' : 's'}${s.cost ? ` · $${s.cost}/night` : ' · free'}${s.source ? ` · via ${esc(s.source)}` : ''}${s.rating ? ` · ${'★'.repeat(s.rating)}` : ''}</div>
      ${s.notes ? `<p class="kv">${esc(s.notes)}</p>` : ''}${s.link ? `<a class="kv" href="${esc(s.link)}" target="_blank" rel="noopener">Listing</a>` : ''}
      <div class="row"><button class="btn sm" data-act="edit-stay">${icon('edit')} Edit</button></div></div>`;
  }
  if (kind === 'place') {
    const s = data.s;
    return `<div class="pop"><span class="eyebrow">Visited</span><h3>${esc(s.name)}</h3><div class="kv">${esc(fmtDate(s.date))}${s.rating ? ` · ${'★'.repeat(s.rating)}` : ''}</div>${s.notes ? `<p class="kv">${esc(s.notes)}</p>` : ''}
      <div class="row"><button class="btn sm" data-act="edit-place">${icon('edit')} Edit</button></div></div>`;
  }
  return '';
}

// ---------- the full map view ----------
export async function render(root, params = {}) {
  root.className = 'view full';
  const s = await getSettings();
  const filt = await db.kget('mapFilters', { cats: ['dump', 'water', 'freecamp', 'parking', 'laundry', 'gym', 'mustsee'], layers: Object.keys(LAYERS), tier: 1 });
  const on = new Set(filt.cats);
  const layersOn = new Set(filt.layers);
  root.innerHTML = `<div class="map-wrap">
    <div class="map" id="map"></div>
    <button class="btn map-toggle" data-panel>${icon('layers')} Filters</button>
    <aside class="map-panel" id="panel">
      <div class="mp-h"><div class="row between"><h2>The Map</h2><button class="btn sm ghost" style="color:var(--paper);border-color:var(--paper)" data-panel>Hide</button></div>
        <div class="map-search" style="margin-top:10px"><input id="q" placeholder="Search parks, spots, places…" autocomplete="off"><div class="results hide" id="qr"></div></div>
      </div>
      <div class="mp-b">
        <div class="eyebrow" style="margin-bottom:8px">Van essentials</div>
        <div class="chips" id="cats"></div>
        <div class="row" style="margin-top:10px"><label class="small" for="tier">Must-sees:</label>
          <select id="tier" style="width:auto;padding:5px 8px"><option value="1">All ranked</option><option value="2">Popular (top 35%)</option><option value="3">Headliners (top 10%)</option></select></div>
        <div class="eyebrow" style="margin:16px 0 8px">Our layers</div>
        <div class="chips" id="lays"></div>
        <div class="eyebrow" style="margin:16px 0 8px">Closest to here</div>
        <ul class="list" id="near"><li class="muted small">…</li></ul>
        <div id="status" class="small muted" style="margin-top:14px"></div>
      </div>
    </aside>
    <div class="map-tools">
      <button class="btn sm" data-tool="locate" title="Use device location">${icon('locate')} Locate</button>
      <button class="btn sm" data-tool="pick" title="Click the map to set where you are">${icon('pin')} Set spot</button>
      <select id="bm" class="btn sm" style="width:auto" title="Basemap"><option value="auto">Basemap: auto</option><option value="offline">Offline files</option><option value="online">Online</option></select>
    </div>
    <div class="map-banner" id="banner"></div>
  </div>`;

  const here = await getHere();
  root.querySelector('#bm').value = s.basemap || 'auto';
  const center = params.lat ? [+params.lon, +params.lat] : here ? [here.lon, here.lat] : undefined;
  const { map, ready, mode, basemaps } = await createMap(root.querySelector('#map'), { center, zoom: params.lat ? 12 : here ? 9 : 3.6, basemap: s.basemap, units: s.units });
  await ready;
  addSourcesAndLayers(map);

  let hereMarker = null;
  const drawHere = (h) => {
    if (hereMarker) hereMarker.remove();
    if (!h) return;
    const m = el(`<div class="pin" style="background:var(--sun)"><span>${icon('van')}</span></div>`);
    hereMarker = new maplibregl.Marker({ element: m, anchor: 'bottom' }).setLngLat([h.lon, h.lat]).addTo(map);
  };
  drawHere(here);

  const pois = await allPois();
  const counts = {};
  for (const it of pois.items) for (const c of it.c) counts[c] = (counts[c] || 0) + 1;

  const catsEl = root.querySelector('#cats');
  catsEl.innerHTML = Object.entries(CATS).map(([k, c]) => `<span class="chip ${on.has(k) ? '' : 'off'}" data-cat="${k}"><span class="dot" style="background:${c.color}"></span>${esc(c.label)} <span class="n">${(counts[k] || 0).toLocaleString()}</span></span>`).join('');
  const laysEl = root.querySelector('#lays');
  laysEl.innerHTML = Object.entries(LAYERS).map(([k, l]) => `<span class="chip ${layersOn.has(k) ? '' : 'off'}" data-lay="${k}"><span class="dot" style="background:${LAYER_COLORS[k]}"></span>${esc(l)}</span>`).join('');
  const tierEl = root.querySelector('#tier');
  tierEl.value = String(filt.tier || 1);

  const save = () => db.kset('mapFilters', { cats: [...on], layers: [...layersOn], tier: +tierEl.value });
  const drawPois = () => map.getSource('pois').setData(poiFeatures(pois.items, on, +tierEl.value));
  drawPois();
  let ud = await userData();
  await refreshUser(map, ud);
  Object.keys(LAYERS).forEach(k => setLayerVis(map, k, layersOn.has(k)));

  catsEl.onclick = e => { const c = e.target.closest('[data-cat]'); if (!c) return; const k = c.dataset.cat; on.has(k) ? on.delete(k) : on.add(k); c.classList.toggle('off'); drawPois(); save(); near(); };
  laysEl.onclick = e => { const c = e.target.closest('[data-lay]'); if (!c) return; const k = c.dataset.lay; layersOn.has(k) ? layersOn.delete(k) : layersOn.add(k); c.classList.toggle('off'); setLayerVis(map, k, layersOn.has(k)); save(); };
  tierEl.onchange = () => { drawPois(); save(); };

  // status / banners
  const banner = root.querySelector('#banner');
  const msgs = [];
  if (mode === 'none') msgs.push(`<b>No basemap available offline.</b> Add a region file in <a href="#/settings">Setup &amp; data</a> so the map works without signal.`);
  if (!pois.regions.length) msgs.push(`<b>No points downloaded yet.</b> Pick the states you're heading to in <a href="#/settings">Setup &amp; data</a> (dump stations, water, gyms and more get saved on this laptop).`);
  if (msgs.length) banner.innerHTML = `<div class="card small" style="padding:10px 14px">${msgs.join('<br>')}</div>`;
  root.querySelector('#status').innerHTML = `Basemap: <b>${mode === 'offline' ? `offline (${basemaps.length} file${basemaps.length === 1 ? '' : 's'})` : mode}</b> · Points from ${pois.regions.length} state${pois.regions.length === 1 ? '' : 's'}${pois.regions.length ? `: ${pois.regions.map(r => r.code).join(', ')}` : ''}. Data © OpenStreetMap contributors.`;

  // nearest list
  let curHere = here;
  const near = () => {
    const ul = root.querySelector('#near');
    if (!curHere) { ul.innerHTML = '<li class="muted small">Set your spot to see what’s closest.</li>'; return; }
    const best = {};
    for (const it of pois.items) {
      for (const c of it.c) {
        if (!on.has(c) || c === 'mustsee') continue;
        const d = haversineKm(curHere, { lat: it.la, lon: it.lo });
        if (!best[c] || d < best[c].d) best[c] = { d, it };
      }
    }
    const rows = Object.entries(best).sort((a, b) => a[1].d - b[1].d);
    ul.innerHTML = rows.length ? rows.map(([c, b]) => `<li class="small" style="cursor:pointer" data-goto="${b.it.la},${b.it.lo}"><span class="legend-dot" style="background:${CATS[c].color}"></span> <b>${esc(CATS[c].label.split(' (')[0])}</b>: ${esc(b.it.n || 'unnamed')} <span class="muted">· ${fmtDist(b.d, s.units)}</span></li>`).join('') : '<li class="muted small">Nothing downloaded near here yet.</li>';
  };
  near();
  root.querySelector('#near').onclick = e => { const li = e.target.closest('[data-goto]'); if (!li) return; const [la, lo] = li.dataset.goto.split(',').map(Number); map.flyTo({ center: [lo, la], zoom: 14 }); };

  // popups
  const popup = new maplibregl.Popup({ maxWidth: '320px', offset: 14 });
  const openPopup = (lngLat, kind, data) => {
    popup.setLngLat(lngLat).setHTML(popupHtml(kind, data, curHere, s.units)).addTo(map);
    const node = popup.getElement();
    node.onclick = async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const name = data.it?.n || data.p?.name || data.c?.name || data.s?.name || 'Spot';
      const base = { name, lat: data.lat, lon: data.lon, parkId: data.p?.id };
      popup.remove();
      const act = b.dataset.act;
      if (act === 'stay') await stayForm(base);
      if (act === 'visit') await placeForm({ ...base, kind: data.p ? 'park' : 'mustsee' });
      if (act === 'trip') await addToTrip(base);
      if (act === 'here') { curHere = await setHere(data.lat, data.lon, name); drawHere(curHere); near(); toast('Location set'); }
      if (act === 'edit-stay') await stayForm(data.s);
      if (act === 'edit-place') await placeForm(data.s);
      ud = await userData(); await refreshUser(map, ud);
    };
  };
  const byId = new Map(pois.items.map(i => [i.i, i]));
  map.on('click', 'pois', e => { const f = e.features[0]; const it = byId.get(f.properties.i); if (it) openPopup(f.geometry.coordinates, 'poi', { it, lat: it.la, lon: it.lo }); });
  map.on('click', 'clusters', async e => { const f = e.features[0]; const z = await map.getSource('pois').getClusterExpansionZoom(f.properties.cluster_id); map.easeTo({ center: f.geometry.coordinates, zoom: z }); });
  map.on('click', 'parks', e => { const f = e.features[0]; const p = PARKS.find(x => x.id === f.properties.id); openPopup(f.geometry.coordinates, 'park', { p, lat: p.lat, lon: p.lon, visited: f.properties.visited }); });
  map.on('click', 'curated', e => { const f = e.features[0]; const c = CURATED.find(x => x.id === f.properties.id); openPopup(f.geometry.coordinates, 'curated', { c, lat: c.lat, lon: c.lon }); });
  map.on('click', 'stays', e => { const f = e.features[0]; const st = ud.stays.find(x => x.id === f.properties.id); openPopup(f.geometry.coordinates, 'stay', { s: st, lat: st.lat, lon: st.lon }); });
  map.on('click', 'places', e => { const f = e.features[0]; const st = ud.places.find(x => x.id === f.properties.id); openPopup(f.geometry.coordinates, 'place', { s: st, lat: st.lat, lon: st.lon }); });
  ['pois', 'clusters', 'parks', 'curated', 'stays', 'places', 'trips-stops'].forEach(l => {
    map.on('mouseenter', l, () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', l, () => { map.getCanvas().style.cursor = ''; });
  });

  // empty-map click: offer actions for any spot (e.g. one you found on iOverlander)
  let picking = false;
  map.on('click', async e => {
    const hits = map.queryRenderedFeatures(e.point, { layers: ['pois', 'clusters', 'parks', 'curated', 'stays', 'places', 'trips-stops'] });
    if (hits.length) return;
    const { lng, lat } = e.lngLat;
    if (picking) {
      picking = false; map.getCanvas().style.cursor = '';
      curHere = await setHere(lat, lng, 'Our spot'); drawHere(curHere); near(); toast('Location set');
      return;
    }
    popup.setLngLat(e.lngLat).setHTML(`<div class="pop"><span class="eyebrow">${lat.toFixed(5)}, ${lng.toFixed(5)}</span><h3>This spot</h3>
      <div class="row"><button class="btn sm" data-act="stay">${icon('van')} Log a stay here</button><button class="btn sm ghost" data-act="visit">${icon('heart')} Visited</button>
      <button class="btn sm ghost" data-act="trip">${icon('flag')} Add to trip</button><button class="btn sm ghost" data-act="here">${icon('locate')} We're here</button></div></div>`).addTo(map);
    popup.getElement().onclick = async ev => {
      const b = ev.target.closest('[data-act]'); if (!b) return;
      popup.remove();
      const base = { name: '', lat, lon: lng };
      if (b.dataset.act === 'stay') await stayForm(base);
      if (b.dataset.act === 'visit') await placeForm(base);
      if (b.dataset.act === 'trip') await addToTrip({ ...base, name: `Stop at ${lat.toFixed(3)}, ${lng.toFixed(3)}` });
      if (b.dataset.act === 'here') { curHere = await setHere(lat, lng, 'Our spot'); drawHere(curHere); near(); toast('Location set'); }
      ud = await userData(); await refreshUser(map, ud);
    };
  });

  // tools
  root.querySelectorAll('[data-panel]').forEach(b => b.onclick = () => root.querySelector('#panel').classList.toggle('collapsed'));
  root.querySelector('[data-tool="locate"]').onclick = async () => {
    try { curHere = await locateMe(); drawHere(curHere); near(); map.flyTo({ center: [curHere.lon, curHere.lat], zoom: 11 }); } catch (e) { toast(e.message, 'err'); }
  };
  root.querySelector('[data-tool="pick"]').onclick = () => { picking = true; map.getCanvas().style.cursor = 'crosshair'; toast('Click the map where you are'); };
  root.querySelector('#bm').onchange = async e => { await saveSettings({ basemap: e.target.value }); location.reload(); };

  // search
  const q = root.querySelector('#q'), qr = root.querySelector('#qr');
  q.oninput = () => {
    const t = q.value.trim().toLowerCase();
    if (t.length < 2) { qr.classList.add('hide'); return; }
    const res = [];
    for (const p of PARKS) if (p.name.toLowerCase().includes(t)) res.push({ name: p.name + ' National Park', sub: p.state, lat: p.lat, lon: p.lon, z: 9 });
    for (const c of CURATED) if (c.name.toLowerCase().includes(t)) res.push({ name: c.name, sub: 'Must-see · ' + c.state, lat: c.lat, lon: c.lon, z: 12 });
    for (const st of ud.stays) if (st.name.toLowerCase().includes(t)) res.push({ name: st.name, sub: 'Our stay · ' + fmtDate(st.start), lat: st.lat, lon: st.lon, z: 13 });
    for (const it of pois.items) { if (res.length > 40) break; if (it.n && it.n.toLowerCase().includes(t)) res.push({ name: it.n, sub: CATS[it.c[0]].label, lat: it.la, lon: it.lo, z: 15 }); }
    const m = t.match(/^(-?\d+(\.\d+)?)[ ,]+(-?\d+(\.\d+)?)$/);
    if (m) res.unshift({ name: `Go to ${m[1]}, ${m[3]}`, sub: 'Coordinates', lat: +m[1], lon: +m[3], z: 14 });
    qr.innerHTML = res.slice(0, 30).map((r, i) => `<button data-i="${i}"><b>${esc(r.name)}</b><br><span class="tiny muted">${esc(r.sub)}</span></button>`).join('') || '<div class="small muted" style="padding:10px">No matches in downloaded data.</div>';
    qr.classList.remove('hide');
    qr.onclick = ev => { const b = ev.target.closest('[data-i]'); if (!b) return; const r = res[+b.dataset.i]; map.flyTo({ center: [r.lon, r.lat], zoom: r.z }); qr.classList.add('hide'); };
  };

  const off = [db.on('stays', async () => { ud = await userData(); refreshUser(map, ud); }), db.on('trips', async () => { ud = await userData(); refreshUser(map, ud); })];
  return () => { off.forEach(f => f()); map.remove(); };
}

// ---------- compact map for the dashboard ----------
export async function mountMiniMap(host, here) {
  host.innerHTML = '<div class="map"></div>';
  const s = await getSettings();
  const { map, ready } = await createMap(host.firstChild, { center: here ? [here.lon, here.lat] : undefined, zoom: here ? 7 : 3.4, controls: false, basemap: s.basemap });
  await ready;
  addSourcesAndLayers(map);
  const ud = await userData();
  await refreshUser(map, ud);
  map.setLayoutProperty('curated', 'visibility', 'visible');
  const pois = await allPois();
  map.getSource('pois').setData(poiFeatures(pois.items, new Set(['dump', 'water', 'freecamp']), 1));
  if (here) {
    const m = el(`<div class="pin" style="background:var(--sun)"><span>${icon('van')}</span></div>`);
    new maplibregl.Marker({ element: m, anchor: 'bottom' }).setLngLat([here.lon, here.lat]).addTo(map);
  }
  const btn = el(`<a class="btn sm" href="#/map" style="position:absolute;top:12px;left:12px;z-index:2">${icon('map')} Open the map</a>`);
  host.appendChild(btn);
  map.on('click', () => { location.hash = '#/map'; });
  return () => map.remove();
}
