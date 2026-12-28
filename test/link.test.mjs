import test from 'node:test'; import assert from 'node:assert'; import { createRequire } from 'node:module';
const { Link, Linked } = createRequire(import.meta.url)('../link.js');
const box = (o = {}) => { const m = new Map(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), get: k => JSON.parse(m.get(k)) }; };
// The server's rules, as in reminder/worker.js.
function server() {
  const all = new Map(), said = [], state = { down: false };
  const fetch = async (url, { body }) => {
    if (state.down) throw new TypeError('Failed to fetch');
    const what = url.split('/').at(-1), o = JSON.parse(body), p = all.get(o.id), answer = (status, x) => new Response(JSON.stringify(x), { status });
    said.push(what);
    if (what === 'drop') { all.delete(o.id); return answer(200, {}); }
    if (what === 'read') return p ? answer(200, p.n === o.have ? { n: p.n } : p) : answer(404, {});
    if ((p?.n || 0) !== o.after) return p ? answer(409, { late: true, ...p }) : answer(404, {});
    all.set(o.id, { n: o.after + 1, data: o.data }); return answer(200, { n: o.after + 1 });
  };
  return { all, said, state, fetch };
}
const like = v => ({ v, keys: ['kind:verse'] });
const phone = () => box({ manna: { votes: { a: like(1), b: like(-1) }, seen: { a: 3 }, saved: ['a', 'x'], days: ['2026-12-27'], hidden: ['hymn'], autoplay: false, books: ['spurgeon', 'moody'], skip: ['p'] },
  'manna-bible': { book: 'Acts', chapter: 2, top: 90, size: 26, queue: { q: 1 }, colors: { '111/JHN.3.16': 'b4ffc1' }, saved: [{ id: 'b-NIV-John 3:16', kind: 'verse', source: 'New International Version', ref: 'John 3:16', text: 'WORDS' }] },
  'manna-kept': { a: { id: 'a', kind: 'verse', source: 'Berean Standard Bible', text: 'BSB' }, x: { id: 'x', kind: 'verse', source: 'Berean Standard Bible', abbr: 'NIV', text: 'WORDS', notes: ['n'] } },
  'manna-played': [{ item: { id: 'c-1', kind: 'podcast' }, when: 5, at: 100, long: 900 }], 'manna-look': 'space', 'yv-token': 'SECRET' });
const computer = () => box({ manna: { votes: { c: like(1) }, seen: { a: 1, c: 1 }, saved: ['c'], days: ['2026-12-28'], hidden: ['x', 'y'], autoplay: true, books: ['spurgeon'], skip: ['z'] }, 'manna-bible': { book: 'John', chapter: 1, size: 19 } });

test('a code is read in every way people write it, and nothing else is', () => {
  const code = Link.make();
  assert.match(code, /^([0-9A-HJKMNP-TV-Z]{4}-){4}[0-9A-HJKMNP-TV-Z]{4}$/); assert.notEqual(code, Link.make());
  for (const t of [code, code.toLowerCase(), code.replace(/-/g, ''), ` ${code.replace(/-/g, ' ')} `, `My Manna code: ${code}\n\nIt opens my Manna profile`, code.replace(/0/g, 'o').replace(/1/g, 'l')]) assert.equal(Link.clean(t), code, t);
  for (const t of ['', 'hello', code.slice(0, -1), code + 'A', 'What is on this device now is kept', 'U'.repeat(20)]) assert.equal(Link.clean(t), '', t);
});
test('two devices end up with the same profile, and nothing is lost on the way', async () => {
  const s = server(), A = phone(), B = computer(), a = new Linked(A, s), code = await a.create(), b = new Linked(B, s);
  await b.join(code); await a.sync();
  const m = B.get('manna');
  assert.deepEqual(Object.keys(m.votes).sort(), ['a', 'b', 'c']); assert.deepEqual([...m.saved].sort(), ['a', 'c', 'x']); assert.equal(m.seen.a, 3); assert.equal(m.days.length, 2);
  assert.deepEqual([m.hidden, m.autoplay, m.books], [['hymn'], false, ['spurgeon', 'moody']]);  // the settings of the profile that was brought along
  assert.deepEqual([m.skip, A.get('manna').skip], [['z'], ['p']]);  // what a device learned about its own player stays there
  assert.deepEqual([B.get('manna-bible').book, B.get('manna-bible').chapter, B.get('manna-bible').size, B.get('manna-bible').queue], ['Acts', 2, 19, undefined]);
  assert.equal(B.getItem('manna-look'), 'space'); assert.equal(B.get('manna-played')[0].at, 100); assert.equal(B.getItem('yv-token'), null);
  assert.deepEqual(Link.take(A), Link.take(B)); assert.equal(a.news, false);
  s.said.length = 0; await a.sync(); await b.sync(); assert.deepEqual(s.said, ['read', 'read']);  // nothing new, nothing sent
});
test('what is taken off a list or changed on one device goes on the other', async () => {
  const s = server(), A = phone(), B = computer(), a = new Linked(A, s), b = new Linked(B, s);
  await b.join(await a.create()); await a.sync();
  const change = (box, f) => { const m = box.get('manna'); f(m); box.setItem('manna', JSON.stringify(m)); };
  change(A, m => { m.saved = m.saved.filter(x => x !== 'x'); delete m.votes.b; m.autoplay = true; }); change(B, m => { m.saved.unshift('new'); m.votes.a = like(-1); });
  assert.ok(a.news); await a.sync(); await b.sync(); await a.sync();
  for (const box of [A, B]) { const m = box.get('manna'); assert.deepEqual([...m.saved].sort(), ['a', 'c', 'new']); assert.equal(m.votes.b, undefined); assert.equal(m.votes.a.v, -1); assert.equal(m.autoplay, true); }
  B.setItem('manna-played', '[]'); await b.sync(); await a.sync(); assert.deepEqual(A.get('manna-played'), []);
});
test('two devices that write at the same moment lose nothing', async () => {
  const s = server(), A = phone(), B = computer(), a = new Linked(A, s), b = new Linked(B, s);
  await b.join(await a.create()); await a.sync();
  for (const [box, id] of [[A, 'one'], [B, 'two']]) { const m = box.get('manna'); m.saved.unshift(id); box.setItem('manna', JSON.stringify(m)); }
  await Promise.all([a.sync(), b.sync()]); await a.sync(); await b.sync();
  for (const box of [A, B]) assert.ok(['one', 'two'].every(x => box.get('manna').saved.includes(x)));
});
test('the server sees neither the code nor the profile, and other versions of the Bible stay behind', async () => {
  const s = server(), A = phone(), a = new Linked(A, s), code = await a.create(), [[id, { data }]] = s.all, { key } = await Link.keys(code);
  assert.ok(!id.includes(code) && !Buffer.from(data, 'base64url').toString('latin1').includes('Acts'));
  const inside = JSON.stringify(await Link.unlock(key, data)); assert.ok(inside.includes('BSB') && !inside.includes('WORDS') && !inside.includes('SECRET') && !inside.includes(code));
  const B = box(), b = new Linked(B, s); await b.join(code);
  assert.equal(B.get('manna-bible').saved[0].text, undefined); await a.sync(); assert.equal(A.get('manna-bible').saved[0].text, 'WORDS'); assert.equal(A.get('manna-kept').x.text, 'WORDS');
});
test('a wrong code, no connection and a deleted copy leave everything as it was', async () => {
  const s = server(), A = phone(), a = new Linked(A, s), before = JSON.stringify(Link.take(A));
  await assert.rejects(a.join(Link.make()), e => e.status === 404); assert.equal(a.code, '');
  await a.create(); s.state.down = true;
  const m = A.get('manna'); m.saved.unshift('late'); A.setItem('manna', JSON.stringify(m));
  await assert.rejects(a.sync()); assert.ok(a.code && a.news); s.state.down = false; await a.sync(); assert.equal(a.news, false);
  const b = new Linked(computer(), s); await b.join(a.code); await b.drop(); assert.equal(s.all.size, 0);
  await assert.rejects(a.sync(), e => e.gone); assert.equal(a.code, ''); assert.ok(A.get('manna').saved.includes('late')); assert.ok(before);
});
