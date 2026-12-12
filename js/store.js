/*
 * The saved trips and settings, kept in this browser (localStorage), saved a moment after each change. Exports and
 * imports a JSON backup so trips can move between devices. In the Android app every save also goes to a file the
 * app backs up (Android's own backup, and Google Drive when that is on), and a new phone starts from it.
 */
(function (root) {
  const D = root.TripData;
  const KEY = 'tripPlanner.v1';
  // names the planner gives (the sample trip, a new trip, a copy) in the phone's language; yours stay as typed
  const tr = (s) => (root.TripI18n ? root.TripI18n.T(s) : s);

  function fresh() {
    const t = D.sampleTrip(tr);
    // fresh: nothing planned yet, so a scheduled backup never replaces a real one with the sample trip
    return { version: 1, settings: Object.assign({}, D.DEFAULT_SETTINGS), trips: [t], activeId: t.id, fresh: true };
  }

  const isCode = (c) => typeof c === 'string' && /^[A-Z]{3}$/.test(c);
  const int = (v, lo, hi, dflt) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : dflt);
  const amount = (v) => (Number.isFinite(+v) && +v >= 0 ? +v : 0);
  const amountOrNull = (v) => (v == null || v === '' ? null : amount(v));
  const oneOf = (v, list, dflt) => (list.includes(v) ? v : dflt);

  /** Fills in what an older, hand-edited or imported trip lacks or gets wrong, so the planner never meets a hole. */
  function repair(trip, home) {
    const base = D.blankTrip(home, isCode(trip.currency) ? trip.currency : undefined, tr);
    trip.sections = trip.sections && typeof trip.sections === 'object' ? trip.sections : {};
    for (const c of D.CATEGORIES) {
      const s = trip.sections[c.id] = Object.assign({}, base.sections[c.id], trip.sections[c.id] || {});
      s.currency = oneOf(s.currency, ['local', 'foreign'], 'local');
      s.pay = oneOf(s.pay, ['card', 'cash'], 'card');
      s.items = (Array.isArray(s.items) ? s.items : []).filter((it) => it && typeof it === 'object').map((it) => ({
        id: typeof it.id === 'string' ? it.id : D.uid(), name: String(it.name == null ? '' : it.name).slice(0, 60),
        price: amount(it.price), who: oneOf(it.who, ['group', 'person'], 'person'),
        often: oneOf(it.often, ['once', 'day', 'night'], 'once'), count: int(it.count, 1, 99, 1) }));
      for (const f of ['seatPrice', 'bagFirst', 'bagSecond', 'cabinPrice', 'cleaning', 'service', 'tax', 'nights', 'cityTaxNight']) if (f in s) s[f] = amountOrNull(s[f]);
      if ('nightly' in s) s.nightly = amount(s.nightly);
      if (c.id === 'food') s.service = amount(s.service);
      if (c.id === 'flights') {
        if (s.airline !== 'custom' && !D.AIRLINE[s.airline]) s.airline = D.AIRLINES[0].id;
        s.haul = oneOf(s.haul, ['short', 'long'], 'long');
        s.seat = oneOf(s.seat, ['none', 'standard', 'extra'], 'none');
        s.stops = int(s.stops, 0, 2, 0);
        // bags were 0 to 2 for each person, at one price for that person's bags; now a count for the whole trip, and a
        // price for a first bag and for a second. The old price for two splits as the airline's two estimates do
        if ('bags' in s) {
          const each = int(s.bags, 0, 2, 1), people = int(trip.people, 1, 60, base.people);
          s.bagCount = each * people;
          const paid = amountOrNull(s.bagPrice);
          if (paid != null && each === 1) s.bagFirst = paid;
          if (paid != null && each === 2) {
            const a = D.AIRLINE[s.airline], haul = s.haul === 'short' ? 0 : 1;
            const f1 = a ? a.fees.bag1[a.longHaul ? haul : 0] : 0, f2 = a ? a.fees.bag2[a.longHaul ? haul : 0] : 0;
            const share = f1 + f2 > 0 ? f1 / (f1 + f2) : 0.5;
            s.bagFirst = paid * share; s.bagSecond = paid - s.bagFirst;
          }
          delete s.bags; delete s.bagPrice;
        }
        s.bagCount = int(s.bagCount, 0, 120, base.sections.flights.bagCount);
        s.roundTrip = s.roundTrip !== false; s.cabin = !!s.cabin;
      }
      if (c.id === 'stays') {
        if (!D.STAYS[s.platform]) s.platform = 'airbnb';
        // the price a night for each number of people; a trip from before that has one price, for its people then
        const by = {};
        if (s.byPeople && typeof s.byPeople === 'object') for (const [n, v] of Object.entries(s.byPeople)) { const k = int(n, 1, 60, 0); if (k && amount(v) > 0) by[k] = amount(v); }
        if (!Object.keys(by).length && s.nightly > 0) by[int(trip.people, 1, 60, base.people)] = s.nightly;
        s.byPeople = by;
        s.nightly = 0;
        // the city tax was 0 until typed; now empty is the destination's estimate, and a typed one carries over
        if ('cityTax' in s) { if (s.cityTaxNight == null && amount(s.cityTax) > 0) s.cityTaxNight = amount(s.cityTax); delete s.cityTax; }
      }
    }
    if (typeof trip.id !== 'string') trip.id = base.id;
    trip.name = String(trip.name == null ? base.name : trip.name).slice(0, 40);
    trip.people = int(trip.people, 1, 60, base.people);
    trip.days = int(trip.days, 1, 365, base.days);
    if (!isCode(trip.currency)) trip.currency = base.currency;
    trip.rateMode = oneOf(trip.rateMode, ['live', 'manual'], 'live');
    trip.manualRate = trip.manualRate > 0 ? +trip.manualRate : null;
    trip.cashVia = oneOf(trip.cashVia, ['local', 'usd'], 'local');
    // the exchange houses' rates: a positive number, or null for the market's
    for (const k of ['cashRate', 'usdRate', 'usdThere']) trip[k] = typeof trip[k] === 'number' && trip[k] > 0 ? trip[k] : null;
    for (const k of ['created', 'updated']) if (!Number.isFinite(trip[k])) trip[k] = Date.now();
    return trip;
  }

  /** Settings and trips as the planner needs them, or null when it holds no trips. */
  function normalize(s) {
    if (!(s && Array.isArray(s.trips))) return null;
    s = { version: 1, settings: s.settings, trips: s.trips.filter((t) => t && typeof t === 'object'), activeId: s.activeId, fresh: s.fresh === true };
    if (!s.trips.length) return null;
    s.settings = Object.assign({}, D.DEFAULT_SETTINGS, s.settings || {});
    if (!isCode(s.settings.home)) s.settings.home = D.DEFAULT_SETTINGS.home;
    const v = s.settings.cardFee;
    if (!(typeof v === 'number' && v >= 0 && v < 100)) s.settings.cardFee = D.DEFAULT_SETTINGS.cardFee;
    // cash spreads were settings once; cash now uses each trip's exchange rates
    for (const k of ['cashFee', 'cashUsdFee', 'cashAbroadFee']) delete s.settings[k];
    s.trips.forEach((t) => repair(t, s.settings.home));
    if (!s.trips.some((t) => t.id === s.activeId)) s.activeId = s.trips[0].id;
    if (!s.fresh) delete s.fresh;
    return s;
  }
  const android = () => root.TripAndroid;

  function load() {
    try {
      const s = normalize(JSON.parse(localStorage.getItem(KEY) || 'null'));
      if (s) return s;
    } catch (e) { /* first visit, or storage off */ }
    // a new phone, or the app reinstalled: what Android's backup brought back, if anything
    try {
      const copy = android() && android().restored && android().restored();
      const s = copy && normalize(JSON.parse(copy));
      if (s) { s.fromBackup = true; return s; }
    } catch (e) { /* nothing brought back */ }
    return fresh();
  }

  let data = load();
  let timer = 0;

  const kept = () => { const { fromBackup, ...rest } = data; return rest; };
  function saveNow() {
    clearTimeout(timer);
    let ok = true;
    try { localStorage.setItem(KEY, JSON.stringify(kept())); } catch (e) { ok = false; }
    // the app's copy, for its backups (a backup file, as Export writes it)
    try { if (android() && android().snapshot) android().snapshot(JSON.stringify(Object.assign({ app: 'trip-planner' }, kept()))); } catch (e) { /* a bonus */ }
    return ok;
  }
  function save() { clearTimeout(timer); timer = setTimeout(saveNow, 250); }
  /** Something was planned: from now on the trips are worth backing up. */
  function planned() { delete data.fresh; save(); }
  if (data.fromBackup) { delete data.fromBackup; saveNow(); }

  const api = {
    get data() { return data; },
    get settings() { return data.settings; },
    get trips() { return data.trips; },
    get active() { return data.trips.find((t) => t.id === data.activeId) || data.trips[0]; },
    save, saveNow,
    touch(trip) { (trip || api.active).updated = Date.now(); planned(); },
    open(id) { if (data.trips.some((t) => t.id === id)) { data.activeId = id; save(); } },
    add(trip) { data.trips.unshift(trip); data.activeId = trip.id; planned(); return trip; },
    duplicate(id) {
      const src = data.trips.find((t) => t.id === id);
      if (!src) return null;
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = D.uid(); copy.name = src.name + tr(' (copy)'); copy.created = copy.updated = Date.now();
      for (const c of D.CATEGORIES) copy.sections[c.id].items.forEach((it) => { it.id = D.uid(); });
      data.trips.splice(data.trips.indexOf(src) + 1, 0, copy);
      planned();
      return copy;
    },
    remove(id) {
      data.trips = data.trips.filter((t) => t.id !== id);
      if (!data.trips.length) data.trips.push(D.blankTrip(data.settings.home, undefined, tr));
      if (!data.trips.some((t) => t.id === data.activeId)) data.activeId = data.trips[0].id;
      planned();
    },
    exportJSON() { return JSON.stringify({ app: 'trip-planner', version: 1, exported: new Date().toISOString(), settings: data.settings, trips: data.trips }, null, 2); },
    /** Adds the trips of a backup (new ids where they clash). Returns how many came in. */
    importJSON(text) {
      const j = JSON.parse(text);
      const trips = Array.isArray(j) ? j : j.trips;
      if (!Array.isArray(trips) || !trips.length) throw new Error('No trips in that file');
      let n = 0;
      for (const t of trips) {
        if (!t || typeof t !== 'object') continue;
        const trip = repair(JSON.parse(JSON.stringify(t)), data.settings.home);
        if (data.trips.some((x) => x.id === trip.id)) trip.id = D.uid();
        data.trips.push(trip); n++;
      }
      planned();
      return n;
    },
    /** What a backup holds, without keeping it: for asking before it replaces what is here. */
    peek(text) {
      const j = JSON.parse(text);
      const s = normalize(JSON.parse(JSON.stringify(j)));
      if (!s) throw new Error('No trips in that backup');
      return { state: s, trips: s.trips.length, names: s.trips.map((t) => t.name), exported: j.exported || null };
    },
    /** Replaces every trip and setting here with a backup's (Google Drive's). */
    restore(text) {
      data = api.peek(text).state;
      delete data.fresh;
      saveNow();
      return data;
    },
  };
  root.TripStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
