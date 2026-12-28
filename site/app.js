(() => {
  const catalog = window.CATALOG;
  const $ = (id) => document.getElementById(id);
  const NEGATIVE = new Set(['x', '✘', '❌', '⛔', 'no', 'nope', 'none', 'false']);

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const safeUrl = (u) => (/^https?:\/\//i.test(u ?? '') ? esc(u) : null);
  const ext = (u, label) => `<a href="${safeUrl(u)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

  function inline(text) {
    const tokens = [];
    const keep = (html) => `\u0000${tokens.push(html) - 1}\u0000`;
    let s = String(text)
      .replace(/`([^`]+)`/g, (_, code) => keep(`<code>${esc(code)}</code>`))
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => keep(ext(url, esc(label))))
      .replace(/https?:\/\/[^\s<]+/g, (url) => {
        const trail = url.match(/[.,;:!?)]+$/)?.[0] ?? '';
        const clean = trail ? url.slice(0, -trail.length) : url;
        return keep(ext(clean, esc(clean.replace(/^https?:\/\/(www\.)?/, '')))) + trail;
      });
    s = esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|\W)_(.+?)_(?=\W|$)/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[i]);
  }

  function markdown(text) {
    const out = [];
    let para = [];
    let list = [];
    const flush = () => {
      if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
      if (list.length) out.push(`<ul>${list.map((l) => `<li>${inline(l)}</li>`).join('')}</ul>`);
      para = [];
      list = [];
    };
    for (const line of String(text).split('\n')) {
      const item = line.match(/^\s*[-*]\s+(.*)$/);
      if (item) {
        if (para.length) flush();
        list.push(item[1]);
      } else if (!line.trim()) flush();
      else {
        if (list.length) flush();
        para.push(line.trim());
      }
    }
    flush();
    return out.join('');
  }

  function badge(label, value) {
    let cls = '';
    let text = '?';
    if (value === true) [cls, text] = ['yes', '✓'];
    else if (value === false) [cls, text] = ['no', '✕'];
    else if (typeof value === 'string' && value.trim() && value.trim() !== '?') {
      cls = NEGATIVE.has(value.trim().toLowerCase()) ? 'no' : 'yes';
      text = value;
    }
    return `<span class="badge ${cls}">${esc(label)} ${esc(text)}</span>`;
  }

  function placeInfo(p) {
    const rows = [];
    if (p.address || p.map) {
      const label = esc(p.address || 'Map');
      rows.push(`<div><dt aria-label="Address">📍</dt><dd>${p.map ? ext(p.map, label) : label}</dd></div>`);
    }
    if (p.hours) rows.push(`<div><dt aria-label="Open hours">🕒</dt><dd>${inline(p.hours)}</dd></div>`);
    return rows.join('');
  }

  function badges(p) {
    const items = [badge('Wifi', p.wifi), badge('Power', p.power)];
    if (p.climatization !== undefined) items.push(badge('Climate', p.climatization));
    for (const [k, v] of Object.entries(p.amenities ?? {})) items.push(badge(k, v));
    return `<div class="badges">${items.join('')}</div>`;
  }

  function card(loc) {
    const title = loc.link ? ext(loc.link, esc(loc.name)) : esc(loc.name);
    const links = [];
    if (loc.link) links.push(ext(loc.link, 'Website'));
    for (const l of loc.links ?? []) links.push(ext(l.url, esc(l.label)));
    (loc.images ?? []).forEach((img, i, all) => {
      const speed = img.url.match(/speedtest\.net\/result\/(\d+)/);
      const url = speed ? `https://www.speedtest.net/result/${speed[1]}` : img.url;
      const label = speed ? 'Speed test' : 'Screenshot';
      links.push(ext(url, all.length > 1 ? `${label} ${i + 1}` : label));
    });
    const branches = (loc.branches ?? [])
      .map((b) => `${badges(b)}<dl class="meta">${placeInfo(b)}</dl>`)
      .join('');
    return `<article class="card">
      <h4>${title}</h4>
      ${badges(loc)}
      ${loc.notes ? `<div class="text">${markdown(loc.notes)}</div>` : ''}
      ${loc.details ? `<div class="text details">${markdown(loc.details)}</div>` : ''}
      <dl class="meta">${placeInfo(loc)}</dl>
      ${branches}
      ${links.length ? `<div class="links">${links.join('')}</div>` : ''}
    </article>`;
  }

  let total = 0;
  for (const country of catalog.countries) {
    for (const city of country.cities) {
      for (const loc of city.locations) {
        total++;
        loc.search = fold(
          [loc.name, loc.notes, loc.details, loc.address, country.name, city.name, city.region,
            ...(loc.branches ?? []).map((b) => b.address)].join(' '),
        );
      }
    }
  }

  const state = { q: '', country: '', city: '', wifi: false, power: false };

  function readUrl() {
    const p = new URLSearchParams(location.search);
    state.q = p.get('q') ?? '';
    const country = catalog.countries.find((c) => c.id === p.get('country'));
    state.country = country?.id ?? '';
    state.city = country?.cities.find((c) => c.id === p.get('city'))?.id ?? '';
    state.wifi = p.get('wifi') === '1';
    state.power = p.get('power') === '1';
  }

  function writeUrl(push) {
    const p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.country) p.set('country', state.country);
    if (state.city) p.set('city', state.city);
    if (state.wifi) p.set('wifi', '1');
    if (state.power) p.set('power', '1');
    const qs = p.toString();
    const url = location.pathname + (qs ? `?${qs}` : '');
    if (location.protocol === 'file:') return;
    history[push ? 'pushState' : 'replaceState'](null, '', url);
  }

  const cityCount = (city) => city.locations.length;
  const countryCount = (country) => country.cities.reduce((n, c) => n + cityCount(c), 0);

  function navItem(label, n, attrs, current) {
    return `<button type="button" class="nav-item" ${attrs} aria-current="${current}"><span>${label}</span><span class="n">${n}</span></button>`;
  }

  function renderNav() {
    const active = catalog.countries.find((c) => c.id === state.country);
    const items = [`<li>${navItem('All countries', total, 'data-country=""', !active)}</li>`];
    for (const c of catalog.countries) {
      let sub = '';
      if (c === active && c.cities.length) {
        let region = '';
        const cities = c.cities.map((city) => {
          const head = city.region && city.region !== region ? `<li class="nav-region">${esc(city.region)}</li>` : '';
          region = city.region;
          return head + `<li>${navItem(esc(city.name), cityCount(city), `data-country="${c.id}" data-city="${city.id}"`, state.city === city.id)}</li>`;
        });
        sub = `<ul>${cities.join('')}</ul>`;
      }
      items.push(`<li>${navItem(`${c.flag} ${esc(c.name)}`, countryCount(c), `data-country="${c.id}"`, c === active && !state.city)}${sub}</li>`);
    }
    $('sidebar').innerHTML = `<ul>${items.join('')}</ul>`;

    $('country').value = state.country;
    const citySel = $('city');
    citySel.disabled = !active || !active.cities.length;
    citySel.innerHTML =
      `<option value="">All cities</option>` +
      (active?.cities ?? []).map((c) => `<option value="${c.id}">${esc(c.name)} (${cityCount(c)})</option>`).join('');
    citySel.value = state.city;
  }

  function render() {
    const terms = fold(state.q).split(/\s+/).filter(Boolean);
    const filtering = terms.length > 0 || state.wifi || state.power;
    let shown = 0;
    const html = [];

    for (const country of catalog.countries) {
      if (state.country && country.id !== state.country) continue;
      const cities = [];
      for (const city of country.cities) {
        if (state.city && city.id !== state.city) continue;
        const locs = city.locations.filter(
          (l) => (!state.wifi || l.hasWifi) && (!state.power || l.hasPower) && terms.every((t) => l.search.includes(t)),
        );
        if (!locs.length && (filtering || !state.country || !city.notes)) continue;
        shown += locs.length;
        cities.push(`<div class="city">
          <h3>${esc(city.name)}${city.region ? ` <small>${esc(city.region)}</small>` : ''}</h3>
          ${city.notes ? `<div class="area-note">${markdown(city.notes)}</div>` : ''}
          ${locs.length ? `<div class="grid">${locs.map(card).join('')}</div>` : ''}
        </div>`);
      }
      if (!cities.length && (filtering || !state.country || !country.notes)) continue;
      html.push(`<section class="country">
        <h2>${country.flag} ${esc(country.name)}</h2>
        ${country.notes && !state.city ? `<div class="area-note">${markdown(country.notes)}</div>` : ''}
        ${cities.join('')}
      </section>`);
    }

    $('count').textContent = shown === total ? `${total} spots` : `${shown} of ${total} spots`;
    $('list').innerHTML = html.length
      ? html.join('')
      : `<div class="empty"><p>No spots match these filters.</p><button type="button" data-reset>Clear filters</button></div>`;
    $('reset').hidden = !(filtering || state.country);
    renderNav();
  }

  function syncInputs() {
    $('q').value = state.q;
    $('wifi').checked = state.wifi;
    $('power').checked = state.power;
  }

  function update(changes, push = false) {
    Object.assign(state, changes);
    syncInputs();
    writeUrl(push);
    render();
  }

  const reset = () => update({ q: '', country: '', city: '', wifi: false, power: false }, true);

  $('repo').href = catalog.repository;
  $('tagline').innerHTML = inline(catalog.description);
  $('country').innerHTML =
    `<option value="">All countries</option>` +
    catalog.countries.map((c) => `<option value="${c.id}">${c.flag} ${esc(c.name)} (${countryCount(c)})</option>`).join('');
  $('sections').innerHTML = catalog.sections
    .map((s) => `<section><h2>${esc(s.title)}</h2>${markdown(s.content)}</section>`)
    .join('');
  $('contribute').innerHTML =
    markdown(catalog.contribution.intro) +
    markdown(catalog.contribution.criteria) +
    `<p>${ext(`${catalog.repository}/blob/master/CONTRIBUTING.md`, 'How to add a spot')}</p>`;

  $('filters').addEventListener('submit', (e) => e.preventDefault());
  $('q').addEventListener('input', (e) => {
    state.q = e.target.value;
    writeUrl(false);
    render();
  });
  $('country').addEventListener('change', (e) => update({ country: e.target.value, city: '' }, true));
  $('city').addEventListener('change', (e) => update({ city: e.target.value }, true));
  $('wifi').addEventListener('change', (e) => update({ wifi: e.target.checked }));
  $('power').addEventListener('change', (e) => update({ power: e.target.checked }));
  $('reset').addEventListener('click', reset);
  $('home').addEventListener('click', (e) => {
    e.preventDefault();
    reset();
    window.scrollTo(0, 0);
  });
  $('sidebar').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-country]');
    if (!btn) return;
    update({ country: btn.dataset.country, city: btn.dataset.city ?? '' }, true);
    window.scrollTo(0, 0);
  });
  $('list').addEventListener('click', (e) => {
    if (e.target.closest('[data-reset]')) reset();
  });
  window.addEventListener('popstate', () => {
    readUrl();
    syncInputs();
    render();
  });

  readUrl();
  syncInputs();
  render();
})();
