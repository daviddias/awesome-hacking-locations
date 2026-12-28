(() => {
  const catalog = window.CATALOG;
  const $ = (id) => document.getElementById(id);
  const NEGATIVE = new Set(['x', '✘', '❌', '⛔', 'no', 'nope', 'none', 'false']);

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const safeUrl = (u) => (/^https?:\/\//i.test(u ?? '') ? esc(u) : null);
  const ext = (u, label) => `<a href="${safeUrl(u)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  const icon = (name) => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
  const hue = (s) => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 360, 7);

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

  function feature(name, label, value) {
    let cls = '';
    let text = `${label} unknown`;
    if (value === true) [cls, text] = ['yes', label];
    else if (value === false) [cls, text] = ['no', `No ${label.toLowerCase()}`];
    else if (typeof value === 'string' && value.trim() && value.trim() !== '?') {
      cls = NEGATIVE.has(value.trim().toLowerCase()) ? 'no' : 'yes';
      text = `${label}: ${value}`;
    }
    const mark = value === true ? icon('check') : value === false ? icon('x') : '';
    return `<span class="feature ${cls}">${icon(name)}${esc(text)}${mark}</span>`;
  }

  function features(p) {
    const items = [feature('wifi', 'Wifi', p.wifi), feature('power', 'Power', p.power)];
    if (p.climatization !== undefined) items.push(feature('snow', 'Climate', p.climatization));
    for (const [k, v] of Object.entries(p.amenities ?? {})) items.push(feature(/coffee/i.test(k) ? 'coffee' : 'dot', k, v));
    return `<div class="features">${items.join('')}</div>`;
  }

  function meta(p) {
    const rows = [];
    if (p.address || p.map) {
      const label = esc(p.address || 'Map');
      rows.push(`<div><dt aria-label="Address">${icon('pin')}</dt><dd>${p.map ? ext(p.map, label) : label}</dd></div>`);
    }
    if (p.hours) rows.push(`<div><dt aria-label="Open hours">${icon('clock')}</dt><dd>${inline(p.hours)}</dd></div>`);
    return rows.length ? `<dl class="meta">${rows.join('')}</dl>` : '';
  }

  function card(loc) {
    const title = loc.link ? ext(loc.link, esc(loc.name)) : esc(loc.name);
    const initial = [...loc.name.trim()][0]?.toUpperCase() ?? '';
    const long = loc.notes.length > 190;
    const links = [];
    if (loc.link) links.push(ext(loc.link, `${icon('link')}Website`));
    for (const l of loc.links ?? []) links.push(ext(l.url, `${icon('link')}${esc(l.label)}`));
    (loc.images ?? []).forEach((img, i, all) => {
      const speed = img.url.match(/speedtest\.net\/result\/(\d+)/);
      const url = speed ? `https://www.speedtest.net/result/${speed[1]}` : img.url;
      const label = speed ? 'Speed test' : 'Screenshot';
      links.push(ext(url, `${icon(speed ? 'gauge' : 'link')}${all.length > 1 ? `${label} ${i + 1}` : label}`));
    });
    const branches = (loc.branches ?? []).map((b) => `<div class="branch">${features(b)}${meta(b)}</div>`).join('');
    return `<article class="card" id="spot-${loc.index}">
      <div class="card-body">
        <div class="card-top">
          <span class="mono" style="--h:${hue(loc.name)}" aria-hidden="true">${esc(initial)}</span>
          <div>
            <h3>${title}</h3>
            <p class="where">${esc(loc.city)}, ${esc(loc.country)}</p>
          </div>
        </div>
        ${features(loc)}
        ${loc.notes ? `<div class="text notes${long ? ' clamped' : ''}">${markdown(loc.notes)}</div>` : ''}
        ${long ? '<button type="button" class="more" aria-expanded="false">Read more</button>' : ''}
        ${loc.details ? `<div class="text details">${markdown(loc.details)}</div>` : ''}
        ${meta(loc)}
        ${branches}
      </div>
      ${links.length ? `<div class="links">${links.join('')}</div>` : ''}
    </article>`;
  }

  const allCities = [];
  let total = 0;
  for (const country of catalog.countries) {
    country.total = 0;
    for (const city of country.cities) {
      city.country = country;
      country.total += city.locations.length;
      if (city.locations.length) allCities.push(city);
      for (const loc of city.locations) {
        loc.index = total++;
        loc.cityRef = city;
        loc.search = fold(
          [loc.name, loc.notes, loc.details, loc.address, country.name, city.name, city.region,
            ...(loc.branches ?? []).map((b) => b.address)].join(' '),
        );
      }
    }
  }
  const activeCountries = catalog.countries.filter((c) => c.total).length;
  const popular = [...allCities].sort((a, b) => b.locations.length - a.locations.length).slice(0, 6);

  const state = { q: '', country: '', city: '', wifi: false, power: false, view: 'spots' };

  function readUrl() {
    const p = new URLSearchParams(location.search);
    state.q = p.get('q') ?? '';
    const country = catalog.countries.find((c) => c.id === p.get('country'));
    state.country = country?.id ?? '';
    state.city = country?.cities.find((c) => c.id === p.get('city'))?.id ?? '';
    state.wifi = p.get('wifi') === '1';
    state.power = p.get('power') === '1';
    state.view = p.get('view') === 'cities' && !state.city ? 'cities' : 'spots';
  }

  function writeUrl(push) {
    if (location.protocol === 'file:') return;
    const p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.country) p.set('country', state.country);
    if (state.city) p.set('city', state.city);
    if (state.wifi) p.set('wifi', '1');
    if (state.power) p.set('power', '1');
    if (state.view === 'cities') p.set('view', 'cities');
    const qs = p.toString();
    history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + (qs ? `?${qs}` : ''));
  }

  const navAttrs = (country, city = '') => `data-country="${country}" data-city="${city}"`;

  function navItem(label, n, attrs, current, flag = '') {
    return `<button type="button" class="nav-item${n ? '' : ' empty-area'}" ${attrs} aria-current="${current}">${flag ? `<span aria-hidden="true">${flag}</span>` : ''}<span class="name">${label}</span><span class="n">${n}</span></button>`;
  }

  function renderNav(active) {
    const items = [`<li>${navItem('All countries', total, navAttrs(''), !active, icon('globe'))}</li>`];
    for (const c of catalog.countries) {
      let sub = '';
      if (c === active && c.cities.length) {
        let region = '';
        const cities = c.cities.map((city) => {
          const head = city.region && city.region !== region ? `<li class="nav-region">${esc(city.region)}</li>` : '';
          region = city.region;
          return head + `<li>${navItem(esc(city.name), city.locations.length, navAttrs(c.id, city.id), state.city === city.id)}</li>`;
        });
        sub = `<ul>${cities.join('')}</ul>`;
      }
      items.push(`<li>${navItem(esc(c.name), c.total, navAttrs(c.id), c === active && !state.city, c.flag)}${sub}</li>`);
    }
    $('sidebar').innerHTML = `<ul>${items.join('')}</ul>`;

    $('country').value = state.country;
    const citySel = $('city');
    citySel.disabled = !active || !active.cities.length;
    citySel.innerHTML =
      '<option value="">All cities</option>' +
      (active?.cities ?? []).map((c) => `<option value="${c.id}">${esc(c.name)} (${c.locations.length})</option>`).join('');
    citySel.value = state.city;
  }

  function renderChips(active, filtering) {
    const box = $('popular');
    const chip = (city, withFlag) =>
      `<button type="button" class="chip" ${navAttrs(city.country.id, city.id)} aria-current="${state.city === city.id && state.country === city.country.id}">${withFlag ? `<span aria-hidden="true">${city.country.flag}</span>` : ''}${esc(city.name)}<span class="n">${city.locations.length}</span></button>`;
    if (active && active.cities.length > 1) {
      box.hidden = false;
      box.innerHTML = `<h2 class="label">Cities in ${esc(active.name)}</h2><div class="chips">${active.cities.map((c) => chip(c, false)).join('')}</div>`;
    } else if (!active && !filtering && state.view === 'spots') {
      box.hidden = false;
      box.innerHTML = `<h2 class="label">Cities with the most spots</h2><div class="chips">${popular.map((c) => chip(c, true)).join('')}</div>`;
    } else {
      box.hidden = true;
      box.innerHTML = '';
    }
  }

  const renderMap = (() => {
    const L = window.L;
    if (!L?.markerClusterGroup) return () => {};
    const panel = $('map-panel');
    const touch = matchMedia('(pointer: coarse)').matches;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pin = (approximate) =>
      L.divIcon({ className: `pin${approximate ? ' approx' : ''}`, html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 11], popupAnchor: [0, -10] });
    const pins = { exact: pin(false), approx: pin(true) };
    const markers = new Map();
    let map, cluster, bounds, key = '';

    function popup(loc, place) {
      const approx = place.coordinates.approximate;
      const where = approx
        ? `<p class="popup-approx">Approximate location: shown at ${esc(loc.city)}</p>`
        : place.address ? `<p>${esc(place.address)}</p>` : '';
      const action = `<button type="button" class="popup-action">${state.view === 'cities' ? `See spots in ${esc(loc.city)}` : 'View details'}</button>`;
      return `<div class="popup"><strong>${esc(loc.name)}</strong><p class="where">${esc(loc.city)}, ${esc(loc.country)}</p>${where}${features({ wifi: place.wifi, power: place.power })}${action}</div>`;
    }

    function markersFor(loc) {
      if (!markers.has(loc)) {
        markers.set(loc, [loc, ...(loc.branches ?? [])].filter((p) => p.coordinates).map((p) => {
          const { lat, lng, approximate } = p.coordinates;
          const label = approximate ? `${loc.name} (approximate location)` : loc.name;
          const marker = L.marker([lat, lng], { icon: approximate ? pins.approx : pins.exact, title: label, alt: label })
            .bindPopup(() => popup(loc, p), { maxWidth: 240, minWidth: 180, autoPanPadding: [12, 12] });
          marker.on('popupopen', (e) => {
            e.popup.getElement().querySelector('.popup-action').addEventListener('click', () => {
              if (state.view === 'cities') return go(loc.cityRef.country.id, loc.cityRef.id);
              marker.closePopup();
              const target = $(`spot-${loc.index}`);
              target.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
              target.classList.remove('flash');
              void target.offsetWidth;
              target.classList.add('flash');
            });
          });
          return marker;
        }));
      }
      return markers.get(loc);
    }

    function fit(animate) {
      if (!bounds) return;
      map.invalidateSize();
      const pad = map.getSize().x < 500 ? 22 : 36;
      map.fitBounds(bounds, { padding: [pad, pad], maxZoom: 14, animate: animate && !still });
    }

    function init() {
      map = L.map('map', { scrollWheelZoom: false, dragging: !touch, zoomSnap: 0.25, minZoom: 0, worldCopyJump: true });
      map.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      }).addTo(map);
      cluster = L.markerClusterGroup({
        maxClusterRadius: 42,
        showCoverageOnHover: false,
        animate: !still,
        iconCreateFunction: (c) => {
          const n = c.getChildCount();
          const size = n < 10 ? 30 : n < 30 ? 36 : 42;
          return L.divIcon({ className: 'cluster', html: `<span>${n}</span>`, iconSize: [size, size] });
        },
      }).addTo(map);
      // Leave page scrolling alone until someone interacts with the map.
      map.on('click focus', () => (touch ? map.dragging.enable() : map.scrollWheelZoom.enable()));
      map.on('mouseout blur', () => map.scrollWheelZoom.disable());
      document.addEventListener('touchstart', (e) => {
        if (touch && !panel.contains(e.target)) map.dragging.disable();
      }, { passive: true });
      $('map-fit').addEventListener('click', () => fit(true));
      new ResizeObserver(() => map.invalidateSize()).observe($('map'));
    }

    return (locs) => {
      const mapped = locs.filter((l) => l.coordinates);
      panel.hidden = !mapped.length;
      if (!mapped.length) return;
      const next = mapped.map((l) => l.index).join(',');
      map?.closePopup();
      if (next === key) return;
      key = next;
      const first = !map;
      if (first) init();
      const layers = mapped.flatMap(markersFor);
      bounds = L.latLngBounds(layers.map((m) => m.getLatLng()));
      cluster.clearLayers();
      fit(!first);
      cluster.addLayers(layers);

      const approx = mapped.filter((l) => l.coordinates.approximate).length;
      const missing = locs.length - mapped.length;
      $('map-legend').innerHTML =
        '<span><i class="swatch"></i>Exact location</span>' +
        (approx ? `<span><i class="swatch approx"></i>Approximate, city-level (${approx})</span>` : '') +
        (missing ? `<span>${plural(missing, 'spot')} not on the map yet</span>` : '');
    };
  })();

  const note = (text) => (text ? `<div class="area-note">${markdown(text)}</div>` : '');

  function render() {
    const terms = fold(state.q).split(/\s+/).filter(Boolean);
    const filtering = terms.length > 0 || state.wifi || state.power;
    const active = catalog.countries.find((c) => c.id === state.country);
    const activeCity = active?.cities.find((c) => c.id === state.city);
    const matches = (l) =>
      (!state.wifi || l.hasWifi) && (!state.power || l.hasPower) && terms.every((t) => l.search.includes(t));

    const groups = [];
    let shown = 0;
    let cityCount = 0;
    for (const country of catalog.countries) {
      if (active && country !== active) continue;
      const cities = [];
      for (const city of country.cities) {
        if (activeCity && city !== activeCity) continue;
        const locs = city.locations.filter(matches);
        shown += locs.length;
        if (locs.length) cityCount++;
        if (locs.length || (!filtering && active && city.notes)) cities.push({ city, locs });
      }
      if (cities.length || (!filtering && active && country.notes)) groups.push({ country, cities });
    }

    const matching = groups.flatMap((g) => g.cities.flatMap((c) => c.locs));
    let html;
    if (state.view === 'cities') {
      const tiles = groups.flatMap(({ country, cities }) =>
        cities
          .filter((c) => c.locs.length)
          .map(({ city, locs }) => `<button type="button" class="tile" style="--h:${hue(country.name)}" ${navAttrs(country.id, city.id)}>
            <span class="row"><span class="flag" aria-hidden="true">${country.flag}</span>${icon('arrow')}</span>
            <span><strong>${esc(city.name)}</strong><span>${esc(country.name)} · ${plural(locs.length, 'spot')}</span></span>
          </button>`),
      );
      html = tiles.length ? `${active ? note(active.notes) : ''}<div class="tiles">${tiles.join('')}</div>` : '';
    } else if (!activeCity) {
      const locs = matching;
      const notes = active
        ? note(active.notes) +
          groups
            .flatMap((g) => g.cities)
            .filter((c) => c.city.notes)
            .map((c) => `<div class="area-note"><strong>${esc(c.city.name)}</strong>${markdown(c.city.notes)}</div>`)
            .join('')
        : '';
      html = notes + (locs.length ? `<div class="grid">${locs.map(card).join('')}</div>` : '');
    } else {
      const locs = matching;
      html = (locs.length || !filtering ? note(activeCity.notes) : '') + (locs.length ? `<div class="grid">${locs.map(card).join('')}</div>` : '');
    }

    const crumbs = [];
    if (active) crumbs.push(`<button type="button" ${navAttrs('')}>All countries</button>`);
    if (activeCity) crumbs.push(`<button type="button" ${navAttrs(active.id)}>${esc(active.name)}</button>`);
    $('crumbs').innerHTML = crumbs.join('<span aria-hidden="true">/</span>');
    $('heading').textContent = activeCity
      ? activeCity.name
      : active
        ? `${active.flag} ${active.name}`.trim()
        : state.q
          ? `Results for “${state.q}”`
          : state.view === 'cities'
            ? 'Browse cities'
            : 'All spots';
    const spotText = shown === total ? plural(total, 'spot') : `${shown} of ${plural(total, 'spot')}`;
    $('count').textContent = activeCity ? spotText : `${spotText} in ${plural(cityCount, 'city', 'cities')}`;
    $('list').innerHTML =
      html ||
      `<div class="empty"><h3>No spots found</h3><p>Try another search or loosen the filters.</p><button type="button" class="button" data-reset>Clear filters</button></div>`;
    $('reset').hidden = !(filtering || active);
    for (const b of document.querySelectorAll('.views [data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === state.view));
    document.title = active ? `${(activeCity ?? active).name} · ${catalog.title}` : catalog.title;

    renderMap(matching);
    renderChips(active, filtering);
    renderNav(active);
    for (const notes of $('list').querySelectorAll('.notes.clamped')) {
      if (notes.scrollHeight <= notes.clientHeight + 2) {
        notes.classList.remove('clamped');
        notes.nextElementSibling.remove();
      }
    }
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

  function toResults() {
    const top = $('main').getBoundingClientRect().top + window.scrollY;
    const bar = getComputedStyle($('toolbar')).position === 'sticky' ? $('toolbar').offsetHeight : 0;
    if (window.scrollY > top - bar) window.scrollTo({ top: top - bar });
  }

  function go(country, city) {
    update({ country, city, view: city ? 'spots' : state.view }, true);
    toResults();
  }

  const reset = () => update({ q: '', country: '', city: '', wifi: false, power: false }, true);

  const contribute = `${catalog.repository}/blob/master/CONTRIBUTING.md`;
  $('repo').href = catalog.repository;
  $('add').href = contribute;
  $('cta').href = contribute;
  $('tagline').innerHTML = inline(catalog.description);
  $('stats').innerHTML = [
    ['Spots', total],
    ['Cities', allCities.length],
    ['Countries', activeCountries],
  ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('country').innerHTML =
    '<option value="">All countries</option>' +
    catalog.countries.map((c) => `<option value="${c.id}">${c.flag} ${esc(c.name)} (${c.total})</option>`).join('');
  $('sections').innerHTML = catalog.sections.map((s) => `<section><h2>${esc(s.title)}</h2>${markdown(s.content)}</section>`).join('');
  $('contribute').innerHTML = markdown(catalog.contribution.intro) + markdown(catalog.contribution.criteria);

  $('filters').addEventListener('submit', (e) => {
    e.preventDefault();
    $('q').blur();
  });
  $('q').addEventListener('input', (e) => {
    state.q = e.target.value;
    writeUrl(false);
    render();
  });
  $('country').addEventListener('change', (e) => go(e.target.value, ''));
  $('city').addEventListener('change', (e) => go(state.country, e.target.value));
  $('wifi').addEventListener('change', (e) => update({ wifi: e.target.checked }));
  $('power').addEventListener('change', (e) => update({ power: e.target.checked }));
  $('reset').addEventListener('click', reset);
  $('home').addEventListener('click', (e) => {
    e.preventDefault();
    update({ q: '', country: '', city: '', wifi: false, power: false, view: 'spots' }, true);
    window.scrollTo(0, 0);
  });

  document.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-country]');
    if (nav) return go(nav.dataset.country, nav.dataset.city);
    if (e.target.closest('[data-reset]')) return reset();
    const view = e.target.closest('[data-view]');
    if (view) {
      const next = view.dataset.view;
      if (view.hasAttribute('data-jump')) {
        update({ view: next, country: '', city: '' }, true);
        const sticky = getComputedStyle($('toolbar')).position === 'sticky';
        const top = sticky ? hero.offsetHeight : $('main').getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top, behavior: 'smooth' });
      } else update({ view: next, city: next === 'cities' ? '' : state.city }, true);
      return;
    }
    const more = e.target.closest('.more');
    if (more) {
      const clamped = more.previousElementSibling.classList.toggle('clamped');
      more.textContent = clamped ? 'Read more' : 'Show less';
      more.setAttribute('aria-expanded', String(!clamped));
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.target.closest('input, select, textarea')) {
      e.preventDefault();
      $('q').focus();
    }
  });

  const hero = document.querySelector('.hero');
  const onScroll = () => $('toolbar').classList.toggle('stuck', window.scrollY > hero.offsetHeight - 34);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('popstate', () => {
    readUrl();
    syncInputs();
    render();
  });

  readUrl();
  syncInputs();
  render();
  onScroll();
})();
