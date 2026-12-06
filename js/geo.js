// Location helpers. "Here" is, in order: an active stay, the last device fix, or a spot you set on the map.
import * as db from './db.js';

export const KM_PER_MI = 1.609344;
export function haversineKm(a, b) {
  const R = 6371, toR = x => x * Math.PI / 180;
  const dLat = toR(b.lat - a.lat), dLon = toR(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const kmToMi = km => km / KM_PER_MI;
// straight-line to rough road distance when we can't route (offline)
export const ROAD_FACTOR = 1.25;

export async function getHere() {
  const stays = await db.all('stays');
  const active = stays.filter(s => s.ongoing).sort((a, b) => b.start.localeCompare(a.start))[0];
  const manual = await db.kget('here');
  if (active && (!manual || (manual.ts || 0) < (active.updated || 0))) {
    return { lat: active.lat, lon: active.lon, label: active.name, source: 'stay', ts: active.updated };
  }
  return manual;
}

export async function setHere(lat, lon, label, source = 'manual') {
  const v = { lat: +lat, lon: +lon, label: label || `${(+lat).toFixed(3)}, ${(+lon).toFixed(3)}`, source, ts: Date.now() };
  await db.kset('here', v);
  return v;
}

export function deviceFix(timeout = 12000) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser has no location access.'));
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }),
      e => reject(new Error(e.code === 1 ? 'Location permission was denied. Set your spot on the map instead.' : 'Couldn’t get a location fix. Set your spot on the map instead.')),
      { enableHighAccuracy: false, timeout, maximumAge: 10 * 60 * 1000 });
  });
}

export async function locateMe() {
  const f = await deviceFix();
  return setHere(f.lat, f.lon, 'Current location', 'device');
}

export function fmtDist(km, units = 'imperial') {
  if (units === 'metric') return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km).toLocaleString()} km`;
  const mi = kmToMi(km);
  return mi < 10 ? `${mi.toFixed(1)} mi` : `${Math.round(mi).toLocaleString()} mi`;
}
