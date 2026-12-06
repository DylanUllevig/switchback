// Reusable dashboard pieces: poster scene, gauges, carousel, odometer, weather blocks.
import * as db from './db.js';
import { esc, icon, seeded, today, fmtDate, relTime } from './ui.js';
import { wxIcon, alertsSummary, alertGist } from './weather.js';

export function posterScene() {
  return `<svg class="scene" viewBox="0 0 1200 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="psky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7d27a"/><stop offset=".55" stop-color="#f0a94a"/><stop offset="1" stop-color="#d9622b"/></linearGradient></defs>
    <rect width="1200" height="260" fill="url(#psky)"/>
    ${[0, 1, 2, 3, 4].map(i => `<rect y="${40 + i * 22}" width="1200" height="8" fill="#fbf2dc" opacity="${.22 - i * .04}"/>`).join('')}
    <circle cx="930" cy="150" r="78" fill="#fbf2dc"/>
    <circle cx="930" cy="150" r="78" fill="none" stroke="#f2c14e" stroke-width="10" opacity=".7"/>
    <path d="M0 260 L0 170 L120 120 L210 160 L330 90 L450 150 L560 100 L700 165 L820 110 L960 170 L1080 115 L1200 160 L1200 260Z" fill="#a8401f"/>
    <path d="M330 90 L355 105 L345 108 L330 100 L318 110 L308 104Z M820 110 L842 124 L832 126 L820 119 L810 128 L800 122Z" fill="#fbf2dc"/>
    <path d="M0 260 L0 205 L160 175 L300 210 L470 168 L640 205 L800 172 L980 210 L1200 180 L1200 260Z" fill="#8c3b4a"/>
    <path d="M0 260 L0 232 L250 220 L520 238 L800 222 L1200 236 L1200 260Z" fill="#2f4a3a"/>
    ${[60, 95, 1040, 1080, 1120, 1160].map((x, i) => { const h = 46 + (i % 3) * 10; const y = 246; return `<path d="M${x} ${y - h} L${x + h * .3} ${y - h * .45} L${x + h * .16} ${y - h * .45} L${x + h * .36} ${y} L${x - h * .36} ${y} L${x - h * .16} ${y - h * .45} L${x - h * .3} ${y - h * .45}Z" fill="#22382b"/>`; }).join('')}
    <g transform="translate(560 196)">
      <rect x="0" y="0" width="96" height="36" rx="8" fill="#fbf2dc" stroke="#3b2416" stroke-width="3"/>
      <path d="M96 10 L118 18 L118 36 L96 36Z" fill="#f2c14e" stroke="#3b2416" stroke-width="3" stroke-linejoin="round"/>
      <rect x="0" y="14" width="96" height="7" fill="#d9622b"/>
      <rect x="10" y="5" width="22" height="9" rx="2" fill="#9cc3b7" stroke="#3b2416" stroke-width="2"/>
      <rect x="40" y="5" width="22" height="9" rx="2" fill="#9cc3b7" stroke="#3b2416" stroke-width="2"/>
      <circle cx="24" cy="38" r="9" fill="#3b2416"/><circle cx="96" cy="38" r="9" fill="#3b2416"/>
      <circle cx="24" cy="38" r="3.5" fill="#fbf2dc"/><circle cx="96" cy="38" r="3.5" fill="#fbf2dc"/>
    </g>
  </svg>`;
}

// ---------- odometer ----------
export function odometer(n) {
  const s = Math.round(n).toString().padStart(6, '0');
  return `<span class="odometer" aria-label="${Math.round(n)}">${[...s].map((d, i) => `<span class="${i === s.length - 1 ? 'dec' : ''}">${d}</span>`).join('')}</span>`;
}

// ---------- gauges ----------
export function gaugeSvg(frac, color, { reverse = false } = {}) {
  const f = Math.max(0, Math.min(1, frac));
  const a0 = Math.PI, a = Math.PI * (1 - f);
  const R = 60, cx = 80, cy = 78;
  const pt = (ang, r = R) => [cx + r * Math.cos(ang), cy - r * Math.sin(ang)];
  const [x1, y1] = pt(a0), [x2, y2] = pt(a);
  const ticks = [0, .25, .5, .75, 1].map(t => { const ang = Math.PI * (1 - t); const [ax, ay] = pt(ang, R + 10); const [bx, by] = pt(ang, R + 16); return `<path d="M${ax} ${ay} L${bx} ${by}" stroke="#3b2416" stroke-width="3" stroke-linecap="round"/>`; }).join('');
  const warn = reverse ? f > .8 : f < .2;
  const [nx, ny] = pt(a, R - 14);
  return `<svg viewBox="0 0 160 112">
    <path d="M${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx + R} ${cy}" stroke="#ecdcb6" stroke-width="18" fill="none" stroke-linecap="round"/>
    ${f > 0.005 ? `<path d="M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}" stroke="${warn ? '#a8401f' : color}" stroke-width="18" fill="none" stroke-linecap="round"/>` : ''}
    <path d="M${cx - R} ${cy} A${R} ${R} 0 0 1 ${cx + R} ${cy}" stroke="#3b2416" stroke-width="2" fill="none" transform="translate(0 0)" opacity=".0"/>
    ${ticks}
    <path d="M${cx} ${cy} L${nx} ${ny}" stroke="#3b2416" stroke-width="4" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="7" fill="#3b2416"/>
    <text x="${cx}" y="${cy + 28}" text-anchor="middle" font-family="Fraunces, serif" font-weight="800" font-size="17" fill="#3b2416">${Math.round(f * 100)}%</text>
  </svg>`;
}

const TANK_COLORS = { fresh: '#2d6e6a', grey: '#8c6f55', battery: '#e3a72f', propane: '#d9622b' };
// level estimate drifts with your average daily use since the last reading
export function tankState(key, def, reading) {
  if (!reading) return { level: null, frac: 0, est: false };
  const days = (Date.now() - reading.ts) / 86400000;
  let level = reading.level;
  const drift = key === 'battery' ? 0 : def.use * days;
  if (key === 'grey') level = Math.min(def.cap, level + drift);
  else level = Math.max(0, level - drift);
  const frac = level / def.cap;
  const left = key === 'grey' ? (def.cap - level) / (def.use || 1) : level / (def.use || 1);
  return { level, frac, est: drift > 0.05, daysLeft: def.use ? left : null, ts: reading.ts };
}

export async function gaugesHtml(settings) {
  const readings = await db.kget('tanks', {});
  return `<div class="gauges">${Object.entries(settings.tanks).map(([k, def]) => {
    const st = tankState(k, def, readings[k]);
    const sub = st.level == null ? 'tap to set' : `${Math.round(st.level * 10) / 10} / ${def.cap} ${def.unit}${st.daysLeft != null && k !== 'battery' ? ` · ~${Math.max(0, Math.floor(st.daysLeft))}d ${k === 'grey' ? 'to full' : 'left'}` : ''}`;
    return `<button class="gauge" data-tank="${k}" style="border:0;background:transparent;cursor:pointer;font:inherit;color:inherit">
      ${gaugeSvg(st.frac, TANK_COLORS[k] || '#2d6e6a', { reverse: k === 'grey' })}
      <div class="g-label">${esc(def.label)}</div>
      <div class="g-sub">${esc(sub)}${st.est ? ' (est.)' : ''}</div>
    </button>`;
  }).join('')}</div>`;
}

// ---------- photo carousel ----------
export async function dailyPhotos(n) {
  const photos = (await db.all('photos')).filter(p => !p.hidden);
  if (!photos.length) return [];
  const rnd = seeded('photos:' + today());
  const pool = [...photos].sort((a, b) => a.id.localeCompare(b.id));
  const picks = [];
  while (picks.length < Math.min(n, pool.length)) picks.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return picks;
}

export async function mountCarousel(host, n = 2) {
  const picks = await dailyPhotos(n);
  const urls = [];
  if (!picks.length) {
    host.innerHTML = `<div class="carousel"><div class="empty-c"><div>${icon('camera', 'width="40" height="40"')}<p class="display" style="font-size:1.3rem;margin:.4em 0">No photos yet</p><a class="btn sm" href="#/photos">Add some</a></div></div></div>`;
    return () => {};
  }
  host.innerHTML = `<div class="carousel">${picks.map((p, i) => { const u = URL.createObjectURL(p.blob); urls.push(u); return `<img src="${u}" alt="${esc(p.caption || 'Trip photo')}" class="${i === 0 ? 'on' : ''}">`; }).join('')}
    <div class="cap"><span data-cap>${esc(capOf(picks[0]))}</span></div>
    <div class="dots">${picks.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div></div>`;
  let i = 0;
  const imgs = host.querySelectorAll('img'), dots = host.querySelectorAll('.dots i'), cap = host.querySelector('[data-cap]');
  const show = k => { imgs.forEach((im, j) => im.classList.toggle('on', j === k)); dots.forEach((d, j) => d.classList.toggle('on', j === k)); cap.textContent = capOf(picks[k]); };
  const timer = picks.length > 1 ? setInterval(() => { i = (i + 1) % picks.length; show(i); }, 7000) : null;
  host.querySelector('.carousel').onclick = () => { i = (i + 1) % picks.length; show(i); };
  return () => { if (timer) clearInterval(timer); urls.forEach(u => URL.revokeObjectURL(u)); };
}
const capOf = p => [p.caption, p.place, p.date && fmtDate(p.date)].filter(Boolean).join(' · ') || 'From the road';

// ---------- weather blocks ----------
export function weatherNow(wx) {
  if (!wx) return `<div class="empty">No forecast yet. Set your location and connect once.</div>`;
  const d0 = wx.days[0] || {};
  return `<div class="wx-now">
      <div class="wx-icon">${wxIcon(wx.now.kind)}</div>
      <div>
        <div class="wx-temp num">${wx.now.temp}°</div>
        <div><b>${esc(wx.now.short)}</b></div>
        <div class="muted small">${d0.hi != null ? `High ${d0.hi}°` : ''}${d0.lo != null ? ` · Low ${d0.lo}°` : ''} · Wind ${esc(wx.now.wind || '')}</div>
      </div>
    </div>
    <p class="small" style="margin:.8em 0 0">${esc(wx.today.detail)}</p>
    ${wx.stale ? `<p class="tiny muted">Offline: forecast from ${relTime(wx.fetched)}.</p>` : `<p class="tiny muted">${esc(wx.place || '')}${wx.place ? ' · ' : ''}${esc(wx.source)}, updated ${relTime(wx.fetched)}</p>`}`;
}

export function weekHtml(wx, cols = 7) {
  if (!wx) return '';
  return `<div class="wx-week" style="--cols:${cols}">${wx.days.slice(0, 7).map(d => `<div class="wx-day" title="${esc(d.detail || d.day || '')}">
    <div class="d">${esc((d.name || '').slice(0, 3) || fmtDate(d.date, { weekday: 'short' }))}</div>
    ${wxIcon(d.kind)}
    <div class="hi num">${d.hi ?? '–'}°</div><div class="lo num">${d.lo ?? '–'}°</div>
    <div class="tiny muted">${d.pop ? d.pop + '%' : '&nbsp;'}</div>
  </div>`).join('')}</div>`;
}

export function alertsHtml(wx, { full = false, maxNotes = 5 } = {}) {
  if (!wx) return `<div class="empty">Alerts need one connection at your current spot.</div>`;
  const s = alertsSummary(wx.alerts);
  const head = `<p style="margin:0" class="${s.level >= 3 ? '' : ''}"><b>${esc(s.line)}</b></p>`;
  const notes = (wx.notes || []).slice(0, maxNotes).map(n => `<li class="small">${n.level === 'high' ? '<span class="tag rust">heads up</span> ' : ''}${esc(n.text)}</li>`).join('');
  const list = (s.sorted || []).map(a => {
    const g = alertGist(a);
    return `<details class="alert sev-${esc(a.severity)}" ${full ? '' : ''}>
      <summary>${esc(a.event)} <span class="tag">${esc(a.severity)}</span></summary>
      ${g.when ? `<p class="small"><b>When:</b> ${esc(g.when)}</p>` : ''}
      ${g.impacts ? `<p class="small"><b>Impacts:</b> ${esc(g.impacts)}</p>` : ''}
      ${full ? `<pre>${esc(a.description)}${a.instruction ? '\n\n' + esc(a.instruction) : ''}</pre><p class="tiny muted">${esc(a.sender || '')} · ${esc(a.area || '')}</p>` : ''}
    </details>`;
  }).join('');
  return `${head}${list}${notes ? `<div class="eyebrow" style="margin-top:14px">Van notes from the forecast</div><ul class="list" style="padding-left:0">${notes}</ul>` : ''}`;
}
