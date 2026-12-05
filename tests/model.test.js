// Run with: npm test (or node --test tests/*.test.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/data.js');
const M = require('../js/model.js');

const settings = { home: 'COP', cardFee: 2, cashFee: 3 };
// The workbook's EUR/COP (D5) and a USD rate for the airline estimates
const table = { COP: 1, EUR: 4069, USD: 3900 };
const rate = (a, b) => table[a] / table[b];
const close = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

/** The sample, pinned to the workbook's exact inputs (its seats and bags were flat prices, one way). */
function workbookTrip() {
  const t = D.sampleTrip();
  Object.assign(t.sections.flights, { roundTrip: false, stops: 0, seat: 'standard', bags: 1, seatPrice: 95000, bagPrice: 350000 });
  return t;
}

test('quantities follow who pays and how often (nights = days - 1)', () => {
  const trip = { people: 3, days: 15 };
  assert.equal(M.quantity({ who: 'person', often: 'once', count: 1 }, trip), 3);       // C10 = D2
  assert.equal(M.quantity({ who: 'person', often: 'night', count: 1 }, trip), 42);     // C26 = D2*(B2-1)
  assert.equal(M.quantity({ who: 'person', often: 'day', count: 1 }, trip), 45);       // C29 = D2*B2
  assert.equal(M.quantity({ who: 'group', often: 'night', count: 2 }, trip), 28);      // C36 = 2*B2-2
  assert.equal(M.quantity({ who: 'group', often: 'once', count: 1 }, trip), 1);        // C51 = 1
});

test('flights in pesos match the workbook (tickets, seats, baggage)', () => {
  const r = M.compute(workbookTrip(), settings, rate).sections.flights;
  assert.equal(r.cur, 'COP');
  assert.equal(r.fee, 0);
  assert.equal(r.subtotal, 16500000 + 285000 + 1050000); // D13
  assert.equal(r.home, 17835000);                        // I13
});

test('food in euros by card adds the 2% card fee and the 10% service, then converts', () => {
  const r = M.compute(workbookTrip(), settings, rate).sections.food;
  assert.equal(r.cur, 'EUR');
  close(r.fee, 0.02);
  close(r.subtotal, 3555 * 1.1);                 // D30 plus the service fee
  close(r.home, 3555 * 1.02 * 1.1 * 4069, 0.5);  // I30
});

test('getting around and experiences convert at the market rate plus the card fee', () => {
  const s = M.compute(workbookTrip(), settings, rate).sections;
  close(s.transit.home, 940 * 1.02 * 4069, 0.5);           // I38
  // the workbook's activities total left out its third train (SUM(D43:D44)); all three count here
  close(s.experiences.home, 750 * 1.02 * 4069, 0.5);
  assert.equal(s.insurance.home, 405000);                   // I52
});

test('cash abroad carries the exchange spread instead of the card fee; local cash costs nothing extra', () => {
  const t = workbookTrip();
  t.sections.transit.pay = 'cash';
  t.sections.insurance.pay = 'cash';
  const s = M.compute(t, settings, rate).sections;
  close(s.transit.home, 940 * 1.03 * 4069, 0.5);
  assert.equal(s.insurance.home, 405000);
});

test('a manual rate replaces the market rate between the trip currency and home', () => {
  const t = workbookTrip();
  t.rateMode = 'manual';
  t.manualRate = 5000;
  const s = M.compute(t, settings, rate).sections;
  close(s.transit.home, 940 * 1.02 * 5000, 0.5);
});

test('stays: nights, Airbnb cleaning once, guest fee and taxes on nights + cleaning', () => {
  const t = workbookTrip();
  const rows = M.compute(t, settings, rate).sections.stays.rows;
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(by.nights.amount, 900000 * 14);
  assert.equal(by.cleaning.amount, 900000 * 0.4);
  close(by.service.amount, (12600000 + 360000) * 0.142);
  close(by.taxes.amount, (12600000 + 360000) * 0.08);
  // a hotel: no cleaning row cost, no guest fee, its own tax rate
  t.sections.stays.platform = 'hotel';
  const h = Object.fromEntries(M.compute(t, settings, rate).sections.stays.rows.map((r) => [r.key, r]));
  assert.equal(h.cleaning.amount, 0);
  assert.equal(h.service, undefined);
  close(h.taxes.amount, 12600000 * 0.12);
  // the workbook's own figures, typed in: cleaning 2% a night, taxes 4%
  Object.assign(t.sections.stays, { cleaning: 18000 * 14, tax: 4 });
  const w = Object.fromEntries(M.compute(t, settings, rate).sections.stays.rows.map((r) => [r.key, r]));
  assert.equal(w.cleaning.amount, 252000);
  close(w.taxes.amount, (12600000 + 252000) * 0.04);
});

test('airline estimates: seats per take-off, bags per direction, cabin bag only where charged', () => {
  const t = D.sampleTrip(); // Avianca, long-haul, round trip, direct, standard seat, one bag
  const usd = 3900;
  const s = M.compute(t, settings, rate).sections.flights;
  const by = Object.fromEntries(s.rows.map((r) => [r.key, r]));
  assert.equal(by.seats.flights, 2);
  close(by.seats.amount, 45 * usd * 2 * 3);
  close(by.bags.amount, 80 * usd * 2 * 3);
  assert.equal(by.cabin.amount, 0); // Avianca charges for it, not chosen
  t.sections.flights.stops = 1;
  t.sections.flights.bags = 2;
  t.sections.flights.cabin = true;
  const b = Object.fromEntries(M.compute(t, settings, rate).sections.flights.rows.map((r) => [r.key, r]));
  assert.equal(b.seats.flights, 4);
  close(b.bags.amount, (80 + 120) * usd * 2 * 3);
  close(b.cabin.amount, 40 * usd * 2 * 3);
  // Iberia includes the cabin bag: no row
  t.sections.flights.airline = 'iberia';
  assert.equal(M.compute(t, settings, rate).sections.flights.rows.find((r) => r.key === 'cabin'), undefined);
  // a short-haul-only carrier on a long route uses its short-haul fee
  t.sections.flights.airline = 'ryanair';
  const fr = Object.fromEntries(M.compute(t, settings, rate).sections.flights.rows.map((r) => [r.key, r]));
  close(fr.seats.amount, 10 * usd * 4 * 3);
});

test('totals, per person and per day add up', () => {
  const r = M.compute(workbookTrip(), settings, rate);
  const sum = Object.values(r.sections).reduce((s, x) => s + x.home, 0);
  close(r.totalHome, sum, 1e-6);
  close(r.perPerson, sum / 3, 1e-6);
  close(r.perDay, sum / 15, 1e-6);
  close(r.shares.reduce((s, x) => s + x.share, 0), 1, 1e-9);
});

test('payments group by card or cash and currency', () => {
  const t = workbookTrip();
  t.sections.transit.pay = 'cash';
  const p = M.compute(t, settings, rate).payments;
  const cash = p.find((x) => x.pay === 'cash' && x.cur === 'EUR');
  close(cash.amount, 940);
  assert.ok(p.find((x) => x.pay === 'card' && x.cur === 'COP'));
});

test('donut percents (largest remainder) always add up to 100 and follow the shares', () => {
  const counts = M.waffle([{ home: 1 }, { home: 1 }, { home: 1 }]);
  assert.equal(counts.reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(counts, [34, 33, 33]);
  assert.deepEqual(M.waffle([{ home: 0 }, { home: 0 }]), [0, 0]);
  const r = M.compute(workbookTrip(), settings, rate);
  assert.equal(M.waffle(r.shares).reduce((a, b) => a + b, 0), 100);
});

test('a trip in the home currency carries no fees', () => {
  const t = workbookTrip();
  t.currency = 'COP';
  const s = M.compute(t, settings, rate).sections;
  assert.equal(s.food.fee, 0);
  close(s.food.home, 3555 * 1.1);
});

test('unknown rates give NaN rather than a wrong number', () => {
  const t = workbookTrip();
  t.currency = 'JPY';
  const r = M.compute(t, settings, (a, b) => (a === b ? 1 : (table[a] / table[b])));
  assert.ok(Number.isNaN(r.sections.food.home));
});

test('cash: buying the trip currency at home costs one spread, taking dollars two in a row', () => {
  const s = { home: 'COP', cardFee: 2, cashFee: 3, cashUsdFee: 1.5, cashAbroadFee: 4 };
  const t = workbookTrip();
  t.sections.transit.pay = 'cash';
  const direct = M.compute(t, s, rate).sections.transit;
  close(direct.fee, 0.03, 1e-12);
  close(direct.home, 940 * 4069 * 1.03, 1e-6);

  t.cashVia = 'usd';
  const r = M.compute(t, s, rate);
  close(r.sections.transit.fee, 1.015 * 1.04 - 1, 1e-12);
  close(r.sections.transit.home, 940 * 4069 * 1.015 * 1.04, 1e-6);
  assert.equal(r.cashVia, 'usd');
  assert.equal(r.payments.find((x) => x.pay === 'cash').via, 'usd');
  // the route only touches cash: card sections keep the card fee
  close(r.sections.food.fee, 0.02, 1e-12);
});

test('cash route edge cases: dollar trips, dollar homes, home-currency trips, old saves', () => {
  const s = { home: 'COP', cardFee: 2, cashFee: 3, cashUsdFee: 1.5, cashAbroadFee: 4 };
  const t = workbookTrip();
  t.cashVia = 'usd';
  t.currency = 'USD';           // a dollar trip: buying dollars at home is all there is
  assert.equal(M.cashRoute(t, s), 'local');
  close(M.cashSpread(t, s), 0.015, 1e-12);
  t.currency = 'EUR';           // home in dollars: only the spread there
  close(M.cashSpread(t, Object.assign({}, s, { home: 'USD' })), 0.04, 1e-12);
  t.currency = 'COP';           // home currency: no route, no fee
  assert.equal(M.cashRoute(t, s), 'local');
  t.sections.transit.pay = 'cash';
  assert.equal(M.compute(t, s, rate).sections.transit.fee, 0);
  t.currency = 'EUR';           // settings saved before the dollar spreads existed use the defaults
  close(M.cashSpread(t, { home: 'COP', cardFee: 2, cashFee: 3 }),
    (1 + D.DEFAULT_SETTINGS.cashUsdFee / 100) * (1 + D.DEFAULT_SETTINGS.cashAbroadFee / 100) - 1, 1e-12);
});
