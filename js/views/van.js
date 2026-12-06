import * as db from '../db.js';
import { esc, icon, fmtDate, money, today, modal, toast, num, confirmBox } from '../ui.js';
import { getSettings, saveSettings } from '../settings.js';
import { gaugesHtml, tankState } from '../components.js';

const DEFAULT_SERVICES = [
  { id: 'oil', name: 'Oil & filter change', miles: 5000, months: 6 },
  { id: 'tires', name: 'Tire rotation & pressure check', miles: 6000, months: 6 },
  { id: 'brakes', name: 'Brake inspection', miles: 12000, months: 12 },
  { id: 'airf', name: 'Engine air filter', miles: 15000, months: 12 },
  { id: 'coolant', name: 'Coolant check / flush', miles: 30000, months: 24 },
  { id: 'trans', name: 'Transmission fluid', miles: 60000, months: 48 },
  { id: 'roof', name: 'Roof, vents & seal inspection', miles: 0, months: 6 },
  { id: 'propane', name: 'Propane system leak test', miles: 0, months: 12 },
  { id: 'detectors', name: 'Smoke / CO / LP detector test', miles: 0, months: 3 },
  { id: 'extinguisher', name: 'Fire extinguisher check', miles: 0, months: 12 },
  { id: 'battery', name: 'House battery & solar connections', miles: 0, months: 6 },
  { id: 'sanitize', name: 'Sanitize fresh water tank', miles: 0, months: 6 },
];

export async function services() { return db.kget('services', DEFAULT_SERVICES); }

export async function currentOdometer() {
  const vals = [...(await db.all('fuel')), ...(await db.all('maintenance'))].map(x => +x.odometer || 0);
  return Math.max(0, ...vals);
}

export async function dueList() {
  const [svc, log, odo] = await Promise.all([services(), db.all('maintenance'), currentOdometer()]);
  const t = new Date(today() + 'T12:00:00');
  return svc.map(sv => {
    const last = log.filter(m => m.service === sv.id).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!last) return { ...sv, status: 'unknown', when: 'no record yet', last: null };
    let status = 'ok', bits = [];
    if (sv.months) {
      const due = new Date(last.date + 'T12:00:00'); due.setMonth(due.getMonth() + sv.months);
      const days = Math.round((due - t) / 86400000);
      bits.push(days < 0 ? `${-days}d overdue` : `in ${days}d`);
      if (days < 0) status = 'over'; else if (days < 21) status = 'soon';
    }
    if (sv.miles && last.odometer && odo) {
      const left = last.odometer + sv.miles - odo;
      bits.push(left < 0 ? `${num(-left)} mi over` : `in ${num(left)} mi`);
      if (left < 0) status = 'over'; else if (left < 500 && status !== 'over') status = 'soon';
    }
    return { ...sv, status, when: bits.join(' / '), last };
  }).sort((a, b) => ({ over: 0, soon: 1, unknown: 2, ok: 3 }[a.status] - { over: 0, soon: 1, unknown: 2, ok: 3 }[b.status]));
}

export async function editTank(k, s) {
  const def = s.tanks[k];
  const readings = await db.kget('tanks', {});
  const st = tankState(k, def, readings[k]);
  const r = await modal({
    title: def.label,
    body: `<p class="small muted" style="margin-top:0">Set the level now. Between readings the gauge estimates using your average daily ${k === 'grey' ? 'fill' : 'use'}${k === 'battery' ? ' (battery has no drift, since solar varies)' : ''}.</p>`,
    fields: [
      { name: 'level', label: `Level now (${def.unit}, max ${def.cap})`, type: 'number', step: 'any', min: 0, max: def.cap, value: st.level != null ? Math.round(st.level * 10) / 10 : '' , required: true },
      { name: 'quick', type: 'html', full: true, html: `<div class="row">${[0, 25, 50, 75, 100].map(p => `<button type="button" class="btn sm ghost" onclick="this.form.elements.level.value=${Math.round(def.cap * p) / 100}">${p}%</button>`).join('')}</div>` },
      { name: 'cap', label: `Capacity (${def.unit})`, type: 'number', step: 'any', min: 0, value: def.cap },
      { name: 'use', label: `Avg per day (${def.unit})`, type: 'number', step: 'any', min: 0, value: def.use },
    ],
    onSubmit: async d => {
      readings[k] = { level: Math.min(+d.cap, +d.level), ts: Date.now() };
      await db.kset('tanks', readings);
      await saveSettings({ tanks: { [k]: { cap: +d.cap, use: +d.use } } });
    },
  });
  return r;
}

async function maintForm(pre = {}) {
  const svc = await services();
  const odo = await currentOdometer();
  return modal({
    title: pre.id ? 'Edit maintenance' : 'Log maintenance',
    danger: pre.id ? 'Delete' : null,
    onDanger: async () => { await db.del('maintenance', pre.id); if (pre.expenseId) await db.del('expenses', pre.expenseId); },
    fields: [
      { name: 'service', label: 'Service', type: 'select', options: [...svc.map(x => [x.id, x.name]), ['other', 'Other / repair']], value: pre.service || 'oil', full: true },
      { name: 'title', label: 'Description', value: pre.title || '', full: true, placeholder: 'e.g. Full synthetic 5W-30, new wiper blades' },
      { name: 'date', label: 'Date', type: 'date', value: pre.date || today(), required: true },
      { name: 'odometer', label: 'Odometer (mi)', type: 'number', min: 0, value: pre.odometer ?? (odo || '') },
      { name: 'cost', label: 'Cost', type: 'number', step: '0.01', min: 0, value: pre.cost ?? '' },
      { name: 'shop', label: 'Shop / DIY', value: pre.shop || '' },
      { name: 'notes', label: 'Notes', type: 'textarea', value: pre.notes || '', full: true },
    ],
    onSubmit: async d => {
      const rec = { ...pre, ...d };
      if (d.cost) {
        const ex = await db.put('expenses', { id: pre.expenseId, amount: +d.cost, cat: 'maintenance', date: d.date, who: 'shared', note: d.title || svc.find(x => x.id === d.service)?.name || 'Maintenance' });
        rec.expenseId = ex.id;
      }
      await db.put('maintenance', rec);
      toast('Logged');
    },
  });
}

export async function render(root) {
  const s = await getSettings();
  root.innerHTML = `<div class="row between" style="margin-bottom:18px"><div><span class="eyebrow">Keep her rolling</span><h1>${esc(s.vanName)}</h1></div>
    <div class="row"><button class="btn" data-maint>${icon('wrench')} Log maintenance</button></div></div>
    <div class="grid">
      <div class="card c-12"><div class="card-h"><div><span class="eyebrow">Tap a gauge to update it</span><h2>Tanks & power</h2></div></div><div id="gauges"></div></div>
      <div class="card c-6" id="todo"></div>
      <div class="card c-6" id="due"></div>
      <div class="card c-12" id="log"></div>
    </div>`;
  root.querySelector('[data-maint]').onclick = () => maintForm();

  const g = root.querySelector('#gauges');
  const drawG = async () => { g.innerHTML = await gaugesHtml(s); g.querySelectorAll('[data-tank]').forEach(b => b.onclick = async () => { await editTank(b.dataset.tank, s); drawG(); }); };

  async function drawTodo() {
    const el = root.querySelector('#todo');
    const list = (await db.all('todos')).sort((a, b) => a.done - b.done || (a.prio || 2) - (b.prio || 2) || a.created - b.created);
    el.innerHTML = `<div class="card-h"><h2>To-do</h2><span class="small muted">${list.filter(t => !t.done).length} open</span></div>
      <form class="row" id="tf" style="margin-bottom:10px"><input name="text" placeholder="Add a task (fix the drawer latch…)" class="grow" style="flex:1" required>
        <select name="prio" style="width:auto"><option value="1">High</option><option value="2" selected>Normal</option><option value="3">Someday</option></select><button class="btn sm">${icon('plus')}</button></form>
      <ul class="list">${list.map(t => `<li class="todo ${t.done ? 'done' : ''}"><input type="checkbox" data-done="${t.id}" ${t.done ? 'checked' : ''}><span class="prio" style="background:${['', '#a8401f', '#e3a72f', '#9cc3b7'][t.prio || 2]};margin-top:6px"></span><span class="tt grow" style="flex:1">${esc(t.text)}</span><button class="btn sm ghost icon" data-del="${t.id}" title="Delete">${icon('x')}</button></li>`).join('') || '<div class="empty">Nothing to fix. Suspicious.</div>'}</ul>
      ${list.some(t => t.done) ? '<button class="btn sm ghost" data-clear>Clear done</button>' : ''}`;
    el.querySelector('#tf').onsubmit = async e => { e.preventDefault(); const f = e.target; await db.put('todos', { text: f.text.value.trim(), prio: +f.prio.value, done: false }); drawTodo(); };
    el.querySelectorAll('[data-done]').forEach(c => c.onchange = async () => { const t = await db.get('todos', c.dataset.done); t.done = c.checked; await db.put('todos', t); drawTodo(); });
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await db.del('todos', b.dataset.del); drawTodo(); });
    el.querySelector('[data-clear]')?.addEventListener('click', async () => { for (const t of list.filter(x => x.done)) await db.del('todos', t.id); drawTodo(); });
  }

  async function drawDue() {
    const el = root.querySelector('#due');
    const due = await dueList();
    const odo = await currentOdometer();
    el.innerHTML = `<div class="card-h"><div><span class="eyebrow">${odo ? `Odometer ~${num(odo)} mi` : 'Log the odometer for mileage-based reminders'}</span><h2>Service schedule</h2></div><button class="btn sm ghost" data-svc>${icon('edit')} Intervals</button></div>
      <ul class="list">${due.map(d => `<li class="row between"><div><b class="small">${esc(d.name)}</b><br><span class="tiny muted">${d.last ? `last ${esc(fmtDate(d.last.date))}${d.last.odometer ? ` at ${num(d.last.odometer)} mi` : ''} · ` : ''}every ${[d.miles ? num(d.miles) + ' mi' : '', d.months ? d.months + ' mo' : ''].filter(Boolean).join(' or ')}</span></div>
        <span class="tag ${{ over: 'rust', soon: 'mustard', ok: 'teal', unknown: '' }[d.status]}">${esc(d.status === 'unknown' ? 'no record' : d.when)}</span></li>`).join('')}</ul>`;
    el.querySelector('[data-svc]').onclick = async () => {
      const svc = await services();
      await modal({ title: 'Service intervals', wide: true, body: '<p class="small muted" style="margin-top:0">0 = don’t track by that measure. Defaults are typical; check your van’s owner manual.</p>',
        fields: svc.flatMap(x => [{ name: x.id + '_m', label: `${x.name}: miles`, type: 'number', min: 0, value: x.miles }, { name: x.id + '_mo', label: 'months', type: 'number', min: 0, value: x.months }]),
        onSubmit: async d => { await db.kset('services', svc.map(x => ({ ...x, miles: +d[x.id + '_m'] || 0, months: +d[x.id + '_mo'] || 0 }))); } });
      drawDue();
    };
  }

  async function drawLog() {
    const el = root.querySelector('#log');
    const svc = await services();
    const log = (await db.all('maintenance')).sort((a, b) => b.date.localeCompare(a.date));
    const total = log.reduce((a, m) => a + (+m.cost || 0), 0);
    el.innerHTML = `<div class="card-h"><h2>Maintenance log</h2><span class="small muted">${log.length} ${log.length === 1 ? 'entry' : 'entries'} · ${money(total, s.currency)} total</span></div>
      ${log.length ? `<table class="t"><thead><tr><th>Date</th><th>Service</th><th>Details</th><th class="r">Odometer</th><th>Shop</th><th class="r">Cost</th></tr></thead><tbody>${log.map(m => `<tr data-id="${m.id}" style="cursor:pointer"><td>${esc(fmtDate(m.date))}</td><td><b>${esc(svc.find(x => x.id === m.service)?.name || 'Repair')}</b></td><td class="small">${esc(m.title || '')}${m.notes ? `<br><span class="muted">${esc(m.notes)}</span>` : ''}</td><td class="r num">${m.odometer ? num(m.odometer) : ''}</td><td>${esc(m.shop || '')}</td><td class="r num">${m.cost ? money(m.cost, s.currency) : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Log the first oil change and reminders start working.</div>'}`;
    el.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = async () => maintForm(await db.get('maintenance', tr.dataset.id)));
  }

  drawG(); drawTodo(); drawDue(); drawLog();
  const off = [db.on('maintenance', () => { drawDue(); drawLog(); }), db.on('todos', drawTodo)];
  return () => off.forEach(f => f());
}

export { confirmBox };
