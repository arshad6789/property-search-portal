/* NestFind web UI.
 * Talks to the Spring Boot API when it is running. When the page is hosted on its own
 * (GitHub Pages), it switches to demo mode: the same seed data and rules run in the browser.
 */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPES = { APARTMENT: 'Apartment', VILLA: 'Villa', HOUSE: 'House', PLOT: 'Plot', COMMERCIAL: 'Commercial' };
  const SALE_PRICES = [2500000, 5000000, 7500000, 10000000, 15000000, 20000000, 30000000];
  const RENT_PRICES = [10000, 15000, 20000, 30000, 50000, 75000];

  /* ---------- formatting ---------- */
  function inr(n) {
    if (n >= 1e7) return '₹' + +(n / 1e7).toFixed(2) + ' Cr';
    if (n >= 1e5) return '₹' + +(n / 1e5).toFixed(1) + ' L';
    return '₹' + n.toLocaleString('en-IN');
  }
  const priceText = (p) => p.listingType === 'RENT' ? `${inr(p.price)}<small> /month</small>` : inr(p.price);
  const ago = (iso) => {
    const h = Math.round((Date.now() - new Date(iso)) / 36e5);
    if (h < 1) return 'just now';
    if (h < 24) return h + ' h ago';
    const d = Math.round(h / 24);
    return d === 1 ? 'yesterday' : d + ' days ago';
  };
  function haversineKm(a, b, c, d) {
    const r = (x) => (x * Math.PI) / 180;
    const dLat = r(c - a), dLng = r(d - b);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }

  /* ---------- live API ---------- */
  let creds = null;
  try { creds = JSON.parse(sessionStorage.getItem('nestfind.creds')); } catch { creds = null; }

  async function http(method, path, body) {
    const headers = { Accept: 'application/json' };
    if (body) headers['Content-Type'] = 'application/json';
    if (creds) headers.Authorization = 'Basic ' + btoa(creds.u + ':' + creds.p);
    const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 204) return null;
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const e = new Error(json?.detail || json?.title || 'Request failed (' + res.status + ')');
      e.status = res.status; e.errors = json?.errors;
      throw e;
    }
    return json;
  }
  const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)).toString();

  const Live = {
    search: (p) => http('GET', 'api/properties?' + qs(p)),
    get: (id) => http('GET', 'api/properties/' + id),
    create: (b) => http('POST', 'api/properties', b),
    update: (id, b) => http('PUT', 'api/properties/' + id, b),
    remove: (id) => http('DELETE', 'api/properties/' + id),
    enquire: (id, b) => http('POST', `api/properties/${id}/enquiries`, b),
    mine: () => http('GET', 'api/my/listings'),
    enquiries: () => http('GET', 'api/enquiries'),
    stats: () => http('GET', 'api/admin/stats'),
    async login(u, p) {
      creds = { u, p };
      try { return await http('GET', 'api/me'); } catch (e) { creds = null; throw e.status === 401 ? new Error('Wrong username or password') : e; }
    },
  };

  /* ---------- demo backend (same rules as the Java service) ---------- */
  const DEMO_KEY = 'nestfind.demo.v1';
  const USERS = { admin: { p: 'admin123', roles: ['ADMIN'] }, 'anu.agent': { p: 'agent123', roles: ['AGENT'] }, 'vivek.agent': { p: 'agent123', roles: ['AGENT'] } };
  let db = null;
  function fail(status, msg, errors) { const e = new Error(msg); e.status = status; e.errors = errors; throw e; }
  const saveDb = () => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(db)); } catch { /* memory only */ } };
  async function loadDemo() {
    try { db = JSON.parse(localStorage.getItem(DEMO_KEY)); } catch { db = null; }
    if (db && Array.isArray(db.properties)) return;
    const [props, enqs] = await Promise.all([fetch('data/properties.json').then((r) => r.json()), fetch('data/enquiries.json').then((r) => r.json())]);
    const now = Date.now();
    db = {
      seq: props.length,
      properties: props.map((p, i) => ({ ...p, id: i + 1, status: p.status || 'ACTIVE', createdAt: new Date(now - p.daysAgo * 864e5).toISOString() })),
      enquiries: enqs.map((e, i) => ({ id: i + 1, propertyId: e.propertyIndex + 1, name: e.name, email: e.email, phone: e.phone || null, message: e.message, createdAt: new Date(now - e.hoursAgo * 36e5).toISOString() })),
    };
    saveDb();
  }
  const me = () => creds && USERS[creds.u] ? { username: creds.u, roles: USERS[creds.u].roles } : null;
  const isAdmin = () => !!me()?.roles.includes('ADMIN');
  function need(...roles) { const u = me(); if (!u) fail(401, 'Sign in to continue'); if (!roles.some((r) => u.roles.includes(r))) fail(403, 'Not allowed'); return u; }
  function validate(b) {
    const e = {};
    if (!b.title?.trim()) e.title = 'must not be blank';
    else if (b.title.length > 120) e.title = 'size must be between 0 and 120';
    if (!b.city?.trim()) e.city = 'must not be blank';
    if (!TYPES[b.type]) e.type = 'must not be null';
    if (!['SALE', 'RENT'].includes(b.listingType)) e.listingType = 'must not be null';
    if (!(b.price > 0)) e.price = 'must be greater than 0';
    if (b.bedrooms != null && (b.bedrooms < 0 || b.bedrooms > 20)) e.bedrooms = 'must be between 0 and 20';
    if (b.areaSqft != null && !(b.areaSqft > 0)) e.areaSqft = 'must be greater than 0';
    if (b.latitude != null && Math.abs(b.latitude) > 90) e.latitude = 'must be between -90 and 90';
    if (b.longitude != null && Math.abs(b.longitude) > 180) e.longitude = 'must be between -180 and 180';
    if (Object.keys(e).length) fail(400, 'Some fields are invalid', e);
  }
  function page(list, p, size) {
    const total = list.length, s = Math.min(Math.max(1, size), 50);
    return { items: list.slice(p * s, p * s + s), page: p, size: s, totalItems: total, totalPages: Math.ceil(total / s) };
  }
  const findP = (id) => db.properties.find((x) => x.id === +id) || fail(404, `Property ${id} not found`);
  const canEdit = (p) => { const u = need('AGENT', 'ADMIN'); if (!isAdmin() && p.agent !== u.username) fail(403, 'You can only change your own listings'); };
  const fields = (b) => ({ title: b.title.trim(), city: b.city.trim(), locality: b.locality?.trim() || null, type: b.type, listingType: b.listingType, price: +b.price, bedrooms: b.bedrooms ?? null, areaSqft: b.areaSqft ?? null, latitude: b.latitude ?? null, longitude: b.longitude ?? null, description: b.description || null, ...(b.status ? { status: b.status } : {}) });

  const Demo = {
    async search(c) {
      const q = (c.q || '').trim().toLowerCase();
      const near = c.lat != null && c.lng != null && c.radiusKm > 0;
      let list = db.properties.filter((p) => p.status === 'ACTIVE'
        && (!c.city || p.city.toLowerCase() === c.city.toLowerCase())
        && (!q || [p.title, p.locality, p.city].some((s) => (s || '').toLowerCase().includes(q)))
        && (!c.type || p.type === c.type) && (!c.listingType || p.listingType === c.listingType)
        && (c.minPrice == null || p.price >= c.minPrice) && (c.maxPrice == null || p.price <= c.maxPrice)
        && (c.minBedrooms == null || (p.bedrooms ?? -1) >= c.minBedrooms));
      if (near) {
        list = list.filter((p) => p.latitude != null)
          .map((p) => ({ ...p, distanceKm: Math.round(haversineKm(c.lat, c.lng, p.latitude, p.longitude) * 10) / 10 }))
          .filter((p) => p.distanceKm <= c.radiusKm);
      }
      const by = {
        price_asc: (a, b) => a.price - b.price,
        price_desc: (a, b) => b.price - a.price,
        newest: (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id,
        distance: (a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0),
      };
      list.sort(by[c.sort] || (near ? by.distance : by.newest));
      return page(list, c.page || 0, c.size || 12);
    },
    async get(id) { return { ...findP(id) }; },
    async create(b) {
      const u = need('AGENT', 'ADMIN'); validate(b);
      const p = { id: ++db.seq, status: 'ACTIVE', ...fields(b), agent: u.username, createdAt: new Date().toISOString() };
      db.properties.push(p); saveDb(); return { ...p };
    },
    async update(id, b) { const p = findP(id); canEdit(p); validate(b); Object.assign(p, fields(b)); saveDb(); return { ...p }; },
    async remove(id) { const p = findP(id); canEdit(p); db.properties = db.properties.filter((x) => x !== p); db.enquiries = db.enquiries.filter((e) => e.propertyId !== p.id); saveDb(); return null; },
    async enquire(id, b) {
      const p = findP(id);
      if (p.status !== 'ACTIVE') fail(409, 'This listing is no longer taking enquiries');
      const e = {};
      if (!b.name?.trim()) e.name = 'must not be blank';
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email || '')) e.email = 'must be a well-formed email address';
      if (b.phone && !/^[0-9+ ()-]{7,20}$/.test(b.phone)) e.phone = 'must be a valid phone number';
      if (!b.message?.trim()) e.message = 'must not be blank';
      if (Object.keys(e).length) fail(400, 'Some fields are invalid', e);
      const n = { id: db.enquiries.length + 1, propertyId: p.id, name: b.name.trim(), email: b.email.trim(), phone: b.phone?.trim() || null, message: b.message.trim(), createdAt: new Date().toISOString() };
      db.enquiries.push(n); saveDb(); return n;
    },
    async mine() {
      const u = need('AGENT', 'ADMIN');
      const list = db.properties.filter((p) => isAdmin() || p.agent === u.username).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return page(list, 0, 50);
    },
    async enquiries() {
      const u = need('AGENT', 'ADMIN');
      return db.enquiries.map((e) => ({ ...e, p: db.properties.find((p) => p.id === e.propertyId) }))
        .filter((e) => e.p && (isAdmin() || e.p.agent === u.username))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(({ p, ...e }) => ({ ...e, propertyTitle: p.title }));
    },
    async stats() {
      need('ADMIN');
      const act = db.properties.filter((p) => p.status === 'ACTIVE');
      const count = (key) => act.reduce((m, p) => ((m[key(p)] = (m[key(p)] || 0) + 1), m), {});
      const sale = act.filter((p) => p.listingType === 'SALE');
      const avg = {};
      [...new Set(sale.map((p) => p.city))].sort().forEach((c) => { const l = sale.filter((p) => p.city === c); avg[c] = Math.round(l.reduce((a, p) => a + p.price, 0) / l.length); });
      return { activeListings: act.length, totalListings: db.properties.length, enquiries: db.enquiries.length, listingsByCity: count((p) => p.city), listingsByType: count((p) => p.type), averageSalePriceByCity: avg };
    },
    async login(u, p) { if (!USERS[u] || USERS[u].p !== p) fail(401, 'Wrong username or password'); creds = { u, p }; return me(); },
  };

  /* ---------- app state ---------- */
  let B = Demo, mode = 'demo', user = null, cities = [];
  const S = { listingType: 'SALE', q: '', city: '', type: '', minPrice: '', maxPrice: '', minBedrooms: '', near: '', radiusKm: '10', sort: 'newest', page: 0 };
  let results = { items: [], totalItems: 0, totalPages: 0, page: 0 };

  /* ---------- property art (SVG, no external images) ---------- */
  const HUES = [[210, 70], [160, 55], [28, 80], [265, 45], [190, 60], [340, 55]];
  function art(p) {
    const [h, s] = HUES[p.id % HUES.length];
    const sky = `hsl(${h} ${s}% 88%)`, wall = `hsl(${h} ${s - 15}% 97%)`, roof = `hsl(${(h + 180) % 360} 55% 42%)`, acc = `hsl(${h} ${s}% 40%)`;
    const ground = '<rect y="132" width="320" height="68" fill="#cfe7c4"/><rect y="132" width="320" height="6" fill="#b5d8a7"/>';
    const palm = (x) => `<path d="M${x} 132 q4 -40 0 -62" stroke="#7a5a3a" stroke-width="5" fill="none"/><g fill="#2f8f5b"><path d="M${x} 70 q-26 -6 -36 8 q18 -12 36 -8z"/><path d="M${x} 70 q26 -6 36 8 q-18 -12 -36 -8z"/><path d="M${x} 70 q-14 -22 -32 -20 q20 2 32 20z"/><path d="M${x} 70 q14 -22 32 -20 q-20 2 -32 20z"/></g>`;
    const win = (x, y, w = 14, hh = 16) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="2" fill="${acc}" opacity=".75"/>`;
    let b = '';
    if (p.type === 'APARTMENT') {
      b = `<rect x="110" y="34" width="100" height="100" fill="${wall}" stroke="${acc}" stroke-opacity=".25"/><rect x="110" y="28" width="100" height="8" fill="${roof}"/>`;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) b += win(120 + c * 22, 44 + r * 22);
      b += `<rect x="146" y="114" width="28" height="20" fill="${roof}"/>` + palm(250);
    } else if (p.type === 'VILLA') {
      b = `<rect x="70" y="82" width="180" height="52" fill="${wall}"/><path d="M60 84 L160 44 L260 84Z" fill="${roof}"/>${win(92, 98, 26, 20)}${win(202, 98, 26, 20)}<rect x="148" y="100" width="24" height="34" fill="${acc}"/><rect x="40" y="122" width="240" height="10" fill="#9fd3e8"/>` + palm(40) + palm(282);
    } else if (p.type === 'HOUSE') {
      b = `<rect x="100" y="80" width="120" height="54" fill="${wall}"/><path d="M88 84 L160 38 L232 84Z" fill="${roof}"/><rect x="149" y="104" width="22" height="30" fill="${acc}"/>${win(114, 96, 22, 18)}${win(184, 96, 22, 18)}` + palm(262);
    } else if (p.type === 'PLOT') {
      b = `<rect x="40" y="118" width="240" height="16" fill="#a3cf8f"/>`;
      for (let x = 44; x < 280; x += 16) b += `<rect x="${x}" y="108" width="4" height="26" fill="#8a6a46"/>`;
      b += `<rect x="40" y="112" width="240" height="3" fill="#8a6a46"/><rect x="150" y="70" width="4" height="48" fill="#555"/><rect x="154" y="68" width="76" height="30" rx="3" fill="${acc}"/><text x="192" y="88" font-size="12" font-family="sans-serif" font-weight="700" fill="#fff" text-anchor="middle">FOR SALE</text>` + palm(70);
    } else {
      b = `<rect x="80" y="54" width="160" height="80" fill="${wall}"/><rect x="80" y="48" width="160" height="10" fill="${roof}"/><path d="M84 86 h152 l-10 14 h-132z" fill="${acc}"/><rect x="96" y="102" width="56" height="32" fill="${acc}" opacity=".35"/><rect x="168" y="102" width="56" height="32" fill="${acc}" opacity=".35"/>${win(96, 64, 128, 14)}`;
    }
    return `<svg class="art" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="${sky}"/><circle cx="270" cy="40" r="16" fill="#fff6c9"/>${ground}${b}</svg>`;
  }

  /* ---------- search view ---------- */
  function fillPrices() {
    const list = S.listingType === 'RENT' ? RENT_PRICES : SALE_PRICES;
    const opts = (label) => `<option value="">${label}</option>` + list.map((v) => `<option value="${v}">${inr(v)}${S.listingType === 'RENT' ? '/mo' : ''}</option>`).join('');
    $('#minPrice').innerHTML = opts('No min');
    $('#maxPrice').innerHTML = opts('No max');
  }
  function readForm() {
    const f = new FormData($('#searchForm'));
    ['listingType', 'q', 'city', 'type', 'minPrice', 'maxPrice', 'minBedrooms', 'near', 'radiusKm'].forEach((k) => { S[k] = f.get(k) ?? ''; });
  }
  async function runSearch() {
    const near = cities.find((c) => c.name === S.near);
    if (near && S.sort === 'newest') S.sort = 'distance';
    if (!near && S.sort === 'distance') S.sort = 'newest';
    $('#sortSel').value = S.sort;
    const params = {
      q: S.q, city: S.city, type: S.type, listingType: S.listingType,
      minPrice: S.minPrice ? +S.minPrice : null, maxPrice: S.maxPrice ? +S.maxPrice : null,
      minBedrooms: S.minBedrooms ? +S.minBedrooms : null,
      lat: near?.lat ?? null, lng: near?.lng ?? null, radiusKm: near ? +S.radiusKm : null,
      sort: S.sort, page: S.page, size: 12,
    };
    $('#count').textContent = 'Searching…';
    try { results = await B.search(params); }
    catch (e) { results = { items: [], totalItems: 0, totalPages: 0, page: 0 }; toast(e.message); }
    renderResults(near);
  }
  function renderResults(near) {
    const r = results;
    $('#count').textContent = `${r.totalItems} ${r.totalItems === 1 ? 'property' : 'properties'} ${S.listingType === 'RENT' ? 'for rent' : 'for sale'}${near ? ` within ${S.radiusKm} km of ${near.name}` : ''}`;
    $('#grid').innerHTML = r.items.map((p, i) => `
      <button class="card" data-open="${p.id}" data-pin="${i}">
        ${art(p)}
        <div class="cbody">
          <div class="price">${priceText(p)}</div>
          <div class="ctitle">${esc(p.title)}</div>
          <div class="loc">${esc(p.locality ? p.locality + ', ' : '')}${esc(p.city)}${p.distanceKm != null ? ` · <span class="dist">${p.distanceKm} km away</span>` : ''}</div>
          <div class="facts">${p.bedrooms != null ? `<span><b>${p.bedrooms}</b> bed</span>` : ''}${p.areaSqft ? `<span><b>${p.areaSqft.toLocaleString('en-IN')}</b> sq ft</span>` : ''}<span>${TYPES[p.type] || esc(p.type)}</span></div>
        </div>
      </button>`).join('') || '<div class="empty"><b>No properties match.</b><br>Try a wider price range, another city or a bigger radius.</div>';
    $('#pager').innerHTML = r.totalPages > 1 ? Array.from({ length: r.totalPages }, (_, i) => `<button data-page="${i}" ${i === r.page ? 'aria-current="page"' : ''}>${i + 1}</button>`).join('') : '';
    drawMap(near);
  }

  /* ---------- schematic Kerala map ---------- */
  const KERALA = [[12.78, 74.86], [12.3, 75.05], [11.85, 75.35], [11.3, 75.75], [10.9, 75.88], [10.4, 76.07], [9.95, 76.24], [9.5, 76.33], [9.0, 76.5], [8.6, 76.8], [8.29, 77.07], [8.55, 77.24], [9.1, 77.2], [9.55, 77.18], [10.05, 77.25], [10.3, 76.95], [10.75, 76.82], [11.2, 76.85], [11.55, 76.4], [11.85, 76.05], [12.25, 75.7], [12.6, 75.45], [12.8, 75.1]];
  const B0 = { minLat: 8.1, maxLat: 12.95, minLng: 74.7, maxLng: 77.45 };
  function drawMap(near) {
    const svg = $('#map');
    const W = svg.clientWidth, H = svg.clientHeight;
    if (W < 50 || H < 50) return;
    // Zoom to the search circle for "near" searches, otherwise show the whole state.
    let bb = B0;
    if (near) {
      const d = (+S.radiusKm / 111) * 1.7;
      bb = { minLat: near.lat - d, maxLat: near.lat + d, minLng: near.lng - d, maxLng: near.lng + d };
    }
    const pad = 16, sx = (W - pad * 2) / (bb.maxLng - bb.minLng), sy = (H - pad * 2) / (bb.maxLat - bb.minLat), sc = Math.min(sx, sy);
    const ox = (W - (bb.maxLng - bb.minLng) * sc) / 2, oy = (H - (bb.maxLat - bb.minLat) * sc) / 2;
    const X = (lng) => ox + (lng - bb.minLng) * sc, Y = (lat) => oy + (bb.maxLat - lat) * sc;
    let h = `<path d="M${KERALA.map(([a, b]) => `${X(b).toFixed(1)} ${Y(a).toFixed(1)}`).join(' L')}Z" fill="#e8f4e1" stroke="#9cc58b" stroke-width="2"/>`;
    if (!near) h += `<text x="${X(74.95)}" y="${Y(9.2)}" font-size="12" fill="#5b8aa0" font-style="italic">Arabian Sea</text>`;
    if (near) {
      const r = (+S.radiusKm / 111) * sc;
      h += `<circle cx="${X(near.lng)}" cy="${Y(near.lat)}" r="${r}" fill="#ff6b4a22" stroke="#ff6b4a" stroke-dasharray="4 4"/>`;
    }
    cities.forEach((c) => {
      h += `<circle cx="${X(c.lng)}" cy="${Y(c.lat)}" r="3" fill="#10231c"/><text x="${X(c.lng) + 7}" y="${Y(c.lat) + 4}" font-size="11" font-weight="700" fill="#10231c">${esc(c.name === 'Thiruvananthapuram' ? 'Trivandrum' : c.name)}</text>`;
    });
    results.items.forEach((p, i) => {
      if (p.latitude == null) return;
      const x = X(p.longitude), y = Y(p.latitude);
      h += `<g class="pin" data-open="${p.id}" data-pin="${i}" style="cursor:pointer"><path d="M${x} ${y} l-9 -14 a11 11 0 1 1 18 0z" fill="${p.listingType === 'RENT' ? '#c2410c' : '#11624a'}" stroke="#fff" stroke-width="1.5"/><text x="${x}" y="${y - 17}" font-size="10" font-weight="800" fill="#fff" text-anchor="middle">${i + 1}</text></g>`;
    });
    svg.innerHTML = h;
  }
  const mapObserver = new ResizeObserver(() => drawMap(cities.find((c) => c.name === S.near)));
  mapObserver.observe($('#map'));

  /* ---------- detail + enquiry ---------- */
  async function openDetail(id) {
    let p;
    try { p = await B.get(id); } catch (e) { return toast(e.message); }
    dialog(`<div class="dtop"><div><span class="pill ${p.listingType === 'RENT' ? 'rent' : ''}">${p.listingType === 'RENT' ? 'FOR RENT' : 'FOR SALE'}</span> <span class="pill">${TYPES[p.type]}</span>
        <h2 style="margin-top:8px">${esc(p.title)}</h2><p style="margin:4px 0 0;color:var(--mute)">${esc(p.locality ? p.locality + ', ' : '')}${esc(p.city)}</p></div><button class="x" data-close aria-label="Close">×</button></div>
      <div class="detail">
        <div>${art(p)}
          <div class="spec"><div>Price<b>${priceText(p)}</b></div><div>Area<b>${p.areaSqft ? p.areaSqft.toLocaleString('en-IN') + ' sq ft' : '—'}</b></div>
          <div>Bedrooms<b>${p.bedrooms ?? '—'}</b></div><div>Listed<b>${ago(p.createdAt)}</b></div></div>
          <p>${esc(p.description || 'No description yet.')}</p><p style="color:var(--mute);font-size:13px">Agent: ${esc(p.agent)}</p></div>
        <form class="f" id="enqForm" novalidate><h3>Ask the agent</h3>
          <label>Your name<input name="name" maxlength="80" required><span class="err" data-err="name"></span></label>
          <label>Email<input name="email" type="email" maxlength="120" required><span class="err" data-err="email"></span></label>
          <label>Phone (optional)<input name="phone" type="tel" maxlength="20"><span class="err" data-err="phone"></span></label>
          <label>Message<textarea name="message" maxlength="1000" required>Hi, is this property still available? I would like to schedule a visit.</textarea><span class="err" data-err="message"></span></label>
          <button class="btn" type="submit">Send enquiry</button></form>
      </div>`);
    $('#enqForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target, body = Object.fromEntries(new FormData(f));
      body.phone = body.phone || null;
      if (await submitForm(f, () => B.enquire(p.id, body))) {
        f.innerHTML = `<h3 class="ok">Enquiry sent ✓</h3><p>${esc(p.agent)} will get back to you at ${esc(body.email)}.</p>`;
      }
    });
  }

  /* shared form submit: shows field errors from the API or demo */
  async function submitForm(form, fn) {
    form.querySelectorAll('.err').forEach((x) => (x.textContent = ''));
    form.querySelectorAll('.bad').forEach((x) => x.classList.remove('bad'));
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    try { await fn(); return true; }
    catch (e) {
      if (e.errors) {
        Object.entries(e.errors).forEach(([k, v]) => {
          const slot = form.querySelector(`[data-err="${k}"]`);
          if (slot) slot.textContent = v;
          form.querySelector(`[name="${k}"]`)?.classList.add('bad');
        });
      }
      toast(e.message);
      return false;
    } finally { btn.disabled = false; }
  }

  /* ---------- sign in ---------- */
  function signInDialog() {
    dialog(`<div class="dtop"><h2>Agent sign in</h2><button class="x" data-close aria-label="Close">×</button></div>
      <form class="f" id="loginForm"><label>Username<input name="u" autocomplete="username" required></label>
        <label>Password<input name="p" type="password" autocomplete="current-password" required></label>
        <button class="btn" type="submit">Sign in</button></form>
      <div class="demoacc"><b>Demo accounts</b>
        <button data-fill="anu.agent:agent123">Agent · anu.agent / agent123</button>
        <button data-fill="vivek.agent:agent123">Agent · vivek.agent / agent123</button>
        <button data-fill="admin:admin123">Admin · admin / admin123</button>
        <span>Buyers don't need an account: search and enquiries are public.</span></div>`);
    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      try {
        user = await B.login(f.u.trim(), f.p);
        try { sessionStorage.setItem('nestfind.creds', JSON.stringify(creds)); } catch { /* ignore */ }
        $('#dlg').close();
        renderAuth();
        toast('Signed in as ' + user.username);
        location.hash = user.roles.includes('ADMIN') ? 'dashboard' : 'listings';
      } catch (err) { toast(err.message); }
    });
  }
  function renderAuth() {
    const roles = user?.roles || [];
    document.querySelectorAll('[data-role]').forEach((a) => { a.hidden = !a.dataset.role.split(' ').some((r) => roles.includes(r)); });
    $('#auth').innerHTML = user
      ? `<div class="who"><b>${esc(user.username)}</b>${roles.map((r) => r.toLowerCase()).join(', ')}</div><button class="btn ghost" id="outBtn">Sign out</button>`
      : '<button class="btn" id="signInBtn">Agent sign in</button>';
  }

  /* ---------- agent views ---------- */
  async function renderListings() {
    const el = $('#view-listings');
    el.innerHTML = '<p>Loading…</p>';
    let r;
    try { r = await B.mine(); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    el.innerHTML = `<div class="head"><div><h2>${isAdminUser() ? 'All listings' : 'My listings'}</h2><p>${r.totalItems} listing${r.totalItems === 1 ? '' : 's'}${isAdminUser() ? ' across all agents' : ''}.</p></div><button class="btn accent" data-new>+ New listing</button></div>
      <div class="panel scroll"><table><thead><tr><th>Listing</th><th class="hide-sm">City</th><th class="hide-sm">Type</th><th class="n">Price</th><th>Status</th>${isAdminUser() ? '<th class="hide-sm">Agent</th>' : ''}<th></th></tr></thead>
      <tbody>${r.items.map((p) => `<tr><td><b>${esc(p.title)}</b><br><span style="color:var(--mute);font-size:13px">${p.listingType === 'RENT' ? 'Rent' : 'Sale'} · ${ago(p.createdAt)}</span></td>
        <td class="hide-sm">${esc(p.city)}</td><td class="hide-sm">${TYPES[p.type]}</td><td class="n">${priceText(p)}</td>
        <td><span class="pill ${p.status === 'ACTIVE' ? '' : 'off'}">${p.status}</span></td>${isAdminUser() ? `<td class="hide-sm">${esc(p.agent)}</td>` : ''}
        <td><div class="acts"><button class="btn ghost sm" data-edit="${p.id}">Edit</button><button class="btn danger sm" data-del="${p.id}">Delete</button></div></td></tr>`).join('') || `<tr><td colspan="7"><div class="empty">No listings yet.</div></td></tr>`}</tbody></table></div>`;
  }
  const isAdminUser = () => !!user?.roles.includes('ADMIN');

  async function listingDialog(id) {
    let p = { title: '', city: 'Kochi', locality: '', type: 'APARTMENT', listingType: 'SALE', price: '', bedrooms: 2, areaSqft: '', latitude: '', longitude: '', description: '', status: 'ACTIVE' };
    if (id) { try { p = await B.get(id); } catch (e) { return toast(e.message); } }
    const opt = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('');
    const fld = (name, label, input) => `<label>${label}${input}<span class="err" data-err="${name}"></span></label>`;
    dialog(`<div class="dtop"><h2>${id ? 'Edit listing' : 'New listing'}</h2><button class="x" data-close aria-label="Close">×</button></div>
      <form class="f" id="lForm" novalidate>
        ${fld('title', 'Title', `<input name="title" maxlength="120" value="${esc(p.title)}" placeholder="e.g. Sea-view 3BHK apartment">`)}
        <div class="g3">${fld('city', 'City', `<select name="city">${cities.map((c) => `<option ${c.name === p.city ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`)}
          ${fld('locality', 'Locality', `<input name="locality" maxlength="80" value="${esc(p.locality)}">`)}
          ${fld('type', 'Type', `<select name="type">${opt(TYPES, p.type)}</select>`)}</div>
        <div class="g3">${fld('listingType', 'For', `<select name="listingType">${opt({ SALE: 'Sale', RENT: 'Rent' }, p.listingType)}</select>`)}
          ${fld('price', 'Price (₹, monthly if rent)', `<input name="price" type="number" min="1" step="1" value="${p.price ?? ''}">`)}
          ${fld('status', 'Status', `<select name="status">${opt({ ACTIVE: 'Active', SOLD: 'Sold', ARCHIVED: 'Archived' }, p.status)}</select>`)}</div>
        <div class="g2">${fld('bedrooms', 'Bedrooms', `<input name="bedrooms" type="number" min="0" max="20" value="${p.bedrooms ?? ''}">`)}
          ${fld('areaSqft', 'Area (sq ft)', `<input name="areaSqft" type="number" min="1" value="${p.areaSqft ?? ''}">`)}</div>
        <div class="g2">${fld('latitude', 'Latitude', `<input name="latitude" type="number" step="0.00001" value="${p.latitude ?? ''}" placeholder="Leave empty to use the city centre">`)}
          ${fld('longitude', 'Longitude', `<input name="longitude" type="number" step="0.00001" value="${p.longitude ?? ''}">`)}</div>
        ${fld('description', 'Description', `<textarea name="description" maxlength="2000">${esc(p.description || '')}</textarea>`)}
        <div class="formacts"><button class="btn ghost" type="button" data-close>Cancel</button><button class="btn" type="submit">${id ? 'Save changes' : 'Publish listing'}</button></div>
      </form>`);
    $('#lForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const num = (v) => (v === '' || v == null ? null : +v);
      const c = cities.find((x) => x.name === f.city);
      const body = { ...f, price: num(f.price), bedrooms: num(f.bedrooms), areaSqft: num(f.areaSqft), latitude: num(f.latitude) ?? c?.lat ?? null, longitude: num(f.longitude) ?? c?.lng ?? null };
      if (await submitForm(e.target, () => (id ? B.update(id, body) : B.create(body)))) {
        $('#dlg').close(); toast(id ? 'Listing updated' : 'Listing published'); renderListings();
      }
    });
  }
  function deleteDialog(id) {
    dialog(`<div class="dtop"><h2>Delete this listing?</h2><button class="x" data-close aria-label="Close">×</button></div>
      <p>This removes the listing and its enquiries. To hide it instead, edit it and set the status to Archived.</p>
      <div class="formacts"><button class="btn ghost" data-close>Cancel</button><button class="btn danger" id="confirmDel">Delete</button></div>`);
    $('#confirmDel').addEventListener('click', async () => {
      try { await B.remove(id); $('#dlg').close(); toast('Listing deleted'); renderListings(); } catch (e) { toast(e.message); }
    });
  }
  async function renderEnquiries() {
    const el = $('#view-enquiries');
    el.innerHTML = '<p>Loading…</p>';
    let list;
    try { list = await B.enquiries(); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    el.innerHTML = `<div class="head"><div><h2>Enquiries</h2><p>${isAdminUser() ? 'All enquiries' : 'Messages about your listings'}, newest first.</p></div></div>
      <div class="enq">${list.map((q) => `<article><h3>${esc(q.propertyTitle)}</h3><div class="meta">${esc(q.name)} · ${esc(q.email)}${q.phone ? ' · ' + esc(q.phone) : ''} · ${ago(q.createdAt)}</div><p>${esc(q.message)}</p></article>`).join('') || '<div class="empty">No enquiries yet.</div>'}</div>`;
  }
  async function renderDashboard() {
    const el = $('#view-dashboard');
    el.innerHTML = '<p>Loading…</p>';
    let s;
    try { s = await B.stats(); } catch (e) { el.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    const bars = (obj, fmt = (v) => v) => {
      const max = Math.max(...Object.values(obj), 1);
      return `<div class="bars">${Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="bar"><span>${esc(TYPES[k] || k)}</span><i style="width:${(v / max) * 100}%"></i><em>${fmt(v)}</em></div>`).join('')}</div>`;
    };
    el.innerHTML = `<div class="head"><div><h2>Admin dashboard</h2><p>Live numbers across every agent.</p></div></div>
      <div class="tiles"><div class="tile"><b>${s.activeListings}</b><span>active listings</span></div><div class="tile"><b>${s.totalListings}</b><span>listings in total</span></div><div class="tile"><b>${s.enquiries}</b><span>enquiries</span></div><div class="tile"><b>${Object.keys(s.listingsByCity).length}</b><span>cities covered</span></div></div>
      <div class="two"><div class="panel"><h3>Active listings by city</h3>${bars(s.listingsByCity)}</div><div class="panel"><h3>Active listings by type</h3>${bars(s.listingsByType)}</div>
      <div class="panel"><h3>Average sale price by city</h3>${bars(s.averageSalePriceByCity, inr)}</div></div>`;
  }

  /* ---------- routing ---------- */
  function route() {
    let v = location.hash.slice(1) || 'search';
    const allowed = { listings: ['AGENT', 'ADMIN'], enquiries: ['AGENT', 'ADMIN'], dashboard: ['ADMIN'] };
    if (allowed[v] && !(user && allowed[v].some((r) => user.roles.includes(r)))) v = 'search';
    if (!['search', 'listings', 'enquiries', 'dashboard'].includes(v)) v = 'search';
    document.querySelectorAll('.view').forEach((s) => { s.hidden = s.id !== 'view-' + v; });
    document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('on', a.dataset.v === v));
    if (v === 'search') runSearch();
    if (v === 'listings') renderListings();
    if (v === 'enquiries') renderEnquiries();
    if (v === 'dashboard') renderDashboard();
  }

  /* ---------- dialog + toast ---------- */
  function dialog(html) { $('#dlgBody').innerHTML = html; const d = $('#dlg'); if (!d.open) d.showModal(); }
  let tt;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); }

  /* ---------- events ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('[data-close]')) { e.preventDefault(); $('#dlg').close(); return; }
    const open = t.closest('[data-open]'); if (open) return openDetail(open.dataset.open);
    const pg = t.closest('[data-page]'); if (pg) { S.page = +pg.dataset.page; runSearch(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (t.closest('#signInBtn')) return signInDialog();
    if (t.closest('#outBtn')) { creds = null; user = null; try { sessionStorage.removeItem('nestfind.creds'); } catch { /* ignore */ } renderAuth(); location.hash = 'search'; route(); return toast('Signed out'); }
    const fill = t.closest('[data-fill]'); if (fill) { const [u, p] = fill.dataset.fill.split(':'); $('#loginForm [name=u]').value = u; $('#loginForm [name=p]').value = p; return; }
    if (t.closest('[data-new]')) return listingDialog(null);
    const ed = t.closest('[data-edit]'); if (ed) return listingDialog(+ed.dataset.edit);
    const del = t.closest('[data-del]'); if (del) return deleteDialog(+del.dataset.del);
  });
  const hl = (i, on) => document.querySelectorAll(`[data-pin="${i}"]`).forEach((x) => x.classList.toggle('hl', on));
  document.addEventListener('mouseover', (e) => { const p = e.target.closest?.('[data-pin]'); if (p) hl(p.dataset.pin, true); });
  document.addEventListener('mouseout', (e) => { const p = e.target.closest?.('[data-pin]'); if (p) hl(p.dataset.pin, false); });
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); readForm(); S.page = 0; runSearch(); });
  $('#searchForm').addEventListener('change', (e) => {
    if (e.target.name === 'listingType') { readForm(); fillPrices(); S.minPrice = S.maxPrice = ''; }
    if (e.target.tagName === 'SELECT' || e.target.type === 'radio') { readForm(); S.page = 0; runSearch(); }
  });
  $('#sortSel').addEventListener('change', (e) => { S.sort = e.target.value; S.page = 0; runSearch(); });
  addEventListener('hashchange', route);

  /* ---------- start ---------- */
  (async () => {
    try {
      const r = await fetch('api/health', { cache: 'no-store' });
      const j = await r.json();
      if (j && j.mode === 'api') { B = Live; mode = 'api'; }
    } catch { /* no backend: demo mode */ }
    try { cities = await fetch('data/cities.json').then((r) => r.json()); } catch { cities = []; }
    const opts = cities.map((c) => `<option>${esc(c.name)}</option>`).join('');
    $('#citySel').insertAdjacentHTML('beforeend', opts);
    $('#nearSel').insertAdjacentHTML('beforeend', opts);
    fillPrices();
    if (mode === 'demo') {
      await loadDemo();
      const b = $('#banner');
      b.hidden = false;
      b.innerHTML = 'Demo mode: this copy runs without the Java backend, so your changes are saved only in this browser. <a href="https://github.com/arshad6789/property-search-portal#run-locally">Run the full Spring Boot app</a>.';
    }
    if (creds) { try { user = await B.login(creds.u, creds.p); } catch { creds = null; user = null; } }
    renderAuth();
    route();
  })();
})();
