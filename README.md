# Switchback

A van-life dashboard for two: an offline map of everything that matters on the road, a daily
world-news bulletin, weather and local alerts, a trip journal, photos, budget, van maintenance,
tank gauges, a distance odometer and collectible park badges. 70s national-park-poster style.

Live: https://dylanullevig.github.io/switchback/

It's an installable web app (PWA). Everything you enter stays in the browser on your laptop.
No accounts, no API keys, no build step.

## First-time setup (about 15 minutes)

1. Open the app's GitHub Pages URL in **Edge or Chrome** on the laptop, then use the address
   bar's **Install** button. It now opens like a normal app and works offline.
2. **Setup & data → Us & the van**: names, van name.
3. **Setup & data → Where are we headed?**: tick the states on your route.
4. **Step 1, points of interest**: click *Download points for ticked states* (needs internet).
5. **Step 2, basemap region file**: copy the command, save
   [`scripts/get-region.ps1`](scripts/get-region.ps1) somewhere, run the command in PowerShell
   from that folder, then click *Load .pmtiles file*. Rough sizes: one mid-size state at the
   "Roads" level is typically tens to a few hundred MB; the whole lower 48 at street level is
   many GB. The script previews the size before downloading.
6. **Setup & data → Backups**: back up to a folder now and then (OneDrive or a USB drive).

## What's in it

| Page | What it does |
| --- | --- |
| Today | Greeting poster, weather, local alerts with van-specific heads-ups, odometer and counters, mini map, 1 to 3 random photos a day, top stories, tank gauges, current stay, budget pace, to-dos |
| Map | Offline basemap + filterable layers: dump stations, potable water, free/public-land camping, campgrounds, overnight parking & rest areas, gas, mechanics, laundromats, showers, gyms (Anytime Fitness, Crunch, Planet Fitness), libraries, crowd-ranked must-sees, curated must-sees, national parks, your stays, places visited, routes driven, trip plans. Click any spot (e.g. one from iOverlander) to log a stay there |
| News & weather | The daily bulletin (top 10, slow-moving shifts, glossary, archive) and NWS forecast, 7-day, hourly chart and full alert text |
| Trips & stays | Stay log (source, nights, cost, rating, signal), places visited, trip planner with road routing and fuel estimate, routes driven |
| Journal | Notebook-style pages with mood, weather, place and polaroid photos |
| Photos | Drag-and-drop library; choose how many show on the dashboard each day |
| Budget | Monthly budget by category, pace and projection, who-paid split, 6-month trend, fuel log with MPG |
| Van | Water/grey/battery/propane gauges that estimate drain between readings, to-do list, service schedule by miles and months, maintenance log |
| Badges | 63 original park badges plus milestones (nights, miles, states, park sets) |

## Data sources (all free, no keys)

- **Map points**: OpenStreetMap via the Overpass API (`overpass-api.de`, fallback `overpass.kumi.systems`). © OpenStreetMap contributors, ODbL.
- **Must-see ranking**: 12 months of Wikipedia pageviews (Wikimedia REST API) for places that have a Wikipedia article.
- **Offline basemap**: Protomaps daily OpenStreetMap builds, cut with the official `pmtiles` CLI.
- **Online basemap**: OpenFreeMap.
- **Weather & alerts**: National Weather Service (`api.weather.gov`); Open-Meteo outside the U.S. or as a fallback.
- **Road routing**: the public OSRM demo server (`router.project-osrm.org`), cached on device. Fine for occasional trip planning, not for heavy use.
- **News**: a daily scheduled Claude task following [`NEWS_TASK.md`](NEWS_TASK.md) commits `data/news/*.json`.

Park badges are original artwork. They deliberately do not use the NPS arrowhead, which is a registered trademark.

## Limits worth knowing

- **One device.** Data lives in this browser profile. Back up; restoring merges and never deletes.
- **iPhone photos**: Chrome/Edge on Windows can't decode HEIC. Export as JPEG (or set the iPhone camera to "Most Compatible").
- **Overnight parking rules** (rest areas, BLM, USFS) vary by state and district. The map shows what OSM knows, not legal advice. Check signage and the local ranger district.
- **OSM coverage** for dump stations and water is good but not complete; iOverlander/Campendium are still worth checking, and you can log anything you find with a click.
- **Routing offline** falls back to straight-line × 1.25.

## Taking it abroad

Add a country to `js/data/regions.js` (name, currency, units, subdivision ISO codes and bounding
boxes). The Overpass downloader, Protomaps script, and Open-Meteo weather already work worldwide.
NWS alerts are U.S.-only.

## Development

Plain ES modules, no bundler. Serve the folder (`npx http-server -c-1 .`) and open it.
After changing files, run `node tools/stamp-sw.mjs` so the service worker caches the new version.
Vendored: MapLibre GL JS 6.21 (BSD-3), pmtiles 4.5 and @protomaps/basemaps 5.7 (BSD-3),
Noto Sans glyphs (OFL), Shrikhand, Fraunces and Karla fonts (OFL).
