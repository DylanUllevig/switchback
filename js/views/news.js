import { esc, icon, fmtDate, relTime, toast } from '../ui.js';
import * as db from '../db.js';
import { syncNews, bulletins, markRead } from '../news.js';
import { getHere, locateMe } from '../geo.js';
import { getWeather } from '../weather.js';
import { getSettings } from '../settings.js';
import { weatherNow, weekHtml, alertsHtml } from '../components.js';

export async function render(root, params) {
  const tab = params.tab === 'weather' ? 'weather' : 'news';
  root.innerHTML = `<div class="row between" style="margin-bottom:18px">
      <div><span class="eyebrow">Staying in the loop</span><h1>${tab === 'news' ? 'World bulletin' : 'Weather & alerts'}</h1></div>
      <div class="tabs"><button data-t="news" class="${tab === 'news' ? 'on' : ''}">News</button><button data-t="weather" class="${tab === 'weather' ? 'on' : ''}">Weather & alerts</button></div>
    </div><div id="body"></div>`;
  root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { location.hash = '#/news' + (b.dataset.t === 'weather' ? '?tab=weather' : ''); });
  const body = root.querySelector('#body');
  if (tab === 'news') return renderNews(body, params);
  return renderWeather(body);
}

async function renderNews(body, params) {
  body.innerHTML = '<div class="empty">Checking for today’s bulletin…</div>';
  const res = await syncNews();
  const list = await bulletins();
  if (!list.length) {
    body.innerHTML = `<div class="card">${!navigator.onLine ? `<div class="offline-banner">${icon('alert')} No internet connection.</div>` : ''}
      <h2>No bulletin yet</h2><p>A scheduled Claude task writes a fresh top-10 every morning and commits it to the app’s repo. The first one appears after its first run.</p>
      ${res.reason && res.reason !== 'offline' ? `<p class="small muted">${esc(res.reason)}</p>` : ''}</div>`;
    return;
  }
  const b = list.find(x => x.date === params.date) || list[0];
  await markRead(b.date);
  const synced = await db.kget('newsSynced');
  body.innerHTML = `<div class="grid">
    <div class="c-8">
      ${!navigator.onLine ? `<div class="offline-banner">${icon('alert')} No internet connection. Showing the newest bulletin saved on this laptop (${esc(fmtDate(b.date))}).</div>` : ''}
      <div class="card">
        <div class="card-h"><div><span class="eyebrow">${esc(fmtDate(b.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</span><h2 class="display" style="font-family:var(--display);font-weight:400;font-size:1.8rem;color:var(--rust)">The Daily Dispatch</h2></div></div>
        ${b.sample ? '<p class="tag mustard">Sample layout. Real bulletins replace this after the first daily run.</p>' : ''}
        ${b.lede ? `<p class="news-why" style="font-size:1.1rem">${esc(b.lede)}</p>` : ''}
        <div class="stripe"></div>
        ${b.items.map(it => `<article class="news-item"><div class="news-rank">${it.rank}</div><div>
          <div class="row" style="gap:6px;margin-bottom:6px">${it.category ? `<span class="tag teal">${esc(it.category)}</span>` : ''}${it.region ? `<span class="tag">${esc(it.region)}</span>` : ''}</div>
          <h3>${esc(it.title)}</h3><p>${esc(it.summary)}</p>${it.why ? `<p class="news-why">Why it matters: ${esc(it.why)}</p>` : ''}
          <div class="news-src">${(it.sources || []).map(sr => `<a href="${esc(sr.url)}" target="_blank" rel="noopener">${esc(sr.name)}</a>`).join('')}</div></div></article>`).join('')}
      </div>
    </div>
    <div class="c-4 stack">
      ${b.shifts?.length ? `<div class="card forest"><span class="eyebrow">Slow-moving shifts</span><h2 style="color:var(--sun)">The bigger picture</h2>
        <ul class="list">${b.shifts.map(x => `<li><b>${esc(x.title)}</b><br><span class="small" style="color:#e9dcb9">${esc(x.summary)}</span></li>`).join('')}</ul></div>` : ''}
      ${b.glossary?.length ? `<div class="card"><span class="eyebrow">New words you'll hear</span><h2>Glossary</h2><ul class="list">${b.glossary.map(g => `<li class="small"><b>${esc(g.term)}</b>: ${esc(g.meaning)}</li>`).join('')}</ul></div>` : ''}
      <div class="card"><span class="eyebrow">Archive</span><h2>Past bulletins</h2>
        <ul class="list">${list.slice(0, 40).map(x => `<li class="small"><a href="#/news?date=${x.date}">${esc(fmtDate(x.date, { weekday: 'short', month: 'short', day: 'numeric' }))}</a> ${x.read ? '' : '<span class="tag rust">new</span>'} ${x.date === b.date ? '<span class="tag">reading</span>' : ''}</li>`).join('')}</ul>
        <p class="tiny muted">${synced ? `Last synced ${relTime(synced)}.` : ''} Missed days download automatically the next time you’re online.</p></div>
    </div></div>`;
}

async function renderWeather(body) {
  const s = await getSettings();
  let here = await getHere();
  const draw = async (force) => {
    if (!here) {
      body.innerHTML = `<div class="card"><h2>Where are you?</h2><p>Weather and alerts are for your current spot.</p><div class="row"><button class="btn" data-loc>${icon('locate')} Use my location</button><a class="btn ghost" href="#/map">Pick on the map</a></div></div>`;
      body.querySelector('[data-loc]').onclick = async () => { try { here = await locateMe(); draw(true); } catch (e) { toast(e.message, 'err'); } };
      return;
    }
    body.innerHTML = '<div class="empty">Checking the sky…</div>';
    const wx = await getWeather(here, { force, units: s.units });
    body.innerHTML = `<div class="grid">
      <div class="card c-5"><div class="card-h"><div><span class="eyebrow">${esc(here.label)}</span><h2>Right now</h2></div><button class="btn sm ghost" data-refresh>${icon('refresh')} Refresh</button></div>${weatherNow(wx)}
        ${wx?.today?.next ? `<div class="stripe"></div><span class="eyebrow">${esc(wx.today.next.name)}</span><p class="small">${esc(wx.today.next.detail)}</p>` : ''}</div>
      <div class="card c-7"><div class="card-h"><div><span class="eyebrow">Local alerts summary</span><h2>Heads-up</h2></div></div>${alertsHtml(wx, { full: true })}</div>
      <div class="card c-12"><div class="card-h"><div><span class="eyebrow">The week ahead</span><h2>7-day look-ahead</h2></div></div>${weekHtml(wx)}
        ${wx ? `<ul class="list" style="margin-top:14px">${wx.days.map(d => `<li class="small"><b>${esc(d.name || d.date)}:</b> ${esc(d.detail || d.day || '')}${d.nightDetail ? ` <span class="muted">Night: ${esc(d.nightDetail)}</span>` : ''}</li>`).join('')}</ul>` : ''}</div>
      ${wx?.hours?.length ? `<div class="card c-12"><div class="card-h"><div><span class="eyebrow">Next 24 hours</span><h2>Hour by hour</h2></div></div>${hourChart(wx)}</div>` : ''}
    </div>`;
    body.querySelector('[data-refresh]').onclick = () => draw(true);
  };
  draw(false);
}

function hourChart(wx) {
  const H = wx.hours, W = 960, Ht = 170, pad = 28;
  const temps = H.map(h => h.temp), lo = Math.min(...temps) - 3, hi = Math.max(...temps) + 3;
  const x = i => pad + i * (W - pad * 2) / (H.length - 1), y = t => 20 + (hi - t) / (hi - lo || 1) * (Ht - 70);
  const line = H.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(h.temp).toFixed(1)}`).join(' ');
  const bars = H.map((h, i) => h.pop ? `<rect x="${x(i) - 9}" y="${Ht - 22 - h.pop * .35}" width="18" height="${h.pop * .35}" rx="3" fill="#2d6e6a" opacity=".55"/>` : '').join('');
  const labels = H.map((h, i) => i % 3 === 0 ? `<text x="${x(i)}" y="${Ht - 6}" text-anchor="middle" font-size="11" fill="#6b4a33">${new Date(h.t).toLocaleTimeString(undefined, { hour: 'numeric' })}</text><text x="${x(i)}" y="${y(h.temp) - 10}" text-anchor="middle" font-size="12" font-weight="700" fill="#3b2416">${h.temp}°</text>` : '').join('');
  return `<svg viewBox="0 0 ${W} ${Ht}" class="spark" style="height:auto" role="img" aria-label="Hourly temperature and rain chance">
    ${bars}<path d="${line}" fill="none" stroke="#d9622b" stroke-width="3.5" stroke-linejoin="round"/>
    ${H.map((h, i) => i % 3 === 0 ? `<circle cx="${x(i)}" cy="${y(h.temp)}" r="4" fill="#fbf2dc" stroke="#3b2416" stroke-width="2"/>` : '').join('')}${labels}</svg>
    <p class="tiny muted">Line: temperature. Bars: chance of precipitation.</p>`;
}
