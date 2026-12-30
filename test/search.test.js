const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { Search } = require('../search.js');
const data = f => path.join(__dirname, '..', 'data', f);
const s = new Search();
s.loadBible(fs.readFileSync(data('bible.txt'), 'utf8'));
s.loadItems(['shorts', 'videos', 'podcasts', 'author_prayers'].flatMap(f => JSON.parse(fs.readFileSync(data(f + '.json')))));

test('the whole Bible is there', () => { assert.equal(s.books.length, 66); assert.equal(s.verses.length, 31086); });  // 31,102 less the 16 this translation leaves blank
test('references in the ways people type them', () => {
  const ref = q => { const r = s.reference(q); return r && `${r.book} ${r.chapter}:${r.from}-${r.to}`; };
  assert.equal(ref('John 3:16'), 'John 3:16-16');
  assert.equal(ref('jn 3.16'), 'John 3:16-16');
  assert.equal(ref('1cor 13'), '1 Corinthians 13:0-0');
  assert.equal(ref('Psalms 23:1-4'), 'Psalm 23:1-4');
  assert.equal(ref('phil 4:6'), 'Philippians 4:6-6');
  assert.equal(ref('John 99'), null);
  assert.equal(ref('peace'), null);
});
test('an exact phrase comes first', () => assert.equal(s.find('the lord is my shepherd').bible[0].ref, 'Psalm 23:1'));
test('apostrophes and capitals do not matter', () => assert.ok(s.find('GODS love').bible.length));
test('every word has to match', () => assert.equal(s.find('shepherd zzzz').bible.length, 0));
test('topics find related words', () => {
  const r = s.find('anxiety');
  assert.ok(r.bible.some(v => v.ref === 'Philippians 4:6'));
  assert.ok(r.related.includes('anxious'));
  assert.ok(r.items.length);
});
test('people and sermons', () => assert.ok(s.find('Alistair Begg').items.every(i => /begg/i.test(i.source + i.title))));
test('Elisabeth Elliot is found however her name is spelled', () => { for (const q of ['Elisabeth Elliot', 'Elizabeth Elliot', 'elizabeth elliott']) assert.ok(s.find(q).items.some(i => i.source === 'Elisabeth Elliot'), q); });
test('so is Corrie ten Boom', () => { for (const q of ['Corrie ten Boom', 'Corey ten boom']) assert.ok(s.find(q).items.some(i => i.source === 'Corrie ten Boom'), q); });
test('odd input is harmless', () => { for (const q of ['', '   ', '(', '\\', '***', 'é', '“']) s.find(q); });
test('a word spelled wrong gets the nearest known one', () => {
  for (const [wrong, right] of [['anxeity', 'anxiety'], ['forgivness', 'forgiveness'], ['shepard', 'shepherd'], ['Spurgon', 'spurgeon'], ['fear of deth', 'fear of death']]) assert.equal(s.nearest(wrong), right);
  assert.equal(s.nearest('shepherd'), null);
  assert.equal(s.nearest('xqzvkw'), null);
});
