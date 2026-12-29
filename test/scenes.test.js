// Backdrops: colours for the time of day, never the same colours twice in a row, and one of its own for each day.
const test = require('node:test'), assert = require('node:assert');
global.document = { documentElement: { dataset: {} } }; global.innerWidth = 390; global.innerHeight = 844; global.localStorage = { getItem: () => null };
const { LOOKS, backdrop, dayBackdrop, drawScene, sceneFor, partOfDay } = require('../scenes.js');
const parts = ['morning', 'day', 'evening', 'night'];
test('the day has its parts', () => assert.deepEqual([3, 6, 12, 18, 22].map(h => partOfDay(new Date(2027, 0, 1, h))), ['night', 'morning', 'day', 'evening', 'night']));
for (const theme of Object.keys(LOOKS)) test(`${theme} changes with the day and from card to card`, () => {
  for (const time of parts) {
    const seen = [];
    for (let i = 0; i < 60; i++) {
      const b = backdrop(seen, theme, time), svg = drawScene(b, theme);
      assert.ok(!seen.length || b.hue !== seen.at(-1).hue);
      assert.ok(time === 'night' || LOOKS[theme].times[time].includes(b.hue));
      assert.doesNotMatch(svg, /NaN|undefined/);
      if (time === 'night') assert.ok(sceneFor(b, theme).ink > '#888888');
      seen.push(b);
    }
    const [a, b, again] = ['2027-01-01', '2027-01-02', '2027-01-01'].map(d => dayBackdrop(d, theme, time));
    assert.deepEqual(a, again); assert.notEqual(a.hue + a.place, b.hue + b.place);
    assert.doesNotMatch(drawScene(a, theme), /NaN|undefined/);
  }
});
