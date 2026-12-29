const test = require('node:test'), assert = require('node:assert');
const { Taste, Played, KINDS, THEMES } = require('../taste.js');
// The feed is dealt by chance. Here the chance is the same on every run, so that a test never fails out of bad luck.
// SEED=5 node --test test/taste.test.js deals another hand.
let seed = +process.env.SEED || 1;
Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const items = Object.keys(KINDS).flatMap(kind => THEMES.flatMap(theme => [1, 2].map(n => ({ id: `${kind}-${theme}-${n}`, kind, theme, source: `${kind} source ${n}` }))));
const share = (t, f, n = 3000) => { let k = 0; for (let i = 0; i < n; i++) { const x = t.pick(items); t.show(x); k += f(x); } return k / n; };

test('the feed never runs out, even from one item', () => {
  const t = new Taste(null);
  for (let i = 0; i < 5000; i++) assert.ok(t.pick(items));
  for (let i = 0; i < 10; i++) assert.equal(t.pick(items.slice(0, 1)).id, items[0].id);
});
test('nothing repeats close together', () => {
  const t = new Taste(null), seen = [];
  for (let i = 0; i < 2000; i++) { const x = t.pick(items); assert.ok(!seen.slice(-20).includes(x.id)); seen.push(x.id); }
});
test('thumbs up brings more and thumbs down brings less', () => {
  // Average over many new users who each vote on 4 hope items, then scroll 100 cards.
  const hope = i => i.theme === 'hope', voted = items.filter(hope).filter((_, n) => n % 4 === 0).slice(0, 4);
  const average = v => { let sum = 0; for (let k = 0; k < 60; k++) { const t = new Taste(null); if (v) voted.forEach(i => t.vote(i, v)); sum += share(t, hope, 100); } return sum / 60; };
  const plain = average(0), up = average(1), down = average(-1);
  assert.ok(up > plain * 1.5, `${up} vs ${plain}`);
  assert.ok(down < plain * .5, `${down} vs ${plain}`);
});
test('For you is mostly Shorts until other things are liked, and never only Shorts', () => {
  const deal = t => { let k = 0, row = 0, longest = 0; for (let n = 0; n < 2000; n++) { const s = t.pick(items, undefined, t.lead()).kind === 'short'; k += s; row = s ? row + 1 : 0; longest = Math.max(longest, row); } return [k / 2000, longest]; };
  const t = new Taste(null), others = items.filter(i => i.kind !== 'short'), [start, longest] = deal(t);
  assert.ok(start > .6 && start < .75, `${start}`); assert.ok(longest < 9, `${longest}`);
  others.filter(i => i.kind === 'verse').slice(0, 3).forEach(i => t.vote(i, 1));
  const [some] = deal(t);
  assert.ok(some < start - .15, `${some} vs ${start}`);
  others.filter(i => i.kind === 'prayer').slice(0, 3).forEach(i => t.vote(i, 1));
  const [few] = deal(t);
  assert.ok(few > .08 && few < .3, `${few}`);
  items.filter(i => i.kind === 'short').slice(0, 6).forEach(i => t.vote(i, 1));
  assert.ok(deal(t)[0] > .6);
});
test('a disliked item does not come back, and voting twice undoes the vote', () => {
  const t = new Taste(null), x = items[0];
  t.vote(x, -1);
  assert.equal(share(t, i => i.id === x.id), 0);
  assert.equal(t.vote(x, -1), 0);
  assert.equal(t.w['theme:' + x.theme], undefined);
});
test('likes survive closing the app', () => {
  const m = {}, store = { getItem: k => m[k] ?? null, setItem: (k, v) => m[k] = v };
  const a = new Taste(store); a.vote(items[0], 1); a.save(items[1]);
  const b = new Taste(store);
  assert.equal(b.weight('theme:' + items[0].theme), 1);
  assert.deepEqual(b.saved, [items[1].id]);
});
test('the streak counts days in a row', () => {
  const t = new Taste(null), at = (m, d, h = 9) => new Date(2027, m - 1, d, h);
  const sum = (...d) => { const { recent, ...s } = t.streak(at(...d)); return s; };
  assert.deepEqual(sum(1, 1), { current: 0, longest: 0, total: 0 });
  for (const d of [[2, 26], [2, 27], [2, 28], [3, 1]]) { t.visit(at(...d)); t.visit(at(...d, 23)); }
  assert.deepEqual(sum(3, 1, 23), { current: 4, longest: 4, total: 4 });
  assert.equal(t.streak(at(3, 2)).current, 4);  // not opened yet today
  assert.equal(t.streak(at(3, 3)).current, 4);  // one missed day does not end it
  assert.equal(t.streak(at(3, 4)).current, 0);  // two do
  t.visit(at(3, 3));
  assert.deepEqual(sum(3, 3), { current: 5, longest: 5, total: 5 });
  assert.deepEqual(t.streak(at(3, 3)).recent.slice(0, 3), ['2027-03-03', '2027-03-01', '2027-02-28']);
  t.visit(at(3, 6));
  assert.deepEqual(sum(3, 6), { current: 1, longest: 5, total: 6 });
});
test('the reminder and the feed have the same verse of the day', () => {
  const fs = require('fs'), rows = JSON.parse(fs.readFileSync(`${__dirname}/../data/verses.json`)), sw = fs.readFileSync(`${__dirname}/../sw.js`, 'utf8');
  const pick = new Function('rows', 'Date', `const short = rows${sw.match(/\(await r\.json\(\)\)(\.filter\([^;]*?\));/)[1]}; ${sw.match(/const d = new Date\(\), day = [^;]*;/)[0]} return v;`);
  for (const at of [new Date(2026, 11, 29, 8), new Date(2027, 5, 1, 23, 59)]) assert.equal(pick(rows, class extends Date { constructor(...a) { super(...(a.length ? a : [+at])); } }).id, Taste.verseOf(rows, at).id);
});
test('the streak runs through a change of the clocks and is kept', () => {
  const box = {}, store = { getItem: k => box[k], setItem: (k, v) => { box[k] = v; } }, t = new Taste(store);
  for (let d = 25; d <= 31; d++) t.visit(new Date(2027, 2, d, 0, 30));
  t.vote(items[0], 1); t.reset();
  assert.equal(new Taste(store).streak(new Date(2027, 2, 31, 23, 59)).current, 7);
});
test('sections keep the order a person gives them, and new ones find a place', () => {
  const box = {}, store = { getItem: k => box[k], setItem: (k, v) => { box[k] = v; } }, t = new Taste(store), standard = t.sections();
  assert.equal(standard[0], 'short'); assert.ok(!standard.includes('hymn') && !standard.includes('gospel'));
  const mine = [...standard].reverse();
  t.arrange(mine, ['music']);
  const again = new Taste(store);
  assert.deepEqual(again.sections(), mine); assert.deepEqual(again.hidden, ['music']);
  again.order = ['prayer', 'gone', 'short', 'prayer'];
  assert.equal(again.sections().length, standard.length); assert.deepEqual([...again.sections()].sort(), [...standard].sort());
  assert.equal(again.sections()[0], 'prayer');
  t.arrange(standard, []); assert.deepEqual(t.order, []);
});
test('a thumbs down on a Short hides its YouTube channel everywhere, until it is brought back', () => {
  const kept = new Map(), store = { getItem: k => kept.get(k), setItem: (k, v) => kept.set(k, v) };
  const rows = [1, 2, 3].flatMap(n => ['short', 'video', 'author'].map(kind => ({ id: `${kind}-${n}`, kind, theme: 'faith', source: n === 3 ? 'B' : 'A' })));
  new Taste(store).vote(rows[0], -1);
  const t = new Taste(store), seen = new Set();
  for (let i = 0; i < 600; i++) seen.add(t.pick(rows).id);
  assert.deepEqual([...seen].sort(), ['author-1', 'author-2', 'author-3', 'short-3', 'video-3']);
  assert.ok(t.weight('theme:faith') < 0);
  assert.equal(t.pick(rows.slice(0, 5), 'video').source, 'A');  // nothing else left
  t.unblock('A');
  assert.deepEqual([t.blocked, Object.keys(t.votes)], [[], []]);
  t.vote(rows[1], -1);
  assert.deepEqual(t.blocked, []);  // only Shorts do this
});
test('the history keeps the place in a podcast, and unfinished episodes stay longest', () => {
  const kept = {}, store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  const p = new Played(store), pod = { id: 'c-1', kind: 'podcast', title: 'One' };
  p.add(pod, 1); p.place('c-1', 605.4, 1800);
  for (let n = 0; n < 250; n++) p.add({ id: 's-' + n, kind: 'short' }, n + 2);
  const again = new Played(store);
  assert.equal(again.at('c-1'), 605); assert.equal(again.left('c-1'), '20 min left'); assert.equal(again.list.length, 201);
  again.add(pod, 999); assert.equal(again.list[0].item.id, 'c-1'); assert.equal(again.at('c-1'), 605);
  again.place('c-1', 1790, 1800); assert.equal(again.at('c-1'), 0);
  again.place('c-1', 4, 1800); assert.equal(again.left('c-1'), '');
});
test('no Short comes back before all the others were shown, also after opening the app again', () => {
  const kept = {}, store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  const shorts = Array.from({ length: 60 }, (_, n) => ({ id: 's' + n, kind: 'short', theme: 'hope', source: 'channel ' + n % 10 })), shown = [];
  for (let open = 0; open < 6; open++) {
    const t = new Taste(store);
    if (!open) t.vote(shorts[0], 1);
    for (let n = 0; n < 10; n++) { const i = t.pick(t.shortlist(shorts, i => +i.id.slice(1) % 2), 'short'); shown.push(i.id); t.show(i); }
  }
  assert.equal(new Set(shown).size, 60);
  const t = new Taste(store); t.vote(shorts[3], -1);
  assert.ok(t.shortlist(shorts, () => true).every(i => i.source !== 'channel 3'));
});
test('someone new sees the most watched and liked Shorts first, and later their own votes decide', () => {
  const t = new Taste(null), shorts = Array.from({ length: 300 }, (_, n) => ({ id: 's' + n, kind: 'short', theme: 'hope', source: 'channel ' + n % 10, views: 1000 * (n + 1), ...(n === 0 && { likes: 90000 }) })), shown = [];
  assert.ok(t.shortlist(shorts, () => true).some(i => i.id === 's0'));  // few views, but very many likes
  for (let n = 0; n < 61; n++) { const i = t.pick(t.shortlist(shorts, () => true), 'short'); shown.push(+i.id.slice(1)); t.show(i); }
  assert.ok(shown.slice(0, 20).filter(Boolean).every(n => n > 250));
  assert.ok(t.shortlist(shorts, () => true).length > 5);
});
test('the topics someone chose give the feed its start, and count for less with every vote', () => {
  const kept = {}, store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  const t = new Taste(store), items = Array.from({ length: 200 }, (_, n) => ({ id: 'i' + n, kind: 'verse', theme: n % 10 ? 'wisdom' : 'peace', text: n % 10 === 1 ? 'Do not be anxious' : 'x', source: 'BSB' }));
  t.choose(['peace']);
  assert.equal(t.topic(items[0]), 'peace'); assert.equal(t.topic(items[1]), 'peace'); assert.equal(t.topic(items[2]), undefined);
  assert.equal(t.why(items[1]), 'You chose Peace and anxiety');
  let hits = 0; for (let k = 0; k < 20; k++) { const p = new Taste(); p.choose(['peace']); for (let n = 0; n < 60; n++) if (p.topic(p.pick(items))) hits++; }
  assert.ok(hits / 20 > 25, `${hits / 20}`);  // a fifth of all items. Twenty tries, because one can miss by chance
  const start = t.lean(items[0]);
  for (let n = 0; n < 40; n++) t.vote(items[n], 1);
  assert.ok(t.lean(items[0]) < start / 2);
  assert.deepEqual(new Taste(store).topics, ['peace']);
});
test('the ad-free choice is kept, and a free recording is not a YouTube item', () => {
  const kept = {}, store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, t = new Taste(store);
  t.adfree = true; t.keep();
  assert.equal(new Taste(store).adfree, true);
  assert.ok(Taste.onYouTube({ kind: 'music', video: 'x' })); assert.ok(!Taste.onYouTube({ kind: 'music', audio: 'x' }));
});
test('a saved Short stays saved after it has left the feed', () => {
  const m = new Map(), store = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, short = { id: 's-abcdefghijk', kind: 'short', title: 'One', source: 'Someone', theme: 'hope' };
  new Taste(store).save(short);
  assert.deepEqual(new Taste(store).kept[short.id], short);
  new Taste(store).save(short);
  assert.deepEqual(new Taste(store).kept, {});
  m.set('manna-kept', '{"x":{"id":"y","kind":"short"},"__proto__":3}');
  assert.deepEqual(new Taste(store).kept, {});
});

test('later is a list of its own, and what is on either list keeps its copy', () => {
  const kept = {}, store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }, t = new Taste(store), i = { id: 's-abc', kind: 'short', title: 'A', source: 'B', theme: 'hope', video: 'abc' };
  assert.equal(t.save(i, t.later), true); assert.equal(t.save(i), true); assert.equal(t.save(i), false);
  assert.deepEqual(new Taste(store).later, ['s-abc']); assert.deepEqual(new Taste(store).kept['s-abc'], i);
  t.save(i, t.later);
  assert.deepEqual(new Taste(store).kept, {});
});
test('someone new starts with six sections, and everyone else keeps theirs', () => {
  const store = text => { const kept = text ? { manna: text } : {}; return { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }; };
  const s = store(), t = new Taste(s);
  assert.deepEqual(t.hidden, ['video', 'author', 'prayer']); t.keep();
  assert.deepEqual(new Taste(s).hidden, t.hidden);
  assert.deepEqual(new Taste(store('{"seen":{"a":1}}')).hidden, []);
});

test('what got a thumbs down is listed as hidden, stays there after a restart, and can come back', () => {
  const kept = {}, store = { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
  const verse = { id: 'v-x', kind: 'verse', theme: 'hope', text: 'a', ref: 'John 1:1', source: 'BSB' }, short = { id: 's-x', kind: 'short', theme: 'faith', title: 'b', source: 'Someone', video: 'abcdefghijk' };
  const t = new Taste(store);
  t.vote(verse, -1); t.vote(short, -1);
  assert.deepEqual(t.down, ['s-x', 'v-x']);
  const again = new Taste(store);
  assert.deepEqual([again.down, again.kept['s-x'].title, again.pick([verse], 'verse')], [['s-x', 'v-x'], 'b', null]);
  again.restore(short); again.restore(verse);
  assert.deepEqual([again.down, again.blocked, Object.keys(again.kept)], [[], [], []]);
  again.save(verse); again.vote(verse, -1); again.vote(verse, -1);
  assert.ok(again.kept['v-x']);  // still saved
});
test('new arrivals come up more often, for someone who has used Manna for a while', () => {
  const taste = new Taste(), today = Taste.day(new Date());
  const shorts = Array.from({ length: 200 }, (_, n) => ({ id: `s-${n}`, kind: 'short', theme: 'faith', source: `c${n % 20}`, ...(n < 5 ? { date: today } : { date: '2020-01-01' }) }));
  shorts.slice(100).forEach(i => { taste.seen[i.id] = 1; });
  let lists = 0;
  for (let n = 0; n < 1000; n++) if (taste.shortlist(shorts, () => true).every(i => i.date === today)) lists++;
  assert.ok(lists > 300 && lists < 500, `${lists}`);
  const quotes = Array.from({ length: 50 }, (_, n) => ({ id: `q-${n}`, kind: 'author', theme: 'faith', source: 'x', ...(!n && { added: today }) }));
  let first = 0;
  for (let n = 0; n < 1000; n++) if (new Taste().pick(quotes).id === 'q-0') first++;
  assert.ok(first > 40 && first < 120, `${first}`);
});
