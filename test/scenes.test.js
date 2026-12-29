// Backdrops: colours for the time of day, never the same colours twice in a row, and one of its own for each day.
const test = require('node:test'), assert = require('node:assert');
global.document = { documentElement: { dataset: {} } }; global.innerWidth = 390; global.innerHeight = 844; global.localStorage = { getItem: () => null };
const { ART, LOOKS, backdrop, dayBackdrop, drawScene, sceneFor, partOfDay } = require('../scenes.js');
const parts = ['morning', 'day', 'evening', 'night'];
test('the day has its parts', () => assert.deepEqual([3, 6, 12, 18, 22].map(h => partOfDay(new Date(2027, 0, 1, h))), ['night', 'morning', 'day', 'evening', 'night']));
for (const theme of Object.keys(LOOKS)) test(`${theme} changes with the day and from card to card`, () => {
  for (const time of parts) {
    const seen = [];
    for (let i = 0; i < 60; i++) {
      const b = backdrop(seen, theme, time), svg = drawScene(b, theme);
      assert.ok(!seen.length || b.hue !== seen.at(-1).hue);
      assert.ok(LOOKS[theme].times[time]?.includes(b.hue) ?? time === 'night');
      assert.doesNotMatch(svg, /NaN|undefined/);
      if (time === 'night') assert.ok(sceneFor(b, theme).ink > '#888888');
      seen.push(b);
    }
    const [a, b, again] = ['2027-01-01', '2027-01-02', '2027-01-01'].map(d => dayBackdrop(d, theme, time));
    assert.deepEqual(a, again); assert.notEqual(a.hue + a.place, b.hue + b.place);
    assert.doesNotMatch(drawScene(a, theme), /NaN|undefined/);
  }
});
test('every painting has its picture, and words can be read on its sky', () => {
  const light = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  assert.deepEqual(require('node:fs').readdirSync(__dirname + '/../data/art').sort(), Object.keys(ART).map(k => k + '.webp').sort());
  for (const [k, a] of Object.entries(ART)) for (const c of a.colors) {
    const [sky, , ink] = c.split(' ').map(light);
    assert.ok((Math.max(sky, ink) + .05) / (Math.min(sky, ink) + .05) >= 6.5, k);
  }
});
test('no painting comes back within five cards', () => {
  for (const time of parts) { const seen = []; for (let i = 0; i < 200; i++) { const b = backdrop(seen, 'paintings', time); assert.ok(!seen.slice(-4).some(u => u.place === b.place)); seen.push(b); } }
});
test('paintings show in their own theme only, also where a drawing has the same name', () => {
  for (const [theme, { places }] of Object.entries(LOOKS)) for (const place of Array.isArray(places) ? places : Object.keys(places))
    assert.equal(drawScene({ place, hue: Array.isArray(places) ? 0 : places[place][0], seed: 5, time: 'day' }, theme).includes('data/art/'), theme === 'paintings', `${theme} ${place}`);
});
