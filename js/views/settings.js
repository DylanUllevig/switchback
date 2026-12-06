import * as db from '../db.js';
import { esc, icon, toast, relTime, confirmBox, fmtDate } from '../ui.js';
import { getSettings, saveSettings } from '../settings.js';
import { subdivisionList, unionBbox, COUNTRIES } from '../data/regions.js';
import { downloadRegion, regionsSummary, CATS } from '../poi.js';
import { listBasemaps, addBasemapFile, removeBasemap } from '../mapcore.js';
import { backupToFolder, downloadData, restoreFromFolder, restoreFromFile } from '../backup.js';
import { syncNews } from '../news.js';

const gb = b => b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : `${Math.round(b / 1e6)} MB`;

export async function render(root) {
  const s = await getSettings();
  const subs = subdivisionList(s.country);
  root.innerHTML = `<div style="margin-bottom:18px"><span class="eyebrow">The engine room</span><h1>Setup & data</h1></div>
  <div class="grid">
    <div class="card c-6"><div class="card-h"><h2>Us & the van</h2></div>
      <form id="prof" class="form-grid">
        <label class="f">Your name<input name="n0" value="${esc(s.names[0])}"></label>
        <label class="f">Partner's name<input name="n1" value="${esc(s.names[1])}"></label>
        <label class="f">Van's name<input name="van" value="${esc(s.vanName)}"></label>
        <label class="f">Units<select name="units"><option value="imperial" ${s.units === 'imperial' ? 'selected' : ''}>Miles / °F</option><option value="metric" ${s.units === 'metric' ? 'selected' : ''}>Kilometers / °C</option></select></label>
        <label class="f">Country<select name="country">${Object.entries(COUNTRIES).map(([k, c]) => `<option value="${k}" ${k === s.country ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <label class="f">Currency<input name="currency" value="${esc(s.currency)}" maxlength="3"></label>
        <div class="full"><button class="btn forest">Save</button></div>
      </form></div>

    <div class="card c-6"><div class="card-h"><h2>Backups</h2><span class="small muted" id="lastb"></span></div>
      <p class="small" style="margin-top:0">Everything lives in this browser on this laptop. If Windows is reinstalled or the browser profile is wiped, it's gone, so back up to a folder (an external drive or OneDrive folder is ideal). Photos are saved as normal JPEG files.</p>
      <div class="row"><button class="btn" data-b="folder">${icon('download')} Back up to a folder</button><button class="btn ghost" data-b="json">Data only (.json)</button></div>
      <div class="row" style="margin-top:10px"><button class="btn ghost sm" data-b="rfolder">${icon('upload')} Restore from backup folder</button><label class="btn ghost sm">Restore .json<input type="file" accept=".json" hidden data-b="rjson"></label></div>
      <p class="tiny muted" id="persist"></p></div>

    <div class="card c-12 mustard"><div class="card-h"><div><span class="eyebrow">Offline map</span><h2>Where are we headed?</h2></div><span class="small" id="selcount"></span></div>
      <p class="small" style="margin-top:0">Tick the states on your route. Both offline steps below use this list.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:6px" id="states">${subs.map(x => `<label class="small row" style="gap:6px"><input type="checkbox" value="${x.code}"> ${esc(x.name)}</label>`).join('')}</div></div>

    <div class="card c-12"><div class="card-h"><div><span class="eyebrow">Step 1 of 2 · offline map</span><h2>Points of interest by state</h2></div><span class="small muted">From OpenStreetMap via the free Overpass API</span></div>
      <p class="small" style="margin-top:0">Grabs ${Object.values(CATS).map(c => c.label.toLowerCase()).join(', ')} for each ticked state and saves them on this laptop. A typical state takes 20 seconds to 2 minutes; Texas and California take longer. Refresh every month or two.</p>
      <div class="row" style="margin-bottom:12px"><button class="btn teal" data-dl>${icon('download')} Download points for ticked states</button><span class="small muted" id="dlstat"></span></div>
      <div id="have"></div></div>

    <div class="card c-12"><div class="card-h"><div><span class="eyebrow">Step 2 of 2 · offline map</span><h2>Basemap region files</h2></div><span class="small muted">Protomaps (OpenStreetMap) vector tiles</span></div>
      <p class="small" style="margin-top:0">The roads-and-terrain layer. OpenStreetMap doesn't allow apps to bulk-download its tile servers, so you make a region file once with the PowerShell script and load it here. Without one, the map still works whenever you have internet.</p>
      <div id="bms"></div>
      <div class="grid" style="margin-top:14px">
        <div class="c-6"><ol class="small" style="padding-left:18px;margin:0">
          <li>Tick your states above (one file covering your whole route is best; nothing ticked = lower 48).</li>
          <li>Pick the detail level and copy the command.</li>
          <li>Open <b>PowerShell</b> in the folder where you saved <a href="scripts/get-region.ps1" download>get-region.ps1</a> and paste it. It downloads the official <code>pmtiles</code> tool and cuts your region out of the latest daily world map.</li>
          <li>Load the resulting <code>.pmtiles</code> file below.</li></ol></div>
        <div class="c-6 stack">
          <label class="f">Detail<select id="mz"><option value="12">Overview: highways & towns (smallest)</option><option value="13" selected>Roads: every named road (recommended)</option><option value="14">Street: full detail (largest)</option></select></label>
          <label class="f">Command<textarea id="cmd" readonly style="font-family:Consolas,monospace;font-size:.8rem;min-height:70px"></textarea></label>
          <div class="row"><button class="btn sm" data-copy>Copy command</button><label class="btn sm teal">${icon('upload')} Load .pmtiles file<input type="file" accept=".pmtiles" hidden data-load></label><span class="small muted" id="loadstat"></span></div>
        </div>
      </div></div>

    <div class="card c-6"><div class="card-h"><h2>Daily news</h2></div>
      <p class="small" style="margin-top:0">Each morning a scheduled Claude task (running on your Claude plan) researches world news, writes the top 10 plus slow-moving shifts, and commits it to this app's GitHub repo. The app grabs it whenever it's online and backfills days you missed.</p>
      <div class="row"><button class="btn sm" data-news>${icon('refresh')} Check for a new bulletin</button><span class="small muted" id="newsstat"></span></div></div>

    <div class="card c-6"><div class="card-h"><h2>Storage</h2></div><div id="store" class="small"></div>
      <div class="row" style="margin-top:10px"><button class="btn sm rust" data-wipe>Erase everything on this laptop</button></div></div>
  </div>`;

  // profile
  root.querySelector('#prof').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    await saveSettings({ names: [f.n0.value.trim(), f.n1.value.trim()], vanName: f.van.value.trim() || 'The Van', units: f.units.value, country: f.country.value, currency: (f.currency.value || 'USD').toUpperCase() });
    toast('Saved');
  };

  // backups
  const lastb = await db.kget('lastBackup');
  root.querySelector('#lastb').textContent = lastb ? `Last backup ${relTime(lastb)}` : 'Never backed up';
  if (navigator.storage?.persisted) root.querySelector('#persist').textContent = (await navigator.storage.persisted()) ? 'Browser storage is marked persistent (won’t be auto-cleared).' : 'Tip: install the app (address bar → Install) so the browser keeps its storage.';
  root.querySelector('[data-b="folder"]').onclick = async () => { try { const r = await backupToFolder(); toast(`Backed up to ${r.folder} (${r.photos} photos)`); render(root); } catch (e) { if (e.name !== 'AbortError') toast(e.message, 'err'); } };
  root.querySelector('[data-b="json"]').onclick = async () => { await downloadData(); toast('Downloaded (photos not included)'); };
  root.querySelector('[data-b="rfolder"]').onclick = async () => { try { const r = await restoreFromFolder(); toast(`Restored ${r.records} records, ${r.photos} photos`); } catch (e) { if (e.name !== 'AbortError') toast(e.message, 'err'); } };
  root.querySelector('[data-b="rjson"]').onchange = async e => { try { const r = await restoreFromFile(e.target.files[0]); toast(`Restored ${r.records} records`); } catch (err) { toast(err.message, 'err'); } };

  // POIs
  const drawHave = async () => {
    const have = await regionsSummary();
    root.querySelector('#have').innerHTML = have.length ? `<table class="t"><thead><tr><th>State</th><th>Points</th><th>Highlights</th><th>Updated</th><th></th></tr></thead><tbody>${have.sort((a, b) => a.name.localeCompare(b.name)).map(r => `<tr><td><b>${esc(r.name)}</b></td><td class="num">${r.total.toLocaleString()}</td>
      <td class="small">${['dump', 'water', 'freecamp', 'laundry', 'gym', 'mustsee'].map(k => `${CATS[k].label.split(' (')[0].split(' &')[0]}: ${r.counts[k] || 0}`).join(' · ')}</td><td class="small">${esc(fmtDate(r.fetched))}</td>
      <td class="r"><button class="btn sm ghost" data-re="${r.id}">Refresh</button><button class="btn sm ghost icon" data-rm="${r.id}" title="Remove">${icon('trash')}</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="padding:12px">No states downloaded yet.</div>';
    root.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { await db.del('pois', b.dataset.rm); drawHave(); });
    root.querySelectorAll('[data-re]').forEach(b => b.onclick = () => runDownloads([b.dataset.re.split('-')[1]]));
  };
  drawHave();
  let busy = false;
  async function runDownloads(codes) {
    if (busy) return toast('A download is already running');
    if (!navigator.onLine) return toast('You need internet to download map points.', 'err');
    busy = true;
    const stat = root.querySelector('#dlstat');
    let ok = 0;
    for (const [n, code] of codes.entries()) {
      const name = COUNTRIES[s.country].subdivisions[code][0];
      try {
        await downloadRegion(s.country, code, (label, i, tot) => { stat.textContent = `${name} (${n + 1}/${codes.length}): ${label}… step ${i + 1} of ${tot}`; });
        ok++;
        drawHave();
      } catch (e) { toast(`${name}: ${e.message}`, 'err'); }
    }
    stat.textContent = `Done: ${ok} of ${codes.length} state${codes.length === 1 ? '' : 's'} saved.`;
    busy = false;
  }
  root.querySelector('[data-dl]').onclick = () => {
    const codes = [...root.querySelectorAll('#states input:checked')].map(i => i.value);
    if (!codes.length) return toast('Tick at least one state');
    runDownloads(codes);
  };

  // basemaps
  const drawBms = async () => {
    let bms = [];
    try { bms = await listBasemaps(); } catch (e) { console.warn(e); }
    root.querySelector('#bms').innerHTML = bms.length ? `<table class="t"><thead><tr><th>File</th><th>Size</th><th>Zoom</th><th>Covers</th><th></th></tr></thead><tbody>${bms.map(b => `<tr><td><b>${esc(b.name)}</b></td><td>${gb(b.size)}</td><td>${b.minZoom}–${b.maxZoom}</td><td class="small">${b.bounds.map(x => x.toFixed(1)).join(', ')}</td><td class="r"><button class="btn sm ghost icon" data-rmb="${esc(b.name)}">${icon('trash')}</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="padding:12px">No region files loaded. The map uses the online basemap when connected.</div>';
    root.querySelectorAll('[data-rmb]').forEach(b => b.onclick = async () => { if (await confirmBox('Remove region file?', `Delete ${b.dataset.rmb} from this laptop?`)) { await removeBasemap(b.dataset.rmb); drawBms(); } });
  };
  drawBms();
  const cmd = root.querySelector('#cmd'), mz = root.querySelector('#mz');
  const sel = new Set(await db.kget('routeStates', []));
  root.querySelectorAll('#states input').forEach(i => { i.checked = sel.has(i.value); });
  const selCount = () => { const n = root.querySelectorAll('#states input:checked').length; root.querySelector('#selcount').textContent = n ? `${n} ticked` : 'none ticked'; };
  selCount();
  const updCmd = () => {
    const codes = [...root.querySelectorAll('#states input:checked')].map(i => i.value);
    const picked = codes.length ? subs.filter(x => codes.includes(x.code)) : subs.filter(x => !['AK', 'HI'].includes(x.code));
    const bb = unionBbox(picked.map(x => x.bbox)).map(v => v.toFixed(3));
    const name = codes.length ? (codes.length <= 4 ? codes.join('-') : `${codes.length}-states`) : 'lower48';
    cmd.value = `powershell -ExecutionPolicy Bypass -File .\\get-region.ps1 -Name ${name}-z${mz.value} -Bbox "${bb.join(',')}" -MaxZoom ${mz.value}`;
  };
  updCmd();
  root.querySelector('#states').onchange = () => { updCmd(); selCount(); db.kset('routeStates', [...root.querySelectorAll('#states input:checked')].map(i => i.value)); };
  mz.onchange = updCmd;
  root.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(cmd.value); toast('Copied'); } catch { cmd.select(); document.execCommand('copy'); toast('Copied'); } };
  root.querySelector('[data-load]').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const st = root.querySelector('#loadstat');
    try {
      await addBasemapFile(f, p => { st.textContent = `Copying… ${Math.round(p * 100)}%`; });
      st.textContent = 'Loaded. The map now works offline in this region.';
      drawBms();
    } catch (err) { st.textContent = ''; toast(err.message, 'err'); }
  };

  // news
  root.querySelector('[data-news]').onclick = async () => { const st = root.querySelector('#newsstat'); st.textContent = 'Checking…'; const r = await syncNews(); st.textContent = r.ok ? 'Up to date.' : r.reason === 'offline' ? 'No internet connection.' : r.reason; };

  // storage
  const est = await navigator.storage?.estimate?.();
  const counts = {};
  for (const k of ['stays', 'places', 'journal', 'photos', 'expenses', 'news']) counts[k] = (await db.keys(k)).length;
  root.querySelector('#store').innerHTML = `${est ? `<p style="margin-top:0">Using <b>${gb(est.usage)}</b> of about ${gb(est.quota)} the browser allows.</p>` : ''}<p>${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(' · ')}</p>`;
  root.querySelector('[data-wipe]').onclick = async () => {
    if (!await confirmBox('Erase everything?', 'This deletes every stay, journal page, photo, expense and downloaded map on this laptop. Back up first. This cannot be undone.', 'Erase it all')) return;
    for (const st of db.STORES) await db.clear(st);
    for (const b of await listBasemaps()) await removeBasemap(b.name);
    toast('Erased'); location.hash = '#/home'; location.reload();
  };
}
