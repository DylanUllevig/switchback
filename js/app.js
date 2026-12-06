// Switchback app shell: hash router, nav, online/offline pill, service worker.
import { icon, $ } from './ui.js';
import * as db from './db.js';

const ROUTES = [
  ['home', 'Today', 'home', () => import('./views/home.js')],
  ['map', 'Map', 'map', () => import('./views/map.js')],
  ['news', 'News & weather', 'news', () => import('./views/news.js')],
  ['trips', 'Trips & stays', 'route', () => import('./views/trips.js')],
  ['journal', 'Journal', 'book', () => import('./views/journal.js')],
  ['photos', 'Photos', 'camera', () => import('./views/photos.js')],
  ['money', 'Budget', 'wallet', () => import('./views/money.js')],
  ['van', 'Van', 'van', () => import('./views/van.js')],
  ['badges', 'Badges', 'badge', () => import('./views/badges.js')],
  ['settings', 'Setup & data', 'gear', () => import('./views/settings.js')],
];

const nav = $('#nav');
nav.innerHTML = ROUTES.map(([id, label, ic]) => `<a href="#/${id}" data-r="${id}">${icon(ic)}<span>${label}</span></a>`).join('');

let cleanup = null;
let seq = 0;
async function go() {
  const [path, query] = (location.hash.replace(/^#\/?/, '') || 'home').split('?');
  const r = ROUTES.find(x => x[0] === path) || ROUTES[0];
  nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.r === r[0]));
  const my = ++seq;
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  const view = $('#view');
  view.className = 'view';
  view.innerHTML = '';
  try {
    const mod = await r[3]();
    if (my !== seq) return;
    const params = Object.fromEntries(new URLSearchParams(query || ''));
    cleanup = (await mod.render(view, params)) || null;
    document.title = `${r[1]} · Switchback`;
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card"><h2>Something broke loading this page</h2><p class="muted">${String(e.message || e)}</p></div>`;
  }
}
window.addEventListener('hashchange', go);

function net() {
  const p = $('#net-pill');
  p.textContent = navigator.onLine ? 'online' : 'offline';
  p.classList.toggle('off', !navigator.onLine);
  document.body.classList.toggle('is-offline', !navigator.onLine);
}
window.addEventListener('online', net);
window.addEventListener('offline', net);
net();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW failed', e));
}
db.persist();
go();
