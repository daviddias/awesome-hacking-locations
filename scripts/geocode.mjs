import fs from 'node:fs';
import { catalogPath, loadCatalog } from './catalog.mjs';

// Fills in missing "coordinates" with OpenStreetMap's Nominatim service.
// Nominatim allows at most one request per second.

const USER_AGENT = 'awesome-hacking-locations (https://github.com/daviddias/awesome-hacking-locations)';
const MAX_DISTANCE_KM = 60;

const catalog = loadCatalog();
const flags = new Map(catalog.countries.map((c) => [c.name, c.flag]));
const cache = new Map();
let last = 0;
const budgetArg = process.argv.indexOf('--budget');
const deadline = budgetArg > 0 ? Date.now() + Number(process.argv[budgetArg + 1]) * 1000 : Infinity;

const countryCode = (name) => {
  const letters = [...(flags.get(name) ?? '')].map((ch) => ch.codePointAt(0) - 0x1f1e6);
  return letters.length === 2 && letters.every((n) => n >= 0 && n < 26)
    ? letters.map((n) => String.fromCharCode(97 + n)).join('')
    : '';
};

const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

async function search(params) {
  const qs = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', limit: '5', ...params }).toString();
  if (cache.has(qs)) return cache.get(qs);
  if (Date.now() > deadline) throw new Error('ran out of time');
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${qs}`, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Nominatim returned ${res.status}`);
  const results = await res.json();
  cache.set(qs, results);
  return results;
}

const point = (r) => ({ lat: Number(Number(r.lat).toFixed(5)), lng: Number(Number(r.lon).toFixed(5)) });

function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const ABBREVIATIONS = {
  pt: [[/\bR\.\s/g, 'Rua '], [/\bAv\.\s/g, 'Avenida ']],
  es: [[/^(C\/|C\.)\s/g, 'Carrer ']],
  fr: [[/\bPl\.\s/g, 'Place '], [/\bBd\s/g, 'Boulevard ']],
  de: [[/(\w)str\./gi, '$1straße'], [/\bStr\./g, 'Straße']],
};

function cleanAddress(address, code) {
  let s = address
    .replace(/\([^)]*\)/g, ' ')
    .replace(/(#|\bSTE\b)\s*[\w-]+/gi, ' ')
    .replace(/(^|[\s,])(nr|nº|n)\.?\s*(?=\d)/gi, '$1')
    .replace(/,\s*first floor/i, '');
  for (const [re, to] of ABBREVIATIONS[code] ?? []) s = s.replace(re, to);
  return s.replace(/\s+/g, ' ').trim();
}

const GENERIC = new Set(['street', 'road', 'avenue', 'drive', 'rua', 'avenida', 'carrer', 'calle', 'rue', 'via', 'place', 'plaza', 'praca', 'boulevard', 'strasse', 'ulica', 'gate', 'gatan']);

/** Whether a result lies on the street named in the address. */
function onAddress(result, address) {
  const a = result.address ?? {};
  const road = a.road ?? a.pedestrian ?? a.square ?? a.place ?? (result.place_rank < 28 ? result.name : '');
  const tokens = (s) => fold(s).replace(/ß/g, 'ss').split(/[^\p{L}\p{N}]+/u).filter((w) => /\p{L}/u.test(w));
  const words = tokens(road).filter((w) => w.length > 2 && !GENERIC.has(w));
  const text = tokens(address);
  return words.some((w) => text.some((t) => t === w || (w.length > 6 && t.startsWith(w.slice(0, 6)))));
}

async function locate(place, loc) {
  const code = countryCode(loc.country);
  const scope = code ? { countrycodes: code } : {};
  const [cityHit] = await search({ q: code ? loc.city : `${loc.city}, ${loc.country}`, ...scope });
  if (!cityHit) return null;
  const city = point(cityHit);
  const near = (r) => distanceKm(city, point(r)) <= MAX_DISTANCE_KM;
  const box = { viewbox: [city.lng - 0.6, city.lat + 0.5, city.lng + 0.6, city.lat - 0.5].join(','), bounded: '1' };

  if (place.address) {
    const address = cleanAddress(place.address, code);
    const firstPart = address.split(',').find((part) => /\d/.test(part) && /\p{L}{3}/u.test(part))?.trim();
    const queries = [`${place.address}, ${loc.city}`, `${address}, ${loc.city}`, address];
    if (firstPart) queries.push(`${firstPart}, ${loc.city}`);
    let street = null;
    for (const q of new Set(queries)) {
      const hits = (await search({ q, ...scope, ...box })).filter((r) => near(r) && onAddress(r, address));
      const exact = hits.find((r) => r.place_rank >= 28);
      if (exact) return { ...point(exact), hit: exact.display_name };
      street ??= hits.find((r) => r.place_rank >= 26);
    }

    const name = fold(loc.name.replace(/\([^)]*\)/g, '').trim());
    const named = (await search({ q: `${loc.name}, ${loc.city}`, ...scope, ...box })).find(
      (r) => near(r) && r.place_rank >= 28 && r.name && (fold(r.name).includes(name) || name.includes(fold(r.name))) &&
        (onAddress(r, address) || (street && distanceKm(point(r), point(street)) < 0.5)),
    );
    if (named) return { ...point(named), hit: `name: ${named.display_name}` };
    if (street) return { ...point(street), hit: `street: ${street.display_name}` };
  }
  return { ...city, approximate: true, hit: `city: ${cityHit.display_name}` };
}

function withCoordinates(place, coordinates) {
  const entries = Object.entries(place).filter(([k]) => k !== 'coordinates');
  const anchor = entries.findLastIndex(([k]) => k === 'address' || k === 'map');
  entries.splice(anchor < 0 ? entries.length : anchor + 1, 0, ['coordinates', coordinates]);
  return Object.fromEntries(entries);
}

// An optional cache file lets a rerun reuse earlier lookups.
const cacheArg = process.argv.indexOf('--cache');
const cachePath = cacheArg > 0 ? process.argv[cacheArg + 1] : null;
const known = cachePath && fs.existsSync(cachePath) ? JSON.parse(fs.readFileSync(cachePath, 'utf8')) : {};

let added = 0;
let failed = false;

async function fill(place, loc) {
  const key = JSON.stringify([loc.country, loc.city, loc.name, place.address ?? '']);
  let coordinates = known[key];
  if (!coordinates) {
    const found = await locate(place, loc);
    if (!found) {
      console.warn(`${loc.name} (${loc.city}): could not find the city`);
      return place;
    }
    const { hit, ...rest } = found;
    coordinates = known[key] = rest;
    console.log(`${loc.name} (${loc.city}) -> ${hit}`);
  }
  added++;
  return withCoordinates(place, coordinates);
}

try {
  for (const [i, loc] of catalog.locations.entries()) {
    if (!loc.coordinates) catalog.locations[i] = await fill(loc, loc);
    const branches = catalog.locations[i].branches ?? [];
    for (const [j, b] of branches.entries()) {
      if (!b.coordinates && b.address) branches[j] = await fill(b, loc);
    }
  }
} catch (error) {
  failed = true;
  console.error(`Geocoding stopped: ${error.message}`);
}

if (cachePath) fs.writeFileSync(cachePath, JSON.stringify(known));
if (added) fs.writeFileSync(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`Added ${added} coordinates.`);
if (failed) process.exitCode = 1;
