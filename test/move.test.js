const test = require('node:test'), assert = require('node:assert');
const { Move } = require('../move.js');
const box = (o = {}) => ({ get length() { return Object.keys(o).length; }, key: n => Object.keys(o)[n], getItem: k => o[k] ?? null, setItem: (k, v) => { o[k] = v; }, o });

test('everything arrives at an empty place, except the sign-in', () => {
  const old = box({ manna: JSON.stringify({ saved: ['v-1'], days: ['2026-12-26'], asked: true }), 'manna-mode': 'dark', 'yv-session': '{"access":"x"}', 'manna-moved': 'yes' }), to = box();
  assert.ok(Move.unpack(to, Move.pack(old)));
  assert.deepEqual(to.o, { manna: old.o.manna, 'manna-mode': 'dark' });
});
test('what is there already stays', () => {
  const old = box({ manna: JSON.stringify({ votes: { a: { v: 1 } }, seen: { a: 3 }, saved: ['ü–1'], days: ['2026-12-26', '2026-12-27'] }), 'manna-played': JSON.stringify([{ item: { id: 'x' }, when: 5, at: 90 }, { item: { id: 'y' }, when: 1 }]) });
  const to = box({ manna: JSON.stringify({ votes: { b: { v: -1 } }, seen: { a: 1, b: 2 }, saved: ['v-2'], days: ['2026-12-27'] }), 'manna-played': JSON.stringify([{ item: { id: 'x' }, when: 3 }, { item: { id: 'z' }, when: 2 }]) });
  assert.ok(Move.unpack(to, Move.pack(old)));
  assert.deepEqual(JSON.parse(to.o.manna), { votes: { b: { v: -1 }, a: { v: 1 } }, seen: { a: 3, b: 2 }, saved: ['ü–1', 'v-2'], days: ['2026-12-26', '2026-12-27'] });
  assert.deepEqual(JSON.parse(to.o['manna-played']).map(e => [e.item.id, e.when]), [['x', 5], ['z', 2], ['y', 1]]);
});
test('other text is refused', () => {
  const to = box();
  for (const t of ['', 'hello', btoa('{}'), btoa('{"other":"1"}'), btoa(JSON.stringify({ 'manna-played': '[{"item":{"id":"x","link":"javascript:alert(1)"}}]' }))]) assert.equal(Move.unpack(to, t), false);
  assert.deepEqual(to.o, {});
});
