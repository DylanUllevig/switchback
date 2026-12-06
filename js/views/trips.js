import * as db from '../db.js';
import { esc, icon, fmtDate, money, toast, confirmBox, modal, num } from '../ui.js';
import { stayForm, placeForm } from '../forms.js';
import { getHere, fmtDist, haversineKm, ROAD_FACTOR, kmToMi } from '../geo.js';
import { getSettings } from '../settings.js';
import { legs, stayNights, stayEnd, routeMissingLegs } from '../stats.js';
import { routeBetween } from '../mapcore.js';
import { PARKS, parkById } from '../data/parks.js';
import { CURATED } from '../data/mustsees.js';
import { allPois } from '../poi.js';

export async function render(root, params) {
  const tab = params.tab || 'stays';
  root.innerHTML = `<div class="row between" style="margin-bottom:18px">
    <div><span class="eyebrow">Where we've been, where we're going</span><h1>Trips & stays</h1></div>
    <div class="tabs">${[['stays', 'Stays'], ['places', 'Places'], ['plan', 'Trip planner'], ['driven', 'Routes driven']].map(([k, l]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  </div><div id="body"></div>`;
  root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { location.hash = '#/trips?tab=' + b.dataset.t; });
  const body = root.querySelector('#body');
  const s = await getSettings();
  const views = { stays, places, plan, driven };
  const draw = () => views[tab](body, s);
  await draw();
  if (params.new === 'stay') {
    const here = await getHere();
    await stayForm(here ? { name: here.source === 'stay' ? '' : '', lat: here.lat, lon: here.lon } : {});
    history.replaceState(null, '', '#/trips?tab=stays');
    draw();
  }
  const off = ['stays', 'places', 'trips'].map(k => db.on(k, draw));
  return () => off.forEach(f => f());
}

async function stays(body, s) {
  const list = (await db.all('stays')).sort((a, b) => b.start.localeCompare(a.start));
  const total = list.reduce((a, x) => a + stayNights(x), 0);
  const paid = list.reduce((a, x) => a + stayNights(x) * (x.cost || 0), 0);
  const free = list.filter(x => !x.cost).reduce((a, x) => a + stayNights(x), 0);
  body.innerHTML = `<div class="grid">
    <div class="card c-12"><div class="stats">
      <div class="stat"><div class="v">${list.length}</div><div class="k">stays logged</div></div>
      <div class="stat"><div class="v">${total}</div><div class="k">nights</div></div>
      <div class="stat"><div class="v">${total ? Math.round(free / total * 100) : 0}%</div><div class="k">free nights</div></div>
      <div class="stat"><div class="v">${money(paid, s.currency)}</div><div class="k">spent on camping</div></div>
      <div class="stat"><div class="v">${total ? money(paid / total, s.currency) : '–'}</div><div class="k">avg per night</div></div>
    </div></div>
    <div class="card c-12"><div class="card-h"><h2>Every place we've slept</h2><div class="row"><a class="btn ghost sm" href="#/map">${icon('map')} Log from map</a><button class="btn" data-new>${icon('plus')} Log a stay</button></div></div>
      ${list.length ? `<table class="t"><thead><tr><th>Spot</th><th>Arrived</th><th class="r">Nights</th><th>Found on</th><th class="r">$/night</th><th>Rating</th><th></th></tr></thead><tbody>
      ${list.map(x => `<tr><td><b>${esc(x.name)}</b>${x.ongoing ? ' <span class="tag rust">here now</span>' : ''}${x.parkId ? ` <span class="tag forest">${esc(parkById[x.parkId]?.name || '')}</span>` : ''}<br><span class="tiny muted">${x.state || ''} ${x.cell ? '· signal: ' + esc(x.cell) : ''}</span></td>
        <td>${esc(fmtDate(x.start))}${!x.ongoing && stayEnd(x) ? `<br><span class="tiny muted">left ${esc(fmtDate(stayEnd(x)))}</span>` : ''}</td><td class="r num">${stayNights(x)}</td>
        <td>${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.source || 'link')}</a>` : esc(x.source || '')}</td>
        <td class="r num">${x.cost ? money(x.cost, s.currency) : '<span class="tag teal">free</span>'}</td><td>${x.rating ? '★'.repeat(x.rating) : ''}</td>
        <td class="r"><a class="btn sm ghost icon" title="Show on map" href="#/map?lat=${x.lat}&lon=${x.lon}">${icon('map')}</a><button class="btn sm ghost icon" data-edit="${x.id}" title="Edit">${icon('edit')}</button></td></tr>`).join('')}
      </tbody></table>` : `<div class="empty">No stays yet. Your first night goes here.</div>`}</div></div>`;
  body.querySelector('[data-new]').onclick = async () => { const h = await getHere(); stayForm(h ? { lat: h.lat, lon: h.lon } : {}); };
  body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => stayForm(list.find(x => x.id === b.dataset.edit)));
}

async function places(body) {
  const list = (await db.all('places')).sort((a, b) => b.date.localeCompare(a.date));
  body.innerHTML = `<div class="card"><div class="card-h"><h2>Places visited</h2><button class="btn" data-new>${icon('plus')} Add place</button></div>
    ${list.length ? `<ul class="list">${list.map(x => `<li class="row between"><div><b>${esc(x.name)}</b> ${x.parkId ? '<span class="tag forest">national park</span>' : `<span class="tag">${esc(x.kind || '')}</span>`} ${x.rating ? '★'.repeat(x.rating) : ''}<br><span class="small muted">${esc(fmtDate(x.date))}${x.notes ? ' · ' + esc(x.notes) : ''}</span></div>
      <div><a class="btn sm ghost icon" href="#/map?lat=${x.lat}&lon=${x.lon}">${icon('map')}</a><button class="btn sm ghost icon" data-edit="${x.id}">${icon('edit')}</button></div></li>`).join('')}</ul>` : '<div class="empty">Tap a park or must-see on the map and hit “Visited”.</div>'}</div>`;
  body.querySelector('[data-new]').onclick = async () => { const h = await getHere(); placeForm(h ? { lat: h.lat, lon: h.lon } : {}); };
  body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => placeForm(list.find(x => x.id === b.dataset.edit)));
}

async function fuelEconomy() {
  const f = (await db.all('fuel')).filter(x => x.odometer > 0).sort((a, b) => a.odometer - b.odometer);
  let miles = 0, gal = 0;
  for (let i = 1; i < f.length; i++) { miles += f[i].odometer - f[i - 1].odometer; gal += +f[i].gallons || 0; }
  const last = (await db.all('fuel')).sort((a, b) => b.date.localeCompare(a.date))[0];
  return { mpg: gal > 0 && miles > 0 ? miles / gal : null, price: last?.price || null };
}

async function plan(body, s) {
  const trips = (await db.all('trips')).sort((a, b) => (a.status === 'done') - (b.status === 'done') || b.created - a.created);
  const econ = await fuelEconomy();
  const mpg = econ.mpg || 15, price = econ.price || 3.6;
  body.innerHTML = `<div class="row between" style="margin-bottom:14px"><p class="muted small" style="margin:0">Add stops here or from any pin on the map. Road routing uses the free OSRM service when online and is saved for offline; offline estimates use straight-line × ${ROAD_FACTOR}. Fuel estimate: ${num(mpg, 1)} mpg${econ.mpg ? ' (your log)' : ' (default until you log fill-ups)'} at ${money(price)}/gal.</p>
    <button class="btn" data-new>${icon('plus')} New trip</button></div>
    <div class="grid">${trips.map(t => tripCard(t, s, mpg, price)).join('') || '<div class="card c-12"><div class="empty">No trips planned yet.</div></div>'}</div>`;
  body.querySelector('[data-new]').onclick = async () => {
    await modal({ title: 'New trip', fields: [{ name: 'name', label: 'Trip name', required: true, full: true, placeholder: 'e.g. Four Corners in October' }, { name: 'notes', label: 'Notes', type: 'textarea', full: true }],
      onSubmit: d => db.put('trips', { name: d.name, notes: d.notes, stops: [], status: 'planned' }) });
  };
  body.querySelectorAll('[data-trip]').forEach(card => {
    const t = trips.find(x => x.id === card.dataset.trip);
    card.onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a, i = +b.dataset.i;
      if (a === 'up' && i > 0) { [t.stops[i - 1], t.stops[i]] = [t.stops[i], t.stops[i - 1]]; t.route = null; }
      if (a === 'down' && i < t.stops.length - 1) { [t.stops[i + 1], t.stops[i]] = [t.stops[i], t.stops[i + 1]]; t.route = null; }
      if (a === 'del') { t.stops.splice(i, 1); t.route = null; }
      if (a === 'done') t.stops[i].done = !t.stops[i].done;
      if (a === 'add') { const p = await pickStop(); if (!p) return; t.stops.push({ id: crypto.randomUUID(), ...p, done: false }); t.route = null; }
      if (a === 'route') {
        if (t.stops.length < 2) return toast('Add at least two stops');
        if (!navigator.onLine) return toast('Routing needs a connection. Using estimates for now.', 'err');
        b.disabled = true; b.textContent = 'Routing…';
        const r = await routeBetween(t.stops);
        if (!r) { toast('Routing service didn’t answer. Try again later.', 'err'); b.disabled = false; return; }
        t.route = r;
      }
      if (a === 'status') t.status = t.status === 'done' ? 'planned' : t.status === 'planned' ? 'active' : 'done';
      if (a === 'delete') { if (await confirmBox('Delete trip?', `Delete “${t.name}” and its stops?`)) { await db.del('trips', t.id); } return; }
      await db.put('trips', t);
    };
  });
}

function tripCard(t, s, mpg, price) {
  const stops = t.stops || [];
  let km = 0, hours = null, routed = !!t.route;
  if (t.route) { km = t.route.km; hours = t.route.hours; }
  else for (let i = 1; i < stops.length; i++) km += haversineKm(stops[i - 1], stops[i]) * ROAD_FACTOR;
  const mi = kmToMi(km);
  const fuel = mi / mpg * price;
  const statusTag = { planned: 'mustard', active: 'rust', done: 'forest' }[t.status] || '';
  return `<div class="card c-6" data-trip="${t.id}">
    <div class="card-h"><div><span class="tag ${statusTag}">${esc(t.status)}</span><h2 style="margin-top:6px">${esc(t.name)}</h2></div>
      <div class="row"><button class="btn sm ghost" data-a="status" title="Cycle status">${t.status === 'done' ? 'Reopen' : t.status === 'planned' ? 'Start' : 'Finish'}</button><button class="btn sm ghost icon" data-a="delete" title="Delete">${icon('trash')}</button></div></div>
    ${t.notes ? `<p class="small muted">${esc(t.notes)}</p>` : ''}
    <div class="stats" style="margin-bottom:10px"><div class="stat"><div class="v">${fmtDist(km, s.units)}</div><div class="k">${routed ? 'by road' : 'estimated'}</div></div>
      <div class="stat"><div class="v">${hours != null ? `${Math.floor(hours)}h ${Math.round((hours % 1) * 60)}m` : `~${Math.round(km / 80)}h`}</div><div class="k">driving</div></div>
      <div class="stat"><div class="v">${money(fuel, s.currency)}</div><div class="k">fuel est.</div></div></div>
    <ol class="list" style="counter-reset:s">${stops.map((x, i) => `<li class="row between"><div class="row" style="gap:8px"><input type="checkbox" ${x.done ? 'checked' : ''} data-a="done" data-i="${i}" title="Done"><div><b style="${x.done ? 'text-decoration:line-through;opacity:.6' : ''}">${i + 1}. ${esc(x.name)}</b>${x.date ? `<br><span class="tiny muted">${esc(fmtDate(x.date))}</span>` : ''}${t.route?.legs?.[i - 1] ? `<br><span class="tiny muted">+${fmtDist(t.route.legs[i - 1].km, s.units)} · ${Math.round(t.route.legs[i - 1].hours * 10) / 10} h</span>` : ''}</div></div>
      <div><button class="btn sm ghost icon" data-a="up" data-i="${i}" title="Move up">↑</button><button class="btn sm ghost icon" data-a="down" data-i="${i}" title="Move down">↓</button><button class="btn sm ghost icon" data-a="del" data-i="${i}" title="Remove">${icon('x')}</button></div></li>`).join('')}</ol>
    <div class="row" style="margin-top:10px"><button class="btn sm" data-a="add">${icon('plus')} Add stop</button><button class="btn sm teal" data-a="route">${icon('route')} ${routed ? 'Re-route' : 'Get road route'}</button>${stops[0] ? `<a class="btn sm ghost" href="#/map?lat=${stops[0].lat}&lon=${stops[0].lon}">${icon('map')} Map</a>` : ''}</div>
  </div>`;
}

async function pickStop() {
  const r = await modal({
    title: 'Add a stop',
    body: `<label class="f">Search parks, must-sees, past stays, downloaded spots<input id="ps" autocomplete="off" placeholder="Start typing…"></label><ul id="pr" class="list" style="max-height:260px;overflow:auto;margin:8px 0 14px"></ul><p class="small muted">Pick a result, or type a custom stop:</p>`,
    fields: [{ name: 'name', label: 'Name' }, { name: 'date', label: 'Planned date', type: 'date' }, { name: 'lat', label: 'Latitude', type: 'number', step: 'any' }, { name: 'lon', label: 'Longitude', type: 'number', step: 'any' }],
    submit: 'Add stop',
    onSubmit: d => {
      if (!d.name || d.lat == null || d.lon == null) throw new Error('Pick a result or fill in name, latitude and longitude.');
      return { name: d.name, lat: +d.lat, lon: +d.lon, date: d.date || '' };
    },
  });
  return r && r.name ? r : null;
}

// wire the stop search box whenever the "Add a stop" modal opens
document.addEventListener('input', e => {
  if (e.target.id !== 'ps') return;
  const t = e.target.value.trim().toLowerCase();
  const pr = document.getElementById('pr');
  if (!pr) return;
  pr.innerHTML = '<li class="small muted">Searching…</li>';
  clearTimeout(window.__psT);
  window.__psT = setTimeout(async () => {
    if (t.length < 2) { pr.innerHTML = ''; return; }
    const pois = await allPois();
    const pool = [
      ...PARKS.map(p => ({ name: p.name + ' National Park', lat: p.lat, lon: p.lon, sub: 'National park' })),
      ...CURATED.map(c => ({ name: c.name, lat: c.lat, lon: c.lon, sub: 'Must-see' })),
      ...(await db.all('stays')).map(x => ({ name: x.name, lat: x.lat, lon: x.lon, sub: 'Past stay' })),
    ];
    const res = pool.filter(x => x.name.toLowerCase().includes(t));
    for (const i of pois.items) { if (res.length > 40) break; if (i.n && i.n.toLowerCase().includes(t)) res.push({ name: i.n, lat: i.la, lon: i.lo, sub: 'Downloaded spot' }); }
    pr.innerHTML = res.slice(0, 30).map((x, k) => `<li class="small" style="cursor:pointer" data-k="${k}"><b>${esc(x.name)}</b> <span class="muted">· ${esc(x.sub)}</span></li>`).join('') || '<li class="small muted">No matches.</li>';
    pr.onclick = ev => {
      const li = ev.target.closest('[data-k]'); if (!li) return;
      const x = res[+li.dataset.k];
      const f = pr.closest('form');
      f.elements.name.value = x.name; f.elements.lat.value = x.lat; f.elements.lon.value = x.lon;
      pr.querySelectorAll('li').forEach(l => l.style.background = '');
      li.style.background = 'var(--sun)';
    };
  }, 150);
});

async function driven(body, s) {
  await routeMissingLegs(6).catch(() => {});
  const L = await legs();
  const totalKm = L.reduce((a, l) => a + l.km, 0);
  body.innerHTML = `<div class="card"><div class="card-h"><div><span class="eyebrow">Built from your stays, in order</span><h2>${fmtDist(totalKm, s.units)} driven</h2></div><a class="btn sm ghost" href="#/map">${icon('map')} See them on the map</a></div>
    ${L.length ? `<table class="t"><thead><tr><th>Date</th><th>From</th><th>To</th><th class="r">Distance</th></tr></thead><tbody>${L.slice().reverse().map(l => `<tr><td>${esc(fmtDate(l.date))}</td><td>${esc(l.from.name)}</td><td>${esc(l.to.name)}</td><td class="r num">${fmtDist(l.km, s.units)} ${l.routed ? '' : '<span class="tag">est.</span>'}</td></tr>`).join('')}</tbody></table>
    <p class="tiny muted">Estimated legs switch to real road distance automatically when you're online.</p>` : '<div class="empty">Log two stays and the drive between them appears here.</div>'}</div>`;
}
