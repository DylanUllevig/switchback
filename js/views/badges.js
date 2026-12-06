import * as db from '../db.js';
import { esc, fmtDate, modal } from '../ui.js';
import { PARKS } from '../data/parks.js';
import { parkBadge, milestoneBadge } from '../badgeart.js';
import { computeStats } from '../stats.js';
import { placeForm } from '../forms.js';
import { subdivisionList } from '../data/regions.js';

const SETS = [
  { label: 'Mighty Five', sub: 'All 5 Utah parks', ids: ['arch', 'brca', 'cany', 'care', 'zion'], color: '#d9622b', glyph: 'UT' },
  { label: 'Golden Nine', sub: 'All 9 California parks', ids: ['chis', 'deva', 'jotr', 'kica', 'lavo', 'pinn', 'redw', 'seki', 'yose'], color: '#e3a72f', glyph: 'CA' },
  { label: 'Desert Rats', sub: 'Big Bend, Saguaro, White Sands, Joshua Tree, Death Valley', ids: ['bibe', 'sagu', 'whsa', 'jotr', 'deva'], color: '#a8401f', glyph: '☼' },
  { label: 'Underground', sub: 'Carlsbad, Mammoth & Wind Cave', ids: ['cave', 'maca', 'wica'], color: '#5a6c8c', glyph: '◐' },
  { label: 'Volcano Club', sub: 'Lassen, Rainier, Crater Lake', ids: ['lavo', 'mora', 'crla'], color: '#8c3b4a', glyph: '▲' },
];

export async function render(root) {
  const st = await computeStats();
  const [stays, places, journal] = await Promise.all([db.all('stays'), db.all('places'), db.all('journal')]);
  const visits = {};
  for (const x of [...stays.map(s => ({ ...s, date: s.start, how: 'stayed' })), ...places.map(p => ({ ...p, how: 'visited' }))]) {
    if (!x.parkId) continue;
    (visits[x.parkId] ||= []).push(x);
  }
  const earned = st.parks;
  const lower48 = subdivisionList('US').filter(s => !['AK', 'HI', 'DC'].includes(s.code)).length;
  const miles = [[100, 'First 100'], [1000, '1K miles'], [5000, '5K miles'], [10000, '10K miles'], [25000, '25K miles']];
  const nights = [[1, 'First night'], [7, 'One week'], [30, 'One month'], [100, '100 nights'], [365, 'One year']];
  const ms = [
    ...nights.map(([n, l]) => ({ label: l, sub: `${n} night${n > 1 ? 's' : ''} in the van`, got: st.nights >= n, prog: Math.min(1, st.nights / n), color: '#2d6e6a', glyph: String(n) })),
    ...miles.map(([n, l]) => ({ label: l, sub: `${n.toLocaleString()} miles`, got: st.miles >= n, prog: Math.min(1, st.miles / n), color: '#d9622b', glyph: n >= 1000 ? n / 1000 + 'K' : String(n) })),
    ...[[5, 'Five states'], [10, 'Ten states'], [25, 'Halfway'], [lower48, 'Lower 48']].map(([n, l]) => ({ label: l, sub: `${n} states`, got: st.states.size >= n, prog: Math.min(1, st.states.size / n), color: '#3f6b4f', glyph: String(n) })),
    { label: 'Free spirits', sub: '10 free nights', got: st.freeNights >= 10, prog: Math.min(1, st.freeNights / 10), color: '#8c3b4a', glyph: '$0' },
    { label: 'Storytellers', sub: '10 journal pages', got: journal.length >= 10, prog: Math.min(1, journal.length / 10), color: '#a1782c', glyph: '✎' },
    ...[[5, 'Park hoppers'], [15, 'Ranger-ish'], [30, 'Halfway parks'], [63, 'All 63']].map(([n, l]) => ({ label: l, sub: `${n} national parks`, got: earned.size >= n, prog: Math.min(1, earned.size / n), color: '#2f4a3a', glyph: String(n) })),
    ...SETS.map(x => { const have = x.ids.filter(i => earned.has(i)).length; return { ...x, got: have === x.ids.length, prog: have / x.ids.length }; }),
  ];

  root.innerHTML = `<div class="row between" style="margin-bottom:18px"><div><span class="eyebrow">Collect them all</span><h1>Badges</h1></div></div>
    <div class="grid">
      <div class="card c-12 forest"><div class="row between"><div><span class="eyebrow">National parks</span><h2 style="color:var(--sun);font-family:var(--display);font-weight:400;font-size:2rem">${earned.size} of ${PARKS.length}</h2></div>
        <div style="flex:1;max-width:520px"><div class="progress" style="border-color:var(--paper)"><i style="width:${earned.size / PARKS.length * 100}%"></i></div>
        <p class="small muted" style="margin:.5em 0 0">Earn a park by logging a stay or a visit inside it. Badges are original art in the spirit of the old park posters (not the official NPS arrowhead, which is trademarked).</p></div></div></div>
      <div class="card c-12"><div class="card-h"><h2>Park badges</h2><span class="small muted">Click any badge for details</span></div>
        <div class="badges">${PARKS.map(p => `<button class="badge ${earned.has(p.id) ? '' : 'locked'}" data-park="${p.id}">${parkBadge(p, { earned: earned.has(p.id) })}<div class="bn">${esc(p.name)}</div><div class="bs">${earned.has(p.id) ? `First: ${esc(fmtDate(visits[p.id]?.map(v => v.date).sort()[0]))}` : esc(p.state)}</div></button>`).join('')}</div></div>
      <div class="card c-12"><div class="card-h"><h2>Milestones</h2><span class="small muted">${ms.filter(m => m.got).length} of ${ms.length} earned</span></div>
        <div class="badges">${ms.map(m => `<div class="badge ${m.got ? '' : 'locked'}" title="${esc(m.sub)}">${milestoneBadge(m, 120)}<div class="bn">${esc(m.label)}</div><div class="bs">${m.got ? esc(m.sub) : `${Math.round(m.prog * 100)}% · ${esc(m.sub)}`}</div></div>`).join('')}</div></div>
    </div>`;

  root.querySelectorAll('[data-park]').forEach(b => b.onclick = async () => {
    const p = PARKS.find(x => x.id === b.dataset.park);
    const v = (visits[p.id] || []).sort((a, c) => a.date.localeCompare(c.date));
    const r = await modal({
      title: p.name,
      body: `<div style="text-align:center">${parkBadge(p, { size: 220 })}</div>
        <p class="small">${esc(p.state)} · established ${p.est} · <a href="https://www.nps.gov/${p.id}/" target="_blank" rel="noopener">nps.gov page</a></p>
        ${v.length ? `<ul class="list">${v.map(x => `<li class="small">${esc(fmtDate(x.date))}: ${x.how} at <b>${esc(x.name)}</b></li>`).join('')}</ul>` : '<p class="muted small">Not visited yet.</p>'}`,
      submit: v.length ? 'Add another visit' : 'Mark visited',
      onSubmit: () => 'visit',
    });
    if (r === 'visit') { await placeForm({ name: p.name + ' National Park', lat: p.lat, lon: p.lon, parkId: p.id, kind: 'park' }); render(root); }
  });
}
