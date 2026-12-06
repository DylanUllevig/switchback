import * as db from '../db.js';
import { esc, icon, fmtDate, today, toast, confirmBox } from '../ui.js';
import { getHere } from '../geo.js';
import { getWeather } from '../weather.js';
import { getSettings } from '../settings.js';
import { addPhotos, thumbUrl, forgetUrls } from '../photostore.js';

const MOODS = ['', 'Rough', 'Meh', 'Good', 'Great', 'Unreal'];
const PROMPTS = [
  'What made you laugh today?', 'Best thing you ate?', 'Who did you meet?', 'What would you tell yourselves from a year ago?',
  'What broke, and how did you fix it?', 'Where did the light look best?', 'What sound will you remember from this spot?', 'What surprised you?',
];

export async function render(root, params) {
  const s = await getSettings();
  let entries = await load();
  let curId = params.id || entries[0]?.id || null;
  let editing = false;
  let filter = '';

  root.innerHTML = `<div class="row between" style="margin-bottom:18px"><div><span class="eyebrow">Our story, one page at a time</span><h1>Trip journal</h1></div>
    <button class="btn" data-new>${icon('plus')} New page</button></div>
    <div class="journal"><div class="j-list"><input placeholder="Search the journal…" id="jq" style="margin-bottom:12px"><div id="jl"></div></div><div id="jp"></div></div>`;
  const jl = root.querySelector('#jl'), jp = root.querySelector('#jp');

  async function load() { return (await db.all('journal')).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created); }

  function drawList() {
    const f = filter.toLowerCase();
    const shown = entries.filter(e => !f || (e.title + ' ' + e.body + ' ' + (e.place || '')).toLowerCase().includes(f));
    jl.innerHTML = shown.map(e => `<button class="j-item ${e.id === curId ? 'on' : ''}" data-id="${e.id}"><div class="tiny muted">${esc(fmtDate(e.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</div><div class="t">${esc(e.title || 'Untitled')}</div><div class="tiny muted">${esc((e.body || '').slice(0, 70))}${(e.body || '').length > 70 ? '…' : ''}</div></button>`).join('') || '<div class="empty">No pages yet.</div>';
  }

  async function drawPage() {
    forgetUrls();
    const e = entries.find(x => x.id === curId);
    if (!e) { jp.innerHTML = `<div class="page"><p class="display" style="font-size:1.6rem;color:var(--rust)">A blank page.</p><p class="j-read">${esc(PROMPTS[new Date().getDate() % PROMPTS.length])}</p><button class="btn" data-new2>${icon('plus')} Start today's page</button></div>`; jp.querySelector('[data-new2]').onclick = newPage; return; }
    const photos = (await db.all('photos')).filter(p => p.journalId === e.id);
    if (!editing) {
      jp.innerHTML = `<article class="page">
        <div class="row between"><span class="eyebrow">${esc(fmtDate(e.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</span>
          <div class="row"><button class="btn sm" data-edit>${icon('edit')} Edit</button><button class="btn sm ghost icon" data-del title="Delete">${icon('trash')}</button></div></div>
        <h2 class="j-title">${esc(e.title || 'Untitled')}</h2>
        <div class="j-meta">${e.place ? `<span class="tag">${icon('pin', 'width="12" height="12"')} ${esc(e.place)}</span>` : ''}${e.weather ? `<span class="tag teal">${esc(e.weather)}</span>` : ''}${e.mood ? `<span class="tag mustard">${MOODS[e.mood]}</span>` : ''}${e.author ? `<span class="tag">by ${esc(e.author)}</span>` : ''}</div>
        <div class="j-read">${esc(e.body || '')}</div>
        <div class="j-photos">${photos.map(p => `<figure class="polaroid"><img src="${thumbUrl(p)}" alt="${esc(p.caption || '')}"></figure>`).join('')}</div>
      </article>`;
      jp.querySelector('[data-edit]').onclick = () => { editing = true; drawPage(); };
      jp.querySelector('[data-del]').onclick = async () => {
        if (!await confirmBox('Delete this page?', 'The page is removed. Its photos stay in your photo library.')) return;
        for (const p of photos) await db.put('photos', { ...p, journalId: null });
        await db.del('journal', e.id); entries = await load(); curId = entries[0]?.id || null; drawList(); drawPage();
      };
      return;
    }
    const authors = s.names.filter(Boolean);
    jp.innerHTML = `<article class="page">
      <div class="row between" style="margin-bottom:6px"><input type="date" value="${e.date}" data-f="date" style="width:auto">
        <div class="row"><span class="tiny muted" data-saved>Saved</span><button class="btn sm forest" data-done>${icon('check')} Done</button></div></div>
      <input class="j-title" data-f="title" value="${esc(e.title || '')}" placeholder="Give today a title">
      <div class="j-meta">
        <input data-f="place" value="${esc(e.place || '')}" placeholder="Where" style="width:200px">
        <input data-f="weather" value="${esc(e.weather || '')}" placeholder="Weather" style="width:170px">
        ${authors.length ? `<select data-f="author" style="width:auto"><option value="">Both of us</option>${authors.map(a => `<option ${e.author === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>` : ''}
        <span class="mood">${[1, 2, 3, 4, 5].map(m => `<button type="button" data-mood="${m}" class="${e.mood === m ? 'on' : ''}" title="${MOODS[m]}">${m}</button>`).join('')}</span>
      </div>
      <textarea class="j-body" data-f="body" placeholder="${esc(PROMPTS[(e.created || 0) % PROMPTS.length])}">${esc(e.body || '')}</textarea>
      <div class="j-photos">${photos.map(p => `<figure class="polaroid"><img src="${thumbUrl(p)}" alt=""><button class="btn sm icon rust x" data-unpin="${p.id}" title="Remove from page">${icon('x')}</button></figure>`).join('')}
        <label class="polaroid" style="display:grid;place-items:center;cursor:pointer;min-height:180px;text-align:center">${icon('camera', 'width="34" height="34"')}<span class="small">Add photos</span><input type="file" accept="image/*" multiple hidden data-photos></label></div>
    </article>`;
    let t;
    const saved = jp.querySelector('[data-saved]');
    const save = () => { saved.textContent = 'Saving…'; clearTimeout(t); t = setTimeout(async () => { await db.put('journal', e); saved.textContent = 'Saved'; entries = await load(); drawList(); }, 500); };
    jp.querySelectorAll('[data-f]').forEach(inp => inp.oninput = () => { e[inp.dataset.f] = inp.value; save(); });
    jp.querySelectorAll('[data-mood]').forEach(b => b.onclick = () => { e.mood = +b.dataset.mood; jp.querySelectorAll('[data-mood]').forEach(x => x.classList.toggle('on', x === b)); save(); });
    jp.querySelector('[data-done]').onclick = async () => { clearTimeout(t); await db.put('journal', e); entries = await load(); editing = false; drawList(); drawPage(); };
    jp.querySelector('[data-photos]').onchange = async ev => {
      const files = [...ev.target.files];
      toast(`Adding ${files.length} photo${files.length === 1 ? '' : 's'}…`);
      const added = await addPhotos(files, { journalId: e.id, date: e.date, place: e.place });
      if (added.length < files.length) toast(`${files.length - added.length} couldn’t be read (HEIC? export as JPEG).`, 'err');
      clearTimeout(t); await db.put('journal', e); drawPage();
    };
    jp.querySelectorAll('[data-unpin]').forEach(b => b.onclick = async () => { const p = await db.get('photos', b.dataset.unpin); await db.put('photos', { ...p, journalId: null }); drawPage(); });
  }

  async function newPage() {
    const here = await getHere();
    let weather = '';
    try { const wx = here && await getWeather(here, { units: s.units }); if (wx) weather = `${wx.now.temp}° ${wx.now.short}`; } catch { /* offline is fine */ }
    const e = await db.put('journal', { date: today(), title: '', body: '', place: here?.label && here.label !== 'Current location' ? here.label : '', weather, mood: null });
    entries = await load(); curId = e.id; editing = true; drawList(); drawPage();
  }

  root.querySelector('[data-new]').onclick = newPage;
  root.querySelector('#jq').oninput = ev => { filter = ev.target.value; drawList(); };
  jl.onclick = ev => { const b = ev.target.closest('[data-id]'); if (!b) return; curId = b.dataset.id; editing = false; drawList(); drawPage(); };
  drawList(); drawPage();
  return () => forgetUrls();
}
