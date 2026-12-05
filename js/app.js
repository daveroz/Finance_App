/*
 * The trip planner: four pages on Nova's anatomy (a head with the face, groups of a heading, a card and a hint, the
 * frosted tab bar), drawn from the trip's state on every change and patched into place (js/morph.js).
 *
 *   Plan     the total, people, days and currency; the six sections, each paid in pesos or the trip's currency,
 *            by card or in cash, with its subtotal
 *   Summary  where the money goes, as a donut, one colour a category; per person, per day; how you'll pay
 *   Trips    every saved trip, with its own small donut; new, duplicate, delete, back up
 *   Rates    home currency, the trip's rate (live or your own), your bank's card fee, the cash rates, and where
 *            the rates come from
 */
(function () {
  const D = TripData, M = TripModel, R = TripRates, S = TripStore;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));

  // ---------------------------------------------------------------- formatting
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dpOf = (cur) => (D.CURRENCY[cur] ? D.CURRENCY[cur].dp : 2);
  /** A whole amount: 16,500,000. */
  const money = (v) => (isFinite(v) ? nf0.format(Math.round(v) || 0) : '--');
  /** A price: whole, or with cents where the currency has them and the price does too (7.50). */
  const price = (v, cur) => {
    if (!isFinite(v)) return '--';
    const c = Math.round(v * 100) / 100;
    return dpOf(cur) && Math.abs(c % 1) > 1e-9 && Math.abs(c) < 100000 ? nf2.format(c) : nf0.format(Math.round(v) || 0);
  };
  const pct = (share) => (!(share > 0) ? '0%' : share < 0.005 ? '<1%' : Math.round(share * 100) + '%');
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const roundTo = (v, cur) => { const f = Math.pow(10, dpOf(cur)); return Math.round(v * f) / f; };
  /** Groups thousands with commas while typing; a typed point stays (Nova: 1,250,000.5). */
  function group(raw, places) {
    const s = String(raw).replace(/[^0-9.]/g, '');
    const dot = s.indexOf('.');
    const int = (dot < 0 ? s : s.slice(0, dot)).replace(/^0+(?=\d)/, '');
    const dec = dot < 0 ? null : s.slice(dot + 1).replace(/\./g, '').slice(0, places || 2);
    return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dec == null ? '' : '.' + dec);
  }
  const shown = (v) => (v == null || v === '' ? '' : group(String(Math.round(v * 100) / 100)));
  const parse = (s) => { const t = String(s).replace(/,/g, '').trim(); if (!t || t === '.') return null; const n = Number(t); return isFinite(n) ? n : null; };
  function ago(ts) {
    if (!ts) return 'never';
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  // ---------------------------------------------------------------- small parts
  const icon = (name, o) => { o = o || {}; return `<span class="icon ${o.cls || ''}">${NovaIcons.svg(name, { weight: o.w || 1.6, filled: !!o.filled })}</span>`; };
  const failedFlags = new Set();
  const LOCAL_FLAGS = ['co', 'eu', 'us', 'gb', 'ch'];
  function flag(cur, size) {
    const c = D.CURRENCY[cur];
    const cc = c ? c.cc : String(cur).slice(0, 2).toLowerCase().replace(/[^a-z]/g, '');
    const src = LOCAL_FLAGS.includes(cc) ? `vendor/nova/flags/${cc}.svg` : `https://flagcdn.com/${cc}.svg`;
    const img = failedFlags.has(cc) ? '' : `<img src="${src}" alt="" data-cc="${cc}" loading="lazy" decoding="async">`;
    return `<span class="flag"${size ? ` style="--s:${size}px"` : ''}><b>${esc(String(cur).slice(0, 3))}</b>${img}</span>`;
  }
  function faceDisc(id) {
    return `<div class="face-disc"><div class="disc"></div><div class="face" data-keep data-face="${id}"></div><span class="rim rim-ring"></span></div>`;
  }
  /** Nova's segmented control: options [{val, label}], the chosen one on the raised pill. */
  function seg(options, current, attrs, cls) {
    const at = Math.max(0, options.findIndex((o) => String(o.val) === String(current)));
    return `<div class="seg ${cls || ''}" style="--n:${options.length};--at:${at}" role="group"><span class="seg-pill"></span>` +
      options.map((o, i) => `<button type="button" ${attrs} data-val="${esc(o.val)}" aria-pressed="${i === at}"${o.aria ? ` aria-label="${esc(o.aria)}"` : ''}>${o.label}</button>`).join('') + '</div>';
  }
  const moneyWell = (cur, attrs, value, placeholder) =>
    `<label class="well money">${flag(cur, 24)}<span class="code">${esc(cur)}</span><input inputmode="decimal" autocomplete="off" data-num ${attrs} value="${shown(value)}" placeholder="${esc(placeholder == null ? '0' : placeholder)}"></label>`;
  const pctWell = (attrs, value, placeholder) =>
    `<label class="well money"><span class="code" style="padding-left:2px">%</span><input inputmode="decimal" autocomplete="off" data-num ${attrs} value="${shown(value)}" placeholder="${esc(placeholder)}"><span class="pct">%</span></label>`;

  // ---------------------------------------------------------------- state
  const ui = { tab: 'plan', dialog: null, isolate: null, hover: null, scroll: {} };
  const wideMQ = matchMedia('(min-width: 1180px)');
  let r = null; // the active trip, computed

  const settings = () => S.settings;
  const home = () => S.settings.home;
  const trip = () => S.active;
  const dispCur = (t) => (S.settings.display === 'trip' && t.currency !== S.settings.home ? t.currency : S.settings.home);
  const compute = (t) => M.compute(t, S.settings, R.rate);
  const catOf = (id) => D.CATEGORIES.find((c) => c.id === id);
  const airlineName = (sec) => M.airlineOf(sec).name;

  // ---------------------------------------------------------------- the plan
  /** The saved trips side by side at the top of the plan and the summary: one tap switches, + starts a new one. */
  function tripBar() {
    const cur = S.active.id;
    const chips = S.trips.map((x) => `<button class="chip${x.id === cur ? ' on' : ''}" data-act="switch-trip" data-id="${esc(x.id)}" data-key="chip-${esc(x.id)}" aria-pressed="${x.id === cur}">${esc(x.name.trim() || 'New trip')}</button>`).join('');
    return `<div class="trip-bar" data-key="trip-bar">
        <nav class="strip" aria-label="Your trips">${chips}</nav>
        <button class="btn dark round sm rim rim-dark" data-act="new-trip" aria-label="New trip">${icon('plus', { w: 1.8 })}</button>
      </div>`;
  }

  /** Brings the open trip's chip into view, in the middle of the strip where it can. */
  function centreChip(smooth) {
    document.querySelectorAll('.strip').forEach((strip) => {
      const on = strip.querySelector('.chip.on');
      if (!on || strip.scrollWidth <= strip.clientWidth) return;
      strip.scrollTo({ left: on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  function renderPlan(t) {
    const h = home(), disp = dispCur(t), k = r.rate(h, disp);
    const tripRate = r.rate(t.currency, h);
    const opts = [{ val: 'home', label: flag(h, 16) + esc(h) }, { val: 'trip', label: flag(t.currency, 16) + esc(t.currency) }];
    return `
      <div class="head">
        ${faceDisc('plan')}
        <button class="head-words" data-act="open" data-dlg="trip" aria-label="Rename or manage this trip">
          <h1 class="title">${esc(t.name)}</h1>
          <p class="sub">${plural(t.days, 'day')}, ${plural(r.nights, 'night')} · ${plural(t.people, 'person', 'people')} · saved${icon('pencil')}</p>
        </button>
      </div>
      ${tripBar()}
      <div class="card hero">
        <div class="hero-top">
          <span class="lbl">Trip total</span>
          ${t.currency !== h ? seg(opts, S.settings.display === 'trip' ? 'trip' : 'home', 'data-act="display"', 'sm') : ''}
        </div>
        <div class="hero-fig"><span class="chrome big">${money(r.totalHome * k)}</span><span class="unit">${esc(disp)}</span></div>
        <div class="hero-meta"><b>${money(r.perPerson * k)}</b> a person · <b>${money(r.perDay * k)}</b> a day${disp !== h ? ` · ${money(r.totalHome)} ${esc(h)}` : ''}</div>
      </div>
      <div class="card facts">
        <div class="fact">
          <span class="lbl">People</span>
          <span class="fact-val chrome">${t.people}</span>
          <div class="steps">
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="trip" data-field="people" data-d="-1" data-min="1" data-max="60" aria-label="One person fewer"${t.people <= 1 ? ' disabled' : ''}>${icon('minus', { w: 1.8 })}</button>
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="trip" data-field="people" data-d="1" data-min="1" data-max="60" aria-label="One more person">${icon('plus', { w: 1.8 })}</button>
          </div>
        </div>
        <div class="fact">
          <span class="lbl">Days</span>
          <span class="fact-val chrome">${t.days}</span>
          <div class="steps">
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="trip" data-field="days" data-d="-1" data-min="1" data-max="365" aria-label="One day fewer"${t.days <= 1 ? ' disabled' : ''}>${icon('minus', { w: 1.8 })}</button>
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="trip" data-field="days" data-d="1" data-min="1" data-max="365" aria-label="One more day">${icon('plus', { w: 1.8 })}</button>
          </div>
        </div>
        <button class="fact cur-fact" data-act="open" data-dlg="currency" data-for="trip" aria-label="Trip currency: ${esc(t.currency)}. Change">
          <span class="lbl">Currency</span>
          <span class="fact-val">${flag(t.currency, 20)}${esc(t.currency)}</span>
          <span class="fact-note">${t.currency === h ? 'Home currency' : `${price(tripRate, h)} ${esc(h)}${t.rateMode === 'manual' ? ' · yours' : ''}`}</span>
          <span class="btn dark rim rim-dark cur-btn" aria-hidden="true">Change${icon('chevron', { cls: 'down', w: 2 })}</span>
        </button>
      </div>
      ${D.CATEGORIES.map((c) => renderSection(t, c)).join('')}
      <p class="hint" style="padding-top:18px">~ marks an estimate from typical airline and platform fees: tap it to put in the real price. Switching a section between ${esc(h)} and ${esc(t.currency)} converts its prices at the market rate, so only the fee changes.</p>`;
  }

  function renderSection(t, c) {
    const sec = t.sections[c.id], s = r.sections[c.id], h = home(), disp = dispCur(t);
    const share = r.totalHome > 0 ? s.home / r.totalHome : 0;
    const curSeg = t.currency !== h
      ? seg([{ val: 'local', label: flag(h, 16) + esc(h), aria: `Paid in ${h}` }, { val: 'foreign', label: flag(t.currency, 16) + esc(t.currency), aria: `Paid in ${t.currency}` }],
        sec.currency, `data-act="sec-cur" data-sec="${c.id}"`, 'sm') : '';
    const paySeg = seg([{ val: 'card', label: icon('card') + 'Card' }, { val: 'cash', label: icon('cash') + 'Cash' }],
      sec.pay, `data-act="set" data-target="sec" data-sec="${c.id}" data-field="pay"`, 'sm');
    let chooser = '';
    if (c.id === 'stays') {
      chooser = `<div class="chooser">${seg(Object.entries(D.STAYS).map(([val, p]) => ({ val, label: esc(p.name) })), sec.platform,
        `data-act="set" data-target="sec" data-sec="stays" data-field="platform"`, 'sm')}</div>`;
    }
    const rows = [];
    if (c.id === 'flights') {
      const a = M.airlineOf(sec);
      rows.push(`<button class="row" data-act="open" data-dlg="flight" data-sec="flights" data-key="airline">
        ${icon('plane', { cls: 'lead' })}
        <div class="words"><div class="name">${esc(a.name)}</div><div class="detail">${flightLine(sec)}</div></div>
        ${icon('chevron', { cls: 'chev', w: 1.8 })}</button>`);
    }
    for (const row of s.rows) rows.push(renderRow(t, c, sec, s, row));
    rows.push(`<button class="row add" data-act="add-item" data-sec="${c.id}"><div class="words"><div class="name">Add a cost</div></div>${icon('plus', { cls: 'plus', w: 1.8 })}</button>`);

    const feeName = sec.pay === 'cash' ? 'cash rate' : 'card fee';
    let note;
    if (!isFinite(s.home)) note = `No rate for ${esc(s.cur)} yet`;
    else if (s.foreign && sec.pay === 'cash') note = `${price(s.subtotal, s.cur)} ${esc(s.cur)} in cash${r.cash.set ? ` at ${rateText(s.cashRate)} ${esc(h)}${r.cash.route === 'usd' ? ', via dollars' : ''}` : ` at the market rate${r.cash.route === 'usd' ? ', via dollars' : ''}`}`;
    else if (s.foreign) note = `${price(s.subtotal, s.cur)} ${esc(s.cur)} + ${+(s.fee * 100).toFixed(2)}% card fee`;
    else if (disp !== s.cur) note = `${money(s.subtotal)} ${esc(s.cur)}, no fees`;
    else note = `Paid in ${esc(s.cur)}, no fees`;
    return `
      <section class="sec" data-key="sec-${c.id}" id="sec-${c.id}" aria-label="${esc(c.name)}">
        <div class="sec-head"><h2 class="section">${esc(c.name)}</h2><span class="share" title="Share of the trip">${pct(share)}</span></div>
        <div class="card sec-card">
          <div class="pay${curSeg ? '' : ' one'}">${curSeg}${paySeg}</div>
          ${chooser}
          <div class="list">${rows.join('')}</div>
          <div class="subtotal">
            <div class="st-words"><span class="lbl">Subtotal</span>${s.foreign && isFinite(s.home)
              ? `<button class="st-note st-explain" data-act="open" data-dlg="fees" data-pay="${sec.pay}" aria-label="${note}. ${sec.pay === 'cash' ? 'Set the cash rate' : 'What is the card fee?'}">${note}${icon('info', { cls: 'info' })}</button>`
              : `<span class="st-note">${note}</span>`}</div>
            <span class="chrome st-fig">${money(s.home * r.rate(h, disp))}</span><span class="unit">${esc(disp)}</span>
          </div>
        </div>
      </section>`;
  }

  function flightLine(sec) {
    const a = M.airlineOf(sec);
    const kind = a.id === 'custom' ? 'Your own fees' : a.kind === 'low' ? 'Low cost' : 'Full service';
    const route = sec.haul === 'long' ? 'long-haul' : 'short-haul';
    const shape = sec.roundTrip ? 'round trip' : 'one way';
    const stops = sec.stops ? `, ${plural(sec.stops, 'stop')} each way` : ', direct';
    return `${kind} · ${route} ${shape}${stops}`;
  }

  /** The words for how an item's quantity comes about: "× 3 people × 14 nights". */
  function qtyWords(it, t) {
    const parts = [];
    if (it.count !== 1) parts.push(String(it.count));
    if (it.who === 'person') parts.push(plural(t.people, 'person', 'people'));
    if (it.often === 'day') parts.push(plural(t.days, 'day'));
    if (it.often === 'night') parts.push(plural(M.nightsOf(t), 'night'));
    return parts;
  }

  function renderRow(t, c, sec, s, row) {
    const cur = s.cur;
    let name = esc(row.name), detail = '', dlg = row.kind;
    const value = row.amount > 0 ? price(row.amount, cur) + ' ' + esc(cur) : '—';
    const est = row.est && row.amount > 0;
    switch (row.kind) {
      case 'item': {
        const it = row.item, parts = qtyWords(it, t);
        name = esc(it.name || 'Untitled cost');
        detail = it.price > 0 ? `${price(it.price, cur)} ${esc(cur)}${parts.length ? ' × ' + parts.join(' × ') : ', once'}` : 'Tap to set a price';
        break;
      }
      case 'seats': {
        if (sec.seat === 'none') detail = 'None chosen: assigned free at check-in';
        else detail = `${sec.seat === 'extra' ? 'Extra legroom' : 'Standard'}, ${row.est ? '~' : ''}${price(row.unit, cur)} a flight · ${plural(row.flights, 'flight')} × ${plural(t.people, 'person', 'people')}`;
        break;
      }
      case 'bags': {
        if (!row.bags) detail = 'None checked';
        else detail = `${plural(row.bags, 'bag')} each, ${row.est ? '~' : ''}${price(row.unit, cur)} a way · ${row.legs === 2 ? 'both ways' : 'one way'} × ${plural(t.people, 'person', 'people')}`;
        dlg = 'bags';
        break;
      }
      case 'cabin': {
        const fee = M.airlineFee(M.airlineOf(sec), 'cabin', sec.haul) * r.rate('USD', cur);
        detail = sec.cabin ? `${row.est ? '~' : ''}${price(row.unit, cur)} a way · ${row.legs === 2 ? 'both ways' : 'one way'} × ${plural(t.people, 'person', 'people')}`
          : `Personal item only (a cabin bag is ~${price(sec.cabinPrice != null ? sec.cabinPrice : fee, cur)} a way)`;
        dlg = 'bags';
        break;
      }
      case 'nights':
        detail = sec.nightly > 0 ? `${price(row.unit, cur)} ${esc(cur)} a night × ${plural(row.qty, 'night')}` : 'Tap to set the price a night';
        break;
      case 'cleaning':
        detail = sec.cleaning != null ? 'Your price, once per stay' : row.platform.cleaningNote;
        break;
      case 'service':
        detail = `${+row.pct.toFixed(2)}% of nights and cleaning · ${row.platform.serviceNote}`;
        break;
      case 'taxes':
        detail = `${+row.pct.toFixed(2)}%${row.cityTax > 0 ? ` + city tax ${price(sec.cityTax, cur)} a person a night` : ''} · ${row.platform.taxNote}`;
        break;
      case 'foodService':
        detail = `${+row.pct.toFixed(2)}% on food and drink`;
        break;
    }
    return `<button class="row" data-key="row-${esc(row.key)}" data-act="open" data-dlg="${dlg}" data-sec="${c.id}" data-id="${esc(row.key)}">
      <div class="words"><div class="name">${name}</div><div class="detail">${detail}</div></div>
      <span class="value${row.amount > 0 ? '' : ' zero'}${est ? ' est' : ''}">${value}</span>
      ${icon('chevron', { cls: 'chev', w: 1.8 })}</button>`;
  }

  // ---------------------------------------------------------------- the summary
  /**
   * The donut: the categories in planning order, clockwise from the top, one hue each, with a gap of the card's own
   * glass between slices. On the big one each slice's share sits on a small glass disc on the ring, and `active`
   * stands its slice out (thicker, outwards) and dims the rest. `id` keeps the gradient ids apart when two donuts
   * share the page.
   */
  function donutSVG(shares, { active = null, big = true, id = 'd' } = {}) {
    const C = 100, RO = big ? 82 : 92, T = big ? 25 : 30, RI = RO - T, GAP = big ? 5 : 7, POP = big ? 7 : 0;
    const total = shares.reduce((a, x) => a + Math.max(0, x.home || 0), 0);
    const pts = (a, rad) => `${(C + rad * Math.sin(a)).toFixed(2)} ${(C - rad * Math.cos(a)).toFixed(2)}`;
    const ring = (ro) => `<circle class="dn-track" cx="${C}" cy="${C}" r="${(ro + RI) / 2}" stroke-width="${ro - RI}"/>`;
    if (!(total > 0)) return `<svg class="donut" viewBox="0 0 200 200" aria-hidden="true">${ring(RO)}</svg>`;

    // one slice: an annular sector, its ends trimmed so the gap to the next has the same width all the way across
    function sector(a0, a1, ro) {
      if (a1 - a0 > 2 * Math.PI - 1e-6) return `M${pts(0, ro)}A${ro} ${ro} 0 1 1 ${pts(Math.PI, ro)}A${ro} ${ro} 0 1 1 ${pts(0, ro)}Z`
        + `M${pts(0, RI)}A${RI} ${RI} 0 1 0 ${pts(Math.PI, RI)}A${RI} ${RI} 0 1 0 ${pts(0, RI)}Z`;
      const trim = (rad) => { const t = GAP / 2 / rad, m = (a0 + a1) / 2; return a1 - a0 > 2 * t ? [a0 + t, a1 - t] : [m - 0.002, m + 0.002]; };
      const [o0, o1] = trim(ro), [i0, i1] = trim(RI);
      return `M${pts(o0, ro)}A${ro} ${ro} 0 ${o1 - o0 > Math.PI ? 1 : 0} 1 ${pts(o1, ro)}L${pts(i1, RI)}`
        + `A${RI} ${RI} 0 ${i1 - i0 > Math.PI ? 1 : 0} 0 ${pts(i0, RI)}Z`;
    }

    const pcts = M.waffle(shares, 100);   // whole percents that add up to 100
    let a = 0, slices = '', clips = '';
    const badges = [];
    shares.forEach((x, i) => {
      const v = Math.max(0, x.home || 0);
      if (!v) return;
      const a0 = a, a1 = a + (v / total) * 2 * Math.PI;
      a = a1;
      const on = active === x.id, ro = on ? RO + POP : RO;
      const d = sector(a0, a1, ro);
      slices += `<path class="dn-slice${on ? ' on' : ''}" d="${d}" fill-rule="evenodd" style="--c:var(--lamp-${i})"${big ? ` data-act="isolate" data-cat="${x.id}" data-seg` : ''}/>`;
      clips += `<path d="${d}" fill-rule="evenodd"/>`;
      if (big && pcts[i] >= 4) badges.push({ i, id: x.id, m: (a0 + a1) / 2, pct: pcts[i], ro, span: a1 - a0 });
    });
    // shares on glass discs, straddling the ring's outer edge; a disc that would touch a bigger one's is left out
    let discs = '';
    if (big) {
      const keep = [];
      for (const b of [...badges].sort((p, q) => q.span - p.span)) {
        const x = C + (b.ro - 3) * Math.sin(b.m), y = C - (b.ro - 3) * Math.cos(b.m);
        if (keep.every((k) => Math.hypot(k.x - x, k.y - y) > 27)) keep.push({ ...b, x, y });
      }
      for (const k of keep) {
        discs += `<g class="dn-badge${active && active !== k.id ? ' off' : ''}" transform="translate(${k.x.toFixed(2)} ${k.y.toFixed(2)})">`
          + `<circle r="13"/><text dy="0.36em">${k.pct}%</text></g>`;
      }
    }
    return `<svg class="donut${active ? ' isolate' : ''}" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <clipPath id="${id}-c">${clips}</clipPath>
        <linearGradient id="${id}-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.2"/><stop offset="0.45" stop-color="#fff" stop-opacity="0.04"/><stop offset="1" stop-color="#000" stop-opacity="0.12"/></linearGradient>
      </defs>
      ${ring(RO)}${slices}
      <rect class="dn-sheen" x="0" y="0" width="200" height="200" fill="url(#${id}-g)" clip-path="url(#${id}-c)"/>
      ${big ? `<circle class="dn-dots" cx="${C}" cy="${C}" r="${RI - 9}"/>` : ''}
      ${discs}
    </svg>`;
  }

  function renderSummary(t, side) {
    const h = home(), disp = dispCur(t), k = r.rate(h, disp);
    const counts = M.waffle(r.shares);
    const active = r.totalHome > 0 ? ui.hover || ui.isolate : null;
    const label = D.CATEGORIES.map((c, i) => `${c.name} ${pct(r.shares[i].share)}`).join(', ');
    // the middle of the ring: the trip total, or the chosen category
    const ai = D.CATEGORIES.findIndex((c) => c.id === active);
    const midFig = active ? money(r.sections[active].home * k) : money(r.totalHome * k);
    // sized to the ring (cqw: hundredths of its width) so the figure stays inside the dotted circle at any width
    const fit = (txt) => { const v = Math.min(8.3, Math.max(4.4, 38 / (txt.length * 0.54))); return `font-size:${(v * 3).toFixed(1)}px;font-size:${v.toFixed(2)}cqw`; };
    const mid = r.totalHome > 0
      ? `<span class="lbl">${active ? esc(catOf(active).name) : 'Trip total'}</span>
         <span class="chrome mid-fig" style="${fit(midFig)}">${midFig}</span>
         <span class="mid-note">${active ? `${pct(r.shares[ai].share)} · ` : ''}${esc(disp)}</span>`
      : '<span class="lbl">Trip total</span><span class="mid-note">Add a price and the ring fills in</span>';
    const keys = D.CATEGORIES.map((c, i) => `<button class="dn-key${active === c.id ? ' on' : ''}${counts[i] ? '' : ' none'}" data-act="isolate" data-cat="${c.id}" aria-pressed="${ui.isolate === c.id}"><span class="dot" style="--c:var(--lamp-${i})"></span>${esc(c.name)}</button>`).join('');
    const legend = D.CATEGORIES.map((c, i) => {
      const s = r.sections[c.id], sh = r.shares[i].share;
      return `<button class="row" data-act="isolate" data-cat="${c.id}" aria-pressed="${ui.isolate === c.id}">
        <span class="swatch${counts[i] ? '' : ' empty'}" style="--c:var(--lamp-${i})"></span>
        <div class="words"><div class="name">${esc(c.name)}</div><div class="detail">${pct(sh)} · ${money((s.home * k) / Math.max(1, t.people))} a person</div></div>
        <span class="value">${money(s.home * k)} ${esc(disp)}</span></button>`;
    }).join('');
    const pays = r.payments.map((p) => {
      const foreign = p.cur !== h;
      const fee = !foreign ? 'No fees' : p.pay === 'cash'
        ? `${p.via === 'usd' ? 'Via dollars, 1' : 'At'} ${p.via === 'usd' ? esc(p.cur) + ' = ' : ''}${rateText(p.cashRate)} ${esc(h)}${r.cash.set ? '' : ' (market)'}, ${money(p.home)} ${esc(h)} at home`
        : `${+(p.fee * 100).toFixed(2)}% card fee, ${money(p.home)} ${esc(h)} at home`;
      return `<div class="row">${icon(p.pay === 'cash' ? 'cash' : 'card', { cls: 'lead' })}
        <div class="words"><div class="name">${p.pay === 'cash' ? 'Cash' : 'Card'} in ${esc(p.cur)}</div><div class="detail">${fee}</div></div>
        <span class="value">${price(p.amount, p.cur)} ${esc(p.cur)}</span></div>`;
    }).join('');
    const cashAbroad = r.payments.find((p) => p.pay === 'cash' && p.cur !== h);
    return `
      <div class="head">
        ${side ? '' : faceDisc('summary')}
        <div><h1 class="title">Summary</h1><p class="sub">Where the money goes on ${esc(t.name)}</p></div>
      </div>
      ${side ? '' : tripBar()}
      <div class="card sum-card">
        <div class="donut-wrap" data-donut role="img" aria-label="Donut chart of the trip's costs: ${esc(label)}">
          ${donutSVG(r.shares, { active, id: side ? 'ds' : 'dm' })}
          <div class="donut-mid" aria-live="polite">${mid}</div>
        </div>
        <div class="dn-keys">${keys}</div>
      </div>
      <p class="hint">${r.totalHome > 0 ? 'Tap a slice, or a category, to see just that part; tap it again for the whole trip. The ring runs clockwise from the top, flights first.' : 'Each category gets its own colour on the ring.'}</p>
      <h2 class="section">By category</h2>
      <div class="card list legend">${legend}</div>
      <h2 class="section">Per traveller</h2>
      <div class="tiles stats">
        <div class="tile"><div class="tname">A person</div><div class="tdetail">for ${plural(t.days, 'day')}</div><div class="stat"><span class="chrome">${money(r.perPerson * k)}</span><span class="unit">${esc(disp)}</span></div></div>
        <div class="tile"><div class="tname">A day</div><div class="tdetail">for ${plural(t.people, 'person', 'people')}</div><div class="stat"><span class="chrome">${money(r.perDay * k)}</span><span class="unit">${esc(disp)}</span></div></div>
      </div>
      <h2 class="section">How you'll pay</h2>
      <div class="card list">${pays || '<div class="row"><div class="words"><div class="detail">Nothing priced yet</div></div></div>'}</div>
      <p class="hint">${cashHint(cashAbroad)}</p>`;
  }

  /** Under "How you'll pay": how much cash to get, in the currency you buy it in. */
  function cashHint(p) {
    if (!p) return 'Card amounts in another currency include your bank\'s fee once they reach home.';
    if (p.via !== 'usd') return `Buy about ${price(p.amount, p.cur)} ${esc(p.cur)} in cash before you go, or take it out there.`;
    const usd = p.amount / r.cash.there; // at what a dollar gets there
    return isFinite(usd) && usd > 0
      ? `Take about ${price(usd, 'USD')} USD in cash and change it there for the ${price(p.amount, p.cur)} ${esc(p.cur)} you'll spend.`
      : `Take dollars in cash and change them there for the ${price(p.amount, p.cur)} ${esc(p.cur)} you'll spend.`;
  }

  // ---------------------------------------------------------------- trips
  function renderTrips() {
    const h = home();
    const tiles = S.trips.map((t) => {
      const rt = compute(t);
      const mini = donutSVG(rt.shares, { big: false, id: 'm' + t.id.replace(/[^\w-]/g, '') });
      const on = t.id === S.active.id;
      return `<div class="tile trip-tile${on ? ' lifted' : ''}" data-key="trip-${esc(t.id)}">
        <button class="trip-open" data-act="open-trip" data-id="${esc(t.id)}" aria-label="Open ${esc(t.name)}">
          <span class="city">${esc(t.name)}${on ? icon('check', { cls: 'check', w: 2 }) : ''}</span>
          <span class="tdetail">${plural(t.days, 'day')} · ${plural(t.people, 'person', 'people')} · ${esc(t.currency)} · saved ${ago(t.updated)}</span>
          <span class="stat"><span class="chrome">${money(rt.totalHome)}</span><span class="unit">${esc(h)}</span></span>
        </button>
        <div class="trip-side">
          <div class="mini" aria-hidden="true">${mini}</div>
          <div class="trip-actions">
            <button class="btn dark round sm rim rim-dark" data-act="dup-trip" data-id="${esc(t.id)}" aria-label="Duplicate ${esc(t.name)}">${icon('copy')}</button>
            <button class="btn dark round sm rim rim-dark" data-act="ask-delete" data-id="${esc(t.id)}" aria-label="Delete ${esc(t.name)}">${icon('trash')}</button>
          </div>
        </div>
      </div>`;
    }).join('');
    return `
      <div class="head">${faceDisc('trips')}<div><h1 class="title">Trips</h1><p class="sub">${plural(S.trips.length, 'trip')} saved on this device</p></div></div>
      <div class="trip-list">${tiles}</div>
      <p class="hint">Tap a trip to plan it. Each one keeps its own people, days, currency and costs; totals here are in ${esc(h)}.</p>
      <h2 class="section">Backup</h2>
      <div class="card list">
        <button class="row" data-act="export">${icon('download', { cls: 'lead' })}<div class="words"><div class="name">Export trips</div><div class="detail">A file with every trip, to keep or open on another device</div></div>${icon('chevron', { cls: 'chev', w: 1.8 })}</button>
        <button class="row" data-act="import">${icon('upload', { cls: 'lead' })}<div class="words"><div class="name">Import trips</div><div class="detail">Adds the trips in a backup file to these</div></div>${icon('chevron', { cls: 'chev', w: 1.8 })}</button>
      </div>
      <p class="hint">Trips live in this browser and are saved as you plan. Clearing the browser's data clears them too, so export now and then.</p>`;
  }

  // ---------------------------------------------------------------- rates
  function renderRates(t) {
    const h = home(), st = R.state, c = D.CURRENCY[h] || { name: h }, tc = D.CURRENCY[t.currency] || { name: t.currency };
    const market = R.rate(t.currency, h);
    const live = st.live && st.live[t.currency];
    let srcName = 'Exchange rates', srcDetail, srcDot = '';
    if (st.source === 'seed') { srcDetail = "Worldly's own rates from 2 Dec, until the first live answer"; srcDot = ' attention'; }
    else srcDetail = `Daily rates from ${st.source === 'er-api' ? 'open.er-api.com' : 'currency-api'}${st.date ? ', ' + esc(st.date) : ''} · checked ${ago(st.at)}`;
    return `
      <div class="head">${faceDisc('rates')}<div><h1 class="title">Rates</h1><p class="sub">From the same sources as Worldly's converter</p></div></div>
      <h2 class="section" style="padding-top:8px">Home currency</h2>
      <div class="card list">
        <button class="row" data-act="open" data-dlg="currency" data-for="home">${flag(h)}<div class="words"><div class="name">${esc(h)}</div><div class="detail">${esc(c.name)}</div></div>${icon('chevron', { cls: 'chev', w: 1.8 })}</button>
      </div>
      <p class="hint">Totals add up in it, and what you pay in it carries no fee.</p>
      <h2 class="section">This trip</h2>
      <div class="card list">
        <button class="row" data-act="open" data-dlg="currency" data-for="trip">${flag(t.currency)}<div class="words"><div class="name">${esc(t.currency)}</div><div class="detail">${esc(tc.name)} · ${esc(t.name)}</div></div><span class="value">${t.currency === h ? '' : price(r.rate(t.currency, h), h) + ' ' + esc(h)}</span>${icon('chevron', { cls: 'chev', w: 1.8 })}</button>
      </div>
      ${t.currency === h ? '' : `
      <h2 class="section">Rate used</h2>
      ${seg([{ val: 'live', label: icon('wave') + 'Market' }, { val: 'manual', label: icon('pencil') + 'Your own' }], t.rateMode, 'data-act="rate-mode"')}
      ${t.rateMode === 'manual' ? `<div class="card list" style="margin-top:var(--gap)"><div class="row"><div class="words"><div class="name">1 ${esc(t.currency)} in ${esc(h)}</div><div class="detail">As your bank quotes it (market ${price(market, h)})</div></div><input class="well inline" inputmode="decimal" autocomplete="off" data-num data-target="trip" data-field="manualRate" value="${shown(t.manualRate)}" placeholder="${shown(roundTo(market, h))}" aria-label="Your rate"></div></div>` : ''}
      <p class="hint">${t.rateMode === 'manual' ? 'Your rate is used for card payments, with the card fee on top. Cash uses the exchange house\'s rate below.' : 'Market: the mid-market rate, as Worldly shows it. Card payments add your bank\'s fee; cash uses the exchange house\'s rate below.'}</p>`}
      <h2 class="section">Card fee</h2>
      <div class="card list"><div class="row"><div class="words"><div class="name">Your bank's fee</div><div class="detail">Added to card purchases in another currency</div></div><input class="well inline" inputmode="decimal" autocomplete="off" data-num data-target="settings" data-field="cardFee" value="${shown(S.settings.cardFee)}" placeholder="0" aria-label="Card fee, percent"><span class="suffix">%</span></div></div>
      <h2 class="section">Cash</h2>
      ${cashSection(t)}
      <h2 class="section">Live data</h2>
      <div class="card list">
        <div class="row"><span class="dot${srcDot}"></span><div class="words"><div class="name">${srcName}</div><div class="detail">${srcDetail}</div></div></div>
        <div class="row"><span class="dot${live ? '' : ' off'}"></span><div class="words"><div class="name">Wise live rate</div><div class="detail">${live ? `Mid-market ${esc(t.currency)} right now · ${ago(live)}` : "Wise didn't answer this page, so the daily rate is used"}</div></div></div>
        ${st.error ? `<div class="row"><span class="dot attention"></span><div class="words"><div class="name">Last refresh</div><div class="detail">${esc(st.error)}. The last rates stay in use.</div></div></div>` : ''}
      </div>
      <p class="hint">Rates are free and need no account: Wise's live feed, then fawazahmed0's currency-api, then open.er-api.com. They're checked at most once an hour; Refresh asks now.</p>`;
  }

  const pctText = (f) => `${+(f * 100).toFixed(2)}%`;
  /** An exchange rate as people read it off a board: 4,410 or 4,410.5; 3.72; 0.8634. */
  const rateText = (v) => (isFinite(v) && v > 0 ? group(String(+v.toFixed(v >= 1000 ? 0 : v >= 100 ? 1 : v >= 1 ? 3 : 4)), 4) : '–');
  const shownRate = (v) => (v == null ? '' : group(String(+(+v).toFixed(4)), 4));
  /** What a cash rate costs over the market's, in words. */
  function overMarket(rate, market) {
    if (!(market > 0) || !isFinite(rate)) return '';
    const f = rate / market - 1;
    if (Math.abs(f) < 0.00005) return 'the same as the market';
    return `${f > 0 ? '+' : '−'}${pctText(Math.abs(f))} ${f > 0 ? 'over' : 'under'} the market`;
  }

  /** How this trip's cash is bought: its currency at home, or dollars changed there. Empty when there's no choice. */
  function cashRouteSeg(t) {
    const h = home(), cur = t.currency;
    if (cur === h || cur === 'USD') return '';
    return seg([{ val: 'local', label: flag(cur, 16) + `${esc(cur)} at home`, aria: `Buy ${cur} at home` },
      { val: 'usd', label: flag('USD', 16) + (h === 'USD' ? 'Change there' : 'Dollars'), aria: h === 'USD' ? `Change dollars into ${cur} there` : `Take dollars and change them into ${cur} there` }],
    M.cashRoute(t, S.settings), 'data-act="set" data-target="trip" data-field="cashVia"', 'sm cash-route');
  }

  /** One exchange rate to type, as the board shows it; empty means the market's (its placeholder). */
  function rateRow(t, field, name, detail, unit, market) {
    return `<div class="row"><div class="words"><div class="name">${name}</div><div class="detail">${detail}</div></div><input class="well inline" inputmode="decimal" autocomplete="off" data-num data-dp="4" data-nullable data-target="trip" data-field="${field}" value="${shownRate(t[field])}" placeholder="${isFinite(market) && market > 0 ? rateText(market) : ''}" aria-label="${esc(name)}, in ${esc(unit)}"><span class="suffix">${esc(unit)}</span></div>`;
  }

  /** The rates this trip's cash route needs, and what 1 of its currency comes to. Rows for a .list. */
  function cashRows(t) {
    const h = home(), cur = esc(t.currency), c = r.cash;
    if (t.currency === h) return '';
    if (c.route === 'local') {
      return rateRow(t, 'cashRate', `1 ${cur} costs`, c.set
        ? `What the exchange house sells it for · ${overMarket(c.rate, c.market)} (${rateText(c.market)})`
        : `What the exchange house sells it for (its "sell" rate) · market ${rateText(c.market)}`, h, c.market);
    }
    return (h === 'USD' ? '' : rateRow(t, 'usdRate', '1 USD at home costs', `What an exchange house at home sells a dollar for · market ${rateText(r.rate('USD', h))}`, h, r.rate('USD', h)))
      + rateRow(t, 'usdThere', '1 USD there gives', `The ${cur} an exchange house there gives for a dollar (its "buy" rate) · market ${rateText(r.rate('USD', t.currency))}`, t.currency, r.rate('USD', t.currency))
      + `<div class="row"><div class="words"><div class="name">So 1 ${cur} costs you</div><div class="detail">${c.set ? overMarket(c.rate, c.market) : 'At the market rate, until you type the rates above'}</div></div><span class="value">${rateText(c.rate)} ${esc(h)}</span></div>`;
  }

  /** Under the rates: what to type, and what happens until you do. */
  function cashNote(t) {
    const h = home(), cur = esc(t.currency), c = r.cash;
    if (t.currency === h) return `This trip is in ${esc(h)}, so its cash needs no exchange.`;
    const until = c.set ? '' : ' Until you do, the market rate is used, and real cash usually costs a little more.';
    return c.route === 'usd'
      ? `Type what a dollar costs at home and how many ${cur} it gets there; the planner works out what each ${cur} costs you.${until}`
      : `Type the rate on the exchange house's board for ${cur}. Every section paid in cash uses it.${until}`;
  }

  /** The Rates page's cash part: the route for this trip, then the rates it uses. */
  function cashSection(t) {
    const route = cashRouteSeg(t), rows = cashRows(t);
    return `${route ? `<div class="route-wrap">${route}</div>` : ''}
      <div class="card list">${rows}
        <button class="row" data-act="open" data-dlg="fees" data-pay="cash">${icon('info', { cls: 'lead' })}<div class="words"><div class="name">How cash and card compare</div><div class="detail">Today's rate for 1 ${esc(t.currency)} each way</div></div>${icon('chevron', { cls: 'chev', w: 1.8 })}</button></div>
      <p class="hint">${route ? `How you get cash for ${esc(t.name)}. ` : ''}${cashNote(t)}</p>`;
  }

  // ---------------------------------------------------------------- dialogs
  function closeBtn(label) { return `<button class="btn lit rim rim-lit" data-act="close">${label || 'Done'}</button>`; }

  function dialogContent(t) {
    const d = ui.dialog;
    if (!d) return null;
    const h = home();
    const sec = d.sec ? t.sections[d.sec] : null;
    const s = d.sec ? r.sections[d.sec] : null;
    const cur = s ? s.cur : h;
    const row = s ? s.rows.find((x) => x.key === d.id) : null;
    const result = (math, amount, c) => `<div class="result"><span class="math">${math}</span><span class="chrome">${price(amount, c)}</span><span class="unit">${esc(c)}</span></div>`;

    switch (d.type) {
      case 'item': {
        const it = sec.items.find((x) => x.id === d.id);
        if (!it) return null;
        const parts = qtyWords(it, t);
        const amount = it.price * M.quantity(it, t);
        return { title: it.name || 'New cost', sub: catOf(d.sec).name, face: 'focused', body: `
          <div class="field"><span class="lbl">What it is</span><input class="well text" data-target="item" data-field="name" value="${esc(it.name)}" placeholder="Lunch, museum pass, ferry…" maxlength="60" autocomplete="off" enterkeyhint="next"></div>
          <div class="field"><span class="lbl">Price</span>${moneyWell(cur, 'data-target="item" data-field="price" enterkeyhint="done"', it.price || null, '0')}</div>
          <div class="field"><span class="lbl">Who it's for</span>
            ${seg([{ val: 'group', label: icon('widgets') + 'The group' }, { val: 'person', label: icon('person') + 'Each person' }], it.who, 'data-act="set" data-target="item" data-field="who"')}</div>
          <div class="field"><span class="lbl">How often</span>
            ${seg([{ val: 'once', label: 'Once' }, { val: 'day', label: 'Every day' }, { val: 'night', label: 'Every night' }], it.often, 'data-act="set" data-target="item" data-field="often"')}</div>
          <div class="field"><div class="well stepper"><div class="words"><div class="name">Times</div><div class="detail">${it.often === 'once' ? 'How many of it' : 'How many each ' + (it.often === 'day' ? 'day' : 'night')}</div></div>
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="item" data-field="count" data-d="-1" data-min="1" data-max="99" aria-label="Fewer"${it.count <= 1 ? ' disabled' : ''}>${icon('minus', { w: 1.8 })}</button>
            <span class="count">${it.count}</span>
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="item" data-field="count" data-d="1" data-min="1" data-max="99" aria-label="More">${icon('plus', { w: 1.8 })}</button></div></div>
          ${result(`${price(it.price, cur)} ${esc(cur)}${parts.length ? ' × ' + parts.join(' × ') : ', once'}`, amount, cur)}
          <div class="actions"><button class="btn dark round rim rim-dark" data-act="item-delete" aria-label="Delete this cost">${icon('trash')}</button>${closeBtn()}</div>` };
      }
      case 'flight': {
        const a = M.airlineOf(sec);
        if (d.view === 'airlines') {
          const q = (d.query || '').toLowerCase();
          const list = D.AIRLINES.filter((x) => !q || (x.name + ' ' + x.code + ' ' + x.home).toLowerCase().includes(q));
          const rowsHTML = list.map((x) => `<button class="row" data-act="airline" data-val="${x.id}">
              <div class="words"><div class="name">${esc(x.name)}</div><div class="detail">${x.kind === 'low' ? 'Low cost' : 'Full service'} · ${esc(x.home)}${x.longHaul ? '' : ' · short-haul only'}</div></div>
              ${sec.airline === x.id ? icon('check', { cls: 'check', w: 2 }) : ''}</button>`).join('');
          return { title: 'Airline', sub: 'Seat and bag fees follow it', face: 'focused', body: `
            <input class="well search" data-target="ui" data-field="query" value="${esc(d.query || '')}" placeholder="Search" autocomplete="off" aria-label="Search airlines">
            <div class="picker">${rowsHTML || '<p class="empty">No airline by that name. Choose "Another airline" and type its fees.</p>'}
              <button class="row" data-act="airline" data-val="custom"><div class="words"><div class="name">Another airline</div><div class="detail">Type its seat and bag prices yourself</div></div>${sec.airline === 'custom' ? icon('check', { cls: 'check', w: 2 }) : ''}</button>
            </div>` };
        }
        return { title: 'Flights', sub: a.name, face: 'neutral', body: `
          <button class="well pick" data-act="view" data-view="airlines" aria-label="Change airline">${icon('plane', { cls: 'lead' })}<span class="words"><span class="name">${esc(a.name)}</span><span class="detail">${a.id === 'custom' ? 'Your own seat and bag prices' : `${a.kind === 'low' ? 'Low cost' : 'Full service'} · ${esc(a.home)} · tap to change`}</span></span>${icon('chevron', { cls: 'chev', w: 1.8 })}</button>
          <div class="field"><span class="lbl">Route</span>${seg([{ val: 'short', label: 'Short-haul' }, { val: 'long', label: 'Long-haul' }], sec.haul, 'data-act="set" data-target="sec" data-field="haul"')}</div>
          <div class="field"><span class="lbl">Journey</span>${seg([{ val: 'false', label: 'One way' }, { val: 'true', label: 'Round trip' }], String(!!sec.roundTrip), 'data-act="set" data-type="bool" data-target="sec" data-field="roundTrip"')}</div>
          <div class="field"><span class="lbl">Stops each way</span>${seg([{ val: 0, label: 'Direct' }, { val: 1, label: '1 stop' }, { val: 2, label: '2 stops' }], sec.stops || 0, 'data-act="set" data-type="num" data-target="sec" data-field="stops"')}</div>
          ${airlineTable(a, sec, cur)}
          <p class="dnote">Seats are paid on every flight, bags once each way. Long-haul: across an ocean, roughly six hours or more.${a.longHaul ? '' : ` ${esc(a.name)} flies short-haul only, so its short-haul fees apply.`} Fees are typical for the cheapest economy fare and vary by route and date.</p>
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'seats': {
        const a = M.airlineOf(sec);
        const est = M.airlineFee(a, sec.seat === 'extra' ? 'extra' : 'seat', sec.haul) * r.rate('USD', cur);
        return { title: 'Seats', sub: `${a.name} · ${sec.haul === 'long' ? 'long-haul' : 'short-haul'}`, face: 'neutral', body: `
          <div class="field"><span class="lbl">Seat</span>${seg([{ val: 'none', label: 'None' }, { val: 'standard', label: 'Standard' }, { val: 'extra', label: 'Extra legroom' }], sec.seat, 'data-act="set" data-target="sec" data-field="seat"')}</div>
          ${sec.seat === 'none' ? '<p class="dnote">The airline assigns a seat free at check-in. Families may not sit together.</p>' : `
          <div class="field"><span class="lbl">Your price a seat, per flight</span>${moneyWell(cur, 'data-target="sec" data-field="seatPrice" data-nullable', sec.seatPrice, price(est, cur))}</div>
          <p class="dnote">Leave it empty to use ${esc(a.name)}'s typical ${sec.seat === 'extra' ? 'extra legroom' : 'standard'} seat, ~${price(est, cur)} ${esc(cur)}.</p>`}
          ${result(row.amount > 0 ? `${price(row.unit, cur)} × ${plural(row.flights, 'flight')} × ${plural(t.people, 'person', 'people')}` : 'No seat fees', row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'bags': {
        const a = M.airlineOf(sec);
        const usd = r.rate('USD', cur);
        const b1 = M.airlineFee(a, 'bag1', sec.haul) * usd, b2 = M.airlineFee(a, 'bag2', sec.haul) * usd;
        const cabinFee = M.airlineFee(a, 'cabin', sec.haul) * usd;
        const est = (sec.bags >= 1 ? b1 : 0) + (sec.bags >= 2 ? b2 : 0);
        const bagRow = s.rows.find((x) => x.key === 'bags'), cabinRow = s.rows.find((x) => x.key === 'cabin');
        const amount = bagRow.amount + (cabinRow ? cabinRow.amount : 0);
        const legs = sec.roundTrip ? 2 : 1;
        return { title: 'Bags', sub: `${a.name} · each person`, face: 'neutral', body: `
          <div class="field"><span class="lbl">Checked bags</span>${seg([{ val: 0, label: 'None' }, { val: 1, label: '1 bag' }, { val: 2, label: '2 bags' }], sec.bags || 0, 'data-act="set" data-type="num" data-target="sec" data-field="bags"')}</div>
          ${sec.bags ? `<div class="field"><span class="lbl">Your price for ${sec.bags === 2 ? 'both bags' : 'the bag'}, each way</span>${moneyWell(cur, 'data-target="sec" data-field="bagPrice" data-nullable', sec.bagPrice, price(est, cur))}</div>` : ''}
          ${cabinFee > 0 || sec.cabinPrice != null ? `
            <div class="field"><span class="lbl">On board</span>${seg([{ val: 'false', label: icon('backpack') + 'Personal item' }, { val: 'true', label: icon('suitcase') + 'Cabin bag' }], String(!!sec.cabin), 'data-act="set" data-type="bool" data-target="sec" data-field="cabin"')}</div>
            ${sec.cabin ? `<div class="field"><span class="lbl">Your price for the cabin bag, each way</span>${moneyWell(cur, 'data-target="sec" data-field="cabinPrice" data-nullable', sec.cabinPrice, price(cabinFee, cur))}</div>` : ''}`
          : `<p class="dnote">A cabin bag is included with ${esc(a.name)}'s cheapest fare.</p>`}
          ${airlineTable(a, sec, cur, true)}
          ${result(amount > 0 ? `Each way × ${legs === 2 ? 'both ways' : 'one way'} × ${plural(t.people, 'person', 'people')}` : 'No bag fees', amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'nights': {
        const nights = M.stayNights(sec, t);
        return { title: 'Nights', sub: D.STAYS[sec.platform].name, face: 'focused', body: `
          <div class="field"><span class="lbl">Price a night, for everyone</span>${moneyWell(cur, 'data-target="sec" data-field="nightly"', sec.nightly || null, '0')}</div>
          <div class="field"><div class="well stepper"><div class="words"><div class="name">Nights</div><div class="detail">${sec.nights == null ? `The trip's ${plural(M.nightsOf(t), 'night')}` : `Yours · the trip has ${plural(M.nightsOf(t), 'night')}`}</div></div>
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="sec" data-field="nights" data-d="-1" data-min="0" data-max="365" aria-label="One night fewer"${nights <= 0 ? ' disabled' : ''}>${icon('minus', { w: 1.8 })}</button>
            <span class="count">${nights}</span>
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="sec" data-field="nights" data-d="1" data-min="0" data-max="365" aria-label="One more night">${icon('plus', { w: 1.8 })}</button></div></div>
          ${sec.nights != null ? `<p class="dnote"><button class="btn dark rim rim-dark" style="min-height:34px" data-act="nights-auto">Follow the trip's nights</button></p>` : ''}
          ${result(`${price(sec.nightly || 0, cur)} ${esc(cur)} × ${plural(nights, 'night')}`, row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'cleaning': {
        const p = D.STAYS[sec.platform];
        const est = M.stayNights(sec, t) > 0 ? (sec.nightly || 0) * p.cleaning : 0;
        return { title: 'Cleaning', sub: p.name, face: 'neutral', body: `
          <div class="field"><span class="lbl">Cleaning fee, once per stay</span>${moneyWell(cur, 'data-target="sec" data-field="cleaning" data-nullable', sec.cleaning, price(est, cur))}</div>
          <p class="dnote">${esc(p.cleaningNote)}${p.cleaning ? `: ~${price(est, cur)} ${esc(cur)} here` : ''}. Leave it empty to use the estimate, or type the listing's fee.</p>
          ${result(sec.cleaning != null ? 'Your price' : 'Estimate', row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'service': {
        const p = D.STAYS[sec.platform];
        return { title: 'Service fee', sub: p.name, face: 'neutral', body: `
          <div class="field"><span class="lbl">Of nights and cleaning</span>${pctWell('data-target="sec" data-field="service" data-nullable', sec.service, String(p.service))}</div>
          <p class="dnote">${esc(p.serviceNote)}: up to ${p.service}% where it's charged. Some listings already include it in the price; type 0 for those.</p>
          ${result(`${+(row ? row.pct : 0).toFixed(2)}% of ${price((sec.nightly || 0) * M.stayNights(sec, t) + (s.rows.find((x) => x.key === 'cleaning') || {}).amount, cur)} ${esc(cur)}`, row ? row.amount : 0, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'taxes': {
        const p = D.STAYS[sec.platform];
        return { title: 'Taxes', sub: p.name, face: 'neutral', body: `
          <div class="field"><span class="lbl">Tax rate, on nights and cleaning</span>${pctWell('data-target="sec" data-field="tax" data-nullable', sec.tax, String(p.tax))}</div>
          <div class="field"><span class="lbl">City tax, a person a night</span>${moneyWell(cur, 'data-target="sec" data-field="cityTax"', sec.cityTax || null, '0')}</div>
          <p class="dnote">${esc(p.taxNote)}, about ${p.tax}% on average. Many European cities add a city tax of 1 to 10 euros a person a night; type it if you know it.</p>
          ${result(`${+row.pct.toFixed(2)}%${row.cityTax > 0 ? ' + city tax' : ''}`, row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'foodService': {
        return { title: 'Service and tips', sub: 'Food & drink', face: 'neutral', body: `
          <div class="field"><span class="lbl">On top of food and drink</span>${pctWell('data-target="sec" data-field="service"', sec.service, '0')}</div>
          <p class="dnote">The workbook's service fee: 10% is usual where service isn't in the price. Type 0 where it is.</p>
          ${result(`${+row.pct.toFixed(2)}% of ${price(s.rows.filter((x) => x.kind === 'item').reduce((a, x) => a + x.amount, 0), cur)} ${esc(cur)}`, row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'currency': {
        const forTrip = d.for === 'trip';
        const curNow = forTrip ? t.currency : h;
        const q = (d.query || '').toLowerCase();
        const list = D.CURRENCIES.filter((c) => !q || (c.code + ' ' + c.name).toLowerCase().includes(q));
        const rowsHTML = list.map((c) => {
          const v = R.rate(c.code, h);
          return `<button class="row" data-act="choose-cur" data-val="${c.code}">${flag(c.code, 28)}
            <div class="words"><div class="name">${c.code}</div><div class="detail">${esc(c.name)}</div></div>
            <span class="value">${c.code === h || !isFinite(v) ? '' : price(v, h) + ' ' + esc(h)}</span>
            ${curNow === c.code ? icon('check', { cls: 'check', w: 2 }) : ''}</button>`;
        }).join('');
        return { title: forTrip ? 'Trip currency' : 'Home currency', sub: forTrip ? 'What you pay in there' : 'What totals add up in', face: 'focused', body: `
          <input class="well search" data-target="ui" data-field="query" value="${esc(d.query || '')}" placeholder="Search" autocomplete="off" aria-label="Search currencies">
          <div class="picker">${rowsHTML || '<p class="empty">No currency by that name.</p>'}</div>` };
      }
      case 'trip':
        return { title: 'Trip', sub: `${plural(t.days, 'day')} · ${plural(t.people, 'person', 'people')}`, face: 'neutral', body: `
          <div class="field"><span class="lbl">Name</span><input class="well text" data-target="trip" data-field="name" value="${esc(t.name)}" maxlength="40" autocomplete="off" placeholder="Where to?" enterkeyhint="done"></div>
          <div class="actions">
            <button class="btn dark rim rim-dark" data-act="dup-trip" data-id="${esc(t.id)}">${icon('copy')}Duplicate</button>
            <button class="btn dark rim rim-dark" data-act="ask-delete" data-id="${esc(t.id)}">${icon('trash')}Delete</button>
          </div>
          <div class="actions" style="margin-top:10px">${closeBtn()}</div>` };
      case 'delete': {
        const victim = S.trips.find((x) => x.id === d.id);
        if (!victim) return null;
        return { title: 'Delete trip', sub: victim.name, face: 'worried', body: `
          <p class="dlg-text">${esc(victim.name)} and all its costs will be gone from this device.</p>
          <div class="actions"><button class="btn dark rim rim-dark" data-act="close">Keep it</button><button class="btn lit rim rim-lit" data-act="delete-trip" data-id="${esc(victim.id)}">Delete</button></div>` };
      }
      case 'fees': {
        // what paying in another currency costs, with this trip's numbers
        const card = (+S.settings.cardFee || 0) / 100;
        const foreign = t.currency !== h, mkt = r.rate(t.currency, h), cur = esc(t.currency), c = r.cash;
        const known = foreign && isFinite(mkt) && mkt > 0;
        const exRow = (name, detail, v, on) => `<div class="row${on ? ' on' : ''}"><div class="words"><div class="name">${name}</div><div class="detail">${detail}</div></div><span class="value">${rateText(v)} ${esc(h)}</span></div>`;
        const compare = known ? `
          <div class="estimates">
            ${exRow('Market rate', `The mid-market rate${t.rateMode === 'manual' ? ' (your own)' : ''}`, mkt, false)}
            ${exRow('By card', `+${pctText(card)} card fee`, mkt * (1 + card), d.pay === 'card')}
            ${exRow(c.route === 'usd' ? 'In cash, via dollars' : 'In cash', c.set ? overMarket(c.rate, mkt) : 'At the market rate until you type yours', c.rate, d.pay === 'cash')}
          </div>
          <p class="dnote">What 1 ${cur} costs you each way, today.</p>` : '';
        if (d.pay === 'card') {
          return { title: 'Card fee', sub: 'What paying by card abroad costs', face: 'thinking', body: `
            <div class="explain"><div class="ex on"><span class="lbl">${icon('card')}Card fee</span>
              <p>Paying by card abroad, your bank converts at about the market rate and adds its foreign transaction fee, usually 1&ndash;3% (some cards charge nothing). If a shop or ATM offers to charge you in your own currency, say no: their rate is usually worse.</p></div></div>
            ${compare}
            <p class="dnote">Set your bank's fee on the Rates page. It only applies to card payments in ${foreign ? cur : 'another currency'}; payments in ${esc(h)} cost nothing extra.</p>
            <div class="actions">${closeBtn()}</div>` };
        }
        const route = cashRouteSeg(t);
        return { title: 'Cash rate', sub: foreign ? `What ${cur} in cash costs you` : 'What cash costs you', face: 'thinking', body: `
          <div class="explain"><div class="ex on"><span class="lbl">${icon('cash')}${c.route === 'usd' ? 'Dollars, changed there' : 'The exchange house\'s rate'}</span>
            <p>${c.route === 'usd'
              ? `You buy dollars at home and change them into ${cur} there. Type what a dollar costs at home and how many ${cur} it gets you there (the "buy" rate for dollars on their board).`
              : `Exchange houses sell cash for a little more than the market rate and keep the difference. Type the rate on their board (the "sell" rate${foreign ? ` for ${cur}` : ''}), and every section paid in cash uses it.`}</p></div></div>
          ${route ? `<div class="route-wrap">${route}</div>` : ''}
          ${foreign ? `<div class="estimates rates-in">${cashRows(t)}</div>` : ''}
          ${compare}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'message':
        return { title: d.title, sub: d.sub || '', face: d.face || 'neutral', body: `<p class="dlg-text">${esc(d.text)}</p><div class="actions">${closeBtn('OK')}</div>` };
    }
    return null;
  }

  /** The airline's typical fees, in USD and in the section's currency. */
  function airlineTable(a, sec, cur, bagsOnly) {
    if (a.id === 'custom') return '<p class="dnote">Type this airline\'s seat and bag prices in Seats and Bags.</p>';
    const usd = r.rate('USD', cur);
    const line = (what, label, unit) => {
      const v = M.airlineFee(a, what, sec.haul);
      return `<div class="row"><div class="words"><div class="name">${label}</div></div><span class="value">${v ? `~${v} USD${cur !== 'USD' && isFinite(usd) ? ` · ${price(v * usd, cur)} ${esc(cur)}` : ''}${unit}` : 'Included'}</span></div>`;
    };
    const rows = bagsOnly
      ? line('bag1', 'First checked bag', ' a way') + line('bag2', 'Second checked bag', ' a way') + line('cabin', 'Cabin bag', ' a way')
      : line('seat', 'Standard seat', ' a flight') + line('extra', 'Extra legroom', ' a flight') + line('bag1', 'First checked bag', ' a way') + line('cabin', 'Cabin bag', ' a way');
    return `<div class="estimates">${rows}</div>`;
  }

  // ---------------------------------------------------------------- drawing
  let dialogFace = null;
  function render() {
    const t = trip();
    r = compute(t);
    const wide = wideMQ.matches;
    if (wide && ui.tab === 'summary') ui.tab = 'plan';
    morph($('#page-plan'), renderPlan(t));
    if (wide) { morph($('#side'), `<div class="page">${renderSummary(t, true)}</div>`); morph($('#page-summary'), ''); }
    else { morph($('#side'), ''); morph($('#page-summary'), renderSummary(t, false)); }
    morph($('#page-trips'), renderTrips());
    morph($('#page-rates'), renderRates(t));
    for (const p of ['plan', 'summary', 'trips', 'rates']) $('#page-' + p).hidden = ui.tab !== p;
    renderTabs();
    renderPill();
    renderDialog(t);
    initFaces();
  }

  function renderTabs() {
    const tabs = [['plan', 'suitcase', 'Plan'], ['summary', 'widgets', 'Summary'], ['trips', 'globe', 'Trips'], ['rates', 'rates', 'Rates']];
    morph($('#tabbar'), `<div class="tabbar-inner">${tabs.map(([id, ic, name]) =>
      `<button role="tab" class="tab-${id}" data-act="tab" data-tab="${id}" aria-selected="${ui.tab === id}" aria-controls="page-${id}">${icon(ic, { filled: ui.tab === id, w: 1.7 })}${name}</button>`).join('')}</div>`);
  }

  function renderPill() {
    let html = '';
    if (!ui.dialog && ui.tab === 'trips') html = `<button class="pill float-pill" data-act="new-trip">New trip ${icon('plus', { w: 2 })}</button>`;
    if (!ui.dialog && ui.tab === 'rates') {
      const busy = R.state.loading;
      html = `<button class="pill float-pill${busy ? ' working' : ''}" data-act="refresh">${busy ? 'Refreshing' : 'Refresh'} ${icon('refresh', { w: 2 })}</button>`;
    }
    morph($('#pill-slot'), html);
  }

  function renderDialog(t) {
    const layer = $('#layer');
    const c = ui.dialog && dialogContent(t);
    if (!c) {
      if (!layer.hidden) { layer.hidden = true; document.body.style.overflow = ''; if (ui.opener && document.contains(ui.opener)) ui.opener.focus({ preventScroll: true }); }
      ui.dialog = null;
      return;
    }
    const opening = layer.hidden;
    $('#dlg-title').textContent = c.title;
    $('#dlg-sub').textContent = c.sub;
    morph($('#dlg-body'), c.body);
    if (opening) {
      layer.hidden = false;
      document.body.style.overflow = 'hidden';
      if (!dialogFace) dialogFace = new NovaFace($('#dlg-face'), { expression: 'neutral' });
      dialogFace.snap(c.face === 'focused' ? 'neutral' : c.face);
      dialogFace.rest(c.face === 'focused' ? 'neutral' : c.face);
      if (ui.dialog.flash) dialogFace.flash(ui.dialog.flash, 1600);
      const first = ui.dialog.focus && $(ui.dialog.focus, layer);
      requestAnimationFrame(() => (first || $('.dialog', layer)).focus({ preventScroll: true }));
    }
  }

  function initFaces() {
    for (const el of $$('.face[data-face]')) {
      if (!el.nova) el.nova = new NovaFace(el, { expression: 'neutral' });
    }
  }

  /** The face on screen reacts: the dialog's while one is open, else the page's. */
  function react(name, ms) {
    const f = ui.dialog && dialogFace ? dialogFace : (() => { const el = $(`#page-${ui.tab} .face`) || $('#page-plan .face'); return el && el.nova; })();
    if (f) f.flash(name, ms || 1600);
  }

  // ---------------------------------------------------------------- changes
  function changed() { S.touch(trip()); render(); }

  /** Re-prices a section in another currency at the trip's rate, so its value holds (only the fee changes). */
  function convertSection(sec, from, to, rateFn) {
    const k = (rateFn || r.rate)(from, to);
    if (!(k > 0) || from === to) return;
    for (const it of sec.items) it.price = roundTo(it.price * k, to);
    for (const f of ['seatPrice', 'bagPrice', 'cabinPrice', 'nightly', 'cleaning', 'cityTax']) if (sec[f] != null && sec[f] !== 0) sec[f] = roundTo(sec[f] * k, to);
  }

  function targetOf(el) {
    const t = trip(), d = ui.dialog;
    switch (el.dataset.target) {
      case 'trip': return t;
      case 'settings': return S.settings;
      case 'ui': return d;
      case 'sec': return t.sections[el.dataset.sec || (d && d.sec)];
      case 'item': { const sec = d && t.sections[d.sec]; return sec && sec.items.find((x) => x.id === d.id); }
    }
    return null;
  }

  function openDialog(spec, opener) {
    ui.opener = opener || document.activeElement;
    ui.dialog = Object.assign({ view: null, query: '' }, spec);
    render();
  }

  function closeDialog() {
    const d = ui.dialog;
    if (d && d.type === 'item' && d.isNew) {
      const sec = trip().sections[d.sec];
      const it = sec.items.find((x) => x.id === d.id);
      if (it && !it.name && !it.price) sec.items = sec.items.filter((x) => x !== it);
    }
    ui.dialog = null;
    changed();
  }

  function step(el) {
    const obj = targetOf(el);
    if (!obj) return;
    const f = el.dataset.field, min = +el.dataset.min, max = +el.dataset.max;
    let cur = obj[f];
    if (f === 'nights' && cur == null) cur = M.stayNights(obj, trip());
    const next = Math.max(min, Math.min(max, (+cur || 0) + +el.dataset.d));
    if (next === obj[f]) return false;
    obj[f] = next;
    changed();
    return true;
  }

  function act(el, e) {
    const a = el.dataset.act, t = trip();
    switch (a) {
      case 'tab': {
        if (ui.tab === el.dataset.tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
        ui.scroll[ui.tab] = window.scrollY;
        ui.tab = el.dataset.tab;
        render();
        const page = $('#page-' + ui.tab);
        page.classList.remove('page-in'); void page.offsetWidth; page.classList.add('page-in');
        window.scrollTo(0, ui.scroll[ui.tab] || 0);
        react('playful', 1100);
        if (ui.tab === 'rates') R.refresh(home(), liveCurrencies(), false);
        return;
      }
      case 'display':
        S.settings.display = el.dataset.val;
        S.save(); render(); react('playful', 1000);
        return;
      case 'set': {
        const obj = targetOf(el);
        if (!obj) return;
        let v = el.dataset.val;
        if (el.dataset.type === 'num') v = +v;
        if (el.dataset.type === 'bool') v = v === 'true';
        if (obj[el.dataset.field] === v) return;
        obj[el.dataset.field] = v;
        changed();
        return;
      }
      case 'sec-cur': {
        const sec = t.sections[el.dataset.sec];
        const v = el.dataset.val;
        if (sec.currency === v) return;
        const from = M.sectionCurrency(sec, t, S.settings);
        sec.currency = v;
        convertSection(sec, from, M.sectionCurrency(sec, t, S.settings));
        changed(); react('playful', 1000);
        return;
      }
      case 'step':
        if (e && e.detail !== 0 && e.type === 'click' && holdFired) return; // the hold already stepped
        step(el);
        return;
      case 'open': {
        const dlg = el.dataset.dlg;
        if (dlg === 'item') return openDialog({ type: 'item', sec: el.dataset.sec, id: el.dataset.id }, el);
        if (dlg === 'currency') return openDialog({ type: 'currency', for: el.dataset.for, focus: '.search' }, el);
        if (dlg === 'trip') return openDialog({ type: 'trip' }, el);
        if (dlg === 'flight') return openDialog({ type: 'flight', sec: 'flights' }, el);
        if (dlg === 'fees') return openDialog({ type: 'fees', pay: el.dataset.pay }, el);
        return openDialog({ type: dlg, sec: el.dataset.sec, id: el.dataset.id }, el);
      }
      case 'view':
        ui.dialog.view = el.dataset.view; ui.dialog.query = '';
        render();
        requestAnimationFrame(() => { const s = $('#layer .search'); if (s) s.focus(); });
        return;
      case 'airline':
        t.sections.flights.airline = el.dataset.val;
        ui.dialog.view = null;
        changed(); react('excited');
        return;
      case 'add-item': {
        const sec = t.sections[el.dataset.sec];
        const it = D.item('', 0, 'person', 'once');
        sec.items.push(it);
        openDialog({ type: 'item', sec: el.dataset.sec, id: it.id, isNew: true, focus: 'input[data-field="name"]', flash: 'excited' }, el);
        return;
      }
      case 'item-delete': {
        const d = ui.dialog, sec = t.sections[d.sec];
        sec.items = sec.items.filter((x) => x.id !== d.id);
        ui.dialog = null;
        changed(); react('sad');
        return;
      }
      case 'nights-auto':
        t.sections.stays.nights = null;
        changed();
        return;
      case 'choose-cur': {
        const code = el.dataset.val, d = ui.dialog;
        if (d.for === 'trip') {
          if (code !== t.currency) {
            const old = t.currency;
            for (const c of D.CATEGORIES) { const sec = t.sections[c.id]; if (sec.currency === 'foreign') convertSection(sec, old, code); }
            t.currency = code; t.rateMode = 'live'; t.manualRate = null;
            t.cashRate = null; t.usdThere = null; // quoted in or for the old currency
          }
        } else if (code !== S.settings.home) {
          const old = S.settings.home;
          for (const tr of S.trips) {
            const rr = M.compute(tr, S.settings, R.rate);
            for (const c of D.CATEGORIES) { const sec = tr.sections[c.id]; if (sec.currency === 'local') convertSection(sec, old, code, rr.rate); }
          }
          S.settings.home = code;
          for (const tr of S.trips) { tr.cashRate = null; tr.usdRate = null; } // quoted in the old home currency
          R.rebase(code);
          R.refresh(code, liveCurrencies(), true);
        }
        ui.dialog = null;
        changed(); react('excited');
        R.refresh(home(), liveCurrencies(), false);
        return;
      }
      case 'rate-mode':
        t.rateMode = el.dataset.val;
        if (t.rateMode === 'manual' && !(t.manualRate > 0)) t.manualRate = roundTo(R.rate(t.currency, home()), home());
        changed();
        return;
      case 'isolate': {
        const c = el.dataset.cat;
        ui.isolate = ui.isolate === c ? null : c;
        ui.hover = null;
        render();
        return;
      }
      case 'open-trip':
        S.open(el.dataset.id);
        ui.tab = 'plan'; ui.scroll.plan = 0;
        render(); window.scrollTo(0, 0); centreChip(false); react('happy', 1500);
        return;
      case 'switch-trip': {
        if (el.dataset.id === S.active.id) return;
        S.open(el.dataset.id);
        ui.hover = null;
        render();
        const page = $('#page-' + ui.tab);
        page.classList.remove('page-in'); void page.offsetWidth; page.classList.add('page-in');
        window.scrollTo(0, 0);
        centreChip(true);
        react('happy', 1100);
        return;
      }
      case 'dup-trip': {
        const copy = S.duplicate(el.dataset.id);
        ui.dialog = null;
        if (copy) { S.open(copy.id); }
        render(); react('excited');
        return;
      }
      case 'ask-delete':
        openDialog({ type: 'delete', id: el.dataset.id }, el);
        return;
      case 'delete-trip':
        S.remove(el.dataset.id);
        ui.dialog = null;
        render(); react('sad');
        return;
      case 'new-trip': {
        const nt = S.add(D.blankTrip(home(), trip().currency));
        ui.tab = 'plan'; ui.scroll.plan = 0;
        render(); window.scrollTo(0, 0); centreChip(false);
        openDialog({ type: 'trip', focus: 'input[data-field="name"]' });
        react('excited');
        void nt;
        return;
      }
      case 'export': {
        const name = `trips-${new Date().toISOString().slice(0, 10)}.json`;
        if (window.TripAndroid) { // the Android app saves through the system's file picker
          window.TripAndroid.save(name, S.exportJSON());
          react('approve', 1500);
          return;
        }
        const blob = new Blob([S.exportJSON()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = name;
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        react('approve', 1500);
        return;
      }
      case 'import':
        $('#import-file').click();
        return;
      case 'refresh':
        R.refresh(home(), liveCurrencies(), true).then((st) => react(st.error ? 'confused' : 'approve', st.error ? 2200 : 1500));
        renderPill(); react('thinking', 1500);
        return;
      case 'close':
        closeDialog();
        return;
    }
  }

  function liveCurrencies() { return Array.from(new Set(S.trips.map((t) => t.currency).concat(['USD']))); }

  // ---------------------------------------------------------------- events
  let holdTimer = 0, holdFired = false;
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (el.closest('.layer') === null && ui.dialog && el.dataset.act !== 'close') return;
    act(el, e);
  });

  // steppers repeat while held
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-act="step"]');
    if (!el || el.disabled || e.button !== 0) return;
    holdFired = false;
    clearTimeout(holdTimer);
    const again = (delay) => { holdTimer = setTimeout(() => { holdFired = true; const live = document.querySelector(`[data-act="step"][data-field="${el.dataset.field}"][data-d="${el.dataset.d}"]`); if (live && !live.disabled && step(live) !== false) again(70); }, delay); };
    again(420);
  });
  const stopHold = () => clearTimeout(holdTimer); // holdFired stays set so the click that ends a hold doesn't step again
  document.addEventListener('pointerup', stopHold);
  document.addEventListener('pointercancel', stopHold);

  // a typed comma is the decimal point (Nova: thousands' commas are put in for you)
  document.addEventListener('beforeinput', (e) => {
    const el = e.target;
    if (!el.matches || !el.matches('input[data-num]') || e.data !== ',') return;
    e.preventDefault();
    if (el.value.includes('.')) return;
    el.setRangeText('.', el.selectionStart, el.selectionEnd, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el.dataset || !el.dataset.field) return;
    const obj = targetOf(el);
    if (!obj) return;
    if (el.hasAttribute('data-num')) {
      // keep the caret after the same digit while commas come and go
      const caret = el.selectionStart;
      const before = el.value.slice(0, caret).replace(/[^0-9.]/g, '').length;
      const g = group(el.value, +el.dataset.dp || 2); // exchange rates keep 4 decimals (1 USD = 0.8634 EUR)
      if (g !== el.value) {
        el.value = g;
        let pos = 0, seen = 0;
        while (pos < g.length && seen < before) { if (/[0-9.]/.test(g[pos])) seen++; pos++; }
        el.setSelectionRange(pos, pos);
      }
      const v = parse(el.value);
      obj[el.dataset.field] = v == null ? (el.hasAttribute('data-nullable') ? null : (el.dataset.field === 'manualRate' ? null : 0)) : v;
    } else {
      obj[el.dataset.field] = el.value;
    }
    if (el.dataset.target === 'settings') S.save();
    if (el.dataset.target === 'ui') { render(); return; }
    changed();
  });

  document.addEventListener('focusin', (e) => {
    if (e.target.matches && e.target.matches('#layer input')) { if (dialogFace) dialogFace.rest('thinking'); }
  });
  document.addEventListener('focusout', (e) => {
    if (e.target.matches && e.target.matches('#layer input')) { if (dialogFace) dialogFace.rest('neutral'); }
  });

  document.addEventListener('keydown', (e) => {
    if (!ui.dialog) return;
    if (e.key === 'Escape') { e.preventDefault(); closeDialog(); return; }
    if (e.key === 'Enter' && e.target.matches('#layer input')) {
      e.preventDefault();
      const inputs = $$('#layer input');
      const i = inputs.indexOf(e.target);
      if (e.target.classList.contains('search')) { const first = $('#layer .picker .row'); if (first) first.click(); return; }
      if (i >= 0 && i < inputs.length - 1) inputs[i + 1].focus(); else closeDialog();
      return;
    }
    if (e.key === 'Tab') { // keep focus inside the dialog
      const f = $$('#layer button, #layer input').filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  // the donut answers the pointer: the hovered slice stands out and the middle names it
  document.addEventListener('pointerover', (e) => {
    const seg = e.target.closest && e.target.closest('[data-seg]');
    if (!seg || e.pointerType === 'touch') return;
    if (ui.hover !== seg.dataset.cat) { ui.hover = seg.dataset.cat; render(); }
  });
  document.addEventListener('pointerout', (e) => {
    if (!ui.hover || !e.target.closest || !e.target.closest('[data-donut]')) return;
    if (e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('[data-seg]')) return;
    ui.hover = null; render();
  });

  // flags that don't load become a disc with the code
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img && img.tagName === 'IMG' && img.dataset.cc) { failedFlags.add(img.dataset.cc); img.remove(); }
  }, true);

  $('#import-file').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const n = S.importJSON(await file.text());
      render();
      openDialog({ type: 'message', title: 'Imported', sub: file.name, text: `${plural(n, 'trip')} added to this device.`, face: 'happy' });
      R.refresh(home(), liveCurrencies(), false);
    } catch (err) {
      openDialog({ type: 'message', title: "Couldn't import", sub: file.name, text: 'That file isn\'t a trip backup. Export one from the Trips page and try it again.', face: 'saddown' });
    }
  });

  wideMQ.addEventListener('change', render);
  R.onChange(() => render());
  window.addEventListener('pagehide', () => S.saveNow());
  document.addEventListener('visibilitychange', () => { if (document.hidden) S.saveNow(); });

  // ---------------------------------------------------------------- start
  render();
  centreChip(false);
  requestAnimationFrame(() => react('happy', 1500));
  R.refresh(home(), liveCurrencies(), false);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !window.TripAndroid) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is a bonus */ });
  }
  /** The Android back button: closes the dialog, then returns to the plan; false when there is nothing to undo. */
  function back() {
    if (ui.dialog) { closeDialog(); return true; }
    if (ui.tab !== 'plan') { act({ dataset: { act: 'tab', tab: 'plan' } }); return true; }
    return false;
  }
  window.TripApp = { render, ui, back };
})();
