const test = require('node:test'), assert = require('node:assert'), fs = require('fs');
const { Search, storyPlace } = require('../search.js');
const read = f => fs.readFileSync(`${__dirname}/../${f}`, 'utf8');
const search = new Search();
search.loadBible(read('data/bible.txt'));
search.loadStories(read('data/stories.txt'));
const has = (book, c, v) => search.verses.some(x => x.book === book && x.chapter === c && x.verse === v);

test('every story points to verses that exist', () => {
  assert.ok(search.stories.length >= 200, `${search.stories.length} stories`);
  assert.strictEqual(new Set(search.stories.map(s => s.name)).size, search.stories.length);
  for (const s of search.stories) for (const ref of s.refs) {
    const p = storyPlace(ref);
    assert.ok(p && has(p.book, p.chapter, p.from) && has(p.book, p.last, p.to) && (p.last > p.chapter || p.to >= p.from), `${s.name}: ${ref}`);
  }
});
test('a story is found by its name and by other words for it', () => {
  const first = q => search.findStories(q)[0]?.name;
  assert.strictEqual(first('david and goliath'), 'David and Goliath');
  assert.strictEqual(first('Noahs ark'), "Noah's Ark and the Flood");
  assert.strictEqual(first('story of the prodigal son'), 'The Prodigal Son');
  assert.strictEqual(first('shadrach'), 'The Fiery Furnace');
  assert.strictEqual(first('loaves and fishes'), 'Feeding the Five Thousand');
  assert.deepStrictEqual(search.findStories('the'), []);
});
