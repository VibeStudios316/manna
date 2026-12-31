const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
const Plans = require('../plans.js');
const verses = fs.readFileSync(`${__dirname}/../data/bible.txt`, 'utf8').split('\n').map(l => /^(.+?) (\d+):\d+\t/.exec(l)).filter(Boolean).map(m => ({ book: m[1], chapter: +m[2] }));
const sizes = { year: [365, 1189], nt90: [90, 260], wisdom: [31, 181], gospels: [30, 89], john: [21, 21] };
test('every plan has its days and every chapter once', () => {
  for (const { id } of Plans.LIST) {
    const days = Plans.days(id, verses), all = days.flat().map(String);
    assert.strictEqual(days.length, sizes[id][0], id);
    assert.strictEqual(all.length, sizes[id][1], id);
    assert.strictEqual(new Set(all).size, all.length, id);
    assert.ok(days.every(d => d.length), id);
  }
});
test('labels and the next day', () => {
  assert.strictEqual(Plans.label([['Genesis', 1], ['Genesis', 2], ['Exodus', 1]]), 'Genesis 1–2, Exodus 1');
  assert.strictEqual(Plans.next([1, 2, 4], 5), 3);
  assert.strictEqual(Plans.next([1], 1), 0);
});
