// Run with: npm test (or node --test tests/*.test.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../js/data.js');
const M = require('../js/model.js');

const settings = { home: 'COP', cardFee: 2 };
// The workbook's EUR/COP (D5) and a USD rate for the airline estimates
const table = { COP: 1, EUR: 4069, USD: 3900 };
const rate = (a, b) => table[a] / table[b];
const close = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

/** The sample, pinned to the workbook's exact inputs (its seats and bags were flat prices, one way). */
function workbookTrip() {
  const t = D.sampleTrip();
  Object.assign(t.sections.flights, { roundTrip: false, stops: 0, seat: 'standard', bagCount: 3, seatPrice: 95000, bagFirst: 350000 });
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

test('cash abroad uses its own rate instead of the card fee; local cash costs nothing extra', () => {
  const t = workbookTrip();
  t.cashRate = 4191;
  t.sections.transit.pay = 'cash';
  t.sections.insurance.pay = 'cash';
  const s = M.compute(t, settings, rate).sections;
  close(s.transit.home, 940 * 4191, 0.5);
  assert.equal(s.insurance.home, 405000);
});

test('a manual rate replaces the market rate between the trip currency and home', () => {
  const t = workbookTrip();
  t.rateMode = 'manual';
  t.manualRate = 5000;
  const s = M.compute(t, settings, rate).sections;
  close(s.transit.home, 940 * 1.02 * 5000, 0.5);
});

test('stays: nights, Airbnb cleaning once and taxes on nights + cleaning, a guest fee only when typed', () => {
  const t = workbookTrip();
  t.currency = 'BRL'; // a destination STAY_TAXES doesn't list: each platform's own tax estimate
  const rows = M.compute(t, settings, rate).sections.stays.rows;
  const by = Object.fromEntries(rows.map((r) => [r.key, r]));
  assert.equal(by.nights.amount, 900000 * 14);
  assert.equal(by.cleaning.amount, 900000 * 0.4);
  // Airbnb's fee is in the host's price now: no guest fee row, unless one is typed
  assert.equal(by.service, undefined);
  close(by.taxes.amount, (12600000 + 360000) * 0.08);
  const typed = M.compute({ ...t, sections: { ...t.sections, stays: { ...t.sections.stays, service: 14.2 } } }, settings, rate);
  close(typed.sections.stays.rows.find((r) => r.key === 'service').amount, (12600000 + 360000) * 0.142);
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

test('stays: the price a night follows the number of people, as a listing does', () => {
  const t = workbookTrip(); // 3 people, 14 nights, Airbnb at 900,000 a night for 3
  t.currency = 'BRL'; // Airbnb's own 8% taxes, no city tax
  const nights = (trip) => M.compute(trip, settings, rate).sections.stays.rows.find((r) => r.key === 'nights');
  assert.deepEqual([nights(t).unit, nights(t).est], [900000, false]);
  // only the price for 3 typed: other numbers go the way most hosts charge, the price covers 2 guests and each guest
  // past them adds 10% of it. 4 people pay 1.2 / 1.1 of the price for 3, 2 people and 1 person 1 / 1.1 of it
  close(nights({ ...t, people: 4 }).unit, 900000 * 1.2 / 1.1);
  assert.equal(nights({ ...t, people: 4 }).est, true);
  close(M.nightlyFor(t.sections.stays, 2).price, 900000 / 1.1);
  close(M.nightlyFor(t.sections.stays, 1).price, 900000 / 1.1);
  // one price for 2: a third person adds 10%, a fourth 20%; one person pays the same as two
  const two = { byPeople: { 2: 500000 } };
  assert.deepEqual([3, 4, 1].map((n) => Math.round(M.nightlyFor(two, n).price)), [550000, 600000, 500000]);
  // one more person, with one price typed, now costs a guest's charge every night, with the taxes on it
  const extra = M.compute({ ...t, people: 4 }, settings, rate).sections.stays.subtotal - M.compute(t, settings, rate).sections.stays.subtotal;
  close(extra, 900000 * (0.1 / 1.1) * 14 * (1 + 0.08));
  t.sections.stays.byPeople[4] = 1100000;
  const four = { ...t, people: 4 };
  assert.deepEqual([nights(four).unit, nights(four).est], [1100000, false]);
  assert.equal(nights(four).amount, 1100000 * 14);
  // past the largest of two typed, their step again; between two, the line between them; under the smallest, the
  // hosts' charge from it
  assert.equal(M.nightlyFor(t.sections.stays, 6).price, 1500000);
  assert.equal(M.nightlyFor({ byPeople: { 2: 800000, 5: 1100000 } }, 3).price, 900000);
  close(M.nightlyFor(t.sections.stays, 2).price, 900000 / 1.1);
  // two typed at the same price: the listing doesn't charge for guests, and more people stay at that price
  assert.equal(M.nightlyFor({ byPeople: { 2: 600000, 4: 600000 } }, 6).price, 600000);
  // the cleaning estimate keeps to the listing's own price, for the fewest people typed
  const cleaning = M.compute(four, settings, rate).sections.stays.rows.find((r) => r.key === 'cleaning');
  assert.equal(cleaning.amount, 900000 * 0.4);
  // one more person adds the difference every night, with the taxes on it
  const more = M.compute(four, settings, rate).sections.stays.subtotal - M.compute(t, settings, rate).sections.stays.subtotal;
  close(more, 200000 * 14 * (1 + 0.08));
  // a trip from before keeps its one price for any number of people
  const old = { ...t, sections: { ...t.sections, stays: { ...t.sections.stays, byPeople: undefined, nightly: 700000 } }, people: 5 };
  assert.deepEqual([nights(old).unit, nights(old).est], [700000, false]);
});

test("stay taxes follow the destination, from the trip's currency", () => {
  const t = workbookTrip(); // euros: 3 people, 14 nights, the stay paid in pesos (900,000 a night, cleaning 360,000)
  const taxes = (trip, home) => M.compute(trip, { ...settings, home: home || 'COP' }, rate).sections.stays.rows.find((r) => r.key === 'taxes');
  // Europe: VAT is in the price, a city tax of about €4 a person a night, in the stay's pesos
  const eu = taxes(t);
  assert.equal(eu.pct, 0);
  close(eu.cityEach, 4 * rate('EUR', 'COP'));
  close(eu.amount, 4 * rate('EUR', 'COP') * 3 * 14);
  assert.equal(eu.est, true);
  // the same for a hotel: the destination's taxes, not the platform's
  close(taxes({ ...t, sections: { ...t.sections, stays: { ...t.sections.stays, platform: 'hotel' } } }).amount, 4 * rate('EUR', 'COP') * 3 * 14);
  // the US: 15% on nights and cleaning, no city tax
  close(taxes({ ...t, currency: 'USD' }).amount, (12600000 + 360000) * 0.15);
  // Colombia: 19% VAT for a resident, none for a visitor from abroad
  close(taxes({ ...t, currency: 'COP' }).amount, (12600000 + 360000) * 0.19);
  assert.equal(taxes({ ...t, currency: 'COP' }, 'USD').amount, 0);
  // what's typed replaces the estimate: a rate, and a city tax of 0 where there is none
  const typed = taxes({ ...t, sections: { ...t.sections, stays: { ...t.sections.stays, tax: 10, cityTaxNight: 0 } } });
  close(typed.amount, (12600000 + 360000) * 0.1);
  assert.equal(typed.est, false);
});

test('checked bags are for the whole trip: one a person first, a second bag only past the number of people', () => {
  const t = D.sampleTrip(); // Avianca long-haul, round trip, 3 people: first bag ~80 USD, second ~120 USD each way
  const usd = 3900;
  const bags = (n, extra) => M.compute({ ...t, sections: { ...t.sections, flights: { ...t.sections.flights, bagCount: n, ...extra } } }, settings, rate)
    .sections.flights.rows.find((r) => r.key === 'bags');
  assert.equal(bags(0).amount, 0);
  // two bags for three people: two first bags, nobody's second
  close(bags(2).amount, 2 * 80 * usd * 2);
  assert.deepEqual([bags(2).first, bags(2).second], [2, 0]);
  // four for three: three first bags and one person's second
  close(bags(4).amount, (3 * 80 + 1 * 120) * usd * 2);
  assert.deepEqual([bags(4).first, bags(4).second], [3, 1]);
  // two each at most: seven for three is six
  assert.equal(bags(7).bags, 6);
  close(bags(7).amount, (3 * 80 + 3 * 120) * usd * 2);
  // typed prices: a first bag and a second bag, each way
  close(bags(4, { bagFirst: 300000, bagSecond: 450000 }).amount, (3 * 300000 + 450000) * 2);
  assert.equal(bags(4, { bagFirst: 300000 }).est, true); // the second is still the estimate
  assert.equal(bags(4, { bagFirst: 300000, bagSecond: 450000 }).est, false);
  // a carrier whose fare includes the first bag: only the second bags cost
  close(bags(4, { airline: 'emirates' }).amount, 110 * usd * 2);
  // one more person, with the bags as they are: the second bag becomes the new person's first, and costs less
  const trip4 = { ...t, sections: { ...t.sections, flights: { ...t.sections.flights, bagCount: 4 } } };
  const bagsFor = (people) => M.compute({ ...trip4, people }, settings, rate).sections.flights.rows.find((r) => r.key === 'bags');
  assert.deepEqual([bagsFor(4).first, bagsFor(4).second], [4, 0]);
  close(bagsFor(4).amount - bagsFor(3).amount, (80 - 120) * usd * 2);
});

test('airline estimates: seats per take-off, bags per direction, cabin bag only where charged', () => {
  const t = D.sampleTrip(); // Avianca, long-haul, round trip, direct, standard seat, one bag
  const usd = 3900;
  const s = M.compute(t, settings, rate).sections.flights;
  const by = Object.fromEntries(s.rows.map((r) => [r.key, r]));
  assert.equal(by.seats.flights, 2);
  close(by.seats.amount, 45 * usd * 2 * 3);
  close(by.bags.amount, 80 * usd * 2 * 3);
  // Avianca's Light fare takes a 10 kg carry-on again on international flights: no cabin row long-haul
  assert.equal(by.cabin, undefined);
  t.sections.flights.stops = 1;
  t.sections.flights.bagCount = 6; // two each
  t.sections.flights.cabin = true;
  const b = Object.fromEntries(M.compute(t, settings, rate).sections.flights.rows.map((r) => [r.key, r]));
  assert.equal(b.seats.flights, 4);
  close(b.bags.amount, (80 + 120) * usd * 2 * 3);
  assert.equal(b.cabin, undefined);
  // short-haul (Colombia's domestic Basic is a personal item only), the cabin bag is paid each way
  const short = Object.fromEntries(M.compute({ ...t, sections: { ...t.sections, flights: { ...t.sections.flights, haul: 'short' } } }, settings, rate).sections.flights.rows.map((r) => [r.key, r]));
  close(short.cabin.amount, 30 * usd * 2 * 3);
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

test('cash uses the exchange house rate typed for the trip, or the market until then', () => {
  const t = workbookTrip();
  t.sections.transit.pay = 'cash';
  const atMarket = M.compute(t, settings, rate);
  assert.equal(atMarket.cash.set, false);
  close(atMarket.sections.transit.home, 940 * 4069, 1e-6);      // no rate typed: the market's, no fee
  close(atMarket.sections.transit.fee, 0, 1e-12);

  t.cashRate = 4200;                                            // the board: 1 EUR = 4,200 COP
  const r = M.compute(t, settings, rate);
  assert.equal(r.cash.set, true);
  close(r.sections.transit.home, 940 * 4200, 1e-6);
  close(r.sections.transit.fee, 4200 / 4069 - 1, 1e-12);        // shown as the cost over the market
  close(r.payments.find((x) => x.pay === 'cash').cashRate, 4200, 1e-12);
  close(r.sections.food.fee, 0.02, 1e-12);                      // card sections keep the card fee
});

test('cash via dollars: what a dollar costs at home over what it gets there', () => {
  const t = workbookTrip();
  t.sections.transit.pay = 'cash';
  t.cashVia = 'usd';
  t.cashRate = 9999;                                            // the other route's rate is ignored
  t.usdRate = 3950;                                             // 1 USD at home = 3,950 COP
  t.usdThere = 0.9;                                             // 1 USD there = 0.90 EUR
  const r = M.compute(t, settings, rate);
  assert.equal(r.cashVia, 'usd');
  assert.equal(r.cash.set, true);
  close(r.cash.rate, 3950 / 0.9, 1e-9);
  close(r.sections.transit.home, 940 * 3950 / 0.9, 1e-6);
  assert.equal(r.payments.find((x) => x.pay === 'cash').via, 'usd');
  t.usdThere = null;                                            // one rate missing: the market's stands in
  const half = M.compute(t, settings, rate).cash;
  assert.equal(half.set, false);
  close(half.rate, 3950 / (3900 / 4069), 1e-9);
});

test('cash route edge cases: dollar trips, dollar homes, home-currency trips', () => {
  const t = workbookTrip();
  t.cashVia = 'usd';
  t.currency = 'USD';                                           // a dollar trip: just buy dollars at home
  assert.equal(M.cashRoute(t, settings), 'local');
  t.cashRate = 3950;
  close(M.cashOf(t, settings, rate).rate, 3950, 1e-12);
  t.currency = 'EUR'; t.usdThere = 0.9;                         // home in dollars: only the rate there
  const usdHome = { home: 'USD', cardFee: 2 };
  const c = M.cashOf(t, usdHome, rate);
  assert.equal(c.set, true);
  close(c.rate, 1 / 0.9, 1e-12);
  t.currency = 'COP';                                           // home currency: no exchange, no fee
  assert.equal(M.cashRoute(t, settings), 'local');
  t.sections.transit.pay = 'cash';
  const s = M.compute(t, settings, rate).sections.transit;
  assert.equal(s.fee, 0);
  assert.equal(s.cashRate, null);
});
