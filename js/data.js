/*
 * The planner's reference data: the six categories, the currencies (with the flag each one shows, as Worldly's
 * Util.countryOfCurrency), typical airline seat and bag fees, the stay platforms' cleaning, fee and tax estimates,
 * and the sample trip rebuilt from the workbook's Trip tab. Plain data, no DOM: Node's tests load it too.
 */
(function (root) {
  /** The six categories, in the order they're planned and drawn (the donut runs clockwise in this order). */
  const CATEGORIES = [
    { id: 'flights', name: 'Flights', icon: 'plane', line: 'Fares, seats and bags' },
    { id: 'stays', name: 'Stays', icon: 'bed', line: 'Nights, cleaning, fees and taxes' },
    { id: 'food', name: 'Food & drink', icon: 'dining', line: 'Breakfast to dinner, with service' },
    { id: 'transit', name: 'Getting around', icon: 'transit', line: 'Transfers, cars, buses and trains' },
    { id: 'experiences', name: 'Experiences', icon: 'ticket', line: 'Tours, tickets and days out' },
    { id: 'insurance', name: 'Travel insurance', icon: 'status', line: 'Medical and trip cover' },
  ];

  /** The categories' colours, one a category, fixed (never by rank), from the user's palette: clay, slate, sage, sand,
   *  rust, taupe, on the plan's bar and each saved trip's small bar. Each is light enough to read on the black cards,
   *  and the plan's bar names every part in its key, so none is told by its colour alone. css/app.css repeats them as
   *  --cat-0 to --cat-5. */
  const LAMPS = ['#C18B68', '#718096', '#AAA58C', '#D6C3A5', '#A96C49', '#847773'];

  /** Currencies: code, name, the country whose round flag stands for it, decimals shown on small amounts. */
  const CURRENCIES = [
    ['COP', 'Colombian Peso', 'co', 0], ['EUR', 'Euro', 'eu', 2], ['USD', 'US Dollar', 'us', 2],
    ['GBP', 'British Pound', 'gb', 2], ['CHF', 'Swiss Franc', 'ch', 2], ['MXN', 'Mexican Peso', 'mx', 2],
    ['BRL', 'Brazilian Real', 'br', 2], ['ARS', 'Argentine Peso', 'ar', 0], ['CLP', 'Chilean Peso', 'cl', 0],
    ['PEN', 'Peruvian Sol', 'pe', 2], ['UYU', 'Uruguayan Peso', 'uy', 0], ['CRC', 'Costa Rican Colón', 'cr', 0],
    ['DOP', 'Dominican Peso', 'do', 0], ['PAB', 'Panamanian Balboa', 'pa', 2], ['GTQ', 'Guatemalan Quetzal', 'gt', 2],
    ['BOB', 'Bolivian Boliviano', 'bo', 2], ['PYG', 'Paraguayan Guaraní', 'py', 0], ['CAD', 'Canadian Dollar', 'ca', 2],
    ['AUD', 'Australian Dollar', 'au', 2], ['NZD', 'New Zealand Dollar', 'nz', 2], ['JPY', 'Japanese Yen', 'jp', 0],
    ['CNY', 'Chinese Yuan', 'cn', 2], ['KRW', 'South Korean Won', 'kr', 0], ['INR', 'Indian Rupee', 'in', 0],
    ['THB', 'Thai Baht', 'th', 0], ['SGD', 'Singapore Dollar', 'sg', 2], ['HKD', 'Hong Kong Dollar', 'hk', 2],
    ['IDR', 'Indonesian Rupiah', 'id', 0], ['MYR', 'Malaysian Ringgit', 'my', 2], ['PHP', 'Philippine Peso', 'ph', 0],
    ['AED', 'UAE Dirham', 'ae', 2], ['SAR', 'Saudi Riyal', 'sa', 2], ['TRY', 'Turkish Lira', 'tr', 0],
    ['ILS', 'Israeli New Shekel', 'il', 2], ['EGP', 'Egyptian Pound', 'eg', 0], ['ZAR', 'South African Rand', 'za', 2],
    ['SEK', 'Swedish Krona', 'se', 0], ['NOK', 'Norwegian Krone', 'no', 0], ['DKK', 'Danish Krone', 'dk', 0],
    ['ISK', 'Icelandic Króna', 'is', 0], ['PLN', 'Polish Złoty', 'pl', 2], ['CZK', 'Czech Koruna', 'cz', 0],
    ['HUF', 'Hungarian Forint', 'hu', 0], ['RON', 'Romanian Leu', 'ro', 2], ['BGN', 'Bulgarian Lev', 'bg', 2],
  ].map(([code, name, cc, dp]) => ({ code, name, cc, dp }));
  const CURRENCY = Object.fromEntries(CURRENCIES.map((c) => [c.code, c]));

  /**
   * Built-in rates, units of COP per 1 unit, used only until the first live answer (and marked as an estimate):
   * Worldly's own Rates screen (USD 3,921 · EUR 4,410 · GBP 5,121 · CHF 4,580) and cross rates near them.
   */
  const SEED_RATES = {
    base: 'COP', date: '2026-12-02',
    table: { COP: 1, USD: 3921, EUR: 4410, GBP: 5121, CHF: 4580, MXN: 212, BRL: 726, CAD: 2841, AUD: 2563,
      JPY: 26.1, PEN: 1089, CLP: 4.13, ARS: 2.8, UYU: 97, DOP: 62, PAB: 3921, CRC: 7.8, GTQ: 509, AED: 1067,
      TRY: 95, SEK: 410, NOK: 385, DKK: 591, PLN: 1036, CZK: 178, HUF: 11.2, THB: 118, SGD: 3020, HKD: 504,
      CNY: 545, KRW: 2.75, INR: 44.5, ZAR: 222, NZD: 2296, ILS: 1180, EGP: 79, ISK: 30.5, RON: 886, BGN: 2255 },
  };

  /**
   * Typical add-on fees for the cheapest economy fare, in USD per person: seats per flight (each take-off),
   * bags per direction (checked through). [short-haul, long-haul]. Gathered from the airlines' published fee
   * tables (2025-26) and checked again in December 2026: the US carriers' 2026 bag fee rises (first bag $45 to $50
   * paid ahead, second $55 to $70), Avianca's Light fare taking a 10 kg carry-on again on international flights
   * (bought from 27 January 2026; Colombian domestic Basic is still a personal item only), and the Basic fares of
   * Lufthansa, KLM and Air France on European flights, which leave the full-size cabin bag to buy (about €15 to €35 a
   * flight). Spirit stopped flying on 2 May 2026. Fees move with route, fare and date, so the planner shows them as
   * estimates (~) and lets you type the real price. Long-haul 0 on a short-haul-only carrier means it flies
   * short-haul only.
   */
  const AIRLINES = [
    // Latin America
    ['avianca', 'Avianca', 'AV', 'full', 'Colombia', { seat: [15, 45], extra: [32, 95], bag1: [40, 80], bag2: [60, 120], cabin: [30, 0] }],
    ['latam', 'LATAM', 'LA', 'full', 'Chile · Brazil', { seat: [12, 40], extra: [28, 85], bag1: [50, 70], bag2: [60, 100], cabin: [25, 35] }],
    ['copa', 'Copa Airlines', 'CM', 'full', 'Panama', { seat: [20, 30], extra: [45, 65], bag1: [40, 50], bag2: [55, 75], cabin: [0, 0] }],
    ['aeromexico', 'Aeroméxico', 'AM', 'full', 'Mexico', { seat: [15, 40], extra: [40, 90], bag1: [35, 70], bag2: [50, 100], cabin: [0, 0] }],
    ['arajet', 'Arajet', 'DM', 'low', 'Dominican Republic', { seat: [12, 20], extra: [25, 40], bag1: [35, 50], bag2: [50, 70], cabin: [30, 40] }],
    ['wingo', 'Wingo', 'P5', 'low', 'Colombia', { seat: [8, 0], extra: [15, 0], bag1: [30, 0], bag2: [45, 0], cabin: [25, 0] }],
    ['jetsmart', 'JetSMART', 'JA', 'low', 'Chile · Colombia', { seat: [8, 0], extra: [15, 0], bag1: [25, 0], bag2: [40, 0], cabin: [20, 0] }],
    ['sky', 'Sky Airline', 'H2', 'low', 'Chile · Peru', { seat: [8, 12], extra: [15, 25], bag1: [25, 40], bag2: [40, 55], cabin: [20, 30] }],
    ['volaris', 'Volaris', 'Y4', 'low', 'Mexico', { seat: [10, 15], extra: [20, 30], bag1: [30, 45], bag2: [45, 60], cabin: [30, 40] }],
    // North America
    ['american', 'American Airlines', 'AA', 'full', 'United States', { seat: [20, 50], extra: [45, 110], bag1: [50, 75], bag2: [60, 100], cabin: [0, 0] }],
    ['united', 'United Airlines', 'UA', 'full', 'United States', { seat: [20, 50], extra: [45, 110], bag1: [45, 75], bag2: [55, 100], cabin: [0, 0] }],
    ['delta', 'Delta Air Lines', 'DL', 'full', 'United States', { seat: [20, 50], extra: [50, 120], bag1: [45, 75], bag2: [55, 100], cabin: [0, 0] }],
    ['jetblue', 'JetBlue', 'B6', 'full', 'United States', { seat: [15, 40], extra: [40, 100], bag1: [50, 70], bag2: [70, 105], cabin: [0, 0] }],
    ['aircanada', 'Air Canada', 'AC', 'full', 'Canada', { seat: [20, 45], extra: [45, 100], bag1: [45, 75], bag2: [60, 100], cabin: [0, 0] }],
    // Europe
    ['iberia', 'Iberia', 'IB', 'full', 'Spain', { seat: [12, 45], extra: [30, 90], bag1: [28, 75], bag2: [45, 120], cabin: [0, 0] }],
    ['aireuropa', 'Air Europa', 'UX', 'full', 'Spain', { seat: [12, 40], extra: [25, 80], bag1: [30, 70], bag2: [50, 110], cabin: [0, 0] }],
    ['airfrance', 'Air France', 'AF', 'full', 'France', { seat: [15, 45], extra: [35, 95], bag1: [30, 75], bag2: [50, 110], cabin: [20, 0] }],
    ['klm', 'KLM', 'KL', 'full', 'Netherlands', { seat: [15, 45], extra: [35, 95], bag1: [30, 75], bag2: [50, 110], cabin: [20, 0] }],
    ['lufthansa', 'Lufthansa', 'LH', 'full', 'Germany', { seat: [12, 30], extra: [35, 100], bag1: [30, 75], bag2: [50, 120], cabin: [25, 0] }],
    ['ba', 'British Airways', 'BA', 'full', 'United Kingdom', { seat: [20, 50], extra: [45, 110], bag1: [35, 75], bag2: [60, 120], cabin: [0, 0] }],
    ['tap', 'TAP Air Portugal', 'TP', 'full', 'Portugal', { seat: [10, 40], extra: [30, 80], bag1: [30, 70], bag2: [50, 110], cabin: [0, 0] }],
    ['turkish', 'Turkish Airlines', 'TK', 'full', 'Türkiye', { seat: [10, 30], extra: [30, 70], bag1: [0, 0], bag2: [40, 90], cabin: [0, 0] }],
    ['vueling', 'Vueling', 'VY', 'low', 'Spain', { seat: [8, 0], extra: [20, 0], bag1: [25, 0], bag2: [40, 0], cabin: [18, 0] }],
    ['ryanair', 'Ryanair', 'FR', 'low', 'Ireland', { seat: [10, 0], extra: [25, 0], bag1: [40, 0], bag2: [55, 0], cabin: [20, 0] }],
    ['easyjet', 'easyJet', 'U2', 'low', 'United Kingdom', { seat: [10, 0], extra: [25, 0], bag1: [35, 0], bag2: [50, 0], cabin: [18, 0] }],
    ['wizz', 'Wizz Air', 'W6', 'low', 'Hungary', { seat: [10, 0], extra: [25, 0], bag1: [40, 0], bag2: [55, 0], cabin: [25, 0] }],
    // Middle East
    ['emirates', 'Emirates', 'EK', 'full', 'United Arab Emirates', { seat: [25, 45], extra: [60, 120], bag1: [0, 0], bag2: [60, 110], cabin: [0, 0] }],
    ['qatar', 'Qatar Airways', 'QR', 'full', 'Qatar', { seat: [20, 40], extra: [60, 120], bag1: [0, 0], bag2: [60, 110], cabin: [0, 0] }],
  ].map(([id, name, code, kind, home, fees]) => ({ id, name, code, kind, home, fees, longHaul: fees.seat[1] > 0 }));
  const AIRLINE = Object.fromEntries(AIRLINES.map((a) => [a.id, a]));

  /**
   * What each kind of stay adds to the nights. Cleaning is charged once per stay, as a share of one night's price;
   * the service fee and taxes are percentages of nights + cleaning. All of them can be replaced by the real figure.
   * Taxes go by the destination first (STAY_TAXES); these are for a destination it doesn't list.
   *  - Airbnb: hosts' cleaning fees run about 40% of a night (US listings average $161 a stay against nights of
   *    $250 to $330; southern Europe's are lower). No guest fee: Airbnb moved its fee to the hosts (15.5%, in the
   *    price they show) from October 2025, the last listings by October 2026. Occupancy taxes Airbnb collects
   *    average about 8%.
   *  - Booking.com: no guest fee; apartments sometimes add cleaning (about 15% of a night across listings); VAT and
   *    city taxes not in the shown price average about 10%.
   *  - Hotel: housekeeping is included; VAT, sales and city taxes added at the desk average about 12%.
   * A stay's price a night is for a number of people: each platform prices a listing or a room for the guests searched
   * for, so the plan keeps a price for each number of people typed (model.nightlyFor).
   */
  const STAYS = {
    airbnb: { name: 'Airbnb', cleaning: 0.4, service: 0, tax: 8,
      cleaningNote: 'Once per stay, about 40% of a night', serviceNote: "Airbnb's fee is in the host's price now", taxNote: 'Occupancy taxes Airbnb collects',
      guestNote: "Airbnb's price a night changes with the number of guests you search for" },
    booking: { name: 'Booking.com', cleaning: 0.15, service: 0, tax: 10,
      cleaningNote: 'Some apartments charge it once, about 15% of a night', serviceNote: 'No guest fee', taxNote: 'VAT and city tax not in the shown price',
      guestNote: 'Rooms are priced for the guests you search for; more people can mean a dearer room' },
    hotel: { name: 'Hotel', cleaning: 0, service: 0, tax: 12,
      cleaningNote: 'Housekeeping is included', serviceNote: 'No service fee', taxNote: 'VAT, sales and city taxes at the desk',
      guestNote: "A room's price depends on how many people stay in it; more can mean a bigger room" },
  };

  /**
   * What a stay's destination adds to the price shown, the trip's currency standing for the destination: a rate on
   * nights + cleaning (taxes left out of the price) and a city tax a person a night, in that currency. `visitors` is
   * the rate for visitors from abroad (a trip in a currency that isn't the home one) where they pay less. A currency
   * not listed keeps each platform's own estimate (STAYS). From the sources, December 2026:
   *  - USD: US lodging taxes average 15.5% (U.S. Travel's 2025 tax study); Ecuador's VAT is 15%.
   *  - Europe: prices shown include VAT; cities add a tax a person a night (Prague about €2, Lisbon €4, Rome €4 to
   *    €10, Paris and Barcelona about €8 for a 4-star) or a share of the room (Vienna 5%, Amsterdam 12.5%).
   *  - CAD: GST or HST plus a city accommodation tax (Toronto 6%, Alberta's levy 6%). MXN: 16% VAT plus a state
   *    lodging tax of 3% to 6% (Mexico City 3.5%). JPY: consumption tax is in the price; cities add ¥100 to ¥1,000 a
   *    person a night. SGD: rates come before the 10% service charge and 9% GST.
   *  - Colombia charges no VAT on stays to non-residents, Peru no IGV to non-resident tourists, Chile no VAT to
   *    foreign tourists paying in dollars; Argentina and Uruguay give it back to foreign tourists paying by card.
   */
  const STAY_TAXES = {
    USD: { pct: 15, note: 'Lodging taxes in the US average 15.5%' },
    PAB: { pct: 10, note: "Panama's 10% tourism tax" },
    CAD: { pct: 16, note: 'GST or HST and a city accommodation tax, about 16%' },
    MXN: { pct: 19.5, note: '16% VAT and a state lodging tax of 3% to 6%' },
    EUR: { pct: 0, city: 4, note: 'VAT is in the price; cities add a tax a person a night, about €2 to €10' },
    CHF: { pct: 0, city: 3, note: 'VAT is in the price; towns add a tax a person a night, about CHF 3' },
    GBP: { pct: 0, note: 'VAT is in the price' }, SEK: { pct: 0, note: 'VAT is in the price' },
    NOK: { pct: 0, note: 'VAT is in the price' }, DKK: { pct: 0, note: 'VAT is in the price' },
    ISK: { pct: 0, note: 'VAT is in the price' }, PLN: { pct: 0, note: 'VAT is in the price' },
    RON: { pct: 0, note: 'VAT is in the price' }, BGN: { pct: 0, note: 'VAT is in the price' },
    CZK: { pct: 0, city: 50, note: 'VAT is in the price; Prague adds 50 CZK a person a night' },
    HUF: { pct: 4, note: "VAT is in the price; Budapest's tourist tax is 4%" },
    TRY: { pct: 2, note: 'VAT is in the price; a 2% accommodation tax is added' },
    JPY: { pct: 0, city: 200, note: 'Consumption tax is in the price; cities add ¥100 to ¥1,000 a person a night' },
    AUD: { pct: 0, note: 'GST is in the price' }, NZD: { pct: 0, note: 'GST is in the price' },
    SGD: { pct: 19.9, note: 'Rates come before the 10% service charge and 9% GST' },
    COP: { pct: 19, visitors: 0, note: '19% VAT, charged to residents', visitorNote: 'No VAT for visitors from abroad' },
    PEN: { pct: 18, visitors: 0, note: '18% IGV, charged to residents', visitorNote: 'No IGV for tourists from abroad' },
    CLP: { pct: 19, visitors: 0, note: '19% VAT, charged to residents', visitorNote: 'No VAT for tourists from abroad paying in dollars' },
    ARS: { pct: 21, visitors: 0, note: '21% VAT, charged to residents', visitorNote: 'Tourists from abroad paying by card get the VAT back' },
    UYU: { pct: 10, visitors: 0, note: '10% VAT, charged to residents', visitorNote: 'Tourists from abroad paying by card get the VAT back' },
    DOP: { pct: 28, note: '18% ITBIS and the 10% service charge' },
    CRC: { pct: 13, note: "Costa Rica's 13% VAT" },
    GTQ: { pct: 22, note: '12% VAT and the 10% tourism tax' },
  };

  /**
   * How a price a night usually grows with the guests, for a number of people with no price typed. A host sets how many
   * guests the price covers, most often 2, and a charge a night for each guest past them. About a third of Airbnb
   * listings charge one (half of those sleeping 3 or more), mostly $25 a guest a night or less: about 10% of a night
   * (BnB Facts on ~192,000 US listings; PriceLabs and Hospitable's guides). Rooms elsewhere follow the same line:
   * priced for 2, more for a third person.
   */
  const GUESTS = { included: 2, share: 0.1 };

  // the bank's fee on card payments abroad, in %. Cash has no fee setting: each trip keeps the exchange houses' rates
  const DEFAULT_SETTINGS = { home: 'COP', cardFee: 2 };

  let n = 0;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + (n++).toString(36);
  const item = (name, price, who, often, count) => ({ id: uid(), name, price, who: who || 'person', often: often || 'once', count: count || 1 });

  /** The workbook's Trip tab, as a trip: 15 days, 3 people, flights and stay paid in pesos, the rest in euros.
   *  tr translates the trip's and its costs' names (TripI18n.T); they're then the user's to rename. */
  function sampleTrip(tr) {
    const L = tr || ((x) => x);
    return {
      id: uid(), name: L('Europe'), created: Date.now(), updated: Date.now(),
      people: 3, days: 15, currency: 'EUR', rateMode: 'live', manualRate: 4069, cashVia: 'local', cashRate: null, usdRate: null, usdThere: null,
      sections: {
        flights: { currency: 'local', pay: 'card', airline: 'avianca', haul: 'long', roundTrip: true, stops: 0,
          seat: 'standard', bagCount: 3, cabin: false, seatPrice: null, bagFirst: null, bagSecond: null, cabinPrice: null,
          items: [item(L('Tickets'), 5500000, 'person', 'once')] },
        stays: { currency: 'local', pay: 'card', platform: 'airbnb', nightly: 0, byPeople: { 3: 900000 }, nights: null,
          cleaning: null, service: null, tax: null, cityTaxNight: null, items: [] },
        food: { currency: 'foreign', pay: 'card', service: 10, items: [
          item(L('Breakfast'), 15, 'person', 'night'), item(L('Lunch'), 30, 'person', 'night'),
          item(L('Coffee and snacks'), 7.5, 'person', 'night'), item(L('Dinner'), 30, 'person', 'day')] },
        transit: { currency: 'foreign', pay: 'card', items: [
          item(L('Airport to the stay'), 40, 'person', 'once'), item(L('Out and back each day'), 25, 'group', 'night', 2),
          item(L('Stay to the airport'), 40, 'person', 'once')] },
        experiences: { currency: 'foreign', pay: 'card', items: [
          item(L('Day trip by train'), 100, 'person', 'once'), item(L('Second day trip'), 100, 'person', 'once'),
          item(L('Short train ride'), 50, 'person', 'once')] },
        insurance: { currency: 'local', pay: 'card', items: [item('Assist-365', 405000, 'group', 'once')] },
      },
    };
  }

  /** A new trip: the same shape with nothing priced yet (airline and stay estimates fill in as prices go in). */
  function blankTrip(home, currency, tr) {
    const L = tr || ((x) => x);
    return {
      id: uid(), name: L('New trip'), created: Date.now(), updated: Date.now(),
      people: 2, days: 7, currency: currency || (home === 'EUR' ? 'USD' : 'EUR'), rateMode: 'live', manualRate: null, cashVia: 'local', cashRate: null, usdRate: null, usdThere: null,
      sections: {
        flights: { currency: 'local', pay: 'card', airline: 'avianca', haul: 'long', roundTrip: true, stops: 0,
          seat: 'none', bagCount: 2, cabin: false, seatPrice: null, bagFirst: null, bagSecond: null, cabinPrice: null,
          items: [item(L('Tickets'), 0, 'person', 'once')] },
        stays: { currency: 'foreign', pay: 'card', platform: 'airbnb', nightly: 0, byPeople: {}, nights: null,
          cleaning: null, service: null, tax: null, cityTaxNight: null, items: [] },
        food: { currency: 'foreign', pay: 'card', service: 10, items: [
          item(L('Breakfast'), 0, 'person', 'night'), item(L('Lunch'), 0, 'person', 'night'), item(L('Dinner'), 0, 'person', 'day')] },
        transit: { currency: 'foreign', pay: 'cash', items: [item(L('Airport transfers'), 0, 'person', 'once', 2)] },
        experiences: { currency: 'foreign', pay: 'card', items: [] },
        insurance: { currency: 'local', pay: 'card', items: [item(L('Travel insurance'), 0, 'person', 'once')] },
      },
    };
  }

  root.TripData = { CATEGORIES, LAMPS, CURRENCIES, CURRENCY, SEED_RATES, AIRLINES, AIRLINE, STAYS, STAY_TAXES, GUESTS,
    DEFAULT_SETTINGS, sampleTrip, blankTrip, item, uid };
  if (typeof module !== 'undefined') module.exports = root.TripData;
})(typeof window !== 'undefined' ? window : globalThis);
