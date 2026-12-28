import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const catalogPath = path.join(root, 'data', 'catalog.json');

const NEGATIVE = new Set(['x', '✘', '❌', '⛔', 'no', 'nope', 'none', 'false']);

/** Whether a wifi/power value means the amenity is available. */
export function isAvailable(value) {
  if (value === true) return true;
  if (typeof value !== 'string') return false;
  const v = value.trim().toLowerCase();
  return v !== '' && v !== '?' && !NEGATIVE.has(v);
}

const isUrl = (v) => typeof v === 'string' && /^https?:\/\/\S+$/.test(v);
const isFeature = (v) => v === true || v === false || v === null || typeof v === 'string';

function checkPlace(place, where, errors) {
  for (const key of ['wifi', 'power']) {
    if (!isFeature(place[key])) errors.push(`${where}: "${key}" must be true, false, null or a string`);
  }
  if (place.climatization !== undefined && !isFeature(place.climatization)) {
    errors.push(`${where}: "climatization" must be true, false, null or a string`);
  }
  for (const key of ['address', 'hours']) {
    if (place[key] !== undefined && typeof place[key] !== 'string') errors.push(`${where}: "${key}" must be a string`);
  }
  if (place.map != null && !isUrl(place.map)) errors.push(`${where}: "map" must be an http(s) URL or null`);
  if (place.coordinates !== undefined) {
    const { lat, lng, approximate } = place.coordinates ?? {};
    const inRange = (v, max) => Number.isFinite(v) && Math.abs(v) <= max;
    if (!inRange(lat, 90) || !inRange(lng, 180)) errors.push(`${where}: "coordinates" needs a valid "lat" and "lng"`);
    if (approximate !== undefined && typeof approximate !== 'boolean') errors.push(`${where}: "coordinates.approximate" must be true or false`);
  }
  for (const [name, value] of Object.entries(place.amenities ?? {})) {
    if (!isFeature(value)) errors.push(`${where}: amenity "${name}" must be true, false, null or a string`);
  }
}

export function validate(catalog) {
  const errors = [];
  for (const key of ['title', 'description']) {
    if (typeof catalog[key] !== 'string' || !catalog[key]) errors.push(`"${key}" is required`);
  }
  for (const key of ['repository', 'website']) {
    if (!isUrl(catalog[key])) errors.push(`"${key}" must be an http(s) URL`);
  }
  if (typeof catalog.contribution?.intro !== 'string' || typeof catalog.contribution?.criteria !== 'string') {
    errors.push('"contribution" needs "intro" and "criteria" strings');
  }
  for (const key of ['sections', 'countries', 'locations']) {
    if (!Array.isArray(catalog[key])) errors.push(`"${key}" must be an array`);
  }
  if (errors.length) return errors;

  catalog.sections.forEach((s, i) => {
    if (!s.title || typeof s.content !== 'string') errors.push(`sections[${i}]: needs "title" and "content"`);
  });

  const countries = new Set();
  catalog.countries.forEach((c, i) => {
    if (!c.name) errors.push(`countries[${i}]: "name" is required`);
    if (countries.has(c.name)) errors.push(`countries[${i}]: duplicate country "${c.name}"`);
    countries.add(c.name);
    const cities = new Set();
    for (const city of c.cities ?? []) {
      if (!city.name) errors.push(`${c.name}: every city needs a "name"`);
      if (cities.has(city.name)) errors.push(`${c.name}: duplicate city "${city.name}"`);
      cities.add(city.name);
    }
  });

  catalog.locations.forEach((loc, i) => {
    const where = `locations[${i}] (${loc.name ?? 'unnamed'})`;
    for (const key of ['country', 'city', 'name']) {
      if (typeof loc[key] !== 'string' || !loc[key].trim()) errors.push(`${where}: "${key}" is required`);
    }
    if (loc.link != null && !isUrl(loc.link)) errors.push(`${where}: "link" must be an http(s) URL or null`);
    if (typeof loc.notes !== 'string') errors.push(`${where}: "notes" must be a string`);
    if (loc.details !== undefined && typeof loc.details !== 'string') errors.push(`${where}: "details" must be a string`);
    checkPlace(loc, where, errors);
    (loc.branches ?? []).forEach((b, j) => checkPlace(b, `${where} branches[${j}]`, errors));
    for (const l of loc.links ?? []) {
      if (!l.label || !isUrl(l.url)) errors.push(`${where}: each entry in "links" needs "label" and an http(s) "url"`);
    }
    for (const img of loc.images ?? []) {
      if (!isUrl(img.url)) errors.push(`${where}: each image needs an http(s) "url"`);
    }
  });
  return errors;
}

export function loadCatalog() {
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const errors = validate(catalog);
  if (errors.length) {
    console.error(`data/catalog.json has ${errors.length} problem(s):\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }
  return catalog;
}

/**
 * Group locations under countries and cities. Countries or cities that only
 * appear on a location are appended automatically.
 */
export function groupCatalog(catalog) {
  const countries = catalog.countries.map((c) => ({
    ...c,
    cities: (c.cities ?? []).map((city) => ({ ...city, locations: [] })),
  }));
  for (const loc of catalog.locations) {
    let country = countries.find((c) => c.name === loc.country);
    if (!country) {
      country = { name: loc.country, cities: [] };
      countries.push(country);
    }
    let city = country.cities.find((c) => c.name === loc.city);
    if (!city) {
      city = { name: loc.city, locations: [] };
      country.cities.push(city);
    }
    city.locations.push(loc);
  }
  return countries;
}
