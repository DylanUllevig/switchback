// Shared UI helpers: escaping, icons, modals, toasts and formatting.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// ---------- icons (simple line icons, original) ----------
const P = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
  news: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a3 3 0 0 0-1 .2"/><path d="M20 4v14h-7"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="4"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/><path d="M6 6l9-3 2 3"/>',
  van: '<path d="M2 16V8a2 2 0 0 1 2-2h11l5 5v5H2z"/><path d="M15 6v5h5M2 11h13"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
  badge: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  pin: '<path d="M12 22s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  locate: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  upload: '<path d="M12 21V9M7 14l5-5 5 5M4 4h16"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  drop: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  fuel: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10"/><path d="M14 8l3 0 2 2v7a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  wash: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="5"/><path d="M7 6h2"/>',
  dumbbell: '<path d="M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12"/>',
  tent: '<path d="M3 20L12 4l9 16z"/><path d="M12 4v16M9 20l3-6 3 6"/>',
  parking: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M10 17V7h3a3 3 0 0 1 0 6h-3"/>',
  dump: '<path d="M5 8h14l-1.5 12h-11z"/><path d="M9 4h6v4H9zM10 12v5M14 12v5"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  tree: '<path d="M12 2l6 9h-3l4 6h-7v5h-0v-5H5l4-6H6z"/>',
  shower: '<path d="M4 4h5a5 5 0 0 1 5 5v1"/><path d="M9 10h10"/><path d="M11 14v1M14 14v2M17 14v1M12 18v1M16 18v1"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
};
export const iconPaths = (name) => P[name] || P.pin;
export function icon(name, extra = '') {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${P[name] || P.pin}</svg>`;
}

// ---------- toast ----------
export function toast(msg, kind = '') {
  const t = el(`<div class="toast ${kind}">${esc(msg)}</div>`);
  document.getElementById('toast-root').appendChild(t);
  setTimeout(() => t.remove(), kind === 'err' ? 6000 : 3200);
}

// ---------- modal ----------
// fields: [{name,label,type,options,value,full,step,placeholder,required}]
export function modal({ title, body = '', fields, submit = 'Save', danger, onSubmit, onDanger, wide }) {
  return new Promise(resolve => {
    const root = document.getElementById('modal-root');
    const formHtml = fields ? `<div class="form-grid">${fields.map(fieldHtml).join('')}</div>` : '';
    const back = el(`<div class="modal-back" role="dialog" aria-modal="true">
      <form class="modal" ${wide ? 'style="width:min(860px,100%)"' : ''}>
        <div class="m-h"><h2>${esc(title)}</h2><button type="button" class="btn icon ghost" data-x aria-label="Close">${icon('x')}</button></div>
        <div class="m-b">${body}${formHtml}</div>
        <div class="m-f">
          ${danger ? `<button type="button" class="btn rust" data-danger style="margin-right:auto">${esc(danger)}</button>` : ''}
          <button type="button" class="btn ghost" data-x>Cancel</button>
          ${submit ? `<button type="submit" class="btn forest">${esc(submit)}</button>` : ''}
        </div>
      </form></div>`);
    root.appendChild(back);
    const form = back.querySelector('form');
    const close = (v) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(null); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('mousedown', e => { if (e.target === back) close(null); });
    back.querySelectorAll('[data-x]').forEach(b => b.onclick = () => close(null));
    const dz = back.querySelector('[data-danger]');
    if (dz) dz.onclick = async () => { if (onDanger) await onDanger(); close('danger'); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const data = {};
      (fields || []).forEach(f => {
        const inp = form.elements[f.name];
        if (!inp) return;
        if (f.type === 'checkbox') data[f.name] = inp.checked;
        else if (f.type === 'number') data[f.name] = inp.value === '' ? null : Number(inp.value);
        else data[f.name] = inp.value;
      });
      try {
        const r = onSubmit ? await onSubmit(data, form) : data;
        if (r === false) return;
        close(r ?? data);
      } catch (err) { toast(err.message || String(err), 'err'); }
    };
    const first = form.querySelector('input,select,textarea');
    if (first) setTimeout(() => first.focus(), 30);
  });
}

function fieldHtml(f) {
  const v = f.value ?? '';
  const req = f.required ? 'required' : '';
  const cls = f.full ? 'f full' : 'f';
  if (f.type === 'html') return `<div class="${f.full ? 'full' : ''}">${f.html}</div>`;
  if (f.type === 'select') {
    return `<label class="${cls}">${esc(f.label)}<select name="${f.name}" ${req}>${f.options.map(o => {
      const [val, lab] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`;
    }).join('')}</select></label>`;
  }
  if (f.type === 'textarea') return `<label class="${cls}">${esc(f.label)}<textarea name="${f.name}" placeholder="${esc(f.placeholder || '')}" ${req}>${esc(v)}</textarea></label>`;
  if (f.type === 'checkbox') return `<label class="${cls}" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}> ${esc(f.label)}</label>`;
  return `<label class="${cls}">${esc(f.label)}<input name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${f.step ? `step="${f.step}"` : ''} ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} placeholder="${esc(f.placeholder || '')}" ${req}></label>`;
}

export async function confirmBox(title, text, yes = 'Delete') {
  const r = await modal({ title, body: `<p>${esc(text)}</p>`, submit: yes, onSubmit: () => true });
  return r === true;
}

// ---------- formatting ----------
export const today = () => localDate(new Date());
export function localDate(d) {
  const z = new Date(d);
  return `${z.getFullYear()}-${String(z.getMonth() + 1).padStart(2, '0')}-${String(z.getDate()).padStart(2, '0')}`;
}
export function fmtDate(s, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!s) return '';
  const d = typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T12:00:00') : new Date(s);
  return d.toLocaleDateString(undefined, opts);
}
export function fmtTime(s) { return new Date(s).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
export function money(n, cur = 'USD') {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2 }).format(n || 0);
}
export const num = (n, d = 0) => new Intl.NumberFormat(undefined, { maximumFractionDigits: d, minimumFractionDigits: d }).format(n || 0);
export function daysBetween(a, b) {
  const A = new Date(a + 'T12:00:00'), B = new Date(b + 'T12:00:00');
  return Math.round((B - A) / 86400000);
}
export function relTime(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

// seeded random so "today's photos" stay stable all day
export function seeded(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

export const online = () => navigator.onLine;
