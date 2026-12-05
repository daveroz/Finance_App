/*
 * The trip's arithmetic, as the workbook's Trip tab does it (without its instalment columns):
 *
 *   amount     = unit price x quantity, the quantity from who pays (the group, or each person) and how often
 *                (once, every day, every night: nights are days - 1), times a count
 *   in pesos   = local purchases as they are; foreign ones at the market rate plus the payment's cost: your
 *                bank's international card fee by card, the exchange house's spread in cash (two spreads when
 *                the cash goes as dollars and is changed there)
 *   food       = its items plus service (the tab's 10% "Service Fee")
 *   flights    = fares plus the chosen airline's seat and bag fees; stays = nights plus the platform's cleaning,
 *                guest fee and taxes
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

  /** True when a section's purchases are in another currency than home (and so carry a card fee or spread). */
  function isForeign(sec, trip, settings) {
    return sectionCurrency(sec, trip, settings) !== settings.home;
  }

  /** A fee setting as a fraction, the default when it was never set (older saves). */
  const feeOf = (settings, k) => num(settings[k] != null ? settings[k] : D.DEFAULT_SETTINGS[k]) / 100;

  /**
   * How the trip's cash is bought: 'local' (its currency, from an exchange house at home) or 'usd' (dollars at
   * home, changed into its currency there). Dollars only make a difference when the trip's currency isn't one of
   * them already and isn't home.
   */
  function cashRoute(trip, settings) {
    return trip.cashVia === 'usd' && trip.currency !== 'USD' && trip.currency !== settings.home ? 'usd' : 'local';
  }

  /**
   * The cash spread, as a fraction. Buying the trip's currency at home costs one spread (dollars have their own,
   * usually lower). Taking dollars costs two, one after the other: the spread on buying dollars at home (none when
   * home is dollars) and the spread an exchange house there keeps when it changes them, so (1 + a)(1 + b) - 1.
   */
  function cashSpread(trip, settings, route) {
    const usdAtHome = settings.home === 'USD' ? 0 : feeOf(settings, 'cashUsdFee');
    if (trip.currency === 'USD') return usdAtHome;
    if ((route || cashRoute(trip, settings)) !== 'usd') return feeOf(settings, 'cashFee');
    return (1 + usdAtHome) * (1 + feeOf(settings, 'cashAbroadFee')) - 1;
  }

  /** The cost of paying, as a fraction: none at home; card fee or cash spread abroad. */
  function payFee(sec, trip, settings) {
    if (!isForeign(sec, trip, settings)) return 0;
    return sec.pay === 'cash' ? cashSpread(trip, settings) : feeOf(settings, 'cardFee');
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

    const bags = Math.max(0, Math.min(2, sec.bags || 0));
    const bagEach = sec.bagPrice != null ? sec.bagPrice : (bags >= 1 ? est('bag1') : 0) + (bags >= 2 ? est('bag2') : 0);
    rows.push({ key: 'bags', kind: 'bags', name: 'Checked bags', unit: bags ? bagEach : 0, qty: legs * people, legs, bags,
      amount: bags ? bagEach * legs * people : 0, est: bags > 0 && sec.bagPrice == null });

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

  /** Rows of the stays section: nights, cleaning (once), the platform's guest fee, and taxes. */
  function stayRows(sec, trip) {
    const p = D.STAYS[sec.platform] || D.STAYS.airbnb;
    const nights = stayNights(sec, trip);
    const nightly = Math.max(0, num(sec.nightly));
    const stay = nightly * nights;
    const cleaning = sec.cleaning != null ? Math.max(0, sec.cleaning) : nights > 0 ? nightly * p.cleaning : 0;
    const servicePct = sec.service != null ? sec.service : p.service;
    const taxPct = sec.tax != null ? sec.tax : p.tax;
    const base = stay + cleaning;
    const service = base * servicePct / 100;
    const cityTax = Math.max(0, num(sec.cityTax)) * Math.max(0, trip.people || 0) * nights;
    const taxes = base * taxPct / 100 + cityTax;
    const rows = [
      { key: 'nights', kind: 'nights', name: 'Nights', unit: nightly, qty: nights, amount: stay, est: false },
      { key: 'cleaning', kind: 'cleaning', name: 'Cleaning', amount: cleaning, est: sec.cleaning == null && cleaning > 0, platform: p },
    ];
    if (servicePct > 0 || sec.service != null) rows.push({ key: 'service', kind: 'service', name: 'Service fee', pct: servicePct, amount: service, est: sec.service == null, platform: p });
    rows.push({ key: 'taxes', kind: 'taxes', name: 'Taxes', pct: taxPct, cityTax, amount: taxes, est: sec.tax == null, platform: p });
    return rows;
  }

  /**
   * Everything about a trip, from its inputs, the settings ({home, cardFee, cashFee, cashUsdFee, cashAbroadFee}) and
   * rate(from, to), which gives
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

    const sections = {};
    let totalHome = 0;
    for (const cat of D.CATEGORIES) {
      const sec = trip.sections[cat.id];
      const cur = sectionCurrency(sec, trip, settings);
      let rows = [];
      if (cat.id === 'flights') rows = rows.concat(flightRows(sec, trip, cur, rate));
      if (cat.id === 'stays') rows = rows.concat(stayRows(sec, trip));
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
      const fee = payFee(sec, trip, settings);
      const toHome = rate(cur, home);
      const market = subtotal * toHome; // at the market rate
      const inHome = market * (1 + fee);
      sections[cat.id] = { id: cat.id, cat, cur, rows, subtotal, fee, rate: toHome, market, feeHome: market * fee, home: inHome,
        foreign: cur !== home, pay: sec.pay };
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
      if (!p) payments.push(p = { pay: s.pay, cur: s.cur, amount: 0, home: 0, fee: s.fee,
        via: s.pay === 'cash' && s.foreign ? cashRoute(trip, settings) : null });
      p.amount += s.subtotal;
      p.home += s.home;
    }

    const people = Math.max(0, trip.people || 0), days = Math.max(0, trip.days || 0);
    return { sections, totalHome, shares, payments, people, days, nights: nightsOf(trip), cashVia: cashRoute(trip, settings),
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

  root.TripModel = { compute, quantity, waffle, nightsOf, stayNights, airlineOf, airlineFee, sectionCurrency, isForeign, payFee,
    cashRoute, cashSpread };
  if (typeof module !== 'undefined') module.exports = root.TripModel;
})(typeof window !== 'undefined' ? window : globalThis);
