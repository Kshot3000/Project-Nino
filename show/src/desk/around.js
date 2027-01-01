// What is around a home: nearby public schools, and trips buyers ask about. No page code, so tests/desk.test.mjs can check it.
// Schools are listed by distance only. Ratings are left out on purpose: judging schools in housing ads can steer buyers, which fair housing rules forbid.
const text = (x, n) => (typeof x === 'string' ? x.trim().slice(0, n) : ''), title = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s\-/(.])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/ (Of|And|The|For|At|In)(?= )/g, (w) => w.toLowerCase()) : s);
export const HOW = { driving: 'by car', transit: 'by train or bus', bicycling: 'by bike', walking: 'on foot' };
/** Straight-line miles between two places. */
export function miles(a, b) { const r = Math.PI / 180, p = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2; return 7917.5 * Math.asin(Math.sqrt(p)); }
export const away = (m) => (m < 0.1 ? 'under 0.1 miles' : `${m.toFixed(1)} miles`);

/** OpenStreetMap turns an address into a place on the map. One request for one tap, as its rules ask. */
export const placeUrl = (address, town) => `https://nominatim.openstreetmap.org/search?${new URLSearchParams({ q: [address, town].filter(Boolean).join(', '), format: 'jsonv2', limit: '1', countrycodes: 'us' })}`;
export function readPlace(d) { const p = Array.isArray(d) ? d[0] : null, at = { lat: +p?.lat, lon: +p?.lon }; return p && sound(at) ? { ...at, name: text(p.display_name, 200) } : null; }
const sound = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

/** The US government's list of public schools, 2024 to 2025 (National Center for Education Statistics). */
export const schoolsUrl = ({ lat, lon }, within = 3) => `https://nces.ed.gov/opengis/rest/services/K12_School_Locations/EDGE_GEOCODE_PUBLICSCH_2425/MapServer/0/query?${new URLSearchParams({ where: '1=1', geometry: `${lon},${lat}`, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', distance: String(within), units: 'esriSRUnit_StatuteMile', outFields: 'NCESSCH,NAME,CITY,LAT,LON', returnGeometry: 'false', f: 'json' })}`;
export function readSchools(d, home, most = 12) {
  if (!Array.isArray(d?.features)) return null; const seen = new Set();
  return d.features.map((f) => f?.attributes ?? {}).map((a) => ({ id: text(String(a.NCESSCH ?? ''), 20), name: title(text(a.NAME, 80)), town: title(text(a.CITY, 40)), miles: +miles(home, { lat: +a.LAT, lon: +a.LON }).toFixed(2) })).filter((s) => s.name && Number.isFinite(s.miles) && !seen.has(s.id || s.name) && seen.add(s.id || s.name)).sort((a, b) => a.miles - b.miles).slice(0, most).map((s, i) => ({ ...s, on: i < 5 }));
}

/** Google Maps with the trip filled in, for live times. Nothing is sent until someone taps it. */
export const tripUrl = (from, to, how = 'driving') => `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', origin: from, destination: to, travelmode: Object.hasOwn(HOW, how) ? how : 'driving' })}`;
/** From storage or a saved copy: only what we know, with the right types. */
export function cleanAround(o) {
  const list = (a, n) => (Array.isArray(a) ? a.slice(0, n).filter((x) => x && typeof x === 'object') : []), id = (x) => text(x, 40).replace(/[^\w-]/g, '');
  return { schools: list(o?.schools, 40).map((s) => ({ id: id(s.id), name: text(s.name, 80), town: text(s.town, 40), miles: Math.min(99, Math.max(0, +s.miles || 0)), on: !!s.on })).filter((s) => s.name && s.id), trips: list(o?.trips, 20).map((t) => ({ id: id(t.id), to: text(t.to, 80), mins: Math.min(600, Math.max(0, Math.round(+t.mins) || 0)), how: Object.hasOwn(HOW, t.how ?? '') ? t.how : 'driving' })).filter((t) => t.to && t.id) };
}
