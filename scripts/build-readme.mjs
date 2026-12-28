import fs from 'node:fs';
import path from 'node:path';
import { groupCatalog, loadCatalog, root } from './catalog.mjs';

const readmePath = path.join(root, 'README.md');

function createSlugger() {
  const seen = new Map();
  return (heading) => {
    const base = heading
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
      .replace(/ /g, '-');
    let slug = base;
    if (seen.has(base)) {
      let n = seen.get(base);
      do slug = `${base}-${++n}`; while (seen.has(slug));
      seen.set(base, n);
    }
    seen.set(slug, 0);
    return slug;
  };
}

const cell = (v) => {
  if (v === true) return '✔';
  if (v === false) return '✘';
  if (v == null) return '?';
  return String(v).replace(/\|/g, '\\|').replace(/\n/g, ' ');
};

const quote = (text) => text.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n');

function table(loc) {
  const rows = [loc, ...(loc.branches ?? [])];
  const columns = [
    ['Wifi', (r) => cell(r.wifi)],
    ['Power', (r) => cell(r.power)],
  ];
  if (rows.some((r) => r.climatization !== undefined)) {
    columns.push(['Climatization', (r) => cell(r.climatization)]);
  }
  const amenities = [...new Set(rows.flatMap((r) => Object.keys(r.amenities ?? {})))];
  for (const name of amenities) columns.push([name, (r) => cell(r.amenities?.[name])]);
  columns.push(['Address', (r) => (r.map ? `[${cell(r.address ?? 'Map')}](${r.map})` : r.address ? cell(r.address) : '')]);
  columns.push(['Open Hours', (r) => (r.hours ? cell(r.hours) : '')]);
  const line = (cells) => `| ${cells.join(' | ')} |`.replace(/ {2}\|/g, ' |');
  return [
    line(columns.map(([h]) => h)),
    line(columns.map(() => '---')),
    ...rows.map((r) => line(columns.map(([, f]) => f(r)))),
  ].join('\n');
}

function renderLocation(loc, level) {
  const out = [`${'#'.repeat(level)} ${loc.name}`];
  if (loc.notes) out.push(quote(loc.notes));
  const links = [];
  if (loc.link) links.push(`Webpage: ${loc.link}`);
  for (const l of loc.links ?? []) links.push(`${l.label}: ${l.url}`);
  if (links.length) out.push(links.join('  \n'));
  out.push(table(loc));
  for (const img of loc.images ?? []) out.push(`![${img.alt ?? ''}](${img.url})`);
  if (loc.details) out.push(loc.details);
  return out.join('\n\n');
}

function render(catalog) {
  const slug = createSlugger();
  const toc = [];
  const body = [];
  const heading = (level, text, inToc = true) => {
    const id = slug(text);
    if (inToc) toc.push(`${'  '.repeat(level - 2)}- [${text}](#${id})`);
    body.push(`${'#'.repeat(level)} ${text}`);
  };

  slug(`${catalog.title} Awesome`);
  slug('Contents');

  for (const country of groupCatalog(catalog)) {
    heading(2, country.flag ? `${country.name} ${country.flag}` : country.name);
    if (country.notes) body.push(quote(country.notes));

    const regions = new Map();
    for (const city of country.cities) {
      const key = city.region ?? '';
      if (!regions.has(key)) regions.set(key, []);
      regions.get(key).push(city);
    }
    for (const [region, cities] of regions) {
      if (region) heading(3, region);
      const level = region ? 4 : 3;
      for (const city of cities) {
        heading(level, city.name);
        if (city.notes) body.push(quote(city.notes));
        for (const loc of city.locations) {
          slug(loc.name);
          body.push(renderLocation(loc, level + 1));
        }
      }
    }
  }

  for (const section of catalog.sections) {
    heading(2, section.title);
    body.push(section.content);
  }

  heading(2, 'Contributing');
  body.push(catalog.contribution.intro);
  body.push('What makes a hacking spot awesome?');
  body.push(quote(catalog.contribution.criteria));
  body.push(
    'Contributions welcome! Read the [contribution guidelines](CONTRIBUTING.md) first. ' +
      'Locations live in [`data/catalog.json`](data/catalog.json), and this README is generated from that file.',
  );

  return [
    `# ${catalog.title} [![Awesome](https://awesome.re/badge.svg)](https://awesome.re)`,
    quote(catalog.description),
    `Browse and search every spot on the [website](${catalog.website}).`,
    '## Contents',
    toc.join('\n'),
    ...body,
  ].join('\n\n') + '\n';
}

const output = render(loadCatalog());

if (process.argv.includes('--dry-run')) {
  console.log('data/catalog.json is valid and README.md can be generated.');
} else if (process.argv.includes('--check')) {
  const current = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, 'utf8') : '';
  if (current !== output) {
    console.error('README.md is out of date with data/catalog.json. Run `npm run readme` and commit the result.');
    process.exit(1);
  }
  console.log('README.md matches data/catalog.json.');
} else {
  fs.writeFileSync(readmePath, output);
  console.log('Wrote README.md.');
}
