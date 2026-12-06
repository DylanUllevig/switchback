// Forms for logging stays, visited places and trip stops (used from the map and the Trips page).
import * as db from './db.js';
import { modal, toast, today, esc, confirmBox } from './ui.js';
import { PARKS } from './data/parks.js';
import { whereIs, subdivisionList } from './data/regions.js';
import { nearestPark } from './stats.js';
import { setHere } from './geo.js';

const SOURCES = ['', 'iOverlander', 'Campendium', 'FreeRoam', 'The Dyrt', 'Harvest Hosts', 'Recreation.gov', 'BLM / USFS land', 'Boondockers Welcome', 'Walmart / store lot', 'Friend’s driveway', 'Found it ourselves', 'Other'];
const parkOptions = () => [['', '— not in a national park —'], ...PARKS.map(p => [p.id, `${p.name} (${p.state})`])];
const stateOptions = () => [['', '—'], ...subdivisionList('US').map(s => [s.code, s.name])];

export async function stayForm(pre = {}) {
  const isNew = !pre.id;
  const park = pre.parkId ?? (pre.lat != null ? nearestPark(pre.lat, pre.lon)?.id : '') ?? '';
  const st = pre.state ?? (pre.lat != null ? whereIs(pre.lat, pre.lon)?.code : '') ?? '';
  const r = await modal({
    title: isNew ? 'Log a stay' : 'Edit stay',
    danger: isNew ? null : 'Delete',
    onDanger: async () => { await db.del('stays', pre.id); toast('Stay deleted'); },
    fields: [
      { name: 'name', label: 'Spot name', value: pre.name || '', required: true, full: true, placeholder: 'e.g. BLM pull-off above the river' },
      { name: 'start', label: 'Arrived', type: 'date', value: pre.start || today(), required: true },
      { name: 'ongoing', label: 'We’re still here', type: 'checkbox', value: isNew ? true : !!pre.ongoing },
      { name: 'nights', label: 'Nights stayed (if you’ve left)', type: 'number', min: 0, value: pre.nights ?? '' },
      { name: 'source', label: 'Found it on', type: 'select', options: SOURCES, value: pre.source || '' },
      { name: 'link', label: 'Link (iOverlander etc.)', type: 'url', value: pre.link || '', full: true, placeholder: 'https://' },
      { name: 'lat', label: 'Latitude', type: 'number', step: 'any', value: pre.lat ?? '', required: true },
      { name: 'lon', label: 'Longitude', type: 'number', step: 'any', value: pre.lon ?? '', required: true },
      { name: 'cost', label: 'Cost per night ($, 0 = free)', type: 'number', step: '0.01', min: 0, value: pre.cost ?? 0 },
      { name: 'rating', label: 'Rating', type: 'select', options: [['', '—'], ['5', '★★★★★ Would return'], ['4', '★★★★'], ['3', '★★★ Fine'], ['2', '★★'], ['1', '★ Never again']], value: pre.rating || '' },
      { name: 'parkId', label: 'National park', type: 'select', options: parkOptions(), value: park || '' },
      { name: 'state', label: 'State', type: 'select', options: stateOptions(), value: st || '' },
      { name: 'cell', label: 'Cell signal', type: 'select', options: ['', 'None', '1 bar', '2 bars', '3+ bars', 'Starlink only'], value: pre.cell || '' },
      { name: 'notes', label: 'Notes', type: 'textarea', value: pre.notes || '', full: true, placeholder: 'Road in, level spots, noise, neighbors, rangers…' },
    ],
    onSubmit: async (d) => {
      if (!d.ongoing && (d.nights == null || d.nights === '')) throw new Error('Enter how many nights, or tick “still here”.');
      const rec = { ...pre, ...d, lat: +d.lat, lon: +d.lon, nights: d.ongoing ? null : +d.nights, cost: +d.cost || 0, rating: d.rating ? +d.rating : null };
      if (d.ongoing) {
        // only one active stay at a time: close out the previous one
        for (const s of await db.all('stays')) {
          if (s.ongoing && s.id !== rec.id) {
            const n = Math.max(1, Math.round((new Date(rec.start) - new Date(s.start)) / 86400000));
            await db.put('stays', { ...s, ongoing: false, nights: n });
          }
        }
      }
      await db.put('stays', rec);
      if (d.ongoing) await setHere(rec.lat, rec.lon, rec.name, 'stay');
      toast(isNew ? 'Stay logged' : 'Stay updated');
      return rec;
    },
  });
  return r;
}

export async function placeForm(pre = {}) {
  const isNew = !pre.id;
  const park = pre.parkId ?? (pre.lat != null ? nearestPark(pre.lat, pre.lon)?.id : '') ?? '';
  return modal({
    title: isNew ? 'Mark a place visited' : 'Edit place',
    danger: isNew ? null : 'Delete',
    onDanger: async () => { await db.del('places', pre.id); toast('Removed'); },
    fields: [
      { name: 'name', label: 'Place', value: pre.name || '', required: true, full: true },
      { name: 'date', label: 'Date', type: 'date', value: pre.date || today(), required: true },
      { name: 'kind', label: 'Kind', type: 'select', options: [['park', 'National park'], ['mustsee', 'Must-see'], ['town', 'Town'], ['hike', 'Hike'], ['food', 'Food & drink'], ['other', 'Other']], value: pre.kind || (park ? 'park' : 'mustsee') },
      { name: 'parkId', label: 'National park (earns the badge)', type: 'select', options: parkOptions(), value: park || '' },
      { name: 'lat', label: 'Latitude', type: 'number', step: 'any', value: pre.lat ?? '', required: true },
      { name: 'lon', label: 'Longitude', type: 'number', step: 'any', value: pre.lon ?? '', required: true },
      { name: 'rating', label: 'Rating', type: 'select', options: [['', '—'], ['5', '★★★★★'], ['4', '★★★★'], ['3', '★★★'], ['2', '★★'], ['1', '★']], value: pre.rating || '' },
      { name: 'state', label: 'State', type: 'select', options: stateOptions(), value: pre.state ?? (pre.lat != null ? whereIs(pre.lat, pre.lon)?.code : '') ?? '' },
      { name: 'notes', label: 'Notes', type: 'textarea', value: pre.notes || '', full: true },
    ],
    onSubmit: async (d) => {
      const rec = { ...pre, ...d, lat: +d.lat, lon: +d.lon, rating: d.rating ? +d.rating : null };
      await db.put('places', rec);
      toast(d.parkId ? 'Visited! Badge unlocked if it’s new.' : 'Marked visited');
      return rec;
    },
  });
}

export async function addToTrip(pt) {
  const trips = (await db.all('trips')).filter(t => t.status !== 'done');
  const opts = [...trips.map(t => [t.id, t.name]), ['__new', '+ New trip…']];
  const r = await modal({
    title: 'Add to a trip',
    body: `<p class="small" style="margin-top:0">Adding <b>${esc(pt.name)}</b>.</p>`,
    fields: [
      { name: 'trip', label: 'Trip', type: 'select', options: opts, value: trips[0]?.id || '__new' },
      { name: 'newName', label: 'New trip name (if new)', value: '', placeholder: 'e.g. Utah loop' },
      { name: 'date', label: 'Planned date (optional)', type: 'date', value: '' },
    ],
    onSubmit: async (d) => {
      let trip;
      if (d.trip === '__new') {
        if (!d.newName.trim()) throw new Error('Name the new trip.');
        trip = { name: d.newName.trim(), stops: [], status: 'planned' };
      } else trip = await db.get('trips', d.trip);
      trip.stops = [...(trip.stops || []), { id: crypto.randomUUID(), name: pt.name, lat: pt.lat, lon: pt.lon, date: d.date || '', done: false }];
      trip.route = null;
      await db.put('trips', trip);
      toast(`Added to ${trip.name}`);
      return trip;
    },
  });
  return r;
}

export { confirmBox };
