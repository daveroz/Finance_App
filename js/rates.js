/*
 * Exchange rates from the same free, keyless sources as Worldly's converter (Widget-App's Fetcher.java), in the same
 * order:
 *   1. Wise's live mid-market feed (wise.com/rates/history+live), the rate right now, one pair per request
 *   2. fawazahmed0 currency-api, a daily snapshot of every currency: jsDelivr's CDN, then its pages.dev mirror
 *   3. open.er-api.com, the last resort
 * The table is kept as units of home per one unit of each currency, cached between visits, and asked again at most
 * once an hour (Refresh always asks). Until the first answer the planner uses Worldly's own rates as an estimate.
 */
(function (root) {
  const D = root.TripData;
  const KEY = 'tripPlanner.rates.v1';
  const MAX_AGE = 60 * 60 * 1000;
  const TIMEOUT = 7000;

  let state = load();
  let wiseRefused = false; // Wise doesn't answer pages from other sites (no CORS): ask once a visit
  const listeners = new Set();

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.table) return s;
    } catch (e) { /* first visit, or storage off */ }
    return { base: D.SEED_RATES.base, table: Object.assign({}, D.SEED_RATES.table), source: 'seed', at: 0,
      date: D.SEED_RATES.date, live: {}, error: '' };
  }

  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } }
  function emit() { listeners.forEach((fn) => fn(state)); }

  async function getJSON(url) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), TIMEOUT);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  /** Every currency in units of `home`, from the daily snapshot (currency-api, then open.er-api). */
  async function dailyTable(home) {
    const h = home.toLowerCase();
    const bases = ['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/',
      'https://latest.currency-api.pages.dev/v1/currencies/'];
    let last;
    for (const b of bases) {
      try {
        const j = await getJSON(b + h + '.json');
        const per = j[h]; // units of each currency per one home
        const table = { [home]: 1 };
        for (const [k, v] of Object.entries(per)) if (v > 0) table[k.toUpperCase()] = 1 / v;
        return { table, source: 'currency-api', date: j.date || '' };
      } catch (e) { last = e; }
    }
    try {
      const j = await getJSON('https://open.er-api.com/v6/latest/' + home);
      const table = { [home]: 1 };
      for (const [k, v] of Object.entries(j.rates || {})) if (v > 0) table[k] = 1 / v;
      return { table, source: 'er-api', date: (j.time_last_update_utc || '').slice(5, 16) };
    } catch (e) { last = e; }
    throw last || new Error('no answer');
  }

  /** Wise's mid-market rate right now, from -> to (null when Wise doesn't answer). */
  async function wise(from, to) {
    if (wiseRefused || from === to) return null;
    try {
      const pts = await getJSON('https://wise.com/rates/history+live?source=' + from + '&target=' + to + '&length=1&resolution=daily&unit=day');
      const v = pts && pts.length ? +pts[pts.length - 1].value : 0;
      return v > 0 ? v : null;
    } catch (e) {
      wiseRefused = true;
      return null;
    }
  }

  let inflight = null;

  /**
   * Refreshes the table for `home`, and the live rate of each currency in `live` (the trips' currencies). Resolves
   * to the state; never rejects (the error is kept in state.error and the last good table stays).
   */
  function refresh(home, live, force) {
    if (inflight) return inflight;
    const fresh = state.base === home && state.source !== 'seed' && Date.now() - state.at < MAX_AGE;
    if (fresh && !force) return Promise.resolve(state);
    state.loading = true; emit();
    inflight = (async () => {
      let error = '';
      try {
        const d = await dailyTable(home);
        state = Object.assign(state, { base: home, table: d.table, source: d.source, date: d.date, at: Date.now(), live: {} });
      } catch (e) {
        error = 'Daily rates: ' + (e.name === 'AbortError' ? 'no answer' : e.message || 'no answer');
        if (state.base !== home) rebase(home);
      }
      for (const c of new Set(live || [])) {
        if (c === home) continue;
        const v = await wise(c, home);
        if (v) { state.table[c] = v; state.live[c] = Date.now(); }
      }
      state.error = error;
      state.loading = false;
      save();
      inflight = null;
      emit();
      return state;
    })();
    return inflight;
  }

  /** Re-expresses the table in another home currency (for a change of home while offline). */
  function rebase(home) {
    const k = state.table[home];
    if (!(k > 0)) return;
    const t = {};
    for (const [c, v] of Object.entries(state.table)) t[c] = v / k;
    state.table = t; state.base = home; state.live = {};
  }

  /** Units of `to` per one `from`; NaN when either is unknown. */
  function rate(from, to) {
    if (from === to) return 1;
    const a = state.table[from], b = state.table[to];
    return a > 0 && b > 0 ? a / b : NaN;
  }

  root.TripRates = {
    get state() { return state; },
    refresh, rate, rebase,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
})(typeof window !== 'undefined' ? window : globalThis);
