import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { groupCatalog, isAvailable, loadCatalog, root } from './catalog.mjs';

const catalog = loadCatalog();
const out = path.join(root, 'dist');

const slug = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

const countries = groupCatalog(catalog).map((country) => ({
  id: slug(country.name),
  name: country.name,
  flag: country.flag ?? '',
  notes: country.notes ?? '',
  cities: country.cities.map((city) => ({
    id: slug(city.name),
    name: city.name,
    region: city.region ?? '',
    notes: city.notes ?? '',
    locations: city.locations.map((loc) => {
      const places = [loc, ...(loc.branches ?? [])];
      return {
        ...loc,
        hasWifi: places.some((p) => isAvailable(p.wifi)),
        hasPower: places.some((p) => isAvailable(p.power)),
      };
    }),
  })),
}));

const data = {
  title: catalog.title,
  description: catalog.description,
  repository: catalog.repository,
  contribution: catalog.contribution,
  sections: catalog.sections,
  countries,
};

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'site'), out, { recursive: true });
fs.writeFileSync(path.join(out, 'catalog.js'), `window.CATALOG = ${JSON.stringify(data)};\n`);
// Precache every built file for offline use. The version changes with any file, so each deploy replaces the old cache.
const swPath = path.join(out, 'sw.js');
const assets = fs
  .readdirSync(out, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(out, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .filter((file) => file !== 'sw.js' && !/(^|\/)LICENSE/.test(file))
  .sort();
const hash = crypto.createHash('sha256');
for (const file of assets) hash.update(file).update(fs.readFileSync(path.join(out, file)));
fs.writeFileSync(
  swPath,
  fs
    .readFileSync(swPath, 'utf8')
    .replace('__VERSION__', hash.digest('hex').slice(0, 12))
    .replace("['__ASSETS__']", JSON.stringify(assets)),
);

console.log(`Built dist/ with ${catalog.locations.length} locations.`);
