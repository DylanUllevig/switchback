// Weather + alerts. U.S.: National Weather Service (keyless). Elsewhere or as a fallback: Open-Meteo (keyless).
import * as db from './db.js';

const NWS = 'https://api.weather.gov';
const TTL = 30 * 60 * 1000;

export async function getWeather(here, { force = false, units = 'imperial' } = {}) {
  if (!here) return null;
  const key = `wx:${here.lat.toFixed(2)},${here.lon.toFixed(2)}`;
  const hit = await db.get('cache', key);
  if (hit && !force && Date.now() - hit.value.fetched < TTL) return hit.value;
  if (!navigator.onLine) return hit ? { ...hit.value, stale: true } : null;
  let wx = null;
  try { wx = await nws(here); } catch (e) { console.warn('NWS failed, trying Open-Meteo', e); }
  if (!wx) { try { wx = await openMeteo(here, units); } catch (e) { console.warn(e); } }
  if (!wx) return hit ? { ...hit.value, stale: true } : null;
  wx.fetched = Date.now();
  wx.notes = vanNotes(wx);
  await db.put('cache', { key, value: wx });
  await db.kset('lastWx', key);
  return wx;
}

async function j(url) {
  const r = await fetch(url, { headers: { Accept: 'application/geo+json' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

async function nws(here) {
  const pt = await j(`${NWS}/points/${here.lat.toFixed(4)},${here.lon.toFixed(4)}`);
  const p = pt.properties;
  const [fc, hourly, alerts] = await Promise.all([
    j(p.forecast),
    j(p.forecastHourly).catch(() => null),
    getAlerts(here).catch(() => []),
  ]);
  const periods = fc.properties.periods;
  const days = [];
  for (const per of periods) {
    const date = per.startTime.slice(0, 10);
    let d = days.find(x => x.date === date);
    if (!d) { d = { date, name: per.name }; days.push(d); }
    if (per.isDaytime) { d.hi = per.temperature; d.day = per.shortForecast; d.detail = per.detailedForecast; d.pop = per.probabilityOfPrecipitation?.value ?? 0; d.wind = per.windSpeed; d.name = per.name; d.kind = kindOf(per.shortForecast); }
    else { d.lo = per.temperature; d.night = per.shortForecast; d.nightDetail = per.detailedForecast; d.popN = per.probabilityOfPrecipitation?.value ?? 0; d.windN = per.windSpeed; if (!d.kind) d.kind = kindOf(per.shortForecast, true); }
  }
  const hrs = (hourly?.properties?.periods || []).slice(0, 24).map(h => ({ t: h.startTime, temp: h.temperature, pop: h.probabilityOfPrecipitation?.value ?? 0, wind: h.windSpeed, short: h.shortForecast, day: h.isDaytime }));
  const first = periods[0];
  const loc = p.relativeLocation?.properties;
  return {
    source: 'National Weather Service', unit: 'F',
    place: loc ? `${loc.city}, ${loc.state}` : null,
    now: { temp: hrs[0]?.temp ?? first.temperature, short: hrs[0]?.short ?? first.shortForecast, kind: kindOf(hrs[0]?.short ?? first.shortForecast, !(hrs[0]?.day ?? first.isDaytime)), wind: hrs[0]?.wind ?? first.windSpeed },
    today: { name: first.name, detail: first.detailedForecast, next: periods[1] ? { name: periods[1].name, detail: periods[1].detailedForecast } : null },
    days: days.slice(0, 7), hours: hrs, alerts,
  };
}

export async function getAlerts(here) {
  const a = await j(`${NWS}/alerts/active?point=${here.lat.toFixed(4)},${here.lon.toFixed(4)}`);
  return (a.features || []).map(f => {
    const p = f.properties;
    return { id: p.id, event: p.event, severity: p.severity, urgency: p.urgency, headline: p.headline, description: p.description || '', instruction: p.instruction || '', onset: p.onset || p.effective, ends: p.ends || p.expires, area: p.areaDesc, sender: p.senderName };
  });
}

const WMO = c => c === 0 ? ['Clear', 'sun'] : c <= 2 ? ['Partly cloudy', 'partly'] : c === 3 ? ['Overcast', 'cloud'] : c <= 48 ? ['Fog', 'fog'] : c <= 57 ? ['Drizzle', 'rain'] : c <= 67 ? ['Rain', 'rain'] : c <= 77 ? ['Snow', 'snow'] : c <= 82 ? ['Showers', 'rain'] : c <= 86 ? ['Snow showers', 'snow'] : ['Thunderstorms', 'storm'];

async function openMeteo(here, units) {
  const imp = units !== 'metric';
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${here.lat}&longitude=${here.lon}&current=temperature_2m,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&forecast_days=7&timezone=auto${imp ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : ''}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Open-Meteo ' + r.status);
  const d = await r.json();
  const wu = imp ? 'mph' : 'km/h';
  const days = d.daily.time.map((date, i) => {
    const [short, kind] = WMO(d.daily.weather_code[i]);
    return { date, name: new Date(date + 'T12:00').toLocaleDateString(undefined, { weekday: 'long' }), hi: Math.round(d.daily.temperature_2m_max[i]), lo: Math.round(d.daily.temperature_2m_min[i]), day: short, kind, pop: d.daily.precipitation_probability_max[i] ?? 0, wind: `${Math.round(d.daily.wind_speed_10m_max[i])} ${wu}` };
  });
  const nowIdx = Math.max(0, d.hourly.time.findIndex(t => t >= d.current.time.slice(0, 13)));
  const hours = d.hourly.time.slice(nowIdx, nowIdx + 24).map((t, k) => ({ t, temp: Math.round(d.hourly.temperature_2m[nowIdx + k]), pop: d.hourly.precipitation_probability[nowIdx + k] ?? 0, wind: `${Math.round(d.hourly.wind_speed_10m[nowIdx + k])} ${wu}`, short: WMO(d.hourly.weather_code[nowIdx + k])[0] }));
  const [short, kind] = WMO(d.current.weather_code);
  const t0 = days[0];
  return {
    source: 'Open-Meteo', unit: imp ? 'F' : 'C', place: null,
    now: { temp: Math.round(d.current.temperature_2m), short, kind: d.current.is_day ? kind : nightKind(kind), wind: `${Math.round(d.current.wind_speed_10m)} ${wu}` },
    today: { name: 'Today', detail: `${t0.day}. High ${t0.hi}°, low ${t0.lo}°. Precipitation chance ${t0.pop}%. Wind up to ${t0.wind}.` },
    days, hours, alerts: [],
  };
}

const nightKind = k => k === 'sun' ? 'moon' : k === 'partly' ? 'moonpartly' : k;
export function kindOf(s = '', night = false) {
  const t = s.toLowerCase();
  let k = 'cloud';
  if (/thunder|t-storm/.test(t)) k = 'storm';
  else if (/snow|flurr|sleet|blizzard|ice/.test(t)) k = 'snow';
  else if (/rain|shower|drizzle/.test(t)) k = 'rain';
  else if (/fog|haze|smoke|dust/.test(t)) k = 'fog';
  else if (/wind|breezy|blustery/.test(t) && !/cloud/.test(t)) k = 'wind';
  else if (/partly|mostly sunny|mostly clear|few clouds/.test(t)) k = 'partly';
  else if (/sunny|clear|fair/.test(t)) k = 'sun';
  return night ? nightKind(k) : k;
}

// Plain-language heads-ups that matter when you live in a van.
export function vanNotes(wx) {
  const notes = [];
  const F = wx.unit === 'F';
  const freeze = F ? 32 : 0, hard = F ? 20 : -7, hot = F ? 95 : 35;
  const mph = w => { const m = String(w || '').match(/(\d+)(?:\s*to\s*(\d+))?/); if (!m) return 0; const v = +(m[2] || m[1]); return /km/.test(w) ? v / 1.609 : v; };
  for (const d of wx.days) {
    const label = d.name || d.date;
    if (d.lo != null && d.lo <= hard) notes.push({ level: 'high', text: `${label}: low of ${d.lo}°. Hard freeze. Keep the cabin heated or drain the fresh tank and lines.` });
    else if (d.lo != null && d.lo <= freeze) notes.push({ level: 'mid', text: `${label}: low of ${d.lo}°. Freezing overnight; protect exposed water lines and the grey tank valve.` });
    if (d.hi != null && d.hi >= hot) notes.push({ level: 'mid', text: `${label}: high of ${d.hi}°. Park in shade, vent the van, and watch lithium battery temps.` });
    const gust = Math.max(mph(d.wind), mph(d.windN));
    if (gust >= 30) notes.push({ level: 'high', text: `${label}: winds to ${Math.round(gust)} mph. Rough day for a high-profile van on open highway.` });
    if ((d.pop || 0) >= 70 && /snow/i.test(d.day || '')) notes.push({ level: 'mid', text: `${label}: ${d.pop}% chance of snow. Check chain laws on mountain passes.` });
  }
  return notes.slice(0, 5);
}

// Pull the WHAT / WHEN / IMPACTS lines out of an NWS alert so the summary reads like a person wrote it.
export function alertGist(a) {
  const pick = (k) => { const m = a.description.match(new RegExp('\\* ' + k + '\\.\\.\\.([\\s\\S]*?)(?=\\n\\n|\\n\\* |$)')); return m ? m[1].replace(/\s+/g, ' ').trim() : ''; };
  const what = pick('WHAT'), when = pick('WHEN'), impacts = pick('IMPACTS');
  const fallback = a.description.replace(/\s+/g, ' ').trim().split(/(?<=\.)\s/).slice(0, 2).join(' ');
  return { what: what || fallback, when, impacts };
}

const SEV = { Extreme: 4, Severe: 3, Moderate: 2, Minor: 1, Unknown: 0 };
export function alertsSummary(alerts) {
  if (!alerts?.length) return { line: 'No active weather alerts for this spot.', level: 0 };
  const sorted = [...alerts].sort((a, b) => (SEV[b.severity] || 0) - (SEV[a.severity] || 0));
  const top = sorted[0];
  const until = top.ends ? ` until ${new Date(top.ends).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : '';
  const others = sorted.length > 1 ? ` Also: ${[...new Set(sorted.slice(1).map(a => a.event))].join(', ')}.` : '';
  return { line: `${top.event}${until}. ${alertGist(top).what}${others}`, level: SEV[top.severity] || 0, sorted };
}

// ---------- poster-style weather icons ----------
export function wxIcon(kind) {
  const sun = '<circle cx="32" cy="32" r="12" fill="#f2c14e" stroke="#3b2416" stroke-width="3"/>' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="30" y="6" width="4" height="9" rx="2" fill="#d9622b" transform="rotate(${a} 32 32)"/>`).join('');
  const moon = '<path d="M40 14a18 18 0 1 0 10 30A15 15 0 0 1 40 14z" fill="#f4e7c9" stroke="#3b2416" stroke-width="3"/>';
  const cloud = (x = 0, y = 0, c = '#fbf2dc') => `<path transform="translate(${x} ${y})" d="M18 48h30a10 10 0 0 0 0-20 13 13 0 0 0-25-3 9 9 0 0 0-5 23z" fill="${c}" stroke="#3b2416" stroke-width="3" stroke-linejoin="round"/>`;
  const drops = '<path d="M22 54l-3 6M32 54l-3 6M42 54l-3 6" stroke="#2d6e6a" stroke-width="3.5" stroke-linecap="round"/>';
  const flakes = '<g fill="#fff" stroke="#3b2416" stroke-width="1.5"><circle cx="22" cy="57" r="3"/><circle cx="33" cy="60" r="3"/><circle cx="44" cy="57" r="3"/></g>';
  const bolt = '<path d="M34 46l-8 12h7l-3 9 10-14h-7l3-7z" fill="#f2c14e" stroke="#3b2416" stroke-width="2.5" stroke-linejoin="round"/>';
  const fog = '<g stroke="#8c6f55" stroke-width="4" stroke-linecap="round"><path d="M12 26h40M8 36h44M14 46h38"/></g>';
  const wind = '<g fill="none" stroke="#2d6e6a" stroke-width="4" stroke-linecap="round"><path d="M8 26h32a7 7 0 1 0-7-7"/><path d="M8 38h42a7 7 0 1 1-7 7"/></g>';
  const parts = {
    sun, moon,
    partly: `<g transform="translate(-6 -8) scale(.9)">${sun}</g>${cloud(4, 4)}`,
    moonpartly: `<g transform="translate(-4 -6) scale(.8)">${moon}</g>${cloud(4, 4)}`,
    cloud: cloud(-2, -4, '#ecdcb6') + cloud(4, 2),
    rain: cloud(0, -6) + drops,
    snow: cloud(0, -8) + flakes,
    storm: cloud(0, -10, '#c9b48c') + bolt,
    fog, wind,
  };
  return `<svg viewBox="0 0 64 68" aria-hidden="true">${parts[kind] || parts.cloud}</svg>`;
}
