import * as db from '../db.js';
import { esc, icon, fmtDate, money, today, modal, toast, num } from '../ui.js';
import { getSettings, saveSettings } from '../settings.js';
import { getHere } from '../geo.js';
import { computeStats } from '../stats.js';

export const CATS = {
  fuel: ['Fuel', '#d9622b'], food: ['Food & groceries', '#3f6b4f'], camping: ['Camping', '#2d6e6a'], laundry: ['Laundry & showers', '#4c7fa8'],
  gym: ['Gym', '#c2410c'], maintenance: ['Van & repairs', '#8c3b4a'], fun: ['Fun & parks', '#e3a72f'], phone: ['Phone & internet', '#5a6c8c'],
  insurance: ['Insurance', '#6b4a33'], other: ['Other', '#8c6f55'],
};

export async function expenseForm(pre = {}) {
  const s = await getSettings();
  const who = [['shared', 'Shared'], ...s.names.filter(Boolean).map(n => [n, n])];
  return modal({
    title: pre.id ? 'Edit expense' : 'Add expense',
    danger: pre.id ? 'Delete' : null,
    onDanger: () => db.del('expenses', pre.id),
    fields: [
      { name: 'amount', label: 'Amount', type: 'number', step: '0.01', min: 0, value: pre.amount ?? '', required: true },
      { name: 'cat', label: 'Category', type: 'select', options: Object.entries(CATS).map(([k, v]) => [k, v[0]]), value: pre.cat || 'food' },
      { name: 'date', label: 'Date', type: 'date', value: pre.date || today(), required: true },
      { name: 'who', label: 'Paid by', type: 'select', options: who, value: pre.who || 'shared' },
      { name: 'note', label: 'What for', value: pre.note || '', full: true, placeholder: 'e.g. Trader Joe’s run' },
    ],
    onSubmit: async d => { await db.put('expenses', { ...pre, ...d, amount: +d.amount }); toast('Saved'); },
  });
}

async function fuelForm(pre = {}) {
  const here = await getHere();
  return modal({
    title: pre.id ? 'Edit fill-up' : 'Log a fill-up',
    danger: pre.id ? 'Delete' : null,
    onDanger: async () => { await db.del('fuel', pre.id); if (pre.expenseId) await db.del('expenses', pre.expenseId); },
    fields: [
      { name: 'date', label: 'Date', type: 'date', value: pre.date || today(), required: true },
      { name: 'odometer', label: 'Odometer (mi)', type: 'number', min: 0, value: pre.odometer ?? '', placeholder: 'for MPG + miles traveled' },
      { name: 'gallons', label: 'Gallons', type: 'number', step: '0.001', min: 0, value: pre.gallons ?? '', required: true },
      { name: 'price', label: 'Price per gallon', type: 'number', step: '0.001', min: 0, value: pre.price ?? '', required: true },
      { name: 'full', label: 'Filled to full (needed for accurate MPG)', type: 'checkbox', value: pre.full ?? true, full: true },
      { name: 'station', label: 'Station / town', value: pre.station || here?.label || '', full: true },
    ],
    onSubmit: async d => {
      const total = Math.round(d.gallons * d.price * 100) / 100;
      const rec = { ...pre, ...d, total };
      const ex = await db.put('expenses', { id: pre.expenseId, amount: total, cat: 'fuel', date: d.date, who: 'shared', note: `${num(d.gallons, 1)} gal @ ${money(d.price)}${d.station ? ' · ' + d.station : ''}`, fuel: true });
      rec.expenseId = ex.id;
      await db.put('fuel', rec);
      toast(`Logged ${money(total)} of fuel`);
    },
  });
}

export async function render(root, params) {
  const s = await getSettings();
  let month = params.m || today().slice(0, 7);
  let tab = params.tab || 'spend';
  root.innerHTML = `<div class="row between" style="margin-bottom:18px"><div><span class="eyebrow">Keeping the dream funded</span><h1>Budget</h1></div>
    <div class="row"><div class="tabs"><button data-t="spend">Spending</button><button data-t="fuel">Fuel log</button></div>
    <button class="btn" data-add>${icon('plus')} Expense</button><button class="btn teal" data-fuel>${icon('fuel')} Fill-up</button></div></div><div id="body"></div>`;
  const body = root.querySelector('#body');
  root.querySelector('[data-add]').onclick = () => expenseForm();
  root.querySelector('[data-fuel]').onclick = () => fuelForm();
  root.querySelectorAll('[data-t]').forEach(b => { b.classList.toggle('on', b.dataset.t === tab); b.onclick = () => { tab = b.dataset.t; root.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); draw(); }; });

  async function draw() { return tab === 'spend' ? spend() : fuel(); }

  async function spend() {
    const all = await db.all('expenses');
    const ex = all.filter(e => e.date?.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date));
    const total = ex.reduce((a, e) => a + e.amount, 0);
    const byCat = {}; ex.forEach(e => byCat[e.cat] = (byCat[e.cat] || 0) + e.amount);
    const cap = Object.values(s.budget).reduce((a, b) => a + (+b || 0), 0);
    const [y, m] = month.split('-').map(Number);
    const dim = new Date(y, m, 0).getDate();
    const isCur = month === today().slice(0, 7);
    const elapsed = isCur ? new Date().getDate() : dim;
    const proj = total / elapsed * dim;
    // 6-month trend
    const months = [...Array(6)].map((_, i) => { const d = new Date(y, m - 1 - (5 - i), 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
    const mt = months.map(mm => all.filter(e => e.date?.startsWith(mm)).reduce((a, e) => a + e.amount, 0));
    const maxT = Math.max(cap, ...mt, 1);
    // who paid
    const names = s.names.filter(Boolean);
    const paid = Object.fromEntries(names.map(n => [n, ex.filter(e => e.who === n).reduce((a, e) => a + e.amount, 0)]));
    let settle = '';
    if (names.length === 2) {
      const diff = (paid[names[0]] - paid[names[1]]) / 2;
      settle = Math.abs(diff) < 1 ? 'Personal spending is even this month.' : `${esc(diff > 0 ? names[1] : names[0])} owes ${esc(diff > 0 ? names[0] : names[1])} ${money(Math.abs(diff), s.currency)} to split personal-card spending 50/50.`;
    }
    const st = await computeStats();
    body.innerHTML = `<div class="row" style="margin-bottom:14px"><button class="btn sm ghost icon" data-prev>‹</button><b style="font-family:var(--serif);font-size:1.2rem;min-width:160px;text-align:center">${esc(new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}</b><button class="btn sm ghost icon" data-next>›</button></div>
    <div class="grid">
      <div class="card c-12"><div class="stats">
        <div class="stat"><div class="v">${money(total, s.currency)}</div><div class="k">spent</div></div>
        <div class="stat"><div class="v">${money(cap - total, s.currency)}</div><div class="k">${cap - total >= 0 ? 'left in budget' : 'over budget'}</div></div>
        <div class="stat"><div class="v">${money(total / elapsed, s.currency)}</div><div class="k">per day</div></div>
        ${isCur ? `<div class="stat"><div class="v" style="color:${proj > cap ? 'var(--rust)' : 'inherit'}">${money(proj, s.currency)}</div><div class="k">month projection</div></div>` : ''}
        <div class="stat"><div class="v">${st.miles > 0 ? money(all.reduce((a, e) => a + e.amount, 0) / st.miles, s.currency) : '–'}</div><div class="k">all-in cost per mile</div></div>
      </div></div>
      <div class="card c-7"><div class="card-h"><h2>By category</h2><button class="btn sm ghost" data-budget>${icon('edit')} Edit budget</button></div>
        <div class="bars">${Object.entries(CATS).map(([k, [lab, col]]) => { const v = byCat[k] || 0, b = +s.budget[k] || 0, w = b ? Math.min(100, v / b * 100) : (v ? 100 : 0); return `<div class="bar"><span>${esc(lab)}</span><span class="track ${b && v > b ? 'over' : ''}"><i style="width:${w}%;background:${col}"></i></span><span class="num small" style="text-align:right">${money(v, s.currency)}<span class="muted"> / ${money(b, s.currency)}</span></span></div>`; }).join('')}</div></div>
      <div class="card c-5"><div class="card-h"><h2>Last 6 months</h2></div>
        <svg viewBox="0 0 300 160" class="spark" role="img" aria-label="Spending by month">
          <line x1="10" x2="290" y1="${130 - cap / maxT * 110}" y2="${130 - cap / maxT * 110}" stroke="#a8401f" stroke-dasharray="5 4" stroke-width="2"/>
          ${mt.map((v, i) => `<rect x="${18 + i * 46}" y="${130 - v / maxT * 110}" width="30" height="${v / maxT * 110}" rx="4" fill="${months[i] === month ? '#d9622b' : '#e3a72f'}" stroke="#3b2416" stroke-width="2"/><text x="${33 + i * 46}" y="148" text-anchor="middle" font-size="11" fill="#6b4a33">${new Date(months[i] + '-15').toLocaleDateString(undefined, { month: 'short' })}</text>`).join('')}
        </svg><p class="tiny muted">Dashed line: monthly budget (${money(cap, s.currency)}).</p>
        ${names.length ? `<div class="stripe"></div><span class="eyebrow">Who paid</span>${names.map(n => `<p class="small" style="margin:.3em 0">${esc(n)}: <b>${money(paid[n], s.currency)}</b></p>`).join('')}<p class="small" style="margin:.3em 0">Shared: <b>${money(ex.filter(e => !names.includes(e.who)).reduce((a, e) => a + e.amount, 0), s.currency)}</b></p><p class="small muted">${settle}</p>` : ''}
      </div>
      <div class="card c-12"><div class="card-h"><h2>Expenses</h2></div>
        ${ex.length ? `<table class="t"><thead><tr><th>Date</th><th>What</th><th>Category</th><th>Paid by</th><th class="r">Amount</th></tr></thead><tbody>${ex.map(e => `<tr data-id="${e.id}" style="cursor:pointer"><td>${esc(fmtDate(e.date, { month: 'short', day: 'numeric' }))}</td><td>${esc(e.note || '')}</td><td><span class="legend-dot" style="background:${CATS[e.cat]?.[1] || '#999'}"></span> ${esc(CATS[e.cat]?.[0] || e.cat)}</td><td>${esc(e.who === 'shared' ? 'Shared' : e.who)}</td><td class="r num">${money(e.amount, s.currency)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nothing logged this month.</div>'}</div>
    </div>`;
    body.querySelector('[data-prev]').onclick = () => { const d = new Date(y, m - 2, 1); month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; draw(); };
    body.querySelector('[data-next]').onclick = () => { const d = new Date(y, m, 1); month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; draw(); };
    body.querySelector('[data-budget]').onclick = async () => {
      await modal({ title: 'Monthly budget', fields: Object.entries(CATS).map(([k, [lab]]) => ({ name: k, label: lab, type: 'number', step: '1', min: 0, value: s.budget[k] ?? 0 })),
        onSubmit: async d => { await saveSettings({ budget: d }); Object.assign(s.budget, d); } });
      draw();
    };
    body.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = async () => {
      const e = await db.get('expenses', tr.dataset.id);
      if (e.fuel) { const f = (await db.all('fuel')).find(x => x.expenseId === e.id); if (f) return fuelForm(f); }
      expenseForm(e);
    });
  }

  async function fuel() {
    const list = (await db.all('fuel')).sort((a, b) => (b.odometer || 0) - (a.odometer || 0) || b.date.localeCompare(a.date));
    const asc = [...list].filter(f => f.odometer).sort((a, b) => a.odometer - b.odometer);
    const mpgById = {};
    let lastFull = null, galSince = 0;
    for (const f of asc) {
      galSince += +f.gallons;
      if (f.full) { if (lastFull) mpgById[f.id] = (f.odometer - lastFull.odometer) / galSince; lastFull = f; galSince = 0; }
    }
    const mpgs = Object.values(mpgById).filter(v => v > 0 && v < 60);
    const avg = mpgs.length ? mpgs.reduce((a, b) => a + b, 0) / mpgs.length : null;
    const spent = list.reduce((a, f) => a + (f.total || 0), 0);
    body.innerHTML = `<div class="grid"><div class="card c-12"><div class="stats">
      <div class="stat"><div class="v">${avg ? num(avg, 1) : '–'}</div><div class="k">avg mpg</div></div>
      <div class="stat"><div class="v">${list.length}</div><div class="k">fill-ups</div></div>
      <div class="stat"><div class="v">${money(spent, s.currency)}</div><div class="k">on fuel</div></div>
      <div class="stat"><div class="v">${asc.length >= 2 ? num(asc[asc.length - 1].odometer - asc[0].odometer) : '–'}</div><div class="k">miles (odometer)</div></div>
      <div class="stat"><div class="v">${avg && list[0] ? money(list[0].price / avg, s.currency) : '–'}</div><div class="k">fuel cost per mile</div></div></div></div>
      <div class="card c-12">${list.length ? `<table class="t"><thead><tr><th>Date</th><th>Station</th><th class="r">Odometer</th><th class="r">Gallons</th><th class="r">$/gal</th><th class="r">Total</th><th class="r">MPG</th></tr></thead><tbody>
      ${list.map(f => `<tr data-id="${f.id}" style="cursor:pointer"><td>${esc(fmtDate(f.date))}</td><td>${esc(f.station || '')}</td><td class="r num">${f.odometer ? num(f.odometer) : ''}</td><td class="r num">${num(f.gallons, 2)}</td><td class="r num">${money(f.price)}</td><td class="r num">${money(f.total)}</td><td class="r num">${mpgById[f.id] ? num(mpgById[f.id], 1) : (f.full ? '' : '<span class="tag">partial</span>')}</td></tr>`).join('')}</tbody></table>
      <p class="tiny muted">MPG is calculated between full fill-ups. Odometer readings also drive the distance counter.</p>` : '<div class="empty">Log fill-ups with the odometer for real MPG and mileage.</div>'}</div></div>`;
    body.querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = async () => fuelForm(await db.get('fuel', tr.dataset.id)));
  }

  await draw();
  if (params.new) expenseForm();
  const off = ['expenses', 'fuel'].map(k => db.on(k, draw));
  return () => off.forEach(f => f());
}
