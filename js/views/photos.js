import * as db from '../db.js';
import { esc, icon, fmtDate, toast, confirmBox, modal } from '../ui.js';
import { addPhotos, thumbUrl, forgetUrls } from '../photostore.js';
import { getSettings, saveSettings } from '../settings.js';
import { mountCarousel } from '../components.js';
import { getHere } from '../geo.js';

export async function render(root) {
  const s = await getSettings();
  root.innerHTML = `<div class="row between" style="margin-bottom:18px"><div><span class="eyebrow">The camera roll</span><h1>Photos</h1></div>
    <label class="row small">Dashboard shows <select id="ppd" style="width:auto">${[1, 2, 3].map(n => `<option ${s.photosPerDay === n ? 'selected' : ''}>${n}</option>`).join('')}</select> random photo(s) a day</label></div>
    <div class="grid">
      <div class="card c-8">
        <div class="drop" id="drop">${icon('upload', 'width="34" height="34"')}<p class="display" style="font-size:1.4rem;margin:.3em 0">Drop photos here</p>
          <p class="small muted">or <label class="btn sm" style="display:inline-flex">choose files<input type="file" accept="image/*" multiple hidden id="pick"></label> · JPEG/PNG/WebP. Resized to 2048 px and stored on this laptop only.</p></div>
      </div>
      <div class="card c-4" style="padding:12px"><span class="eyebrow" style="padding:4px 6px;display:block">Today's picks</span><div id="car"></div></div>
      <div class="card c-12"><div class="card-h"><h2 id="count">Library</h2><span class="small muted" id="usage"></span></div><div class="photo-grid" id="grid"></div></div>
    </div>`;
  let stopCar = await mountCarousel(root.querySelector('#car'), s.photosPerDay);

  const grid = root.querySelector('#grid');
  async function draw() {
    forgetUrls();
    const photos = (await db.all('photos')).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
    root.querySelector('#count').textContent = `Library · ${photos.length}`;
    const est = await navigator.storage?.estimate?.();
    if (est) root.querySelector('#usage').textContent = `Using ${(est.usage / 1e9).toFixed(2)} GB of ~${(est.quota / 1e9).toFixed(0)} GB available to the app`;
    grid.innerHTML = photos.map(p => `<figure data-id="${p.id}" style="${p.hidden ? 'opacity:.45' : ''}"><img src="${thumbUrl(p)}" alt="${esc(p.caption || p.name)}" loading="lazy"><figcaption>${esc(p.caption || p.place || '')}<br><span class="tiny muted">${esc(fmtDate(p.date))}${p.hidden ? ' · hidden from carousel' : ''}</span></figcaption></figure>`).join('') || '<div class="empty">No photos yet.</div>';
  }
  await draw();

  async function ingest(files) {
    if (!files.length) return;
    const here = await getHere();
    toast(`Adding ${files.length} photo${files.length === 1 ? '' : 's'}…`);
    const added = await addPhotos(files, { place: here?.label && here.label !== 'Current location' ? here.label : '' });
    const bad = files.length - added.length;
    toast(`Added ${added.length}${bad ? `. ${bad} couldn’t be read (iPhone HEIC? Export as JPEG first).` : '.'}`, bad ? 'err' : '');
    await draw(); stopCar(); stopCar = await mountCarousel(root.querySelector('#car'), s.photosPerDay);
  }
  const drop = root.querySelector('#drop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); ingest([...e.dataTransfer.files]); };
  root.querySelector('#pick').onchange = e => ingest([...e.target.files]);
  root.querySelector('#ppd').onchange = async e => { await saveSettings({ photosPerDay: +e.target.value }); s.photosPerDay = +e.target.value; stopCar(); stopCar = await mountCarousel(root.querySelector('#car'), s.photosPerDay); };

  grid.onclick = async e => {
    const f = e.target.closest('[data-id]'); if (!f) return;
    const p = await db.get('photos', f.dataset.id);
    const url = URL.createObjectURL(p.blob);
    await modal({
      title: 'Photo', wide: true,
      body: `<img src="${url}" style="width:100%;border-radius:12px;border:2px solid var(--line);margin-bottom:14px" alt="">`,
      danger: 'Delete photo',
      onDanger: async () => { if (await confirmBox('Delete photo?', 'This removes it from the laptop.')) await db.del('photos', p.id); },
      fields: [
        { name: 'caption', label: 'Caption', value: p.caption, full: true },
        { name: 'place', label: 'Place', value: p.place },
        { name: 'date', label: 'Date', type: 'date', value: p.date },
        { name: 'hidden', label: 'Hide from the daily carousel', type: 'checkbox', value: p.hidden, full: true },
        { name: 'dl', type: 'html', full: true, html: `<a class="btn sm ghost" href="${url}" download="${esc(p.name || 'photo.jpg')}">${icon('download')} Download</a>` },
      ],
      onSubmit: d => db.put('photos', { ...p, caption: d.caption, place: d.place, date: d.date, hidden: d.hidden }),
    });
    URL.revokeObjectURL(url);
    draw();
  };
  return () => { stopCar(); forgetUrls(); };
}
