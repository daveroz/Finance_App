/*
 * The trip planner: four pages in the Formula 2030 style (black and steps of grey, square edges, round icon buttons,
 * the car's lights in its motion), drawn from the trip's state on every change and patched into place (js/morph.js).
 * Motion lives in js/motion.js and runs on the Web Animations API, so a redraw never cuts it short.
 *
 *   Plan     the total as a headline, with where the money goes, a person and a day; people, days and currency;
 *            the six sections, each paid in pesos or the trip's currency, by card or in cash, with its subtotal and
 *            what it is made of
 *   Summary  what one more day and one more person would add; the split between before you go and while you're
 *            there, and the money a person needs a day there; the sections in those two lists, and how each is paid
 *   Trips    every saved trip, with its own small bar; new, duplicate, delete, back up
 *   Rates    home currency, the trip's rate (live or your own), your bank's card fee, the cash rates, and where
 *            the rates come from
 */
(function () {
  const D = TripData, M = TripModel, R = TripRates, S = TripStore, I = TripI18n, T = I.T, MO = Motion;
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
  /** Groups thousands with commas while typing; a typed point stays (1,250,000.5). */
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
  // square-ended line icons for the controls and the tab bar; anything else comes from the icon set
  const SQ = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    swap: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    pencil: '<path d="M14.5 5.5l4 4L8.5 19.5h-4v-4z"/>',
    copy: '<path d="M8.5 8.5h11v11h-11z"/><path d="M15.5 8.5V4.5h-11v11h4"/>',
    trash: '<path d="M4.5 6.5h15M9.5 6.5v-2h5v2M6.5 6.5l1 14h9l1-14M10.5 10v7M13.5 10v7"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.5"/>',
    card: '<path d="M3 5.5h18v13H3z"/><path d="M3 9.5h18M6.5 14.5H10"/>',
    cash: '<path d="M2.5 6.5h19v11h-19z"/><circle cx="12" cy="12" r="2.6"/>',
    download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
    upload: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14"/>',
    share: '<path d="M12 15V3.5M8 7.5l4-4 4 4"/><path d="M6.5 11h-2v9.5h15V11h-2"/>',
    lock: '<path d="M5 10.5h14v10H5z"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/><path d="M12 14.5v2.5"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4.5H15"/>',
    wave: '<path d="M3 16l5-6 4 3.5L17 7l4 4.5"/>',
    person: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20.5c0-4 3-7 7-7s7 3 7 7"/>',
    group: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19.5c0-3.3 2.4-6 5.5-6s5.5 2.7 5.5 6M15 5.8a3 3 0 0 1 0 5.6M17 13.8c2 .7 3.5 2.9 3.5 5.7"/>',
    plan: '<path d="M3 7h18v13H3z"/><path d="M9 7V4h6v3"/>',
    summary: '<path d="M5 20V11M12 20V4M19 20v-6"/>',
    trips: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
    rates: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  };
  const icon = (name, o) => {
    o = o || {};
    const svg = SQ[name]
      ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${o.w || 1.5}" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${SQ[name]}</svg>`
      : NovaIcons.svg(name, { weight: o.w || 1.5 });
    return `<span class="icon ${o.cls || ''}">${svg}</span>`;
  };
  /** A square monogram standing for a currency or an airline; none at the size of a switch's words. */
  function flag(code, size) {
    if (size && size <= 16) return '';
    return `<span class="flag" aria-hidden="true"${size ? ` style="--s:${size}px"` : ''}>${esc(String(code).slice(0, 3))}</span>`;
  }
  /** The switch, after the car's mode selector: options [{val, label}], a lit frame on the chosen one. */
  function seg(options, current, attrs, cls) {
    const at = Math.max(0, options.findIndex((o) => String(o.val) === String(current)));
    return `<div class="seg ${cls || ''}" style="--n:${options.length};--at:${at}" role="group"><span class="seg-pill" aria-hidden="true"><span class="glint"></span></span>` +
      options.map((o, i) => `<button type="button" ${attrs} data-val="${esc(o.val)}" aria-pressed="${i === at}"${o.aria ? ` aria-label="${esc(o.aria)}"` : ''}>${o.label}</button>`).join('') + '</div>';
  }
  const moneyWell = (cur, attrs, value, placeholder) =>
    `<label class="well money"><span class="code">${esc(cur)}</span><input inputmode="decimal" autocomplete="off" data-num ${attrs} value="${shown(value)}" placeholder="${esc(placeholder == null ? '0' : placeholder)}"></label>`;
  const pctWell = (attrs, value, placeholder) =>
    `<label class="well money"><span class="code">%</span><input inputmode="decimal" autocomplete="off" data-num ${attrs} value="${shown(value)}" placeholder="${esc(placeholder)}"><span class="pct">%</span></label>`;
  const roundBtn = (attrs, ic, label, off) => `<button class="btn round" ${attrs} aria-label="${label}"${off ? ' disabled' : ''}>${icon(ic)}</button>`;

  // ---------------------------------------------------------------- state
  const ui = { tab: 'plan', dialog: null, scroll: {}, frame: null };
  const wideMQ = matchMedia('(min-width: 1180px)');
  let r = null; // the active trip, computed

  const home = () => S.settings.home;
  const trip = () => S.active;
  const dispCur = (t) => (S.settings.display === 'trip' && t.currency !== S.settings.home ? t.currency : S.settings.home);
  const compute = (t) => M.compute(t, S.settings, R.rate);
  const catOf = (id) => D.CATEGORIES.find((c) => c.id === id);
  const tabOrder = () => (wideMQ.matches ? ['plan', 'trips', 'rates'] : ['plan', 'summary', 'trips', 'rates']);

  // ---------------------------------------------------------------- the plan
  /** The saved trips side by side, cells stepping from black to grey; a lit frame sits on the open one. */
  function tripBar() {
    const cur = S.active.id, n = S.trips.length;
    const shade = (i) => { const v = (n < 2 ? 0x14 : Math.round(0x12 + ((0x23 - 0x12) * i) / (n - 1))).toString(16).padStart(2, '0'); return `#${v}${v}${v}`; };
    const chips = S.trips.map((x, i) => `<button class="chip${x.id === cur ? ' on' : ''}" data-act="switch-trip" data-id="${esc(x.id)}" data-key="chip-${esc(x.id)}" aria-pressed="${x.id === cur}" style="background:${shade(i)}"><span class="chip-name">${esc(x.name.trim() || T('New trip'))}</span></button>`).join('');
    const f = ui.frame; // where the frame was last placed, so a redraw leaves it there (placeFrames moves it)
    return `<nav class="strip" data-key="strip" aria-label="${T('Your trips')}">${chips}<span class="strip-frame" data-key="strip-frame" aria-hidden="true"${f ? ` style="transform:translateX(${f.x}px);width:${f.w}px"` : ''}><span class="glint"></span></span></nav>`;
  }

  /** Brings the open trip's chip into view, in the middle of the strip where it can. */
  function centreChip(smooth) {
    document.querySelectorAll('.strip').forEach((strip) => {
      const on = strip.querySelector('.chip.on');
      if (!on || strip.scrollWidth <= strip.clientWidth) return;
      strip.scrollTo({ left: on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  /** Puts each visible strip's lit frame on its open trip: gliding there, or straight there the first time. */
  function placeFrames() {
    for (const strip of $$('.strip')) {
      if (!strip.offsetParent) continue; // on a hidden page
      const on = $('.chip.on', strip), fr = $('.strip-frame', strip);
      if (!on || !fr) continue;
      const x = on.offsetLeft, w = on.offsetWidth;
      ui.frame = { x, w };
      if (fr.style.width === w + 'px' && fr.style.transform === `translateX(${x}px)`) continue;
      const first = !fr.style.width;
      if (first) fr.classList.add('still');
      fr.style.transform = `translateX(${x}px)`;
      fr.style.width = w + 'px';
      if (first) { void fr.offsetWidth; fr.classList.remove('still'); }
    }
  }

  /*
   * The total, read left to right like a headline: the figure and the other currency under it, a bar of where the
   * money goes (each section in its own colour, as on the saved trips' small bars), then a person's and a day's part
   * side by side.
   */
  function renderTotal(t) {
    const h = home(), disp = dispCur(t), k = r.rate(h, disp);
    const total = r.totalHome * k, fig = money(total);
    const n = (v) => `data-n="${isFinite(v) ? Math.round(v) : ''}"`;
    let swap = '';
    if (t.currency !== h) {
      const other = disp === h ? t.currency : h;
      swap = `<button class="tt-swap" data-act="display" data-val="${disp === h ? 'trip' : 'home'}" aria-label="${T('Show totals in {cur}', { cur: esc(other) })}">≈ ${money(r.totalHome * r.rate(h, other))} ${esc(other)}${icon('swap')}</button>`;
    }
    // every section in its own colour and in the planner's order, as on the saved trips' small bars
    const list = D.CATEGORIES.map((c, i) => ({ name: T(c.name), v: r.sections[c.id].home, c: `var(--cat-${i})` })).filter((x) => x.v > 0 && isFinite(x.v));
    const sum = list.reduce((a, x) => a + x.v, 0);
    let bar = '';
    if (sum > 0) {
      const label = list.map((x) => `${x.name} ${pct(x.v / sum)}`).join(', ');
      bar = `<div class="tt-bar" role="img" aria-label="${esc(T('Where the money goes: {list}', { list: label }))}">${list.map((x) => `<span style="flex:${x.v} 1 0;background:${x.c}"></span>`).join('')}</div>
        <div class="tt-keys" aria-hidden="true">${list.map((x) => `<span><i style="background:${x.c}"></i>${esc(x.name)} ${pct(x.v / sum)}</span>`).join('')}</div>`;
    }
    return `
      <section class="trip-total" aria-label="${T('Trip total')}">
        <span class="tt-lbl">${T('Trip total')}</span>
        <div class="tt-head"><span class="tt-fig" ${n(total)} style="--len:${fig.length}">${fig}</span><span class="unit">${esc(disp)}</span></div>
        ${swap}
        ${bar}
        <div class="tt-strip">
          <div class="tt-cell"><span class="lbl">${T('A person')}</span><span class="tt-val" ${n(r.perPerson * k)}>${money(r.perPerson * k)}</span></div>
          <div class="tt-cell"><span class="lbl">${T('A day')}</span><span class="tt-val" ${n(r.perDay * k)}>${money(r.perDay * k)}</span></div>
        </div>
      </section>`;
  }

  function factTile(t, field, name, min, max, less, more) {
    const v = t[field];
    return `<div class="fact">
        <div class="fact-words"><span class="lbl">${name}</span><span class="fact-val" style="--d:${String(v).length}"><span data-of="${field}">${v}</span></span></div>
        ${roundBtn(`data-act="step" data-target="trip" data-field="${field}" data-d="-1" data-min="${min}" data-max="${max}"`, 'minus', less, v <= min)}
        ${roundBtn(`data-act="step" data-target="trip" data-field="${field}" data-d="1" data-min="${min}" data-max="${max}"`, 'plus', more, v >= max)}
      </div>`;
  }

  function renderPlan(t) {
    const h = home(), tripRate = r.rate(t.currency, h);
    const rateWords = t.currency === h ? T('Home currency')
      : `<span class="nw">1 ${esc(t.currency)} = ${price(tripRate, h)} ${esc(h)}</span>${t.rateMode === 'manual' ? T(' · yours') : T(' · market rate')}`;
    return `
      <div class="head">
        <button class="head-words" data-act="open" data-dlg="trip" aria-label="${T('Rename or manage this trip')}">
          <span class="kicker">${T('Trip')} · <span class="nw">${T('saved')}${icon('pencil')}</span></span>
          <h1 class="title">${esc(t.name)}</h1>
          <span class="sub">${plural(t.days, 'day')} · ${plural(r.nights, 'night')} · ${plural(t.people, 'person')}</span>
        </button>
        <div class="head-acts">${backupBtn()}${roundBtn('data-act="new-trip"', 'plus', T('New trip'))}</div>
      </div>
      ${tripBar()}
      ${renderTotal(t)}
      <div class="levers">
        <div class="facts">
          ${factTile(t, 'people', T('People'), 1, 60, T('One person fewer'), T('One more person'))}
          ${factTile(t, 'days', T('Days'), 1, 365, T('One day fewer'), T('One more day'))}
        </div>
        <button class="cur-row" data-act="open" data-dlg="currency" data-for="trip" aria-label="${T('Trip currency: {cur}. Change', { cur: esc(t.currency) })}">
          ${flag(t.currency)}
          <span class="words"><span class="name">${esc(curName(t.currency, (D.CURRENCY[t.currency] || {}).name || t.currency))}</span><span class="detail">${rateWords}</span></span>
          <span class="btn round" aria-hidden="true">${icon('swap')}</span>
        </button>
      </div>
      ${D.CATEGORIES.map((c) => renderSection(t, c)).join('')}
      <p class="hint" style="padding-top:18px">${T('~ marks an estimate from typical airline and platform fees: tap it to put in the real price. Switching a section between {home} and {trip} converts its prices at the market rate, so only the fee changes.', { home: esc(h), trip: esc(t.currency) })}</p>`;
  }

  const rowName = (row) => (row.kind === 'item' ? row.item.name || T('Untitled cost') : T(row.name));
  const PART_GREYS = ['#F2F2F2', '#B2B2B2', '#737373', '#5A5A5A'], PART_OTHER = '#404040';
  /** What a section's subtotal is made of: its biggest parts in steps of grey, the rest together as "Other". */
  function parts(s) {
    const all = s.rows.filter((x) => x.amount > 0 && isFinite(x.amount)).map((x) => ({ name: rowName(x), v: x.amount })).sort((a, b) => b.v - a.v);
    const sum = all.reduce((a, x) => a + x.v, 0);
    if (!(sum > 0)) return '';
    const shown = all.length > PART_GREYS.length ? all.slice(0, PART_GREYS.length - 1) : all;
    const list = shown.map((x, i) => ({ ...x, c: PART_GREYS[i] }));
    if (shown.length < all.length) list.push({ name: T('Other'), v: all.slice(shown.length).reduce((a, x) => a + x.v, 0), c: PART_OTHER });
    const label = list.map((x) => `${x.name} ${pct(x.v / sum)}`).join(', ');
    return `<div class="parts" role="img" aria-label="${esc(T('Costs in this section: {list}', { list: label }))}">${list.map((x) => `<span style="flex:${x.v} 1 0;background:${x.c}"></span>`).join('')}</div>
      <div class="keys" aria-hidden="true">${list.map((x) => `<span><i style="background:${x.c}"></i>${esc(x.name)} ${pct(x.v / sum)}</span>`).join('')}</div>`;
  }

  function renderSection(t, c) {
    const sec = t.sections[c.id], s = r.sections[c.id], h = home(), disp = dispCur(t);
    const share = r.totalHome > 0 ? s.home / r.totalHome : 0;
    const curSeg = t.currency !== h
      ? seg([{ val: 'local', label: esc(h), aria: T('Paid in {cur}', { cur: h }) }, { val: 'foreign', label: esc(t.currency), aria: T('Paid in {cur}', { cur: t.currency }) }],
        sec.currency, `data-act="sec-cur" data-sec="${c.id}"`, 'sm') : '';
    const paySeg = seg([{ val: 'card', label: icon('card') + T('Card') }, { val: 'cash', label: icon('cash') + T('Cash') }],
      sec.pay, `data-act="set" data-target="sec" data-sec="${c.id}" data-field="pay"`, 'sm');
    const chooser = c.id === 'stays'
      ? `<div class="chooser">${seg(Object.entries(D.STAYS).map(([val, p]) => ({ val, label: esc(T(p.name)) })), sec.platform, `data-act="set" data-target="sec" data-sec="stays" data-field="platform"`, 'sm')}</div>` : '';
    const rows = [];
    if (c.id === 'flights') {
      const a = M.airlineOf(sec);
      rows.push(`<button class="row" data-act="open" data-dlg="flight" data-sec="flights" data-key="airline">
        ${a.id === 'custom' ? `<span class="flag" aria-hidden="true" style="--s:40px">${icon('plane', { cls: 'lead' })}</span>` : flag(a.code)}
        <div class="words"><div class="name">${esc(aName(a))}</div><div class="detail">${flightLine(sec)}</div></div>
        ${icon('chevron', { cls: 'chev' })}</button>`);
    }
    for (const row of s.rows) rows.push(renderRow(t, c, sec, s, row));
    rows.push(`<button class="row add" data-act="add-item" data-sec="${c.id}"><div class="words"><div class="name">${T('Add a cost')}</div></div>${icon('plus', { cls: 'plus' })}</button>`);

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
        <div class="sec-head"><h2 class="section">${esc(T(c.name))}</h2><span class="pill-tag" title="${T('Share of the trip')}">${pct(share)}</span></div>
        <div class="pay${curSeg ? '' : ' one'}">
          ${curSeg ? `<div class="field"><span class="lbl">${T('Price in')}</span>${curSeg}</div>` : ''}
          <div class="field"><span class="lbl">${T('Paid by')}</span>${paySeg}</div>
        </div>
        ${chooser}
        <div class="card list">${rows.join('')}</div>
        <div class="subtotal">
          <span class="lbl b">${T('Subtotal')}</span>
          <div class="st-fig"><span class="fig">${money(s.home * r.rate(h, disp))}</span><span class="unit">${esc(disp)}</span></div>
          ${s.foreign && isFinite(s.home)
            ? `<button class="st-explain" data-act="open" data-dlg="fees" data-pay="${sec.pay}" aria-label="${note}. ${sec.pay === 'cash' ? T('Set the cash rate') : T('What is the card fee?')}">${tailIcon(note, icon('info', { cls: 'info' }))}</button>`
            : `<span class="st-note">${note}</span>`}
          ${parts(s)}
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
        const legs = row.legs === 2 ? T('both ways') : T('one way');
        const at = (typed, v) => `${typed ? '' : '~'}${price(v, cur)}`;
        if (!row.bags) detail = T('None checked');
        else if (!row.second) detail = T('{bags}, one each · {price} a bag, each way · {legs}', { bags: plural(row.bags, 'bag'), price: at(sec.bagFirst != null, row.firstEach), legs });
        else detail = T('{bags} · {first} first at {p1}, {second} second at {p2}, each way · {legs}', { bags: plural(row.bags, 'bag'), first: row.first,
          p1: at(sec.bagFirst != null, row.firstEach), second: row.second, p2: at(sec.bagSecond != null, row.secondEach), legs });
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
        detail = row.unit > 0 ? T('{price} a night for {people} × {nights}', { price: `${row.est ? '~' : ''}${price(row.unit, cur)} ${esc(cur)}`, people: plural(row.people, 'person'), nights: plural(row.qty, 'night') }) : T('Tap to set the price a night');
        break;
      case 'cleaning':
        detail = sec.cleaning != null ? T('Your price, once per stay') : T(row.platform.cleaningNote);
        break;
      case 'service':
        detail = T('{pct}% of nights and cleaning · {note}', { pct: +row.pct.toFixed(2), note: T(row.platform.serviceNote) });
        break;
      case 'taxes':
        detail = `${+row.pct.toFixed(2)}%${row.cityTax > 0 ? T(' + city tax {price} a person a night', { price: `${sec.cityTaxNight == null ? '~' : ''}${price(row.cityEach, cur)}` }) : ''} · ${T(row.estimate.note)}`;
        break;
      case 'foodService':
        detail = T('{pct}% on food and drink', { pct: +row.pct.toFixed(2) });
        break;
    }
    return `<button class="row" data-key="row-${esc(row.key)}" data-act="open" data-dlg="${dlg}" data-sec="${c.id}" data-id="${esc(row.key)}">
      <div class="words"><div class="name">${name}</div><div class="detail">${detail}</div></div>
      <span class="value${row.amount > 0 ? '' : ' zero'}${est ? ' est' : ''}">${value}${est ? `<small>${T('Estimate')}</small>` : ''}</span>
      ${icon('chevron', { cls: 'chev' })}</button>`;
  }

  // ---------------------------------------------------------------- the summary
  /*
   * One card: what one more day and one more person would add, first, as the headline; under it and quieter, the
   * split between what's booked from home and what's spent there, and the money a person needs a day there. Then the
   * sections in two lists, before you go and while you're there, each in the currency it's paid in.
   */
  // what a figure in the "while you're there" list is shown for
  const PER = { flights: 'person', stays: 'night', food: 'day', transit: 'day', experiences: 'person', insurance: 'person' };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /**
   * What one more day, and one more person, would add to the total, in home currency. The trip's checked bags are
   * shared out again for one more person, so a second bag can become the new person's first: bagSave is what that
   * takes off the bags (already in `person`), shown under it.
   */
  function oneMore(t) {
    const day = compute(Object.assign({}, t, { days: t.days + 1 })), person = compute(Object.assign({}, t, { people: t.people + 1 }));
    const bagsHome = (res) => {
      const s = res.sections.flights, b = s && s.rows.find((x) => x.key === 'bags');
      return b && s.subtotal > 0 ? b.amount * s.home / s.subtotal : 0;
    };
    return { day: day.totalHome - r.totalHome, person: person.totalHome - r.totalHome, bagSave: Math.max(0, bagsHome(r) - bagsHome(person)) };
  }

  /** The trip's sections, split by the currency each is paid in: home's is booked before you go, the trip's there. */
  function moneyPlan(t) {
    const groups = [{ id: 'before', ids: [], cur: home() }, { id: 'there', ids: [], cur: t.currency }];
    for (const c of D.CATEGORIES) groups[t.sections[c.id].currency === 'foreign' ? 1 : 0].ids.push(c.id);
    for (const g of groups) {
      g.home = g.ids.reduce((s, id) => s + r.sections[id].home, 0);
      g.amount = g.ids.reduce((s, id) => s + r.sections[id].subtotal, 0); // in g.cur, every section of it being in it
      g.share = r.totalHome > 0 ? g.home / r.totalHome : 0;
    }
    return { before: groups[0], there: groups[1] };
  }

  /** How a section is paid, in a few words: by card or in cash, and what that costs over the market. */
  function paidHow(s) {
    if (!s.foreign) return s.pay === 'cash' ? T('cash, no fees') : T('card, no fees');
    if (s.pay === 'cash') return r.cash.route === 'usd' ? T('cash, via dollars') : T('cash at {rate}', { rate: `${rateText(s.cashRate)} ${esc(home())}${r.cash.set ? '' : T(' (market)')}` });
    return s.fee > 0 ? T('card, +{pct}% fee', { pct: +(s.fee * 100).toFixed(2) }) : T('card, no fees');
  }

  function summaryRow(t, id, there) {
    const s = r.sections[id];
    let detail;
    if (!(s.subtotal > 0)) detail = T('Nothing priced yet');
    else if (!there) detail = s.pay === 'cash' ? T('Cash, in {cur} · no fees', { cur: esc(s.cur) }) : T('Card, in {cur} · no fees', { cur: esc(s.cur) });
    else {
      const per = PER[id], by = per === 'day' ? t.days : per === 'night' ? M.stayNights(t.sections.stays, t) : t.people;
      const amount = `${money(s.subtotal / by)} ${esc(s.cur)}`;
      const each = by > 0 ? (per === 'day' ? T('{amount} a day', { amount }) : per === 'night' ? T('{amount} a night', { amount }) : T('{amount} a person', { amount })) : '';
      detail = each ? `${each} · ${paidHow(s)}` : cap(paidHow(s));
    }
    return `<div class="row"><div class="words"><div class="name">${esc(T(catOf(id).name))}</div><div class="detail">${detail}</div></div>
        <span class="value${s.subtotal > 0 ? '' : ' zero'}">${price(s.subtotal, s.cur)} ${esc(s.cur)}</span></div>`;
  }

  function renderSummary(t, side) {
    const h = home(), disp = dispCur(t), k = r.rate(h, disp);
    const n = (v) => `data-n="${isFinite(v) ? Math.round(v) : ''}"`;
    const more = oneMore(t), plan = moneyPlan(t), { before, there } = plan, any = r.totalHome > 0;
    const cell = (label, v, what, also) => `<div class="om-cell"><span class="lbl">${label}</span>
          <span class="om-fig">+<span class="om-n" ${n(v * k)}>${money(v * k)}</span></span>
          <span class="om-note">${T('{cur} · {what} in all', { cur: esc(disp), what })}</span>${also ? `<span class="om-note om-also">${also}</span>` : ''}</div>`;
    // one more person can take a second bag over as their own first: say what that saves, as it's in the figure
    const bagSave = more.bagSave * k >= 1 ? T('Bags {amount}: a second bag becomes a first', { amount: `−${money(more.bagSave * k)}` }) : '';
    const len = Math.max(money(more.day * k).length, money(more.person * k).length) + 1; // both figures at one size
    // the split, in the currency the plan shows its total in: ≈ marks the part paid in another
    const groups = [[before, T('Before you go'), 'before'], [there, T("While you're there"), 'there']].filter(([g]) => g.ids.length);
    const bar = groups.filter(([g]) => g.home > 0).map(([g, , tone]) => `<span class="${tone}" style="flex:${g.home} 1 0"></span>`).join('');
    const keys = groups.map(([g, name, tone]) => `<span class="sp-key"><i class="${tone}" aria-hidden="true"></i><span class="sp-name">${name}</span>
          <span class="sp-val">${g.cur !== disp && g.home > 0 ? '≈ ' : ''}${money(g.home * k)} ${esc(disp)} · ${pct(g.share)}</span></span>`).join('');
    const split = any ? `
        <div class="sp-bar" role="img" aria-label="${T('Paid before you go {a}, spent there {b}', { a: pct(before.share), b: pct(there.share) })}">${bar}</div>
        <div class="sp-keys">${keys}</div>` : `<p class="sp-empty">${T('Add a price and the bar fills in')}</p>`;
    let spend = '';
    if (there.amount > 0 && t.people > 0 && t.days > 0) {
      const cur = esc(there.cur), a = `${money(there.amount / t.days)} ${cur}`, b = `${price(there.amount, there.cur)} ${cur}`, days = plural(t.days, 'day');
      spend = `
        <div class="sp-spend"><span class="sp-name">${T('Spending money there')}</span><b>${T('{amount} a person a day', { amount: `${money(there.amount / t.people / t.days)} ${cur}` })}</b></div>
        <div class="sp-note">${t.people > 1 ? T('{a} a day for {people} · {b} for {days}', { a, people: t.people, b, days }) : T('{b} for {days}', { b, days })}</div>`;
    }
    const list = (g, there) => `<div class="card list">${g.ids.map((id) => summaryRow(t, id, there)).join('')}</div>`;
    const cashAbroad = r.payments.find((p) => p.pay === 'cash' && p.cur !== h);
    return `
      <div class="head">
        <div class="head-text">
          <span class="kicker">${esc(t.name)} · ${plural(t.days, 'day')} · ${plural(t.people, 'person')}</span>
          <h1 class="title">${T('Summary')}</h1>
        </div>
        ${side ? '' : backupBtn()}
      </div>
      ${side ? '' : tripBar()}
      <section class="card sum-card" aria-label="${T('What one more adds, and the money there')}">
        <div class="om" style="--len:${len}">${cell(T('One more day'), more.day, plural(t.days + 1, 'day'))}${cell(T('One more person'), more.person, plural(t.people + 1, 'person'), bagSave)}</div>
        <div class="sp">${split}${spend}
        </div>
      </section>
      ${before.ids.length ? `<div class="sum-head"><h2 class="section">${T('Before you go')}</h2><span>${T('Booked from home')}</span></div>${list(before, false)}` : ''}
      ${there.ids.length ? `<div class="sum-head"><h2 class="section">${T("While you're there")}</h2><span>${price(there.amount, there.cur)} ${esc(there.cur)}</span></div>${list(there, true)}` : ''}
      ${cashAbroad ? `<p class="hint">${cashHint(cashAbroad)}</p>` : ''}`;
  }

  /** Under the list of what's spent there, when some of it is in cash: how much to get, in the currency you buy it in. */
  function cashHint(p) {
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
      const on = t.id === S.active.id;
      const mini = rt.totalHome > 0
        ? D.CATEGORIES.map((c, i) => (rt.sections[c.id].home > 0 ? `<span style="flex:${rt.sections[c.id].home} 1 0;background:var(--cat-${i})"></span>` : '')).join('')
        : '<span style="flex:1 1 0;background:var(--edge)"></span>';
      return `<div class="trip-tile${on ? ' on' : ''}" data-key="trip-${esc(t.id)}">
        <button class="trip-open" data-act="open-trip" data-id="${esc(t.id)}" aria-label="${T('Open {name}', { name: esc(t.name) })}">
          <span class="city"><span>${esc(t.name)}</span>${on ? icon('check', { cls: 'check', w: 2 }) : ''}</span>
          <span class="tdetail">${plural(t.days, 'day')} · ${plural(t.people, 'person')} · ${esc(t.currency)} · ${T('saved {when}', { when: ago(t.updated) })}</span>
          <span class="stat"><span class="fig">${money(rt.totalHome)}</span><span class="unit">${esc(h)}</span></span>
          <span class="mini" aria-hidden="true">${mini}</span>
        </button>
        <div class="trip-actions">
          ${roundBtn(`data-act="dup-trip" data-id="${esc(t.id)}"`, 'copy', T('Duplicate {name}', { name: esc(t.name) }))}
          ${roundBtn(`data-act="ask-delete" data-id="${esc(t.id)}"`, 'trash', T('Delete {name}', { name: esc(t.name) }))}
        </div>
      </div>`;
    }).join('');
    return `
      <div class="head"><div class="head-text"><span class="kicker">${T('Trip planner')}</span><h1 class="title">${T('Trips')}</h1><p class="sub">${T('{trips} saved on this device', { trips: plural(S.trips.length, 'trip') })}</p></div>${backupBtn()}</div>
      ${backups()}
      <div class="sec-head"><h2 class="section">${T('Saved trips')}</h2></div>
      <div class="trip-list">${tiles}</div>
      <p class="hint">${T('Tap a trip to plan it. Each one keeps its own people, days, currency and costs; totals here are in {home}.', { home: esc(h) })}</p>`;
  }

  /** Backups to Google Drive, in the Android app: connected or not, how often, the last one; null in a browser. */
  function backupState() {
    try { return window.TripAndroid && window.TripAndroid.backupState ? JSON.parse(window.TripAndroid.backupState()) : null; } catch (e) { return null; }
  }
  /**
   * Back up now, at the head of every page, where the plan's + is. In the Android app it sends a backup to Google
   * Drive at once, once Drive is connected (until then it opens the backup settings, on the Trips page); in a browser it
   * saves a backup file. While it runs the button rests; when it lands, a tick for a moment; if it fails, it says why.
   */
  function backupBtn() {
    const st = backupState(), q = ui.quick;
    const btn = (cls, ic, label, off) => `<button class="btn round head-backup${cls}" data-act="quick-backup" data-key="head-backup" aria-label="${label}"${off ? ' disabled aria-busy="true"' : ''}>${icon(ic)}</button>`;
    if (!st) return btn('', 'upload', T('Save a backup'));
    if (!st.connected) return btn('', 'upload', T('Set up Google Drive backup'));
    if (q && q.done) return btn(' done', 'check', T('Backed up'));
    const busy = !!(st.busy || q);
    return btn('', 'upload', busy ? T('Backing up…') : T('Back up now'), busy);
  }
  /** Follows a backup started from a page's head, as the Android app reports it: landed, failed (it says why) or let go. */
  function followQuick() {
    const q = ui.quick, st = backupState();
    if (!q || q.done) return;
    if (!st) { ui.quick = null; return; }
    if (st.busy) { q.seen = true; return; }
    const landed = !!(st.last && st.last >= q.since && !st.lastError);
    if (!landed && !q.seen && Date.now() - q.since < 6000) return; // asked, not started yet
    clearTimeout(q.timer);
    if (landed) {
      q.done = true;
      q.timer = setTimeout(() => { if (ui.quick === q) { ui.quick = null; render(); } }, 2400);
    } else {
      ui.quick = null;
      if (st.lastError) openDialog({ type: 'backup-failed', text: st.lastError });
    }
  }
  const FREQ = [['off', 'Off'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']];
  const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  /** The top of the Trips page, as Monthwise's Settings: the Google Drive backup, then a backup file. */
  function backups() {
    const st = backupState();
    let drive;
    if (!st) {
      drive = `<div class="status-row">${icon('lock', { cls: 'lead' })}<div class="words"><div class="name">${T('Google Drive')}</div><div class="detail">${T('Backups to Google Drive run in the Android app. Here, keep a backup file instead.')}</div></div></div>`;
    } else {
      drive = driveCard(st);
    }
    return `<div class="sec-head" style="padding-top:8px"><h2 class="section">${T('Google Drive backup')}</h2></div>
      <div class="card">${drive}</div>
      <p class="hint">${T('Like a chat app: a copy of every trip goes to your own Google Drive, in a Trip planner folder, as often as you choose. Android also keeps it in its own phone backup.')}</p>
      <div class="sec-head"><h2 class="section">${T('Backup file')}</h2></div>
      <div class="card"><div class="pad" style="padding-top:16px"><div class="actions" style="margin-top:0"><button class="btn" data-act="export">${icon('share')}${T('Save a backup')}</button><button class="btn" data-act="import">${icon('download')}${T('Restore from a file')}</button></div></div></div>
      <p class="hint">${T('A backup file holds every trip, with its people, days, currency and costs. Restoring one adds its trips to the ones on this phone.')}</p>`;
  }
  /** The Drive card's insides, in the Android app: connected or not, how often, the last one. */
  function driveCard(st) {
    const detail = st.busy ? T('Working…')
      : !st.connected ? (st.lastError ? T("Couldn't connect: {e}", { e: esc(st.lastError) }) : T('Not connected. Connect it once, then backups run on their own.'))
        : st.lastError ? T('Last try failed: {e}', { e: esc(st.lastError) })
          : st.last ? T('Last backup {when} · {size}', { when: ago(st.last), size: kb(st.lastSize || 0) }) : T('No backup yet');
    const controls = st.connected
      ? `${seg(FREQ.map(([v, l]) => ({ val: v, label: T(l) })), st.frequency, 'data-act="backup-freq"')}
        ${seg([{ val: 'wifi', label: T('Wi-Fi only') }, { val: 'any', label: T('Any network') }], st.wifiOnly ? 'wifi' : 'any', 'data-act="backup-net"')}
        <div class="actions"><button class="btn" data-act="backup-now"${st.busy ? ' disabled' : ''}>${icon('upload')}${T('Back up now')}</button><button class="btn" data-act="backup-restore"${st.busy ? ' disabled' : ''}>${icon('download')}${T('Restore')}</button></div>
        <div class="actions"><button class="btn" data-act="backup-disconnect">${T('Disconnect')}</button></div>`
      : `<div class="actions"><button class="btn lit" data-act="backup-connect"${st.busy ? ' disabled' : ''}>${T('Connect Google Drive')}</button></div>`;
    const setup = st.setupNeeded ? `<div class="pad"><p class="dlg-text" style="margin:0 0 8px">${T("Google lets the app into Drive only once it's registered in Google Cloud, a one-time setup (see the README). Register it with these two, exactly:")}</p>
        <div class="code-line">${esc(st.package || '')}</div><div class="code-line">SHA-1 ${esc(st.sha1 || '')}</div></div>` : '';
    return `<div class="status-row">${icon(st.connected ? 'check' : 'download', { cls: 'lead' })}<div class="words"><div class="name">${st.connected && st.account ? esc(st.account) : T('Google Drive')}</div><div class="detail${st.lastError ? ' warn' : ''}">${detail}</div></div></div>
        <div class="pad">${controls}</div>${setup}`;
  }
  function askRestore(text) {
    try {
      const info = S.peek(text);
      openDialog({ type: 'restore', text, info });
    } catch (err) {
      openDialog({ type: 'message', title: T("Couldn't import"), sub: T('From Google Drive'), text: T("That file isn't a trip backup. Save one on the Trips page and try it again.") });
    }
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
      <div class="head"><div class="head-text"><span class="kicker">${T('Trip planner')}</span><h1 class="title">${T('Rates')}</h1><p class="sub">${T("From the same sources as Worldly's converter")}</p></div>${backupBtn()}</div>
      <h2 class="section sec-title" style="padding-top:8px">${T('Home currency')}</h2>
      <div class="card list" style="margin-top:10px">
        <button class="row" data-act="open" data-dlg="currency" data-for="home">${flag(h)}<div class="words"><div class="name">${esc(curName(h, c.name))}</div><div class="detail">${esc(h)}</div></div>${icon('chevron', { cls: 'chev' })}</button>
      </div>
      <p class="hint">${T('Totals add up in it, and what you pay in it carries no fee.')}</p>
      <h2 class="section sec-title">${T('This trip')}</h2>
      <div class="card list" style="margin-top:10px">
        <button class="row" data-act="open" data-dlg="currency" data-for="trip">${flag(t.currency)}<div class="words"><div class="name">${esc(curName(t.currency, tc.name))}</div><div class="detail">${esc(t.currency)} · ${esc(t.name)}</div></div><span class="value">${t.currency === h ? '' : price(r.rate(t.currency, h), h) + ' ' + esc(h)}</span>${icon('chevron', { cls: 'chev' })}</button>
      </div>
      ${t.currency === h ? '' : `
      <h2 class="section sec-title">${T('Rate used')}</h2>
      <div style="margin-top:10px">${seg([{ val: 'live', label: icon('wave') + T('Market') }, { val: 'manual', label: icon('pencil') + T('Your own') }], t.rateMode, 'data-act="rate-mode"')}</div>
      ${t.rateMode === 'manual' ? `<div class="card list" style="margin-top:var(--gap)"><div class="row"><div class="words"><div class="name">${T('1 {cur} in {home}', { cur: esc(t.currency), home: esc(h) })}</div><div class="detail">${T('As your bank quotes it (market {rate})', { rate: price(market, h) })}</div></div><input class="well inline" inputmode="decimal" autocomplete="off" data-num data-target="trip" data-field="manualRate" value="${shown(t.manualRate)}" placeholder="${shown(roundTo(market, h))}" aria-label="${T('Your rate')}"></div></div>` : ''}
      <p class="hint">${t.rateMode === 'manual' ? T("Your rate is used for card payments, with the card fee on top. Cash uses the exchange house's rate below.") : T("Market: the mid-market rate, as Worldly shows it. Card payments add your bank's fee; cash uses the exchange house's rate below.")}</p>`}
      <h2 class="section sec-title">${T('Card fee')}</h2>
      <div class="card list" style="margin-top:10px"><div class="row"><div class="words"><div class="name">${T("Your bank's fee")}</div><div class="detail">${T('Added to card purchases in another currency')}</div></div><input class="well inline" inputmode="decimal" autocomplete="off" data-num data-target="settings" data-field="cardFee" value="${shown(S.settings.cardFee)}" placeholder="0" aria-label="${T('Card fee, percent')}"><span class="suffix">%</span></div></div>
      <h2 class="section sec-title">${T('Cash')}</h2>
      ${cashSection(t)}
      <h2 class="section sec-title">${T('Live data')}</h2>
      <div class="card list" style="margin-top:10px">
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
    return seg([{ val: 'local', label: T('{cur} at home', { cur: esc(cur) }), aria: T('Buy {cur} at home', { cur }) },
      { val: 'usd', label: h === 'USD' ? T('Change there') : T('Dollars'), aria: h === 'USD' ? T('Change dollars into {cur} there', { cur }) : T('Take dollars and change them into {cur} there', { cur }) }],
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
    return `${route ? `<div class="route-wrap" style="margin-top:10px">${route}</div>` : ''}
      <div class="card list"${route ? '' : ' style="margin-top:10px"'}>${rows}
        <button class="row" data-act="open" data-dlg="fees" data-pay="cash">${icon('info', { cls: 'lead' })}<div class="words"><div class="name">${T('How cash and card compare')}</div><div class="detail">${T("Today's rate for 1 {cur} each way", { cur: esc(t.currency) })}</div></div>${icon('chevron', { cls: 'chev' })}</button></div>
      <p class="hint">${route ? T('How you get cash for {name}. ', { name: esc(t.name) }) : ''}${cashNote(t)}</p>`;
  }

  // ---------------------------------------------------------------- dialogs
  function closeBtn(label) { return `<button class="btn lit" data-act="close">${label || T('Done')}</button>`; }
  const stepBtn = (target, field, d, min, max, label, off) => roundBtn(`data-act="step" data-target="${target}" data-field="${field}" data-d="${d}" data-min="${min}" data-max="${max}"`, d < 0 ? 'minus' : 'plus', label, off);

  function dialogContent(t) {
    const d = ui.dialog;
    if (!d) return null;
    const h = home();
    const sec = d.sec ? t.sections[d.sec] : null;
    const s = d.sec ? r.sections[d.sec] : null;
    const cur = s ? s.cur : h;
    const row = s ? s.rows.find((x) => x.key === d.id) : null;
    const result = (math, amount, c) => `<div class="result"><span class="math">${math}</span><span class="fig">${price(amount, c)}</span><span class="unit">${esc(c)}</span></div>`;

    switch (d.type) {
      case 'item': {
        const it = sec.items.find((x) => x.id === d.id);
        if (!it) return null;
        const parts = qtyWords(it, t);
        const amount = it.price * M.quantity(it, t);
        return { title: it.name || T('New cost'), sub: T(catOf(d.sec).name), body: `
          <div class="field"><span class="lbl">${T('What it is')}</span><input class="well text" data-target="item" data-field="name" value="${esc(it.name)}" placeholder="${T('Lunch, museum pass, ferry…')}" maxlength="60" autocomplete="off" enterkeyhint="next"></div>
          <div class="field"><span class="lbl">${T('Price')}</span>${moneyWell(cur, 'data-target="item" data-field="price" enterkeyhint="done"', it.price || null, '0')}</div>
          <div class="field"><span class="lbl">${T("Who it's for")}</span>
            ${seg([{ val: 'group', label: icon('group') + T('The group') }, { val: 'person', label: icon('person') + T('Each person') }], it.who, 'data-act="set" data-target="item" data-field="who"')}</div>
          <div class="field"><span class="lbl">${T('How often')}</span>
            ${seg([{ val: 'once', label: T('Once') }, { val: 'day', label: T('Every day') }, { val: 'night', label: T('Every night') }], it.often, 'data-act="set" data-target="item" data-field="often"')}</div>
          <div class="field"><div class="well stepper"><div class="words"><div class="name">${T('Times')}</div><div class="detail">${it.often === 'once' ? T('How many of it') : it.often === 'day' ? T('How many each day') : T('How many each night')}</div></div>
            ${stepBtn('item', 'count', -1, 1, 99, T('Fewer'), it.count <= 1)}
            <span class="count" data-of="count">${it.count}</span>
            ${stepBtn('item', 'count', 1, 1, 99, T('More'), it.count >= 99)}</div></div>
          ${result(`${price(it.price, cur)} ${esc(cur)}${parts.length ? ' × ' + parts.join(' × ') : T(', once')}`, amount, cur)}
          <div class="actions">${roundBtn('data-act="item-delete"', 'trash', T('Delete this cost'))}${closeBtn()}</div>` };
      }
      case 'flight': {
        const a = M.airlineOf(sec);
        if (d.view === 'airlines') {
          const q = (d.query || '').toLowerCase();
          const list = D.AIRLINES.filter((x) => !q || (x.name + ' ' + x.code + ' ' + x.home + ' ' + homeName(x.home)).toLowerCase().includes(q));
          const rowsHTML = list.map((x) => `<button class="row" data-act="airline" data-val="${x.id}">${flag(x.code, 36)}
              <div class="words"><div class="name">${esc(x.name)}</div><div class="detail">${x.kind === 'low' ? T('Low cost') : T('Full service')} · ${esc(homeName(x.home))}${x.longHaul ? '' : T(' · short-haul only')}</div></div>
              ${sec.airline === x.id ? icon('check', { cls: 'check', w: 2 }) : ''}</button>`).join('');
          return { title: T('Airline'), sub: T('Seat and bag fees follow it'), body: `
            <input class="well search" data-target="ui" data-field="query" value="${esc(d.query || '')}" placeholder="${T('Search')}" autocomplete="off" aria-label="${T('Search airlines')}">
            <div class="picker">${rowsHTML || `<p class="empty">${T('No airline by that name. Choose "Another airline" and type its fees.')}</p>`}
              <button class="row" data-act="airline" data-val="custom"><div class="words"><div class="name">${T('Another airline')}</div><div class="detail">${T('Type its seat and bag prices yourself')}</div></div>${sec.airline === 'custom' ? icon('check', { cls: 'check', w: 2 }) : ''}</button>
            </div>` };
        }
        return { title: T('Flights'), sub: aName(a), body: `
          <button class="well pick" data-act="view" data-view="airlines" aria-label="${T('Change airline')}">${icon('plane', { cls: 'lead' })}<span class="words"><span class="name">${esc(aName(a))}</span><span class="detail">${a.id === 'custom' ? T('Your own seat and bag prices') : `${a.kind === 'low' ? T('Low cost') : T('Full service')} · ${esc(homeName(a.home))} · ${T('tap to change')}`}</span></span>${icon('chevron', { cls: 'chev' })}</button>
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
        return { title: T('Seats'), sub: `${aName(a)} · ${sec.haul === 'long' ? T('long-haul') : T('short-haul')}`, body: `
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
        const bagRow = s.rows.find((x) => x.key === 'bags'), cabinRow = s.rows.find((x) => x.key === 'cabin');
        const amount = bagRow.amount + (cabinRow ? cabinRow.amount : 0);
        const legs = sec.roundTrip ? 2 : 1, most = 2 * t.people;
        // how the bags fall: one each first, then a second each
        const two = bagRow.second, one = bagRow.first - bagRow.second;
        const split = !bagRow.bags ? T('None checked')
          : !two ? T('{people} with one each', { people: plural(one, 'person') })
          : !one ? T('{people} with two each', { people: plural(two, 'person') })
          : T('{two} with two, {one} with one', { two: plural(two, 'person'), one: plural(one, 'person') });
        return { title: T('Bags'), sub: aName(a), body: `
          <div class="field"><span class="lbl">${T('Checked bags, for everyone')}</span><div class="well stepper"><div class="words"><div class="name">${T('Checked bags')}</div><div class="detail">${split}</div></div>
            ${stepBtn('sec', 'bagCount', -1, 0, most, T('One bag fewer'), bagRow.bags <= 0)}
            <span class="count" data-of="bagCount">${bagRow.bags}</span>
            ${stepBtn('sec', 'bagCount', 1, 0, most, T('One more bag'), bagRow.bags >= most)}</div></div>
          <p class="dnote">${T("Bags are shared out one a person first: an airline's dearer second-bag price is only for a person's second bag, so it starts past {people}. Two each at most.", { people: plural(t.people, 'bag') })}</p>
          ${bagRow.first ? `<div class="field"><span class="lbl">${T('First bag, each way')}</span>${moneyWell(cur, 'data-target="sec" data-field="bagFirst" data-nullable', sec.bagFirst, price(b1, cur))}</div>` : ''}
          ${bagRow.second ? `<div class="field"><span class="lbl">${T("A person's second bag, each way")}</span>${moneyWell(cur, 'data-target="sec" data-field="bagSecond" data-nullable', sec.bagSecond, price(b2, cur))}</div>` : ''}
          ${cabinFee > 0 || sec.cabinPrice != null ? `
            <div class="field"><span class="lbl">${T('On board')}</span>${seg([{ val: 'false', label: icon('backpack') + T('Personal item') }, { val: 'true', label: icon('suitcase') + T('Cabin bag') }], String(!!sec.cabin), 'data-act="set" data-type="bool" data-target="sec" data-field="cabin"')}</div>
            ${sec.cabin ? `<div class="field"><span class="lbl">${T('Your price for the cabin bag, each way')}</span>${moneyWell(cur, 'data-target="sec" data-field="cabinPrice" data-nullable', sec.cabinPrice, price(cabinFee, cur))}</div>` : ''}`
          : `<p class="dnote">${T("A cabin bag is included with {airline}'s cheapest fare.", { airline: esc(aName(a)) })}</p>`}
          ${airlineTable(a, sec, cur, true)}
          ${result(amount > 0 ? T('All the bags, each way × {legs}', { legs: legs === 2 ? T('both ways') : T('one way') }) : T('No bag fees'), amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'nights': {
        // the price a night for the trip's people, then for other numbers of people: what the listing shows for each
        const nights = M.stayNights(sec, t), p = D.STAYS[sec.platform], by = sec.byPeople || {};
        const typed = (n) => (by[n] > 0 ? by[n] : null);
        const guess = (n) => { const x = M.nightlyFor(sec, n); return x.price > 0 ? price(x.price, cur) : '0'; };
        const counts = [...new Set([t.people - 1, t.people + 1, t.people + 2, ...Object.keys(by).filter((n) => by[n] > 0).map(Number)])]
          .filter((n) => n >= 1 && n <= 60 && n !== t.people).sort((a, b) => a - b);
        const others = counts.map((n) => `<div class="row"><div class="words"><div class="name">${T('For {people}', { people: plural(n, 'person') })}</div><div class="detail">${typed(n) ? T('Your price') : T('Estimate')}</div></div>
            <input class="well inline" inputmode="decimal" autocomplete="off" data-num data-nullable data-target="byPeople" data-field="${n}" value="${shown(typed(n))}" placeholder="${guess(n)}" aria-label="${T('Price a night, for {people}', { people: plural(n, 'person') })}"></div>`).join('');
        return { title: T('Nights'), sub: T(p.name), body: `
          <div class="field"><span class="lbl">${T('Price a night, for {people}', { people: plural(t.people, 'person') })}</span>${moneyWell(cur, `data-target="byPeople" data-field="${t.people}" data-nullable`, typed(t.people), guess(t.people))}</div>
          <p class="dnote">${esc(T(p.guestNote))}. ${T("The plan uses the price for the trip's people. For other numbers it estimates the way most hosts charge: the price covers {n} guests, and each guest past them adds about {pct} of a night. Type the prices you see to replace the estimates; with two typed, it follows the step between them.", { n: D.GUESTS.included, pct: `${Math.round(D.GUESTS.share * 100)}%` })}</p>
          <div class="field"><span class="lbl">${T('For other numbers of people')}</span><div class="card list by-people">${others}</div></div>
          <div class="field"><div class="well stepper"><div class="words"><div class="name">${T('Nights')}</div><div class="detail">${sec.nights == null ? T("The trip's {nights}", { nights: plural(M.nightsOf(t), 'night') }) : T('Yours · the trip has {nights}', { nights: plural(M.nightsOf(t), 'night') })}</div></div>
            ${stepBtn('sec', 'nights', -1, 0, 365, T('One night fewer'), nights <= 0)}
            <span class="count" data-of="nights">${nights}</span>
            ${stepBtn('sec', 'nights', 1, 0, 365, T('One more night'), nights >= 365)}</div></div>
          ${sec.nights != null ? `<p class="dnote"><button class="btn" style="min-height:34px" data-act="nights-auto">${T("Follow the trip's nights")}</button></p>` : ''}
          ${result(`${row.est ? '~' : ''}${price(row.unit, cur)} ${esc(cur)} × ${plural(nights, 'night')}`, row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'cleaning': {
        const p = D.STAYS[sec.platform];
        const est = M.stayNights(sec, t) > 0 ? M.nightlyFor(sec, t.people).base * p.cleaning : 0;
        return { title: T('Cleaning'), sub: T(p.name), body: `
          <div class="field"><span class="lbl">${T('Cleaning fee, once per stay')}</span>${moneyWell(cur, 'data-target="sec" data-field="cleaning" data-nullable', sec.cleaning, price(est, cur))}</div>
          <p class="dnote">${esc(T(p.cleaningNote))}${p.cleaning ? T(': ~{price} here', { price: `${price(est, cur)} ${esc(cur)}` }) : ''}. ${T("Leave it empty to use the estimate, or type the listing's fee.")}</p>
          ${result(sec.cleaning != null ? T('Your price') : T('Estimate'), row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'service': {
        const p = D.STAYS[sec.platform];
        return { title: T('Service fee'), sub: T(p.name), body: `
          <div class="field"><span class="lbl">${T('Of nights and cleaning')}</span>${pctWell('data-target="sec" data-field="service" data-nullable', sec.service, String(p.service))}</div>
          <p class="dnote">${esc(T(p.serviceNote))}${p.service ? `: ${T("up to {pct}% where it's charged. Some listings already include it in the price; type 0 for those.", { pct: p.service })}` : `. ${T('Type a fee only if your booking shows one.')}`}</p>
          ${result(T('{pct}% of {amount}', { pct: +(row ? row.pct : 0).toFixed(2), amount: `${price(s.rows.filter((x) => x.key === 'nights' || x.key === 'cleaning').reduce((a, x) => a + x.amount, 0), cur)} ${esc(cur)}` }), row ? row.amount : 0, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'taxes': {
        const p = D.STAYS[sec.platform], e = row.estimate;
        return { title: T('Taxes'), sub: T(p.name), body: `
          <div class="field"><span class="lbl">${T('Tax rate, on nights and cleaning')}</span>${pctWell('data-target="sec" data-field="tax" data-nullable', sec.tax, String(+e.pct.toFixed(2)))}</div>
          <div class="field"><span class="lbl">${T('City tax, a person a night')}</span>${moneyWell(cur, 'data-target="sec" data-field="cityTaxNight" data-nullable', sec.cityTaxNight, e.city > 0 ? price(e.city, cur) : '0')}</div>
          <p class="dnote">${e.dest
            ? `${esc(T(e.note))}. ${T("The estimate follows the trip's currency, {cur}; type the rate and the city tax you see to replace it.", { cur: esc(t.currency) })}`
            : `${esc(T(e.note))}, ${T('about {pct}% on average. Many European cities add a city tax of 1 to 10 euros a person a night; type it if you know it.', { pct: e.pct })}`}</p>
          ${result(`${+row.pct.toFixed(2)}%${row.cityTax > 0 ? T(' + city tax') : ''}`, row.amount, cur)}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'foodService': {
        return { title: T('Service and tips'), sub: T('Food & drink'), body: `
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
          return `<button class="row" data-act="choose-cur" data-val="${c.code}">${flag(c.code)}
            <div class="words"><div class="name">${esc(curName(c.code, c.name))}</div><div class="detail">${c.code}</div></div>
            <span class="value">${c.code === h || !isFinite(v) ? '' : price(v, h) + ' ' + esc(h)}</span>
            ${curNow === c.code ? icon('check', { cls: 'check', w: 2 }) : ''}</button>`;
        }).join('');
        return { title: forTrip ? T('Trip currency') : T('Home currency'), sub: forTrip ? T('What you pay in there') : T('What totals add up in'), body: `
          <input class="well search" data-target="ui" data-field="query" value="${esc(d.query || '')}" placeholder="${T('Search')}" autocomplete="off" aria-label="${T('Search currencies')}">
          <div class="picker">${rowsHTML || `<p class="empty">${T('No currency by that name.')}</p>`}</div>` };
      }
      case 'trip':
        return { title: T('Trip'), sub: `${plural(t.days, 'day')} · ${plural(t.people, 'person')}`, body: `
          <div class="field"><span class="lbl">${T('Name')}</span><input class="well text" data-target="trip" data-field="name" value="${esc(t.name)}" maxlength="40" autocomplete="off" placeholder="${T('Where to?')}" enterkeyhint="done"></div>
          <div class="actions">
            <button class="btn" data-act="dup-trip" data-id="${esc(t.id)}">${icon('copy')}${T('Duplicate')}</button>
            <button class="btn" data-act="ask-delete" data-id="${esc(t.id)}">${icon('trash')}${T('Delete')}</button>
          </div>
          <div class="actions" style="margin-top:10px">${closeBtn()}</div>` };
      case 'delete': {
        const victim = S.trips.find((x) => x.id === d.id);
        if (!victim) return null;
        return { title: T('Delete trip'), sub: victim.name, body: `
          <p class="dlg-text">${T('{name} and all its costs will be gone from this device.', { name: esc(victim.name) })}</p>
          <div class="actions"><button class="btn" data-act="close">${T('Keep it')}</button><button class="btn lit" data-act="delete-trip" data-id="${esc(victim.id)}">${T('Delete')}</button></div>` };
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
          return { title: T('Card fee'), sub: T('What paying by card abroad costs'), body: `
            <div class="explain"><div class="ex on"><span class="lbl">${icon('card')}${T('Card fee')}</span>
              <p>${T('Paying by card abroad, your bank converts at about the market rate and adds its foreign transaction fee, usually 1–3% (some cards charge nothing). If a shop or ATM offers to charge you in your own currency, say no: their rate is usually worse.')}</p></div></div>
            ${compare}
            <p class="dnote">${T("Set your bank's fee on the Rates page. It only applies to card payments in {cur}; payments in {home} cost nothing extra.", { cur: foreign ? cur : T('another currency'), home: esc(h) })}</p>
            <div class="actions">${closeBtn()}</div>` };
        }
        const route = cashRouteSeg(t);
        return { title: T('Cash rate'), sub: foreign ? T('What {cur} in cash costs you', { cur }) : T('What cash costs you'), body: `
          <div class="explain"><div class="ex on"><span class="lbl">${icon('cash')}${c.route === 'usd' ? T('Dollars, changed there') : T("The exchange house's rate")}</span>
            <p>${c.route === 'usd'
              ? T('You buy dollars at home and change them into {cur} there. Type what a dollar costs at home and how many {cur} it gets you there (the "buy" rate for dollars on their board).', { cur })
              : T('Exchange houses sell cash for a little more than the market rate and keep the difference. Type the rate on their board (the "sell" rate{for}), and every section paid in cash uses it.', { for: foreign ? T(' for {cur}', { cur }) : '' })}</p></div></div>
          ${route ? `<div class="route-wrap">${route}</div>` : ''}
          ${foreign ? `<div class="estimates rates-in">${cashRows(t)}</div>` : ''}
          ${compare}
          <div class="actions">${closeBtn()}</div>` };
      }
      case 'backup-failed':
        return { title: T("Couldn't back up"), sub: T('Google Drive'), body: `<p class="dlg-text">${esc(d.text)}</p><div class="actions"><button class="btn" data-act="quick-settings">${T('Backup settings')}</button>${closeBtn(T('OK'))}</div>` };
      case 'message':
        return { title: d.title, sub: d.sub || '', body: `<p class="dlg-text">${esc(d.text)}</p><div class="actions">${closeBtn(T('OK'))}</div>` };
      case 'restore': {
        const when = d.info.exported ? new Date(d.info.exported) : null;
        return { title: T('Restore this backup?'), sub: T('From Google Drive'), body: `
          <p class="dlg-text">${T('It replaces the trips on this phone with the backup\'s {trips}: {names}.', { trips: plural(d.info.trips, 'trip'), names: esc(d.info.names.join(', ')) })}${when && isFinite(when) ? ' ' + T('Made {when}.', { when: esc(when.toLocaleString(I.lang === 'es' ? 'es-CO' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })) }) : ''}</p>
          <div class="actions"><button class="btn" data-act="close">${T('Cancel')}</button><button class="btn lit" data-act="restore-go">${T('Restore')}</button></div>` };
      }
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
    placeFrames();
    watchParts();
  }

  function renderTabs() {
    const tabs = [['plan', 'Plan'], ['summary', 'Summary'], ['trips', 'Trips'], ['rates', 'Rates']];
    morph($('#tabbar'), `<div class="tabbar-inner">${tabs.map(([id, name]) =>
      `<button role="tab" class="tab-${id}" data-act="tab" data-tab="${id}" aria-selected="${ui.tab === id}" aria-controls="page-${id}">${icon(id)}<span>${T(name)}</span></button>`).join('')}<span class="glide" data-key="glide" aria-hidden="true"></span></div>`);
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
      MO.pageIn($('.dialog', layer), 0);
      const first = ui.dialog.focus && $(ui.dialog.focus, layer);
      requestAnimationFrame(() => (first || $('.dialog', layer)).focus({ preventScroll: true }));
    }
  }

  // ---------------------------------------------------------------- motion
  /** The plan's total starts up: the figure counts up, the bar of where the money goes lights up from the left. */
  const bootHero = () => MO.total($('#page-plan .trip-total'), money);
  /** What one more day and one more person add count up, and the bar of before you go and while you're there lights up. */
  const summaryIn = (root) => MO.summary(root, money);
  /** What a page does as it comes into view, after rising. */
  function arrive(tab) {
    if (tab === 'plan') bootHero();
    if (tab === 'summary') summaryIn($('#page-summary'));
  }
  /** Moving to another page: it rises from the bottom, a light opens along the top and glides along the tab bar. */
  function goTo(tab, from) {
    const order = tabOrder();
    MO.pageIn($('#page-' + tab));
    const btn = $(`#tabbar [data-tab="${tab}"]`);
    if (btn && from !== tab) {
      const box = btn.getBoundingClientRect();
      MO.navigate($('#nav-sweep'), $('#tabbar .glide'), Math.max(0, order.indexOf(from)), order.indexOf(tab), order.length, (box.left + box.width / 2) / window.innerWidth);
    }
    arrive(tab);
  }
  // each section's parts light up once as they come into view, and again for each trip opened
  let litParts = new WeakSet();
  const partsIO = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting || litParts.has(e.target)) continue;
      litParts.add(e.target);
      partsIO.unobserve(e.target);
      MO.ignite(e.target.children, 120, 80, 640); // done within 1.2 s, with five parts or six
    }
  }) : null;
  function watchParts() {
    if (!partsIO) return;
    for (const p of $$('.parts')) if (!litParts.has(p)) partsIO.observe(p);
  }
  function relightParts() {
    if (!partsIO) return;
    litParts = new WeakSet();
    partsIO.disconnect();
    watchParts();
  }
  /** A stepped number rolls up into place. */
  function rollValue(field) {
    const v = $(`#layer:not([hidden]) [data-of="${field}"]`) || $(`[data-of="${field}"]`);
    MO.roll(v);
  }

  // ---------------------------------------------------------------- changes
  function changed() { S.touch(trip()); render(); }

  /** Re-prices a section in another currency at the trip's rate, so its value holds (only the fee changes). */
  function convertSection(sec, from, to, rateFn) {
    const k = (rateFn || r.rate)(from, to);
    if (!(k > 0) || from === to) return;
    for (const it of sec.items) it.price = roundTo(it.price * k, to);
    for (const f of ['seatPrice', 'bagFirst', 'bagSecond', 'cabinPrice', 'nightly', 'cleaning', 'cityTaxNight']) if (sec[f] != null && sec[f] !== 0) sec[f] = roundTo(sec[f] * k, to);
    for (const n of Object.keys(sec.byPeople || {})) if (sec.byPeople[n] > 0) sec.byPeople[n] = roundTo(sec.byPeople[n] * k, to);
  }

  function targetOf(el) {
    const t = trip(), d = ui.dialog;
    switch (el.dataset.target) {
      case 'trip': return t;
      case 'settings': return S.settings;
      case 'ui': return d;
      case 'sec': return t.sections[el.dataset.sec || (d && d.sec)];
      case 'item': { const sec = d && t.sections[d.sec]; return sec && sec.items.find((x) => x.id === d.id); }
      // a stay's price a night for a number of people (the field is the number)
      case 'byPeople': { const sec = d && t.sections[d.sec]; if (!sec) return null; if (!sec.byPeople) sec.byPeople = {}; return sec.byPeople; }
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
    if (!obj) return false;
    const f = el.dataset.field, min = +el.dataset.min, max = +el.dataset.max;
    let cur = obj[f];
    if (f === 'nights' && cur == null) cur = M.stayNights(obj, trip());
    // from the value as shown, held to its range (a bag count past two a person, after people go, shows as that most)
    const next = Math.max(min, Math.min(max, Math.max(min, Math.min(max, +cur || 0)) + +el.dataset.d));
    if (next === obj[f]) return false;
    obj[f] = next;
    changed();
    return true;
  }

  /** Opens a trip on the plan: the plan rises, and its display starts up. */
  function openOnPlan(id, tap) {
    const from = ui.tab;
    if (id) S.open(id);
    ui.tab = 'plan'; ui.scroll.plan = 0;
    render(); window.scrollTo(0, 0); centreChip(false);
    relightParts();
    MO.at(tap, () => {
      goTo('plan', from);
      if (wideMQ.matches) summaryIn($('#side'));
    });
  }

  /*
   * When a tap began: the moment the finger touched the control, not the click, which comes when it lifts (a tenth of
   * a second later on a phone), so the start-ups end when they should counting from the touch. A press held longer, a
   * swipe or a key times from its event.
   */
  let touch = null;
  document.addEventListener('pointerdown', (e) => { touch = e.isPrimary ? { t: e.timeStamp, el: e.target } : null; }, true);
  function tappedAt(el, e) {
    const t = e && e.timeStamp > 0 ? e.timeStamp : performance.now();
    if (e && e.type === 'click' && touch && el.contains(touch.el) && t - touch.t >= 0 && t - touch.t <= 300) return touch.t;
    return t;
  }

  function act(el, e) {
    const a = el.dataset.act, t = trip();
    // when the tap happened: the motion it starts is timed from then, however long the redraw takes
    const tap = tappedAt(el, e);
    switch (a) {
      case 'tab': {
        const to = el.dataset.tab, from = ui.tab;
        if (from === to) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
        ui.scroll[from] = window.scrollY;
        ui.tab = to;
        render();
        window.scrollTo(0, ui.scroll[to] || 0);
        MO.at(tap, () => goTo(to, from));
        if (to === 'rates') R.refresh(home(), liveCurrencies(), false);
        return;
      }
      case 'display': {
        S.settings.display = el.dataset.val;
        S.save(); render();
        const box = $('#page-plan .trip-total');
        MO.at(tap, () => {
          MO.countUp($('.tt-fig', box), money, 0, 700);
          for (const v of $$('.tt-val', box)) MO.countUp(v, money, 0, 700);
        });
        return;
      }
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
        changed();
        return;
      }
      case 'step':
        if (e && e.detail !== 0 && e.type === 'click' && holdFired) return; // the hold already stepped
        if (step(el)) rollValue(el.dataset.field);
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
        changed();
        return;
      case 'add-item': {
        const sec = t.sections[el.dataset.sec];
        const it = D.item('', 0, 'person', 'once');
        sec.items.push(it);
        openDialog({ type: 'item', sec: el.dataset.sec, id: it.id, isNew: true, focus: 'input[data-field="name"]' }, el);
        return;
      }
      case 'item-delete': {
        const d = ui.dialog, sec = t.sections[d.sec];
        sec.items = sec.items.filter((x) => x.id !== d.id);
        ui.dialog = null;
        changed();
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
        changed();
        R.refresh(home(), liveCurrencies(), false);
        return;
      }
      case 'rate-mode':
        t.rateMode = el.dataset.val;
        if (t.rateMode === 'manual' && !(t.manualRate > 0)) t.manualRate = roundTo(R.rate(t.currency, home()), home());
        changed();
        return;
      case 'open-trip':
        openOnPlan(el.dataset.id, tap);
        return;
      case 'switch-trip': {
        if (el.dataset.id === S.active.id) return;
        S.open(el.dataset.id);
        render();
        window.scrollTo(0, 0);
        centreChip(true);
        relightParts();
        const page = $('#page-' + ui.tab);
        MO.glint($('.strip-frame', page));
        MO.at(tap, () => {
          MO.rise(Array.from(page.children).slice(2, 10), 60);
          arrive(ui.tab);
          if (wideMQ.matches) summaryIn($('#side'));
        });
        return;
      }
      case 'dup-trip': {
        const copy = S.duplicate(el.dataset.id);
        ui.dialog = null;
        if (copy) S.open(copy.id);
        render();
        return;
      }
      case 'ask-delete':
        openDialog({ type: 'delete', id: el.dataset.id }, el);
        return;
      case 'delete-trip':
        S.remove(el.dataset.id);
        ui.dialog = null;
        render();
        return;
      case 'new-trip':
        S.add(D.blankTrip(home(), trip().currency, T));
        openOnPlan(null, tap);
        openDialog({ type: 'trip', focus: 'input[data-field="name"]' });
        return;
      case 'export': {
        const name = `trips-${new Date().toISOString().slice(0, 10)}.json`;
        if (window.TripAndroid) { // the Android app saves through the system's file picker
          window.TripAndroid.save(name, S.exportJSON());
          return;
        }
        const blob = new Blob([S.exportJSON()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = name;
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        return;
      }
      case 'import':
        $('#import-file').click();
        return;
      case 'restore-go': {
        const text = ui.dialog && ui.dialog.text;
        ui.dialog = null;
        if (!text) return;
        S.restore(text);
        render();
        openDialog({ type: 'message', title: T('Restored'), text: T('Every trip from the backup is on this phone now.') });
        R.refresh(home(), liveCurrencies(), false);
        return;
      }
      // Google Drive backups, run by the Android app (TripAndroid); it calls TripApp.backupChanged() as things change
      case 'backup-connect': window.TripAndroid.backupConnect(); render(); return;
      case 'backup-disconnect': window.TripAndroid.backupDisconnect(); render(); return;
      case 'backup-freq': { const st = backupState(); if (st) window.TripAndroid.backupSet(el.dataset.val, st.wifiOnly); S.saveNow(); render(); return; }
      case 'backup-net': { const st = backupState(); if (st) window.TripAndroid.backupSet(st.frequency, el.dataset.val === 'wifi'); render(); return; }
      case 'backup-now': S.saveNow(); window.TripAndroid.backupNow(); render(); return;
      // Back up now, from a page's head (backupBtn): Drive in the Android app, its settings until it is connected, a
      // backup file in a browser
      case 'quick-backup': {
        const st = backupState(), as = (data) => act({ dataset: data, contains: (n) => el.contains(n) }, e);
        if (!st) return as({ act: 'export' });
        if (!st.connected) { ui.scroll.trips = 0; return as({ act: 'tab', tab: 'trips' }); }
        if (st.busy || ui.quick) return;
        S.saveNow(); window.TripAndroid.backupNow();
        const q = ui.quick = { since: Date.now() };
        q.timer = setTimeout(() => { followQuick(); render(); }, 6500);
        render();
        return;
      }
      case 'quick-settings': closeDialog(); ui.scroll.trips = 0; return act({ dataset: { act: 'tab', tab: 'trips' }, contains: (n) => el.contains(n) }, e);
      case 'backup-restore': window.TripAndroid.backupRestore(); render(); return;
      case 'refresh':
        R.refresh(home(), liveCurrencies(), true);
        renderPill();
        return;
      case 'close':
        closeDialog();
        return;
    }
  }

  function liveCurrencies() { return Array.from(new Set(S.trips.map((t) => t.currency).concat(['USD']))); }

  // ---------------------------------------------------------------- events
  /*
   * A light tick under the finger as a button or a switch answers: 'tap' for a button, 'switch' for a switch's lit
   * frame moving, 'step' for each repeat of a held stepper. In the app it is the phone's own touch feedback, so it
   * follows its touch-feedback setting; in a browser that can vibrate, the shortest buzz.
   */
  function feel(kind) {
    try {
      if (window.TripAndroid && window.TripAndroid.feel) window.TripAndroid.feel(kind);
      else if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(kind === 'tap' ? 8 : 5);
    } catch (err) { /* nothing to vibrate with */ }
  }
  /** The tick for a tap on `el`, unless the tap changes nothing: a switch's choice or the open trip, tapped again. */
  function feelTap(el, e) {
    const sw = el.closest('.seg');
    if ((sw || el.dataset.act === 'switch-trip') && el.getAttribute('aria-pressed') === 'true') return;
    if (el.dataset.act === 'step' && holdFired && e.detail !== 0) return; // the hold has ticked already
    feel(sw ? 'switch' : 'tap');
  }

  let holdTimer = 0, holdFired = false;
  let swallowClick = false; // the click that ends a swipe across a switch
  document.addEventListener('click', (e) => {
    if (swallowClick) { swallowClick = false; e.preventDefault(); return; }
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (el.closest('.layer') === null && ui.dialog && el.dataset.act !== 'close') return;
    feelTap(el, e);
    const round = e.target.closest('.btn.round');
    if (round && !round.disabled) MO.ring(round);
    const sw = el.closest('.seg');
    act(el, e);
    if (sw && sw.isConnected) MO.glint($('.seg-pill', sw));
  });

  // a switch can be swiped across: the lit frame moves one place towards the swipe
  let swipe = null;
  document.addEventListener('pointerdown', (e) => {
    const sw = e.target.closest && e.target.closest('.seg');
    swipe = sw && e.isPrimary ? { sw, x: e.clientX, y: e.clientY } : null;
  });
  document.addEventListener('pointerup', (e) => {
    if (!swipe) return;
    const { sw, x, y } = swipe;
    swipe = null;
    const dx = e.clientX - x;
    if (Math.abs(dx) < 24 || Math.abs(dx) < Math.abs(e.clientY - y)) return;
    const btns = $$('button', sw), at = btns.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
    const next = btns[Math.max(0, Math.min(btns.length - 1, at + (dx > 0 ? 1 : -1)))];
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 350);
    if (!next || next === btns[at] || next.disabled || (ui.dialog && !sw.closest('.layer'))) return;
    feel('switch');
    act(next, e);
    if (sw.isConnected) MO.glint($('.seg-pill', sw));
  });
  document.addEventListener('pointercancel', () => { swipe = null; });

  // steppers repeat while held
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-act="step"]');
    if (!el || el.disabled || e.button !== 0) return;
    holdFired = false;
    clearTimeout(holdTimer);
    const again = (delay) => { holdTimer = setTimeout(() => { holdFired = true; const live = document.querySelector(`[data-act="step"][data-field="${el.dataset.field}"][data-d="${el.dataset.d}"]`); if (live && !live.disabled && step(live) !== false) { feel('step'); again(70); } }, delay); };
    again(420);
  });
  const stopHold = () => clearTimeout(holdTimer); // holdFired stays set so the click that ends a hold doesn't step again
  document.addEventListener('pointerup', stopHold);
  document.addEventListener('pointercancel', stopHold);

  // a typed comma is the decimal point (thousands' commas are put in for you)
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

  $('#import-file').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const n = S.importJSON(await file.text());
      render();
      openDialog({ type: 'message', title: T('Imported'), sub: file.name, text: T('{trips} added to this device.', { trips: plural(n, 'trip') }) });
      R.refresh(home(), liveCurrencies(), false);
    } catch (err) {
      openDialog({ type: 'message', title: T("Couldn't import"), sub: file.name, text: T("That file isn't a trip backup. Save one on the Trips page and try it again.") });
    }
  });

  wideMQ.addEventListener('change', render);
  window.addEventListener('resize', placeFrames);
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
  placeFrames();
  MO.pageIn($('#page-' + ui.tab));
  arrive(ui.tab);
  if (wideMQ.matches) summaryIn($('#side'));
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
  window.TripApp = {
    render, ui, back,
    /** The Android app's Drive backup changed state (connected, backed up, failed). */
    backupChanged() { followQuick(); render(); },
    /** A backup fetched from Google Drive, to ask about before it replaces the trips here. */
    restoreFrom(text) { askRestore(text); },
  };
})();
