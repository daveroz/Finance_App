// Every phrase the app shows must have its Spanish: this reads the code for T('…') and checks the dictionary.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const I = require('../js/i18n.js');
const D = require('../js/data.js');

// the first argument of each T(…) call written as a plain string: '…', "…" or `…` without ${}
function phrases(src) {
  const out = new Set();
  const re = /\bT\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\$]|\\.)*)`)/g;
  let m;
  while ((m = re.exec(src))) out.add((m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, '$1'));
  return out;
}

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('every phrase in the app has its Spanish', () => {
  const missing = [];
  for (const f of ['js/app.js', 'js/store.js']) for (const p of phrases(read(f))) if (!(p in I.ES)) missing.push(`${f}: ${p}`);
  assert.deepStrictEqual(missing, []);
});

test('the names the data gives the app have their Spanish', () => {
  const names = [...D.CATEGORIES.map((c) => c.name), ...Object.values(D.STAYS).flatMap((p) => [p.name, p.cleaningNote, p.serviceNote, p.taxNote, p.guestNote]),
    ...Object.values(D.STAY_TAXES).flatMap((d) => [d.note, d.visitorNote].filter(Boolean))];
  for (const a of D.AIRLINES) for (const h of a.home.split(' · ')) names.push(h);
  // the rows the model adds by itself (js/model.js)
  names.push('Another airline', 'Seats', 'Checked bags', 'Cabin bag', 'Nights', 'Cleaning', 'Service fee', 'Taxes', 'Service and tips');
  const missing = [...new Set(names)].filter((x) => x && !(x in I.ES));
  assert.deepStrictEqual(missing, []);
});

test('each Spanish phrase keeps the blanks of its English one', () => {
  const blanks = (s) => (s.match(/\{\w+\}/g) || []).sort().join(' ');
  const wrong = Object.entries(I.ES).filter(([en, es]) => blanks(en) !== blanks(es));
  assert.deepStrictEqual(wrong, []);
});

test('Spanish fills the blanks and counts with the right noun', () => {
  I.setLang('es');
  try {
    assert.strictEqual(I.T('Trip total'), 'Total del viaje');
    assert.strictEqual(I.T('Paid in {cur}, no fees', { cur: 'EUR' }), 'Pagado en EUR, sin comisiones');
    assert.strictEqual(I.n(1, 'night'), '1 noche');
    assert.strictEqual(I.n(3, 'night'), '3 noches');
    assert.strictEqual(I.n(2, 'person'), '2 personas');
    assert.strictEqual(I.T('A phrase nobody wrote'), 'A phrase nobody wrote');
  } finally { I.setLang('en'); }
});

test('English is the key and stays as written', () => {
  I.setLang('en');
  assert.strictEqual(I.T('Trip total'), 'Trip total');
  assert.strictEqual(I.T('{amount} in cash at {rate}', { amount: '50 EUR', rate: '4,400 COP' }), '50 EUR in cash at 4,400 COP');
  assert.strictEqual(I.n(1, 'person'), '1 person');
  assert.strictEqual(I.n(2, 'person'), '2 people');
  assert.strictEqual(I.currencyName('EUR', 'Euro'), 'Euro');
});

test('a new and a sample trip are named in the language', () => {
  I.setLang('es');
  try {
    const t = D.blankTrip('COP', 'EUR', I.T);
    assert.notStrictEqual(t.name, D.blankTrip('COP', 'EUR').name);
    const s = D.sampleTrip(I.T);
    assert.strictEqual(s.name, 'Europa');
    for (const sec of Object.values(s.sections)) for (const it of sec.items || []) if (it.name !== 'Assist-365') assert.ok(!(it.name in I.ES), `${it.name} is still in English`);
    assert.strictEqual(D.sampleTrip().name, 'Europe');
  } finally { I.setLang('en'); }
});
