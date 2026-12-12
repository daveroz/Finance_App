/*
 * The trip's arithmetic, as the workbook's Trip tab does it (without its instalment columns):
 *
 *   amount     = unit price x quantity, the quantity from who pays (the group, or each person) and how often
 *                (once, every day, every night: nights are days - 1), times a count
 *   in pesos   = local purchases as they are; by card abroad, the market rate plus your bank's international
 *                card fee; in cash abroad, the rate the exchange house quotes (or, for dollars changed there,
 *                what a dollar costs at home over what it gets there)
 *   food       = its items plus service (the tab's 10% "Service Fee")
 *   flights    = fares plus the chosen airline's seat and bag fees; stays = nights (at the price a night for the
 *                trip's number of people, as a listing changes its price with the guests) plus the platform's
 *                cleaning, guest fee and taxes
 *
 * Pure functions, no DOM: rates come in as rate(from, to). Loaded by the page and by Node's tests.
 */
(function (root) {
  const D = root.TripData || (typeof require !== 'undefined' ? require('./data.js') : null);

  const nightsOf = (t) => Math.max(0, (t.days || 0) - 1);
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);

  /** How many times an item is bought: count x (people, if each person) x (days or nights, if it repeats). */
  function quantity(it, trip) {
    const who = it.who === 'person' ? Math.max(0, trip.people || 0) : 1;
    const often = it.often === 'day' ? Math.max(0, trip.days || 0) : it.often === 'night' ? nightsOf(trip) : 1;
    return Math.max(0, num(it.count)) * who * often;
  }

  /** The currency a section is priced in. */
  function sectionCurrency(sec, trip, settings) {
    return sec.currency === 'foreign' ? trip.currency : settings.home;
  }

  /** True when a section's purchases are in another currency than home (a card fee, or the exchange house's rate for cash). */
  function isForeign(sec, trip, settings) {
    return sectionCurrency(sec, trip, settings) !== settings.home;
  }

  /** The card fee setting as a fraction, the default when it was never set. */
  const feeOf = (settings, k) => num(settings[k] != null ? settings[k] : D.DEFAULT_SETTINGS[k]) / 100;
  const pos = (v) => (typeof v === 'number' && isFinite(v) && v > 0 ? v : null);

  /**
   * How the trip's cash is bought: 'local' (its currency, from an exchange house at home) or 'usd' (dollars at
   * home, changed into its currency there). Dollars only make a difference when the trip's currency isn't one of
   * them already and isn't home.
   */
  function cashRoute(trip, settings) {
    return trip.cashVia === 'usd' && trip.currency !== 'USD' && trip.currency !== settings.home ? 'usd' : 'local';
  }

  /**
   * What cash costs, from the rates the exchange houses quote, as typed for the trip:
   *   local: cashRate  = home currency for 1 of the trip's (what the exchange house at home sells it for)
   *   usd:   usdRate   = home currency for 1 dollar at home (none needed when home is dollars), and
   *          usdThere  = the trip's currency an exchange house there gives for 1 dollar
   * so 1 of the trip's currency costs cashRate, or usdRate / usdThere. A rate not typed yet is the market's
   * (`rate`), and `set` says whether every rate the route needs was typed.
   */
  function cashOf(trip, settings, rate) {
    const home = settings.home, cur = trip.currency, route = cashRoute(trip, settings);
    const market = rate(cur, home);
    if (route === 'usd') {
      const usdHome = home === 'USD' ? 1 : pos(trip.usdRate) || rate('USD', home);
      const there = pos(trip.usdThere) || rate('USD', cur);
      return { route, market, usdHome, there, rate: usdHome / there,
        set: (home === 'USD' || pos(trip.usdRate) != null) && pos(trip.usdThere) != null };
    }
    const own = pos(trip.cashRate);
    return { route, market, rate: own || market, set: own != null };
  }

  /** The card fee as a fraction: none at home, the bank's fee abroad. (Cash has no fee: it has its own rate.) */
  function payFee(sec, trip, settings) {
    if (!isForeign(sec, trip, settings) || sec.pay === 'cash') return 0;
    return feeOf(settings, 'cardFee');
  }

  function airlineOf(sec) {
    if (sec.airline === 'custom') return { id: 'custom', name: 'Another airline', kind: 'full', home: '', longHaul: true,
      fees: { seat: [0, 0], extra: [0, 0], bag1: [0, 0], bag2: [0, 0], cabin: [0, 0] } };
    return D.AIRLINE[sec.airline] || D.AIRLINES[0];
  }

  /** The airline's fee for `what`, USD per person, on this route (a short-haul-only carrier uses its short fee). */
  function airlineFee(airline, what, haul) {
    const f = airline.fees[what] || [0, 0];
    return haul === 'long' && airline.longHaul ? f[1] : f[0];
  }

  /**
   * The trip's checked bags shared out among its people, one each first, then a second each: how many are a
   * person's first bag and how many a second. A count past two a person is held to two each.
   */
  function bagsOf(sec, people) {
    const count = Math.max(0, Math.min(2 * Math.max(0, people), Math.round(num(sec.bagCount))));
    const first = Math.min(count, people);
    return { count, first, second: count - first };
  }

  /** Rows of the flights section: its own items (the fares), then seats, checked bags and the cabin bag. */
  function flightRows(sec, trip, cur, rate) {
    const people = Math.max(0, trip.people || 0);
    const legs = sec.roundTrip ? 2 : 1;
    const flights = legs * (1 + Math.max(0, sec.stops || 0)); // every take-off needs a seat
    const a = airlineOf(sec);
    const usd = rate('USD', cur);
    const est = (what) => airlineFee(a, what, sec.haul) * usd;
    const rows = [];

    const seatEach = sec.seat === 'none' ? 0 : sec.seatPrice != null ? sec.seatPrice : est(sec.seat === 'extra' ? 'extra' : 'seat');
    rows.push({ key: 'seats', kind: 'seats', name: 'Seats', unit: seatEach, qty: flights * people, flights,
      amount: seatEach * flights * people, est: sec.seat !== 'none' && sec.seatPrice == null });

    // checked bags for the whole trip, shared out one a person first: an airline charges its dearer second-bag price
    // only for a person's second bag, so only the bags past the number of people are second bags (two each at most)
    const bags = bagsOf(sec, people);
    const firstEach = sec.bagFirst != null ? sec.bagFirst : est('bag1');
    const secondEach = sec.bagSecond != null ? sec.bagSecond : est('bag2');
    const bagWay = bags.first * firstEach + bags.second * secondEach;
    rows.push({ key: 'bags', kind: 'bags', name: 'Checked bags', bags: bags.count, first: bags.first, second: bags.second, firstEach, secondEach,
      unit: bagWay, qty: legs, legs, amount: bagWay * legs,
      est: (bags.first > 0 && sec.bagFirst == null) || (bags.second > 0 && sec.bagSecond == null) });

    const cabinFee = airlineFee(a, 'cabin', sec.haul);
    if (cabinFee > 0 || sec.cabinPrice != null) {
      const cabinEach = sec.cabin ? (sec.cabinPrice != null ? sec.cabinPrice : cabinFee * usd) : 0;
      rows.push({ key: 'cabin', kind: 'cabin', name: 'Cabin bag', unit: cabinEach, qty: legs * people, legs,
        amount: cabinEach * legs * people, est: !!sec.cabin && sec.cabinPrice == null });
    }
    return rows;
  }

  /** Nights of the stay: as set, or the trip's days - 1. */
  function stayNights(sec, trip) {
    return sec.nights != null ? Math.max(0, sec.nights) : nightsOf(trip);
  }

  /**
   * The price a night for so many people. A listing's price a night changes with the number of guests searched for
   * (Airbnb's does; rooms elsewhere are priced for their guests too), so a stay keeps the price typed for each
   * number of people (byPeople). For a number not typed, an estimate: between two typed prices, the line between
   * them; past the largest of two or more, their last step again. Otherwise (one price typed, or fewer people than
   * the smallest typed) the way most hosts charge (D.GUESTS): the price covers 2 guests and each guest past them adds
   * 10% of it. With none typed, the one price a night (nightly, as older trips had it) is for any number.
   * `base` is the listing's own price, for the fewest people typed: what its cleaning estimate goes by.
   */
  function nightlyFor(sec, people) {
    const known = Object.entries(sec.byPeople || {}).map(([n, v]) => [Math.round(+n), num(v)])
      .filter(([n, v]) => n >= 1 && v > 0).sort((a, b) => a[0] - b[0]);
    if (!known.length) { const v = Math.max(0, num(sec.nightly)); return { price: v, est: false, typed: false, base: v }; }
    const lo = known[0], hi = known[known.length - 1], base = lo[1];
    const hit = known.find(([n]) => n === people);
    if (hit) return { price: hit[1], est: false, typed: true, base };
    // the usual host's charge, from a typed price: what n people pay against what the typed number pays
    const rule = ([n0, v0]) => v0 * guestFactor(people) / guestFactor(n0);
    if (people < lo[0]) return { price: rule(lo), est: true, typed: false, base };
    if (people > hi[0]) {
      if (known.length < 2) return { price: rule(hi), est: true, typed: false, base };
      const a = known[known.length - 2], step = (hi[1] - a[1]) / (hi[0] - a[0]);
      return { price: Math.max(0, hi[1] + step * (people - hi[0])), est: true, typed: false, base };
    }
    const i = known.findIndex(([n]) => n > people), a = known[i - 1], b = known[i];
    return { price: a[1] + (b[1] - a[1]) * (people - a[0]) / (b[0] - a[0]), est: true, typed: false, base };
  }

  /** What a stay costs for n people against its price for the guests it covers: 1, plus 10% for each guest past 2. */
  function guestFactor(n) {
    return 1 + D.GUESTS.share * Math.max(0, n - D.GUESTS.included);
  }

  /**
   * The taxes a stay's destination adds, estimated from the trip's currency (D.STAY_TAXES): a rate on nights and
   * cleaning, a city tax a person a night (in cur) and what they are. Visitors from abroad, on a trip in a currency
   * that isn't the home one, pay the visitors' rate where there is one. An unlisted currency keeps the platform's.
   */
  function stayTax(sec, trip, settings, cur, rate) {
    const p = D.STAYS[sec.platform] || D.STAYS.airbnb;
    const d = D.STAY_TAXES[trip.currency];
    if (!d) return { pct: p.tax, city: 0, note: p.taxNote, dest: false };
    const visitor = !!(settings && settings.home) && trip.currency !== settings.home && d.visitors != null;
    const city = d.city && rate ? d.city * (trip.currency === cur ? 1 : rate(trip.currency, cur)) : 0;
    return { pct: visitor ? d.visitors : d.pct, city, note: visitor ? d.visitorNote : d.note, dest: true };
  }

  /** Rows of the stays section: nights, cleaning (once), the platform's guest fee, and taxes. */
  function stayRows(sec, trip, settings, cur, rate) {
    const p = D.STAYS[sec.platform] || D.STAYS.airbnb;
    const nights = stayNights(sec, trip);
    const people = Math.max(0, trip.people || 0);
    const night = nightlyFor(sec, people), nightly = night.price;
    const stay = nightly * nights;
    // a host's cleaning fee doesn't change with the guests: the estimate goes by the listing's own price
    const cleaning = sec.cleaning != null ? Math.max(0, sec.cleaning) : nights > 0 ? night.base * p.cleaning : 0;
    const servicePct = sec.service != null ? sec.service : p.service;
    const tax = stayTax(sec, trip, settings, cur, rate);
    const taxPct = sec.tax != null ? sec.tax : tax.pct;
    const cityEach = sec.cityTaxNight != null ? Math.max(0, num(sec.cityTaxNight)) : tax.city;
    const base = stay + cleaning;
    const service = base * servicePct / 100;
    const cityTax = cityEach * Math.max(0, trip.people || 0) * nights;
    const taxes = base * taxPct / 100 + cityTax;
    const rows = [
      { key: 'nights', kind: 'nights', name: 'Nights', unit: nightly, people, qty: nights, amount: stay, est: night.est },
      { key: 'cleaning', kind: 'cleaning', name: 'Cleaning', amount: cleaning, est: sec.cleaning == null && cleaning > 0, platform: p },
    ];
    if (servicePct > 0 || sec.service != null) rows.push({ key: 'service', kind: 'service', name: 'Service fee', pct: servicePct, amount: service, est: sec.service == null, platform: p });
    rows.push({ key: 'taxes', kind: 'taxes', name: 'Taxes', pct: taxPct, cityTax, cityEach, amount: taxes, platform: p, estimate: tax,
      est: (sec.tax == null && taxPct > 0) || (sec.cityTaxNight == null && cityEach > 0) });
    return rows;
  }

  /**
   * Everything about a trip, from its inputs, the settings ({home, cardFee}) and rate(from, to), which gives
   * units of `to` per one `from` (NaN when unknown). Amounts are in each section's currency until `home`.
   */
  function compute(trip, settings, rateFn) {
    const home = settings.home;
    const rate = (from, to) => {
      if (from === to) return 1;
      if (trip.rateMode === 'manual' && trip.manualRate > 0 && trip.currency !== home) {
        // the trip's own rate between its currency and home; anything else goes through home at market
        const m = trip.manualRate;
        const toHome = (c) => (c === home ? 1 : c === trip.currency ? m : rateFn(c, home));
        return toHome(from) / toHome(to);
      }
      return rateFn(from, to);
    };

    const cash = cashOf(trip, settings, rate);
    const sections = {};
    let totalHome = 0;
    for (const cat of D.CATEGORIES) {
      const sec = trip.sections[cat.id];
      const cur = sectionCurrency(sec, trip, settings);
      let rows = [];
      if (cat.id === 'flights') rows = rows.concat(flightRows(sec, trip, cur, rate));
      if (cat.id === 'stays') rows = rows.concat(stayRows(sec, trip, settings, cur, rate));
      const items = (sec.items || []).map((it) => {
        const qty = quantity(it, trip);
        return { key: it.id, kind: 'item', item: it, name: it.name, unit: num(it.price), qty, amount: num(it.price) * qty, est: false };
      });
      // flights: the fares first; elsewhere the platform's rows come first and extras after
      rows = cat.id === 'flights' ? items.concat(rows) : rows.concat(items);
      if (cat.id === 'food') {
        const base = items.reduce((s, r) => s + r.amount, 0);
        const pct = Math.max(0, num(sec.service));
        rows.push({ key: 'service', kind: 'foodService', name: 'Service and tips', pct, amount: base * pct / 100, est: false });
      }
      const subtotal = rows.reduce((s, r) => s + r.amount, 0);
      const toHome = rate(cur, home);
      const market = subtotal * toHome; // at the market rate
      const cashAbroad = cur !== home && sec.pay === 'cash';
      // cash at the exchange house's rate; card at the market plus the bank's fee. `fee` is the cost over the market
      const fee = cashAbroad ? (toHome > 0 ? cash.rate / toHome - 1 : 0) : payFee(sec, trip, settings);
      const inHome = cashAbroad ? subtotal * cash.rate : market * (1 + fee);
      sections[cat.id] = { id: cat.id, cat, cur, rows, subtotal, fee, rate: toHome, market, feeHome: inHome - market, home: inHome,
        foreign: cur !== home, pay: sec.pay, cashRate: cashAbroad ? cash.rate : null };
      totalHome += inHome;
    }

    const shares = D.CATEGORIES.map((c) => ({ id: c.id, home: sections[c.id].home,
      share: totalHome > 0 ? sections[c.id].home / totalHome : 0 }));

    // what's paid how: card or cash, in which currency (the amount in that currency, and what it costs at home)
    const payments = [];
    for (const c of D.CATEGORIES) {
      const s = sections[c.id];
      if (!(s.subtotal > 0)) continue;
      let p = payments.find((x) => x.pay === s.pay && x.cur === s.cur);
      if (!p) payments.push(p = { pay: s.pay, cur: s.cur, amount: 0, home: 0, fee: s.fee, cashRate: s.cashRate,
        via: s.pay === 'cash' && s.foreign ? cash.route : null });
      p.amount += s.subtotal;
      p.home += s.home;
    }

    const people = Math.max(0, trip.people || 0), days = Math.max(0, trip.days || 0);
    return { sections, totalHome, shares, payments, people, days, nights: nightsOf(trip), cash, cashVia: cash.route,
      perPerson: people ? totalHome / people : 0, perDay: days ? totalHome / days : 0, rate };
  }

  /**
   * Whole shares out of `cells` (100: the donut's percentages), by largest remainder, so they always add up to
   * `cells` when there's a total. Returns one count per share, in the shares' order. (Named for the waffle chart it
   * first drew.)
   */
  function waffle(shares, cells) {
    cells = cells || 100;
    const total = shares.reduce((s, x) => s + Math.max(0, x.home || 0), 0);
    if (!(total > 0)) return shares.map(() => 0);
    const exact = shares.map((x) => (Math.max(0, x.home || 0) / total) * cells);
    const counts = exact.map(Math.floor);
    let left = cells - counts.reduce((s, v) => s + v, 0);
    const order = exact.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; left > 0 && k < order.length; k++, left--) counts[order[k][1]]++;
    return counts;
  }

  root.TripModel = { compute, quantity, waffle, nightsOf, stayNights, nightlyFor, stayTax, bagsOf, airlineOf, airlineFee, sectionCurrency, isForeign, payFee,
    cashRoute, cashOf };
  if (typeof module !== 'undefined') module.exports = root.TripModel;
})(typeof window !== 'undefined' ? window : globalThis);
