import * as db from '../db.js';
import { esc, icon, fmtDate, money, today, num, toast } from '../ui.js';
import { getSettings, couple } from '../settings.js';
import { getHere, locateMe, fmtDist, haversineKm } from '../geo.js';
import { getWeather } from '../weather.js';
import { syncNews, bulletins } from '../news.js';
import { computeStats, stayNights, routeMissingLegs } from '../stats.js';
import { posterScene, odometer, gaugesHtml, mountCarousel, weatherNow, weekHtml, alertsHtml } from '../components.js';
import { editTank } from './van.js';
import { mountMiniMap } from './map.js';
import { PARKS } from '../data/parks.js';

export async function render(root) {
  const s = await getSettings();
  const here = await getHere();
  const hour = new Date().getHours();
  const greet = hour < 5 ? 'Night owls' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const st = await computeStats();
  const dayN = st.firstDay ? Math.max(1, Math.round((new Date(today()) - new Date(st.firstDay)) / 86400000) + 1) : null;

  root.innerHTML = `
  <section class="poster">
    ${posterScene()}
    <div class="poster-text">
      <span class="eyebrow">${esc(fmtDate(today(), { weekday: 'long', month: 'long', day: 'numeric' }))}${dayN ? ` · Day ${dayN} on the road` : ''}</span>
      <h1>${greet}, ${esc(couple(s))}</h1>
      <p class="lede">${here ? `Parked near <b>${esc(here.label)}</b>.` : 'Where are we? Set your spot so weather and the map know.'}</p>
      ${here ? '' : `<button class="btn" data-locate>${icon('locate')} Use my location</button> <a class="btn ghost" href="#/map">Pick on map</a>`}
    </div>
  </section>

  <div class="grid">
    <div class="card c-4" id="wx"><div class="card-h"><div><span class="eyebrow">Weather here</span><h2>Today</h2></div><a class="btn sm ghost" href="#/news?tab=weather">7-day</a></div><div data-body><div class="empty">Checking the sky…</div></div></div>
    <div class="card c-4" id="alerts"><div class="card-h"><div><span class="eyebrow">Local alerts</span><h2>Heads-up</h2></div></div><div data-body><div class="empty">…</div></div></div>
    <div class="card c-4 forest">
      <div class="card-h"><div><span class="eyebrow">Miles together</span><h2 style="color:var(--sun)">The odometer</h2></div></div>
      <div style="margin:6px 0 12px">${odometer(st.miles)}</div>
      <p class="tiny muted" style="margin:0 0 12px">${st.milesSource === 'odometer' ? 'From your fuel-log odometer readings.' : st.milesSource === 'routes' ? 'Road distance between your logged stays.' : 'Between logged stays; road distances fill in when online.'}</p>
      <div class="stats">
        <div class="stat" style="background:transparent;border-color:var(--paper)"><div class="v">${num(st.nights)}</div><div class="k" style="color:#d5c7a2">nights</div></div>
        <div class="stat" style="background:transparent;border-color:var(--paper)"><div class="v">${st.parks.size}<span class="small">/${PARKS.length}</span></div><div class="k" style="color:#d5c7a2">parks</div></div>
        <div class="stat" style="background:transparent;border-color:var(--paper)"><div class="v">${st.states.size}</div><div class="k" style="color:#d5c7a2">states</div></div>
        <div class="stat" style="background:transparent;border-color:var(--paper)"><div class="v">${num(st.freeNights)}</div><div class="k" style="color:#d5c7a2">free nights</div></div>
      </div>
    </div>

    <div class="card flush c-8"><div class="mini-map" id="mini"></div></div>
    <div class="card c-4" style="padding:12px">
      <div class="card-h" style="padding:4px 6px 0"><div><span class="eyebrow">Today's snapshots</span><h2>From the road</h2></div><a class="btn sm ghost" href="#/photos">All</a></div>
      <div id="carousel"></div>
    </div>

    <div class="card c-7" id="news"><div class="card-h"><div><span class="eyebrow">World bulletin</span><h2>Top stories</h2></div><a class="btn sm ghost" href="#/news">Full bulletin</a></div><div data-body><div class="empty">Loading…</div></div></div>
    <div class="card c-5"><div class="card-h"><div><span class="eyebrow">${esc(s.vanName)}</span><h2>Tanks & power</h2></div><a class="btn sm ghost" href="#/van">Van</a></div><div id="gauges"></div></div>

    <div class="card c-4" id="stay"></div>
    <div class="card c-4" id="budget"></div>
    <div class="card c-4" id="todo"></div>
  </div>`;

  const cleanups = [];
  root.querySelector('[data-locate]')?.addEventListener('click', async () => {
    try { await locateMe(); toast('Got it. Updating…'); location.reload(); } catch (e) { toast(e.message, 'err'); }
  });

  // weather + alerts
  (async () => {
    const wxEl = root.querySelector('#wx [data-body]'), alEl = root.querySelector('#alerts [data-body]');
    if (!here) { wxEl.innerHTML = alEl.innerHTML = `<div class="empty">Set your location first.</div>`; return; }
    const wx = await getWeather(here, { units: s.units });
    wxEl.innerHTML = weatherNow(wx) + (wx ? `<div style="margin-top:12px">${weekHtml({ ...wx, days: wx.days.slice(1, 5) }, 4)}</div>` : '');
    alEl.innerHTML = alertsHtml(wx, { maxNotes: 3 });
  })();

  // news
  (async () => {
    const el = root.querySelector('#news [data-body]');
    const res = await syncNews();
    const list = await bulletins();
    const b = list[0];
    if (!b) { el.innerHTML = `<div class="empty">${res.reason === 'offline' ? 'No internet connection, and no bulletin saved yet.' : 'No bulletin yet. It appears after the daily news task first runs.'}</div>`; return; }
    el.innerHTML = `${!navigator.onLine ? `<div class="offline-banner">${icon('alert')} No internet connection. Showing the ${esc(fmtDate(b.date))} bulletin.</div>` : ''}
      ${b.sample ? '<p class="tag mustard">Sample layout. Real bulletins start with the first daily run.</p>' : ''}
      ${b.lede ? `<p class="news-why" style="margin-top:0">${esc(b.lede)}</p>` : ''}
      ${b.items.slice(0, 3).map(it => `<div class="news-item"><div class="news-rank">${it.rank}</div><div><h3>${esc(it.title)}</h3><p class="small">${esc(it.summary)}</p></div></div>`).join('')}
      <p class="tiny muted">${esc(fmtDate(b.date, { weekday: 'long', month: 'short', day: 'numeric' }))} · ${list.filter(x => !x.read).length} unread bulletin${list.filter(x => !x.read).length === 1 ? '' : 's'}</p>`;
  })();

  // gauges
  const gEl = root.querySelector('#gauges');
  const drawGauges = async () => { gEl.innerHTML = await gaugesHtml(s); gEl.querySelectorAll('[data-tank]').forEach(b => b.onclick = async () => { await editTank(b.dataset.tank, s); drawGauges(); }); };
  drawGauges();

  // carousel
  mountCarousel(root.querySelector('#carousel'), s.photosPerDay).then(c => cleanups.push(c));

  // mini map
  mountMiniMap(root.querySelector('#mini'), here).then(c => cleanups.push(c)).catch(e => { root.querySelector('#mini').innerHTML = `<div class="empty">Map unavailable: ${esc(e.message)}</div>`; });

  // current stay
  (async () => {
    const el = root.querySelector('#stay');
    const stays = (await db.all('stays')).sort((a, b) => b.start.localeCompare(a.start));
    const cur = stays.find(x => x.ongoing);
    const trips = (await db.all('trips')).filter(t => t.status !== 'done');
    const nextStop = trips.flatMap(t => (t.stops || []).filter(x => !x.done).map(x => ({ ...x, trip: t.name })))[0];
    el.innerHTML = `<div class="card-h"><div><span class="eyebrow">Where we sleep</span><h2>${cur ? esc(cur.name) : 'No active stay'}</h2></div><a class="btn sm" href="#/trips?new=stay">${icon('plus')} Log stay</a></div>
      ${cur ? `<p class="small" style="margin:0">Night ${stayNights(cur) + 1} here · since ${esc(fmtDate(cur.start))}${cur.source ? ` · found on ${esc(cur.source)}` : ''}</p>${cur.notes ? `<p class="small muted">${esc(cur.notes)}</p>` : ''}` : `<p class="small muted">Log tonight's spot (from iOverlander, a BLM pull-off, anywhere) and it shows on the map and counts toward your stats.</p>`}
      ${nextStop ? `<div class="stripe"></div><span class="eyebrow">Next on ${esc(nextStop.trip)}</span><p style="margin:.3em 0 0"><b>${esc(nextStop.name)}</b>${here ? ` · ${fmtDist(haversineKm(here, nextStop), s.units)} away` : ''}</p>` : ''}`;
  })();

  // budget
  (async () => {
    const el = root.querySelector('#budget');
    const m = today().slice(0, 7);
    const ex = (await db.all('expenses')).filter(e => e.date?.startsWith(m));
    const spent = ex.reduce((a, e) => a + (+e.amount || 0), 0);
    const cap = Object.values(s.budget).reduce((a, b) => a + (+b || 0), 0);
    const pct = cap ? Math.min(100, spent / cap * 100) : 0;
    const dim = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
    const pace = cap * (new Date().getDate() / dim);
    el.innerHTML = `<div class="card-h"><div><span class="eyebrow">${esc(fmtDate(today(), { month: 'long' }))}</span><h2>${money(spent, s.currency)} spent</h2></div><a class="btn sm" href="#/money?new=1">${icon('plus')} Expense</a></div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <p class="small" style="margin:.6em 0 0">${cap ? `${money(Math.max(0, cap - spent), s.currency)} left of ${money(cap, s.currency)}. ${spent > pace ? `<b style="color:var(--rust)">${money(spent - pace, s.currency)} ahead of pace.</b>` : `On pace (${money(pace - spent, s.currency)} under).`}` : 'Set a monthly budget in Budget.'}</p>`;
  })();

  // todos + maintenance due
  (async () => {
    const el = root.querySelector('#todo');
    const todos = (await db.all('todos')).filter(t => !t.done).sort((a, b) => (a.prio || 2) - (b.prio || 2)).slice(0, 4);
    const { dueList } = await import('./van.js');
    const due = (await dueList()).filter(d => d.status === 'over' || d.status === 'soon').slice(0, 2);
    el.innerHTML = `<div class="card-h"><div><span class="eyebrow">Van to-dos</span><h2>On the list</h2></div><a class="btn sm ghost" href="#/van">All</a></div>
      ${due.map(d => `<p class="small" style="margin:.2em 0"><span class="tag ${d.status === 'over' ? 'rust' : 'mustard'}">${d.status === 'over' ? 'overdue' : 'due soon'}</span> ${esc(d.name)} <span class="muted">${esc(d.when)}</span></p>`).join('')}
      ${todos.length ? `<ul class="list">${todos.map(t => `<li class="small"><span class="prio" style="background:${['', '#a8401f', '#e3a72f', '#9cc3b7'][t.prio || 2]}"></span> ${esc(t.text)}</li>`).join('')}</ul>` : (due.length ? '' : '<div class="empty">Nothing on the list. Enjoy it.</div>')}`;
  })();

  routeMissingLegs().catch(() => {});
  return () => cleanups.forEach(c => { try { c(); } catch { /* */ } });
}
