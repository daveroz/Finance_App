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
  const D = TripData, M = TripModel, R = TripRates, S = TripStore, I = TripI18n, T = I.T;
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
  const plural = (count, noun) => I.n(count, noun); // "3 nights", "3 noches"
  const homeName = (h) => h.split(' · ').map((x) => T(x)).join(' · ');
  const aName = (a) => (a.id === 'custom' ? T(a.name) : a.name);
  const curName = (code, fallback) => I.currencyName(code, fallback);
  // an icon that follows a note's last word, on whichever line that word lands, and never on a line of its own
  const tailIcon = (text, ic) => {
    const at = text.lastIndexOf(' ') + 1;
    return `${text.slice(0, at)}<span class="nw">${text.slice(at)}${ic}</span>`;
  };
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
    if (!ts) return T('never');
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return T('just now');
    if (s < 3600) return T('{n} min ago', { n: Math.floor(s / 60) });
    if (s < 86400) return T('{n} h ago', { n: Math.floor(s / 3600) });
    return new Date(ts).toLocaleDateString(I.lang === 'es' ? 'es-CO' : 'en-GB', { day: 'numeric', month: 'short' });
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
    const chips = S.trips.map((x) => `<button class="chip${x.id === cur ? ' on' : ''}" data-act="switch-trip" data-id="${esc(x.id)}" data-key="chip-${esc(x.id)}" aria-pressed="${x.id === cur}"><span class="chip-name">${esc(x.name.trim() || T('New trip'))}</span></button>`).join('');
    return `<div class="trip-bar" data-key="trip-bar">
        <nav class="strip" aria-label="${T('Your trips')}">${chips}</nav>
        <button class="btn dark round sm rim rim-dark" data-act="new-trip" aria-label="${T('New trip')}">${icon('plus', { w: 1.8 })}</button>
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
        <button class="head-words" data-act="open" data-dlg="trip" aria-label="${T('Rename or manage this trip')}">
          <h1 class="title">${esc(t.name)}</h1>
          <p class="sub">${plural(t.days, 'day')}, ${plural(r.nights, 'night')} · ${plural(t.people, 'person')} · <span class="nw">${T('saved')}${icon('pencil')}</span></p>
        </button>
      </div>
      ${tripBar()}
      <div class="card hero">
        <div class="hero-top">
          <span class="lbl">${T('Trip total')}</span>
          ${t.currency !== h ? seg(opts, S.settings.display === 'trip' ? 'trip' : 'home', 'data-act="display"', 'sm') : ''}
        </div>
        <div class="hero-fig"><span class="chrome big">${money(r.totalHome * k)}</span><span class="unit">${esc(disp)}</span></div>
        <div class="hero-meta">${T('{a} a person · {b} a day', { a: `<b>${money(r.perPerson * k)}</b>`, b: `<b>${money(r.perDay * k)}</b>` })}${disp !== h ? ` · ${money(r.totalHome)} ${esc(h)}` : ''}</div>
      </div>
      <div class="card facts">
        <div class="fact-cols">
          <div class="fact">
            <span class="lbl">${T('People')}</span>
            <div class="step-line">
              <button class="btn dark round step rim rim-dark" data-act="step" data-target="trip" data-field="people" data-d="-1" data-min="1" data-max="60" aria-label="${T('One person fewer')}"${t.people <= 1 ? ' disabled' : ''}>${icon('minus', { w: 1.8 })}</button>
              <span class="fact-val chrome">${t.people}</span>
              <button class="btn dark round step rim rim-dark" data-act="step" data-target="trip" data-field="people" data-d="1" data-min="1" data-max="60" aria-label="${T('One more person')}">${icon('plus', { w: 1.8 })}</button>
            </div>
          </div>
          <div class="fact">
            <span class="lbl">${T('Days')}</span>
            <div class="step-line">
              <button class="btn dark round step rim rim-dark" data-act="step" data-target="trip" data-field="days" data-d="-1" data-min="1" data-max="365" aria-label="${T('One day fewer')}"${t.days <= 1 ? ' disabled' : ''}>${icon('minus', { w: 1.8 })}</button>
              <span class="fact-val chrome">${t.days}</span>
              <button class="btn dark round step rim rim-dark" data-act="step" data-target="trip" data-field="days" data-d="1" data-min="1" data-max="365" aria-label="${T('One more day')}">${icon('plus', { w: 1.8 })}</button>
            </div>
          </div>
        </div>
        <button class="row cur-row" data-act="open" data-dlg="currency" data-for="trip" aria-label="${T('Trip currency: {cur}. Change', { cur: esc(t.currency) })}">
          ${flag(t.currency)}
          <div class="words"><div class="name">${esc(t.currency)}</div><div class="detail">${esc(curName(t.currency, (D.CURRENCY[t.currency] || {}).name || t.currency))} · ${t.currency === h ? T('Home currency') : `<span class="nw">${price(tripRate, h)} ${esc(h)}</span>${t.rateMode === 'manual' ? T(' · yours') : ''}`}</div></div>
          <span class="btn dark rim rim-dark cur-btn" aria-hidden="true">${T('Change')}${icon('chevron', { cls: 'down', w: 2 })}</span>
        </button>
      </div>
      ${D.CATEGORIES.map((c) => renderSection(t, c)).join('')}
      <p class="hint" style="padding-top:18px">${T('~ marks an estimate from typical airline and platform fees: tap it to put in the real price. Switching a section between {home} and {trip} converts its prices at the market rate, so only the fee changes.', { home: esc(h), trip: esc(t.currency) })}</p>`;
  }

  function renderSection(t, c) {
    const sec = t.sections[c.id], s = r.sections[c.id], h = home(), disp = dispCur(t);
    const share = r.totalHome > 0 ? s.home / r.totalHome : 0;
    const curSeg = t.currency !== h
      ? seg([{ val: 'local', label: flag(h, 16) + esc(h), aria: T('Paid in {cur}', { cur: h }) }, { val: 'foreign', label: flag(t.currency, 16) + esc(t.currency), aria: T('Paid in {cur}', { cur: t.currency }) }],
        sec.currency, `data-act="sec-cur" data-sec="${c.id}"`, 'sm') : '';
    const paySeg = seg([{ val: 'card', label: icon('card') + T('Card') }, { val: 'cash', label: icon('cash') + T('Cash') }],
      sec.pay, `data-act="set" data-target="sec" data-sec="${c.id}" data-field="pay"`, 'sm');
    let chooser = '';
    if (c.id === 'stays') {
      chooser = `<div class="chooser">${seg(Object.entries(D.STAYS).map(([val, p]) => ({ val, label: esc(T(p.name)) })), sec.platform,
        `data-act="set" data-target="sec" data-sec="stays" data-field="platform"`, 'sm')}</div>`;
    }
    const rows = [];
    if (c.id === 'flights') {
      const a = M.airlineOf(sec);
      rows.push(`<button class="row" data-act="open" data-dlg="flight" data-sec="flights" data-key="airline">
        ${icon('plane', { cls: 'lead' })}
        <div class="words"><div class="name">${esc(aName(a))}</div><div class="detail">${flightLine(sec)}</div></div>
        ${icon('chevron', { cls: 'chev', w: 1.8 })}</button>`);
    }
    for (const row of s.rows) rows.push(renderRow(t, c, sec, s, row));
    rows.push(`<button class="row add" data-act="add-item" data-sec="${c.id}"><div class="words"><div class="name">${T('Add a cost')}</div></div>${icon('plus', { cls: 'plus', w: 1.8 })}</button>`);

    const usd = r.cash.route === 'usd';
    const v = { cur: esc(s.cur), amount: `${price(s.subtotal, s.cur)} ${esc(s.cur)}`, rate: `${rateText(s.cashRate)} ${esc(h)}`, pct: +(s.fee * 100).toFixed(2) };
    let note;
    if (!isFinite(s.home)) note = T('No rate for {cur} yet', v);
    else if (s.foreign && sec.pay === 'cash') {
      if (r.cash.set) note = usd ? T('{amount} in cash at {rate}, via dollars', v) : T('{amount} in cash at {rate}', v);
      else note = usd ? T('{amount} in cash at the market rate, via dollars', v) : T('{amount} in cash at the market rate', v);
    } else if (s.foreign) note = T('{amount} + {pct}% card fee', v);
    else if (disp !== s.cur) note = T('{amount}, no fees', { amount: `${money(s.subtotal)} ${esc(s.cur)}` });
    else note = T('Paid in {cur}, no fees', v);
    return `
      <section class="sec" data-key="sec-${c.id}" id="sec-${c.id}" aria-label="${esc(T(c.name))}">
        <div class="sec-head"><h2 class="section">${esc(T(c.name))}</h2><span class="share" title="${T('Share of the trip')}">${pct(share)}</span></div>
        <div class="card sec-card">
          <div class="pay${curSeg ? '' : ' one'}">${curSeg}${paySeg}</div>
          ${chooser}
          <div class="list">${rows.join('')}</div>
          <div class="subtotal">
            <div class="st-words"><span class="lbl">${T('Subtotal')}</span>${s.foreign && isFinite(s.home)
              ? `<button class="st-note st-explain" data-act="open" data-dlg="fees" data-pay="${sec.pay}" aria-label="${note}. ${sec.pay === 'cash' ? T('Set the cash rate') : T('What is the card fee?')}">${tailIcon(note, icon('info', { cls: 'info' }))}</button>`
              : `<span class="st-note">${note}</span>`}</div>
            <span class="chrome st-fig">${money(s.home * r.rate(h, disp))}</span><span class="unit">${esc(disp)}</span>
          </div>
        </div>
      </section>`;
  }

  function flightLine(sec) {
    const a = M.airlineOf(sec);
    const kind = a.id === 'custom' ? T('Your own fees') : a.kind === 'low' ? T('Low cost') : T('Full service');
    const route = sec.haul === 'long' ? T('long-haul') : T('short-haul');
    const shape = sec.roundTrip ? T('round trip') : T('one way');
    const stops = sec.stops ? T(', {stops} each way', { stops: plural(sec.stops, 'stop') }) : T(', direct');
    return T('{kind} · {route} {shape}{stops}', { kind, route, shape, stops });
  }

  /** The words for how an item's quantity comes about: "× 3 people × 14 nights". */
  function qtyWords(it, t) {
    const parts = [];
    if (it.count !== 1) parts.push(String(it.count));
    if (it.who === 'person') parts.push(plural(t.people, 'person'));
    if (it.often === 'day') parts.push(plural(t.days, 'day'));
    if (it.often === 'night') parts.push(plural(M.nightsOf(t), 'night'));
    return parts;
  }

  function renderRow(t, c, sec, s, row) {
    const cur = s.cur;
    let name = esc(T(row.name)), detail = '', dlg = row.kind;
    const value = row.amount > 0 ? price(row.amount, cur) + ' ' + esc(cur) : '—';
    const est = row.est && row.amount > 0;
    switch (row.kind) {
      case 'item': {
        const it = row.item, parts = qtyWords(it, t);
        name = esc(it.name || T('Untitled cost'));
        detail = it.price > 0 ? `${price(it.price, cur)} ${esc(cur)}${parts.length ? ' × ' + parts.join(' × ') : T(', once')}` : T('Tap to set a price');
        break;
      }
      case 'seats': {
        if (sec.seat === 'none') detail = T('None chosen: assigned free at check-in');
        else detail = T('{seat}, {price} a flight · {flights} × {people}', { seat: sec.seat === 'extra' ? T('Extra legroom') : T('Standard'),
          price: `${row.est ? '~' : ''}${price(row.unit, cur)}`, flights: plural(row.flights, 'flight'), people: plural(t.people, 'person') });
        break;
      }
      case 'bags': {
        if (!row.bags) detail = T('None checked');
        else detail = T('{bags} each, {price} a way · {legs} × {people}', { bags: plural(row.bags, 'bag'), price: `${row.est ? '~' : ''}${price(row.unit, cur)}`,
          legs: row.legs === 2 ? T('both ways') : T('one way'), people: plural(t.people, 'person') });
        dlg = 'bags';
        break;
      }
      case 'cabin': {
        const fee = M.airlineFee(M.airlineOf(sec), 'cabin', sec.haul) * r.rate('USD', cur);
        detail = sec.cabin ? T('{price} a way · {legs} × {people}', { price: `${row.est ? '~' : ''}${price(row.unit, cur)}`, legs: row.legs === 2 ? T('both ways') : T('one way'), people: plural(t.people, 'person') })
          : T('Personal item only (a cabin bag is ~{price} a way)', { price: price(sec.cabinPrice != null ? sec.cabinPrice : fee, cur) });
        dlg = 'bags';
        break;
      }
      case 'nights':
        detail = sec.nightly > 0 ? T('{price} a night × {nights}', { price: `${price(row.unit, cur)} ${esc(cur)}`, nights: plural(row.qty, 'night') }) : T('Tap to set the price a night');
        break;
      case 'cleaning':
        detail = sec.cleaning != null ? T('Your price, once per stay') : T(row.platform.cleaningNote);
        break;
      case 'service':
        detail = T('{pct}% of nights and cleaning · {note}', { pct: +row.pct.toFixed(2), note: T(row.platform.serviceNote) });
        break;
      case 'taxes':
        detail = `${+row.pct.toFixed(2)}%${row.cityTax > 0 ? T(' + city tax {price} a person a night', { price: price(sec.cityTax, cur) }) : ''} · ${T(row.platform.taxNote)}`;
        break;
      case 'foodService':
        detail = T('{pct}% on food and drink', { pct: +row.pct.toFixed(2) });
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
    const C = 100, RO = big ? 82 : 92, TH = big ? 25 : 30, RI = RO - TH, GAP = big ? 5 : 7, POP = big ? 7 : 0;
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
    const label = D.CATEGORIES.map((c, i) => `${T(c.name)} ${pct(r.shares[i].share)}`).join(', ');
    // the middle of the ring: the trip total, or the chosen category
    const ai = D.CATEGORIES.findIndex((c) => c.id === active);
    const midFig = active ? money(r.sections[active].home * k) : money(r.totalHome * k);
    // sized to the ring (cqw: hundredths of its width) so the figure stays inside the dotted circle at any width
    const fit = (txt) => { const v = Math.min(8.3, Math.max(4.4, 38 / (txt.length * 0.54))); return `font-size:${(v * 3).toFixed(1)}px;font-size:${v.toFixed(2)}cqw`; };
    const mid = r.totalHome > 0
      ? `<span class="lbl">${active ? esc(T(catOf(active).name)) : T('Trip total')}</span>
         <span class="chrome mid-fig" style="${fit(midFig)}">${midFig}</span>
         <span class="mid-note">${active ? `${pct(r.shares[ai].share)} · ` : ''}${esc(disp)}</span>`
      : `<span class="lbl">${T('Trip total')}</span><span class="mid-note">${T('Add a price and the ring fills in')}</span>`;
    const keys = D.CATEGORIES.map((c, i) => `<button class="dn-key${active === c.id ? ' on' : ''}${counts[i] ? '' : ' none'}" data-act="isolate" data-cat="${c.id}" aria-pressed="${ui.isolate === c.id}"><span class="dot" style="--c:var(--lamp-${i})"></span>${esc(T(c.name))}</button>`).join('');
    const legend = D.CATEGORIES.map((c, i) => {
      const s = r.sections[c.id], sh = r.shares[i].share;
      return `<button class="row" data-act="isolate" data-cat="${c.id}" aria-pressed="${ui.isolate === c.id}">
        <span class="swatch${counts[i] ? '' : ' empty'}" style="--c:var(--lamp-${i})"></span>
        <div class="words"><div class="name">${esc(T(c.name))}</div><div class="detail">${T('{pct} · {amount} a person', { pct: pct(sh), amount: money((s.home * k) / Math.max(1, t.people)) })}</div></div>
        <span class="value">${money(s.home * k)} ${esc(disp)}</span></button>`;
    }).join('');
    const pays = r.payments.map((p) => {
      const foreign = p.cur !== h;
      const v = { cur: esc(p.cur), rate: `${rateText(p.cashRate)} ${esc(h)}${r.cash.set ? '' : T(' (market)')}`, home: `${money(p.home)} ${esc(h)}`, pct: +(p.fee * 100).toFixed(2) };
      const fee = !foreign ? T('No fees') : p.pay === 'cash'
        ? (p.via === 'usd' ? T('Via dollars, 1 {cur} = {rate}, {home} at home', v) : T('At {rate}, {home} at home', v))
        : T('{pct}% card fee, {home} at home', v);
      return `<div class="row">${icon(p.pay === 'cash' ? 'cash' : 'card', { cls: 'lead' })}
        <div class="words"><div class="name">${p.pay === 'cash' ? T('Cash in {cur}', v) : T('Card in {cur}', v)}</div><div class="detail">${fee}</div></div>
        <span class="value">${price(p.amount, p.cur)} ${esc(p.cur)}</span></div>`;
    }).join('');
    const cashAbroad = r.payments.find((p) => p.pay === 'cash' && p.cur !== h);
    return `
      <div class="head">
        ${side ? '' : faceDisc('summary')}
        <div><h1 class="title">${T('Summary')}</h1><p class="sub">${T('Where the money goes on {name}', { name: esc(t.name) })}</p></div>
      </div>
      ${side ? '' : tripBar()}
      <div class="card sum-card">
        <div class="donut-wrap" data-donut role="img" aria-label="${T("Donut chart of the trip's costs: {list}", { list: esc(label) })}">
          ${donutSVG(r.shares, { active, id: side ? 'ds' : 'dm' })}
          <div class="donut-mid" aria-live="polite">${mid}</div>
        </div>
        <div class="dn-keys">${keys}</div>
      </div>
      <p class="hint">${r.totalHome > 0 ? T('Tap a slice, or a category, to see just that part; tap it again for the whole trip. The ring runs clockwise from the top, flights first.') : T('Each category gets its own colour on the ring.')}</p>
      <h2 class="section">${T('By category')}</h2>
      <div class="card list legend">${legend}</div>
      <h2 class="section">${T('Per traveller')}</h2>
      <div class="tiles stats">
        <div class="tile"><div class="tname">${T('A person')}</div><div class="tdetail">${T('for {days}', { days: plural(t.days, 'day') })}</div><div class="stat"><span class="chrome">${money(r.perPerson * k)}</span><span class="unit">${esc(disp)}</span></div></div>
        <div class="tile"><div class="tname">${T('A day')}</div><div class="tdetail">${T('for {people}', { people: plural(t.people, 'person') })}</div><div class="stat"><span class="chrome">${money(r.perDay * k)}</span><span class="unit">${esc(disp)}</span></div></div>
      </div>
      <h2 class="section">${T("How you'll pay")}</h2>
      <div class="card list">${pays || `<div class="row"><div class="words"><div class="detail">${T('Nothing priced yet')}</div></div></div>`}</div>
      <p class="hint">${cashHint(cashAbroad)}</p>`;
  }

  /** Under "How you'll pay": how much cash to get, in the currency you buy it in. */
  function cashHint(p) {
    if (!p) return T("Card amounts in another currency include your bank's fee once they reach home.");
    const amount = `${price(p.amount, p.cur)} ${esc(p.cur)}`;
    if (p.via !== 'usd') return T('Buy about {amount} in cash before you go, or take it out there.', { amount });
    const usd = p.amount / r.cash.there; // at what a dollar gets there
    return isFinite(usd) && usd > 0
      ? T("Take about {usd} in cash and change it there for the {amount} you'll spend.", { usd: `${price(usd, 'USD')} USD`, amount })
      : T("Take dollars in cash and change them there for the {amount} you'll spend.", { amount });
  }

  // ---------------------------------------------------------------- trips
  function renderTrips() {
    const h = home();
    const tiles = S.trips.map((t) => {
      const rt = compute(t);
      const mini = donutSVG(rt.shares, { big: false, id: 'm' + t.id.replace(/[^\w-]/g, '') });
      const on = t.id === S.active.id;
      return `<div class="tile trip-tile${on ? ' lifted' : ''}" data-key="trip-${esc(t.id)}">
        <button class="trip-open" data-act="open-trip" data-id="${esc(t.id)}" aria-label="${T('Open {name}', { name: esc(t.name) })}">
          <span class="city">${esc(t.name)}${on ? icon('check', { cls: 'check', w: 2 }) : ''}</span>
          <span class="tdetail">${plural(t.days, 'day')} · ${plural(t.people, 'person')} · ${esc(t.currency)} · ${T('saved {when}', { when: ago(t.updated) })}</span>
          <span class="stat"><span class="chrome">${money(rt.totalHome)}</span><span class="unit">${esc(h)}</span></span>
        </button>
        <div class="trip-side">
          <div class="mini" aria-hidden="true">${mini}</div>
          <div class="trip-actions">
            <button class="btn dark round sm rim rim-dark" data-act="dup-trip" data-id="${esc(t.id)}" aria-label="${T('Duplicate {name}', { name: esc(t.name) })}">${icon('copy')}</button>
            <button class="btn dark round sm rim rim-dark" data-act="ask-delete" data-id="${esc(t.id)}" aria-label="${T('Delete {name}', { name: esc(t.name) })}">${icon('trash')}</button>
          </div>
        </div>
      </div>`;
    }).join('');
    return `
      <div class="head">${faceDisc('trips')}<div><h1 class="title">${T('Trips')}</h1><p class="sub">${T('{trips} saved on this device', { trips: plural(S.trips.length, 'trip') })}</p></div></div>
      <div class="trip-list">${tiles}</div>
      <p class="hint">${T('Tap a trip to plan it. Each one keeps its own people, days, currency and costs; totals here are in {home}.', { home: esc(h) })}</p>
      <h2 class="section">${T('Backup')}</h2>
      <div class="card list">
        <button class="row" data-act="export">${icon('download', { cls: 'lead' })}<div class="words"><div class="name">${T('Export trips')}</div><div class="detail">${T('A file with every trip, to keep or open on another device')}</div></div>${icon('chevron', { cls: 'chev', w: 1.8 })}</button>
        <button class="row" data-act="import">${icon('upload', { cls: 'lead' })}<div class="words"><div class="name">${T('Import trips')}</div><div class="detail">${T('Adds the trips in a backup file to these')}</div></div>${icon('chevron', { cls: 'chev', w: 1.8 })}</button>
      </div>
      <p class="hint">${T("Trips live in this browser and are saved as you plan. Clearing the browser's data clears them too, so export now and then.")}</p>`;
  }

  // ---------------------------------------------------------------- rates
  function renderRates(t) {
    const h = home(), st = R.state, c = D.CURRENCY[h] || { name: h }, tc = D.CURRENCY[t.currency] || { name: t.currency };
    const market = R.rate(t.currency, h);
    const live = st.live && st.live[t.currency];
    let srcName = T('Exchange rates'), srcDetail, srcDot = '';
    if (st.source === 'seed') { srcDetail = T("Worldly's own rates from 2 Dec, until the first live answer"); srcDot = ' attention'; }
    else srcDetail = T('Daily rates from {source}{date} · checked {when}', { source: st.source === 'er-api' ? 'open.er-api.com' : 'currency-api', date: st.date ? ', ' + esc(st.date) : '', when: ago(st.at) });
    const errText = (e) => String(e).replace('Daily rates', T('Daily rates')).replace('no answer', T('no answer'));
    return `
      <div class="head">${faceDisc('rates')}<div><h1 class="title">${T('Rates')}</h1><p class="sub">${T("From the same sources as Worldly's converter")}</p></div></div>
      <h2 class="section" style="padding-top:8px">${T('Home currency')}</h2>
      <div class="card list">
        <button class="row" data-act="open" data-dlg="currency" data-for="home">${flag(h)}<div class="words"><div class="name">${esc(h)}</div><div class="detail">${esc(curName(h, c.name))}</div></div>${icon('chevron', { cls: 'chev', w: 1.8 })}</button>
      </div>
      <p class="hint">${T('Totals add up in it, and what you pay in it carries no fee.')}</p>
      <h2 class="section">${T('This trip')}</h2>
      <div class="card list">
        <button class="row" data-act="open" data-dlg="currency" data-for="trip">${flag(t.currency)}<div class="words"><div class="name">${esc(t.currency)}</div><div class="detail">${esc(curName(t.currency, tc.name))} · ${esc(t.name)}</div></div><span class="value">${t.currency === h ? '' : price(r.rate(t.currency, h), h) + ' ' + esc(h)}</span>${icon('chevron', { cls: 'chev', w: 1.8 })}</button>
      </div>
      ${t.currency === h ? '' : `
      <h2 class="section">${T('Rate used')}</h2>
      ${seg([{ val: 'live', label: icon('wave') + T('Market') }, { val: 'manual', label: icon('pencil') + T('Your own') }], t.rateMode, 'data-act="rate-mode"')}
      ${t.rateMode === 'manual' ? `<div class="card list" style="margin-top:var(--gap)"><div class="row"><div class="words"><div class="name">${T('1 {cur} in {home}', { cur: esc(t.currency), home: esc(h) })}</div><div class="detail">${T('As your bank quotes it (market {rate})', { rate: price(market, h) })}</div></div><input class="well inline" inputmode="decimal" autocomplete="off" data-num data-target="trip" data-field="manualRate" value="${shown(t.manualRate)}" placeholder="${shown(roundTo(market, h))}" aria-label="${T('Your rate')}"></div></div>` : ''}
      <p class="hint">${t.rateMode === 'manual' ? T("Your rate is used for card payments, with the card fee on top. Cash uses the exchange house's rate below.") : T("Market: the mid-market rate, as Worldly shows it. Card payments add your bank's fee; cash uses the exchange house's rate below.")}</p>`}
      <h2 class="section">${T('Card fee')}</h2>
      <div class="card list"><div class="row"><div class="words"><div class="name">${T("Your bank's fee")}</div><div class="detail">${T('Added to card purchases in another currency')}</div></div><input class="well inline" inputmode="decimal" autocomplete="off" data-num data-target="settings" data-field="cardFee" value="${shown(S.settings.cardFee)}" placeholder="0" aria-label="${T('Card fee, percent')}"><span class="suffix">%</span></div></div>
      <h2 class="section">${T('Cash')}</h2>
      ${cashSection(t)}
      <h2 class="section">${T('Live data')}</h2>
      <div class="card list">
        <div class="row"><span class="dot${srcDot}"></span><div class="words"><div class="name">${srcName}</div><div class="detail">${srcDetail}</div></div></div>
        <div class="row"><span class="dot${live ? '' : ' off'}"></span><div class="words"><div class="name">${T('Wise live rate')}</div><div class="detail">${live ? T('Mid-market {cur} right now · {when}', { cur: esc(t.currency), when: ago(live) }) : T("Wise didn't answer this page, so the daily rate is used")}</div></div></div>
        ${st.error ? `<div class="row"><span class="dot attention"></span><div class="words"><div class="name">${T('Last refresh')}</div><div class="detail">${T('{error}. The last rates stay in use.', { error: esc(errText(st.error)) })}</div></div></div>` : ''}
      </div>
      <p class="hint">${T("Rates are free and need no account: Wise's live feed, then fawazahmed0's currency-api, then open.er-api.com. They're checked at most once an hour; Refresh asks now.")}</p>`;
  }

  const pctText = (f) => `${+(f * 100).toFixed(2)}%`;
  /** An exchange rate as people read it off a board: 4,410 or 4,410.5; 3.72; 0.8634. */
  const rateText = (v) => (isFinite(v) && v > 0 ? group(String(+v.toFixed(v >= 1000 ? 0 : v >= 100 ? 1 : v >= 1 ? 3 : 4)), 4) : '–');
  const shownRate = (v) => (v == null ? '' : group(String(+(+v).toFixed(4)), 4));
  /** What a cash rate costs over the market's, in words. */
  function overMarket(rate, market) {
    if (!(market > 0) || !isFinite(rate)) return '';
    const f = rate / market - 1;
    if (Math.abs(f) < 0.00005) return T('the same as the market');
    return f > 0 ? T('+{pct} over the market', { pct: pctText(f) }) : T('−{pct} under the market', { pct: pctText(-f) });
  }

  /** How this trip's cash is bought: its currency at home, or dollars changed there. Empty when there's no choice. */
  function cashRouteSeg(t) {
    const h = home(), cur = t.currency;
    if (cur === h || cur === 'USD') return '';
    return seg([{ val: 'local', label: flag(cur, 16) + T('{cur} at home', { cur: esc(cur) }), aria: T('Buy {cur} at home', { cur }) },
      { val: 'usd', label: flag('USD', 16) + (h === 'USD' ? T('Change there') : T('Dollars')), aria: h === 'USD' ? T('Change dollars into {cur} there', { cur }) : T('Take dollars and change them into {cur} there', { cur }) }],
    M.cashRoute(t, S.settings), 'data-act="set" data-target="trip" data-field="cashVia"', 'sm cash-route');
  }

  /** One exchange rate to type, as the board shows it; empty means the market's (its placeholder). */
  function rateRow(t, field, name, detail, unit, market) {
    return `<div class="row"><div class="words"><div class="name">${name}</div><div class="detail">${detail}</div></div><input class="well inline" inputmode="decimal" autocomplete="off" data-num data-dp="4" data-nullable data-target="trip" data-field="${field}" value="${shownRate(t[field])}" placeholder="${isFinite(market) && market > 0 ? rateText(market) : ''}" aria-label="${T('{name}, in {unit}', { name: esc(name), unit: esc(unit) })}"><span class="suffix">${esc(unit)}</span></div>`;
  }

  /** The rates this trip's cash route needs, and what 1 of its currency comes to. Rows for a .list. */
  function cashRows(t) {
    const h = home(), cur = esc(t.currency), c = r.cash;
    if (t.currency === h) return '';
    if (c.route === 'local') {
      return rateRow(t, 'cashRate', T('1 {cur} costs', { cur }), c.set
        ? T('What the exchange house sells it for · {over} ({market})', { over: overMarket(c.rate, c.market), market: rateText(c.market) })
        : T('What the exchange house sells it for (its "sell" rate) · market {market}', { market: rateText(c.market) }), h, c.market);
    }
    return (h === 'USD' ? '' : rateRow(t, 'usdRate', T('1 USD at home costs'), T('What an exchange house at home sells a dollar for · market {rate}', { rate: rateText(r.rate('USD', h)) }), h, r.rate('USD', h)))
      + rateRow(t, 'usdThere', T('1 USD there gives'), T('The {cur} an exchange house there gives for a dollar (its "buy" rate) · market {rate}', { cur, rate: rateText(r.rate('USD', t.currency)) }), t.currency, r.rate('USD', t.currency))
      + `<div class="row"><div class="words"><div class="name">${T('So 1 {cur} costs you', { cur })}</div><div class="detail">${c.set ? overMarket(c.rate, c.market) : T('At the market rate, until you type the rates above')}</div></div><span class="value">${rateText(c.rate)} ${esc(h)}</span></div>`;
  }

  /** Under the rates: what to type, and what happens until you do. */
  function cashNote(t) {
    const h = home(), cur = esc(t.currency), c = r.cash;
    if (t.currency === h) return T('This trip is in {home}, so its cash needs no exchange.', { home: esc(h) });
    const until = c.set ? '' : T(' Until you do, the market rate is used, and real cash usually costs a little more.');
    return (c.route === 'usd'
      ? T('Type what a dollar costs at home and how many {cur} it gets there; the planner works out what each {cur} costs you.', { cur })
      : T("Type the rate on the exchange house's board for {cur}. Every section paid in cash uses it.", { cur })) + until;
  }

  /** The Rates page's cash part: the route for this trip, then the rates it uses. */
  function cashSection(t) {
    const route = cashRouteSeg(t), rows = cashRows(t);
    return `${route ? `<div class="route-wrap">${route}</div>` : ''}
      <div class="card list">${rows}
        <button class="row" data-act="open" data-dlg="fees" data-pay="cash">${icon('info', { cls: 'lead' })}<div class="words"><div class="name">${T('How cash and card compare')}</div><div class="detail">${T("Today's rate for 1 {cur} each way", { cur: esc(t.currency) })}</div></div>${icon('chevron', { cls: 'chev', w: 1.8 })}</button></div>
      <p class="hint">${route ? T('How you get cash for {name}. ', { name: esc(t.name) }) : ''}${cashNote(t)}</p>`;
  }

  // ---------------------------------------------------------------- dialogs
  function closeBtn(label) { return `<button class="btn lit rim rim-lit" data-act="close">${label || T('Done')}</button>`; }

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
        return { title: it.name || T('New cost'), sub: T(catOf(d.sec).name), face: 'focused', body: `
          <div class="field"><span class="lbl">${T('What it is')}</span><input class="well text" data-target="item" data-field="name" value="${esc(it.name)}" placeholder="${T('Lunch, museum pass, ferry…')}" maxlength="60" autocomplete="off" enterkeyhint="next"></div>
          <div class="field"><span class="lbl">${T('Price')}</span>${moneyWell(cur, 'data-target="item" data-field="price" enterkeyhint="done"', it.price || null, '0')}</div>
          <div class="field"><span class="lbl">${T("Who it's for")}</span>
            ${seg([{ val: 'group', label: icon('widgets') + T('The group') }, { val: 'person', label: icon('person') + T('Each person') }], it.who, 'data-act="set" data-target="item" data-field="who"')}</div>
          <div class="field"><span class="lbl">${T('How often')}</span>
            ${seg([{ val: 'once', label: T('Once') }, { val: 'day', label: T('Every day') }, { val: 'night', label: T('Every night') }], it.often, 'data-act="set" data-target="item" data-field="often"')}</div>
          <div class="field"><div class="well stepper"><div class="words"><div class="name">${T('Times')}</div><div class="detail">${it.often === 'once' ? T('How many of it') : it.often === 'day' ? T('How many each day') : T('How many each night')}</div></div>
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="item" data-field="count" data-d="-1" data-min="1" data-max="99" aria-label="${T('Fewer')}"${it.count <= 1 ? ' disabled' : ''}>${icon('minus', { w: 1.8 })}</button>
            <span class="count">${it.count}</span>
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="item" data-field="count" data-d="1" data-min="1" data-max="99" aria-label="${T('More')}">${icon('plus', { w: 1.8 })}</button></div></div>
          ${result(`${price(it.price, cur)} ${esc(cur)}${parts.length ? ' × ' + parts.join(' × ') : T(', once')}`, amount, cur)}
          <div class="actions"><button class="btn dark round rim rim-dark" data-act="item-delete" aria-label="${T('Delete this cost')}">${icon('trash')}</button>${closeBtn()}</div>` };
      }
      case 'flight': {
        const a = M.airlineOf(sec);
        if (d.view === 'airlines') {
          const q = (d.query || '').toLowerCase();
          const list = D.AIRLINES.filter((x) => !q || (x.name + ' ' + x.code + ' ' + x.home + ' ' + homeName(x.home)).toLowerCase().includes(q));
          const rowsHTML = list.map((x) => `<button class="row" data-act="airline" data-val="${x.id}">
              <div class="words"><div class="name">${esc(x.name)}</div><div class="detail">${x.kind === 'low' ? T('Low cost') : T('Full service')} · ${esc(homeName(x.home))}${x.longHaul ? '' : T(' · short-haul only')}</div></div>
              ${sec.airline === x.id ? icon('check', { cls: 'check', w: 2 }) : ''}</button>`).join('');
          return { title: T('Airline'), sub: T('Seat and bag fees follow it'), face: 'focused', body: `
            <input class="well search" data-target="ui" data-field="query" value="${esc(d.query || '')}" placeholder="${T('Search')}" autocomplete="off" aria-label="${T('Search airlines')}">
            <div class="picker">${rowsHTML || `<p class="empty">${T('No airline by that name. Choose "Another airline" and type its fees.')}</p>`}
              <button class="row" data-act="airline" data-val="custom"><div class="words"><div class="name">${T('Another airline')}</div><div class="detail">${T('Type its seat and bag prices yourself')}</div></div>${sec.airline === 'custom' ? icon('check', { cls: 'check', w: 2 }) : ''}</button>
            </div>` };
        }
        return { title: T('Flights'), sub: aName(a), face: 'neutral', body: `
          <button class="well pick" data-act="view" data-view="airlines" aria-label="${T('Change airline')}">${icon('plane', { cls: 'lead' })}<span class="words"><span class="name">${esc(aName(a))}</span><span class="detail">${a.id === 'custom' ? T('Your own seat and bag prices') : `${a.kind === 'low' ? T('Low cost') : T('Full service')} · ${esc(homeName(a.home))} · ${T('tap to change')}`}</span></span>${icon('chevron', { cls: 'chev', w: 1.8 })}</button>
          <div class="field"><span class="lbl">${T('Route')}</span>${seg([{ val: 'short', label: T('Short-haul') }, { val: 'long', label: T('Long-haul') }], sec.haul, 'data-act="set" data-target="sec" data-field="haul"')}</div>
          <div class="field"><span class="lbl">${T('Journey')}</span>${seg([{ val: 'false', label: T('One way') }, { val: 'true', label: T('Round trip') }], String(!!sec.roundTrip), 'data-act="set" data-type="bool" data-target="sec" data-field="roundTrip"')}</div>
          <div class="field"><span class="lbl">${T('Stops each way')}</span>${seg([{ val: 0, label: T('Direct') }, { val: 1, label: T('1 stop') }, { val: 2, label: T('2 stops') }], sec.stops || 0, 'data-act="set" data-type="num" data-target="sec" data-field="stops"')}</div>
          ${airlineTable(a, sec, cur)}
          <p class="dnote">${T('Seats are paid on every flight, bags once each way. Long-haul: across an ocean, roughly six hours or more.')}${a.longHaul ? '' : ' ' + T('{airline} flies short-haul only, so its short-haul fees apply.', { airline: esc(aName(a)) })} ${T('Fees are typical for the cheapest economy fare and vary by route and date.')}</p>
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'seats': {
        const a = M.airlineOf(sec);
        const est = M.airlineFee(a, sec.seat === 'extra' ? 'extra' : 'seat', sec.haul) * r.rate('USD', cur);
        return { title: T('Seats'), sub: `${aName(a)} · ${sec.haul === 'long' ? T('long-haul') : T('short-haul')}`, face: 'neutral', body: `
          <div class="field"><span class="lbl">${T('Seat')}</span>${seg([{ val: 'none', label: T('None') }, { val: 'standard', label: T('Standard') }, { val: 'extra', label: T('Extra legroom') }], sec.seat, 'data-act="set" data-target="sec" data-field="seat"')}</div>
          ${sec.seat === 'none' ? `<p class="dnote">${T('The airline assigns a seat free at check-in. Families may not sit together.')}</p>` : `
          <div class="field"><span class="lbl">${T('Your price a seat, per flight')}</span>${moneyWell(cur, 'data-target="sec" data-field="seatPrice" data-nullable', sec.seatPrice, price(est, cur))}</div>
          <p class="dnote">${sec.seat === 'extra' ? T("Leave it empty to use {airline}'s typical extra legroom seat, ~{price}.", { airline: esc(aName(a)), price: `${price(est, cur)} ${esc(cur)}` }) : T("Leave it empty to use {airline}'s typical standard seat, ~{price}.", { airline: esc(aName(a)), price: `${price(est, cur)} ${esc(cur)}` })}</p>`}
          ${result(row.amount > 0 ? `${price(row.unit, cur)} × ${plural(row.flights, 'flight')} × ${plural(t.people, 'person')}` : T('No seat fees'), row.amount, cur)}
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
        return { title: T('Bags'), sub: T('{airline} · each person', { airline: aName(a) }), face: 'neutral', body: `
          <div class="field"><span class="lbl">${T('Checked bags')}</span>${seg([{ val: 0, label: T('None') }, { val: 1, label: T('1 bag') }, { val: 2, label: T('2 bags') }], sec.bags || 0, 'data-act="set" data-type="num" data-target="sec" data-field="bags"')}</div>
          ${sec.bags ? `<div class="field"><span class="lbl">${sec.bags === 2 ? T('Your price for both bags, each way') : T('Your price for the bag, each way')}</span>${moneyWell(cur, 'data-target="sec" data-field="bagPrice" data-nullable', sec.bagPrice, price(est, cur))}</div>` : ''}
          ${cabinFee > 0 || sec.cabinPrice != null ? `
            <div class="field"><span class="lbl">${T('On board')}</span>${seg([{ val: 'false', label: icon('backpack') + T('Personal item') }, { val: 'true', label: icon('suitcase') + T('Cabin bag') }], String(!!sec.cabin), 'data-act="set" data-type="bool" data-target="sec" data-field="cabin"')}</div>
            ${sec.cabin ? `<div class="field"><span class="lbl">${T('Your price for the cabin bag, each way')}</span>${moneyWell(cur, 'data-target="sec" data-field="cabinPrice" data-nullable', sec.cabinPrice, price(cabinFee, cur))}</div>` : ''}`
          : `<p class="dnote">${T("A cabin bag is included with {airline}'s cheapest fare.", { airline: esc(aName(a)) })}</p>`}
          ${airlineTable(a, sec, cur, true)}
          ${result(amount > 0 ? T('Each way × {legs} × {people}', { legs: legs === 2 ? T('both ways') : T('one way'), people: plural(t.people, 'person') }) : T('No bag fees'), amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'nights': {
        const nights = M.stayNights(sec, t);
        return { title: T('Nights'), sub: T(D.STAYS[sec.platform].name), face: 'focused', body: `
          <div class="field"><span class="lbl">${T('Price a night, for everyone')}</span>${moneyWell(cur, 'data-target="sec" data-field="nightly"', sec.nightly || null, '0')}</div>
          <div class="field"><div class="well stepper"><div class="words"><div class="name">${T('Nights')}</div><div class="detail">${sec.nights == null ? T("The trip's {nights}", { nights: plural(M.nightsOf(t), 'night') }) : T('Yours · the trip has {nights}', { nights: plural(M.nightsOf(t), 'night') })}</div></div>
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="sec" data-field="nights" data-d="-1" data-min="0" data-max="365" aria-label="${T('One night fewer')}"${nights <= 0 ? ' disabled' : ''}>${icon('minus', { w: 1.8 })}</button>
            <span class="count">${nights}</span>
            <button class="btn dark round step rim rim-dark" data-act="step" data-target="sec" data-field="nights" data-d="1" data-min="0" data-max="365" aria-label="${T('One more night')}">${icon('plus', { w: 1.8 })}</button></div></div>
          ${sec.nights != null ? `<p class="dnote"><button class="btn dark rim rim-dark" style="min-height:34px" data-act="nights-auto">${T("Follow the trip's nights")}</button></p>` : ''}
          ${result(`${price(sec.nightly || 0, cur)} ${esc(cur)} × ${plural(nights, 'night')}`, row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'cleaning': {
        const p = D.STAYS[sec.platform];
        const est = M.stayNights(sec, t) > 0 ? (sec.nightly || 0) * p.cleaning : 0;
        return { title: T('Cleaning'), sub: T(p.name), face: 'neutral', body: `
          <div class="field"><span class="lbl">${T('Cleaning fee, once per stay')}</span>${moneyWell(cur, 'data-target="sec" data-field="cleaning" data-nullable', sec.cleaning, price(est, cur))}</div>
          <p class="dnote">${esc(T(p.cleaningNote))}${p.cleaning ? T(': ~{price} here', { price: `${price(est, cur)} ${esc(cur)}` }) : ''}. ${T("Leave it empty to use the estimate, or type the listing's fee.")}</p>
          ${result(sec.cleaning != null ? T('Your price') : T('Estimate'), row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'service': {
        const p = D.STAYS[sec.platform];
        return { title: T('Service fee'), sub: T(p.name), face: 'neutral', body: `
          <div class="field"><span class="lbl">${T('Of nights and cleaning')}</span>${pctWell('data-target="sec" data-field="service" data-nullable', sec.service, String(p.service))}</div>
          <p class="dnote">${esc(T(p.serviceNote))}: ${T("up to {pct}% where it's charged. Some listings already include it in the price; type 0 for those.", { pct: p.service })}</p>
          ${result(T('{pct}% of {amount}', { pct: +(row ? row.pct : 0).toFixed(2), amount: `${price((sec.nightly || 0) * M.stayNights(sec, t) + (s.rows.find((x) => x.key === 'cleaning') || {}).amount, cur)} ${esc(cur)}` }), row ? row.amount : 0, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'taxes': {
        const p = D.STAYS[sec.platform];
        return { title: T('Taxes'), sub: T(p.name), face: 'neutral', body: `
          <div class="field"><span class="lbl">${T('Tax rate, on nights and cleaning')}</span>${pctWell('data-target="sec" data-field="tax" data-nullable', sec.tax, String(p.tax))}</div>
          <div class="field"><span class="lbl">${T('City tax, a person a night')}</span>${moneyWell(cur, 'data-target="sec" data-field="cityTax"', sec.cityTax || null, '0')}</div>
          <p class="dnote">${esc(T(p.taxNote))}, ${T('about {pct}% on average. Many European cities add a city tax of 1 to 10 euros a person a night; type it if you know it.', { pct: p.tax })}</p>
          ${result(`${+row.pct.toFixed(2)}%${row.cityTax > 0 ? T(' + city tax') : ''}`, row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'foodService': {
        return { title: T('Service and tips'), sub: T('Food & drink'), face: 'neutral', body: `
          <div class="field"><span class="lbl">${T('On top of food and drink')}</span>${pctWell('data-target="sec" data-field="service"', sec.service, '0')}</div>
          <p class="dnote">${T("The workbook's service fee: 10% is usual where service isn't in the price. Type 0 where it is.")}</p>
          ${result(T('{pct}% of {amount}', { pct: +row.pct.toFixed(2), amount: `${price(s.rows.filter((x) => x.kind === 'item').reduce((a, x) => a + x.amount, 0), cur)} ${esc(cur)}` }), row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'currency': {
        const forTrip = d.for === 'trip';
        const curNow = forTrip ? t.currency : h;
        const q = (d.query || '').toLowerCase();
        const list = D.CURRENCIES.filter((c) => !q || (c.code + ' ' + c.name + ' ' + curName(c.code, '')).toLowerCase().includes(q));
        const rowsHTML = list.map((c) => {
          const v = R.rate(c.code, h);
          return `<button class="row" data-act="choose-cur" data-val="${c.code}">${flag(c.code, 28)}
            <div class="words"><div class="name">${c.code}</div><div class="detail">${esc(curName(c.code, c.name))}</div></div>
            <span class="value">${c.code === h || !isFinite(v) ? '' : price(v, h) + ' ' + esc(h)}</span>
            ${curNow === c.code ? icon('check', { cls: 'check', w: 2 }) : ''}</button>`;
        }).join('');
        return { title: forTrip ? T('Trip currency') : T('Home currency'), sub: forTrip ? T('What you pay in there') : T('What totals add up in'), face: 'focused', body: `
          <input class="well search" data-target="ui" data-field="query" value="${esc(d.query || '')}" placeholder="${T('Search')}" autocomplete="off" aria-label="${T('Search currencies')}">
          <div class="picker">${rowsHTML || `<p class="empty">${T('No currency by that name.')}</p>`}</div>` };
      }
      case 'trip':
        return { title: T('Trip'), sub: `${plural(t.days, 'day')} · ${plural(t.people, 'person')}`, face: 'neutral', body: `
          <div class="field"><span class="lbl">${T('Name')}</span><input class="well text" data-target="trip" data-field="name" value="${esc(t.name)}" maxlength="40" autocomplete="off" placeholder="${T('Where to?')}" enterkeyhint="done"></div>
          <div class="actions">
            <button class="btn dark rim rim-dark" data-act="dup-trip" data-id="${esc(t.id)}">${icon('copy')}${T('Duplicate')}</button>
            <button class="btn dark rim rim-dark" data-act="ask-delete" data-id="${esc(t.id)}">${icon('trash')}${T('Delete')}</button>
          </div>
          <div class="actions" style="margin-top:10px">${closeBtn()}</div>` };
      case 'delete': {
        const victim = S.trips.find((x) => x.id === d.id);
        if (!victim) return null;
        return { title: T('Delete trip'), sub: victim.name, face: 'worried', body: `
          <p class="dlg-text">${T('{name} and all its costs will be gone from this device.', { name: esc(victim.name) })}</p>
          <div class="actions"><button class="btn dark rim rim-dark" data-act="close">${T('Keep it')}</button><button class="btn lit rim rim-lit" data-act="delete-trip" data-id="${esc(victim.id)}">${T('Delete')}</button></div>` };
      }
      case 'fees': {
        // what paying in another currency costs, with this trip's numbers
        const card = (+S.settings.cardFee || 0) / 100;
        const foreign = t.currency !== h, mkt = r.rate(t.currency, h), cur = esc(t.currency), c = r.cash;
        const known = foreign && isFinite(mkt) && mkt > 0;
        const exRow = (name, detail, v, on) => `<div class="row${on ? ' on' : ''}"><div class="words"><div class="name">${name}</div><div class="detail">${detail}</div></div><span class="value">${rateText(v)} ${esc(h)}</span></div>`;
        const compare = known ? `
          <div class="estimates">
            ${exRow(T('Market rate'), T('The mid-market rate') + (t.rateMode === 'manual' ? T(' (your own)') : ''), mkt, false)}
            ${exRow(T('By card'), T('+{pct} card fee', { pct: pctText(card) }), mkt * (1 + card), d.pay === 'card')}
            ${exRow(c.route === 'usd' ? T('In cash, via dollars') : T('In cash'), c.set ? overMarket(c.rate, mkt) : T('At the market rate until you type yours'), c.rate, d.pay === 'cash')}
          </div>
          <p class="dnote">${T('What 1 {cur} costs you each way, today.', { cur })}</p>` : '';
        if (d.pay === 'card') {
          return { title: T('Card fee'), sub: T('What paying by card abroad costs'), face: 'thinking', body: `
            <div class="explain"><div class="ex on"><span class="lbl">${icon('card')}${T('Card fee')}</span>
              <p>${T('Paying by card abroad, your bank converts at about the market rate and adds its foreign transaction fee, usually 1–3% (some cards charge nothing). If a shop or ATM offers to charge you in your own currency, say no: their rate is usually worse.')}</p></div></div>
            ${compare}
            <p class="dnote">${T("Set your bank's fee on the Rates page. It only applies to card payments in {cur}; payments in {home} cost nothing extra.", { cur: foreign ? cur : T('another currency'), home: esc(h) })}</p>
            <div class="actions">${closeBtn()}</div>` };
        }
        const route = cashRouteSeg(t);
        return { title: T('Cash rate'), sub: foreign ? T('What {cur} in cash costs you', { cur }) : T('What cash costs you'), face: 'thinking', body: `
          <div class="explain"><div class="ex on"><span class="lbl">${icon('cash')}${c.route === 'usd' ? T('Dollars, changed there') : T("The exchange house's rate")}</span>
            <p>${c.route === 'usd'
              ? T('You buy dollars at home and change them into {cur} there. Type what a dollar costs at home and how many {cur} it gets you there (the "buy" rate for dollars on their board).', { cur })
              : T('Exchange houses sell cash for a little more than the market rate and keep the difference. Type the rate on their board (the "sell" rate{for}), and every section paid in cash uses it.', { for: foreign ? T(' for {cur}', { cur }) : '' })}</p></div></div>
          ${route ? `<div class="route-wrap">${route}</div>` : ''}
          ${foreign ? `<div class="estimates rates-in">${cashRows(t)}</div>` : ''}
          ${compare}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'message':
        return { title: d.title, sub: d.sub || '', face: d.face || 'neutral', body: `<p class="dlg-text">${esc(d.text)}</p><div class="actions">${closeBtn(T('OK'))}</div>` };
    }
    return null;
  }

  /** The airline's typical fees, in USD and in the section's currency. */
  function airlineTable(a, sec, cur, bagsOnly) {
    if (a.id === 'custom') return `<p class="dnote">${T("Type this airline's seat and bag prices in Seats and Bags.")}</p>`;
    const usd = r.rate('USD', cur);
    // the fee and how often it's paid on the left; the amount in the section's money, with the airline's dollars under it
    const line = (what, label, each) => {
      const v = M.airlineFee(a, what, sec.haul);
      const amount = !v ? T('Included') : cur !== 'USD' && isFinite(usd) ? `~${price(v * usd, cur)} ${esc(cur)}<small>${v} USD</small>` : `~${v} USD`;
      return `<div class="row"><div class="words"><div class="name">${label}</div>${v ? `<div class="detail">${each}</div>` : ''}</div><span class="value stack">${amount}</span></div>`;
    };
    const flight = T('Each flight'), way = T('Each way');
    const rows = bagsOnly
      ? line('bag1', T('First checked bag'), way) + line('bag2', T('Second checked bag'), way) + line('cabin', T('Cabin bag'), way)
      : line('seat', T('Standard seat'), flight) + line('extra', T('Extra legroom'), flight) + line('bag1', T('First checked bag'), way) + line('cabin', T('Cabin bag'), way);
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
      `<button role="tab" class="tab-${id}" data-act="tab" data-tab="${id}" aria-selected="${ui.tab === id}" aria-controls="page-${id}">${icon(ic, { filled: ui.tab === id, w: 1.7 })}${T(name)}</button>`).join('')}</div>`);
  }

  function renderPill() {
    let html = '';
    if (!ui.dialog && ui.tab === 'trips') html = `<button class="pill float-pill" data-act="new-trip">${T('New trip')} ${icon('plus', { w: 2 })}</button>`;
    if (!ui.dialog && ui.tab === 'rates') {
      const busy = R.state.loading;
      html = `<button class="pill float-pill${busy ? ' working' : ''}" data-act="refresh">${busy ? T('Refreshing') : T('Refresh')} ${icon('refresh', { w: 2 })}</button>`;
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
        const nt = S.add(D.blankTrip(home(), trip().currency, T));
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
      openDialog({ type: 'message', title: T('Imported'), sub: file.name, text: T('{trips} added to this device.', { trips: plural(n, 'trip') }), face: 'happy' });
      R.refresh(home(), liveCurrencies(), false);
    } catch (err) {
      openDialog({ type: 'message', title: T("Couldn't import"), sub: file.name, text: T("That file isn't a trip backup. Export one from the Trips page and try it again."), face: 'saddown' });
    }
  });

  wideMQ.addEventListener('change', render);
  R.onChange(() => render());
  window.addEventListener('pagehide', () => S.saveNow());
  document.addEventListener('visibilitychange', () => { if (document.hidden) S.saveNow(); });

  // ---------------------------------------------------------------- start
  // the page's own words: its language, title and landmarks (index.html is in English)
  document.documentElement.lang = I.lang;
  document.title = T('Trip planner');
  for (const [sel, label] of [['#page-plan', 'Plan'], ['#page-summary', 'Summary'], ['#page-trips', 'Trips'], ['#page-rates', 'Rates'], ['#side', 'Summary'], ['#tabbar', 'Pages']]) {
    const el = $(sel); if (el) el.setAttribute('aria-label', T(label));
  }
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
