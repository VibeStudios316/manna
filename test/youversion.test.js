const test = require('node:test'), assert = require('node:assert');
const { YouVersion, Marks } = require('../youversion.js');
const box = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const jwt = o => `x.${Buffer.from(JSON.stringify(o)).toString('base64url')}.x`;
const answer = (status, body) => new Response(status === 204 ? null : JSON.stringify(body), { status });
function make(reply) {
  const went = [], calls = [], yv = new YouVersion(box(), u => went.push(new URL(u)));
  yv.key = 'KEY';
  globalThis.fetch = async (url, o = {}) => { calls.push([o.method || 'GET', String(url), o]); return reply(/^http/.test(url) ? new URL(url) : url, o, calls.length); };
  return { yv, went, calls };
}
const session = (yv, left = 3600e3, id = 'me') => { yv.write('yv-session', { access: 'A', refresh: 'R', until: Date.now() + left }); yv.write('yv-user', yv.user = { id, name: 'Dana' }); };

test('signing in goes there, hands the state back, then trades the code', async () => {
  let nonce;
  const { yv, went, calls } = make(() => answer(200, { access_token: 'A', refresh_token: 'R', expires_in: '3599', id_token: jwt({ sub: 'u1', name: 'Zoë', nonce, aud: 'KEY' }) }));
  await yv.signIn('https://x.test/signin.html');
  const q = went[0].searchParams, state = q.get('state'); nonce = q.get('nonce');
  assert.equal(q.get('client_id'), 'KEY'); assert.equal(q.get('requested_permissions'), 'highlights'); assert.match(q.get('code_challenge'), /^[\w-]{43}$/);
  await assert.rejects(yv.finish('?state=other&code=1'));
  assert.equal(await yv.finish(`?state=${encodeURIComponent(state)}&granted_permissions=highlights`), false);
  assert.equal(went[1].pathname, '/auth/callback'); assert.equal(went[1].searchParams.get('state'), state);
  assert.equal(await yv.finish(`?state=${encodeURIComponent(state)}&code=c`), true);
  assert.equal(calls[0][2].body.get('redirect_uri'), 'https://x.test/signin.html');
  assert.deepEqual(yv.user, { id: 'u1', name: 'Zoë' });
  await assert.rejects(yv.finish(`?state=${encodeURIComponent(state)}&code=c`), /already been used/);
});
test('YouVersion stays in the Bible section when its key cannot be loaded this time', async () => {
  const store = box(); let up = false, asked = 0;
  globalThis.fetch = async () => { asked++; if (!up) throw new TypeError('offline'); return answer(200, { key: 'K' + asked, back: 'https://x.test/' }); };
  const first = new YouVersion(store); setTimeout(() => { up = true; }, 15);
  assert.equal(await first.start(10), true);  // a late key still counts
  up = false;
  const next = new YouVersion(store);
  assert.equal(await next.start(), true); assert.equal(next.key, first.key); assert.equal(next.back, 'https://x.test/');
  up = true; await next.fetchKey(); assert.equal(next.key, 'K' + asked); assert.equal(next.read('yv-app').key, next.key);
  globalThis.fetch = async () => answer(404, {});
  assert.equal(await new YouVersion(box()).start(10), false);  // a copy of the app without a key
});
test('an old sign-in is renewed once, also when two things ask', async () => {
  const { yv, calls } = make(u => u.pathname === '/auth/token' ? answer(200, { access_token: 'B', refresh_token: 'S', expires_in: 3599 }) : answer(204));
  session(yv, -1);
  await Promise.all([yv.highlights(3034, 'JHN.3'), yv.highlights(3034, 'JHN.4')]);
  assert.equal(calls.filter(c => c[1].endsWith('/auth/token')).length, 1);
  assert.equal(calls.at(-1)[2].headers.Authorization, 'Bearer B');
});
test('a sign-in that can no longer be renewed signs out', async () => {
  const { yv } = make(() => answer(400, {}));
  session(yv, -1);
  await assert.rejects(yv.highlights(3034, 'JHN.3'), e => e.status === 401);
  assert.equal(yv.user, null);
});
test('changes wait until YouVersion can be told, and its own highlights come in', async () => {
  let down = true;
  const { yv, calls } = make((u, o) => down ? answer(503, {}) : o.method === 'POST' || o.method === 'DELETE' ? answer(o.method === 'POST' ? 201 : 204, {}) : answer(200, { data: [{ bible_id: 3034, passage_id: 'JHN.3.16-17', color: 'B4FFC1' }] }));
  const state = {}, m = new Marks(state, yv, () => {});
  m.lag = 0;
  m.set(3034, ['JHN.3.1', 'JHN.4.1'], 'ffec5b'); m.set(3034, ['JHN.4.1'], null);
  session(yv);
  await assert.rejects(m.sync(3034, 'JHN.3'));
  assert.equal(m.color(3034, 'JHN.3.1'), 'ffec5b');
  down = false; calls.length = 0;
  await m.sync(3034, 'JHN.3');
  assert.deepEqual(calls.map(c => c[0]), ['POST', 'DELETE', 'GET']);
  assert.deepEqual(JSON.parse(calls[0][2].body).highlight, { bible_id: 3034, passage_id: 'JHN.3.1', color: 'ffec5b' });
  assert.deepEqual(state.queue, {});
  assert.deepEqual(state.colors, { '3034/JHN.3.16': 'b4ffc1', '3034/JHN.3.17': 'b4ffc1' });  // theirs replaces the chapter
});
test('a version YouVersion takes no highlights for does not hold up the others', async () => {
  const { yv } = make((u, o) => o.method === 'POST' ? answer(JSON.parse(o.body).highlight.bible_id === 116 ? 403 : 201, {}) : answer(200, { data: [{ bible_id: 111, passage_id: 'JHN.3.16', color: 'b4ffc1' }] }));
  const state = {}, m = new Marks(state, yv, () => {});
  session(yv); m.owner();
  m.set(116, ['JHN.3.1'], 'ffec5b'); m.set(111, ['JHN.3.2'], 'ffec5b');
  await m.sync(111, 'JHN.3');
  assert.deepEqual(state.queue, { '116/JHN.3.1': 'ffec5b' });
  assert.equal(m.color(111, 'JHN.3.16'), 'b4ffc1'); assert.equal(m.color(116, 'JHN.3.1'), 'ffec5b');
});
test('a second account does not get the first one’s highlights', async () => {
  const { yv, calls } = make((u, o) => answer(200, { data: [] }));
  const state = {}, m = new Marks(state, yv, () => {});
  session(yv); await m.sync(3034, 'JHN.3');
  m.set(3034, ['JHN.3.1'], 'ffec5b');
  session(yv, 3600e3, 'someone else'); calls.length = 0;
  await m.sync(3034, 'JHN.3');
  assert.ok(calls.every(c => c[0] === 'GET')); assert.deepEqual(state.colors, {});
});
test('languages and versions leave out Catholic and Orthodox Bibles', async () => {
  const { yv } = make(u => String(u).startsWith('data/') ? answer(404, {}) : answer(200, { data: [[3034, 'en'], [42, 'en'], [823, 'la'], [51, 'de'], [9, 'zh-Hant-TW']].map(([id, language_tag]) => ({ id, language_tag, localized_abbreviation: 'X', localized_title: 'T', books: [] })) }));
  assert.deepEqual(await yv.languages(), { en: 1, de: 1, zh: 1 });
  assert.deepEqual((await yv.versions('en')).map(v => v.id), [3034]);
});
test('a chapter read aloud: the first recording that has it, with the time of each verse', async () => {
  const { yv, calls } = make(u => u.pathname.endsWith('/audio-bibles') ? answer(200, { data: [{ id: 'a.b', title: 'NT' }, { id: 'c', title: 'All', copyright: '©' }] })
    : u.pathname.includes('/a.b/') ? answer(404, {}) : answer(200, { playback_sources: [{ url: 'x.m3u8', format: 'hls' }, { url: 'x.mp3', format: 'mp3' }], timings: [{ passage_id: 'GEN.1.1', start_ms: 3000, end_ms: 9300 }, { passage_id: 'GEN.1.2-3', start_ms: 9300, end_ms: 12000 }, { passage_id: 'GEN.1.4+GEN.1.6', start_ms: 12000, end_ms: 13000 }] }));
  assert.deepEqual(await yv.spoken(12, 'GEN.1'), { url: 'x.mp3', title: 'All', copyright: '©', timings: [[1, 1, 3, 9.3], [2, 3, 9.3, 12], [4, 4, 12, 13], [6, 6, 12, 13]] });
  await yv.spoken(12, 'GEN.2');
  assert.equal(calls.filter(c => c[1].includes('bible_id=')).length, 1);  // asked for once
});
test('highlights in the ESV sync, and those made before are not lost', async () => {
  const theirs = [{ bible_id: 59, passage_id: 'JHN.3.16', color: 'b4ffc1' }];
  const { yv, calls } = make((u, o) => { if (o.method !== 'POST') return answer(200, { data: theirs }); theirs.push(JSON.parse(o.body).highlight); return answer(201, {}); });
  const state = { colors: { '59/JHN.3.1': 'ffec5b', '59/JHN.3.16': 'ffec5b' }, owner: undefined }, m = new Marks(state, yv, () => {});
  session(yv); await m.sync(59, 'JHN.3');
  assert.deepEqual(calls.map(c => c[0]), ['GET', 'POST']);  // theirs stays as it is in the Bible App, the other one goes there
  assert.deepEqual(state.colors, { '59/JHN.3.1': 'ffec5b', '59/JHN.3.16': 'b4ffc1' }); assert.deepEqual([state.queue, state.alone], [{}, {}]);
  theirs.length = 0; await new Marks(state, yv, () => {}).sync(59, 'JHN.3');
  assert.deepEqual(state.colors, {});  // taken away in the Bible App
});
test('a version YouVersion keeps to itself: highlights stay on the device', async () => {
  const { yv } = make((u, o) => (o.method === 'POST' ? JSON.parse(o.body).highlight.bible_id : +u.searchParams.get('bible_id')) === 59 ? answer(403, {}) : answer(200, { data: [] }));
  const state = {}, m = new Marks(state, yv, () => {});
  session(yv); m.owner(); m.set(59, ['JHN.3.16'], 'ffec5b');
  await assert.rejects(m.sync(59, 'JHN.3'), e => e.closed && e.status === 403);
  assert.ok(m.closed.has(59)); assert.equal(m.color(59, 'JHN.3.16'), 'ffec5b');
  const no = make(() => answer(403, {})).yv, n = new Marks({}, no, () => {});  // highlights not allowed at all
  session(no); await assert.rejects(n.sync(59, 'JHN.3'), e => !e.closed && e.status === 403);
});
test('a highlight just sent stays, even if YouVersion does not show it yet', async () => {
  const { yv } = make((u, o) => answer(o.method === 'POST' ? 201 : 200, { data: [] }));
  const m = new Marks({}, yv, () => {});
  session(yv); m.owner(); m.set(111, ['JHN.3.16'], 'ffec5b'); await m.sync(111, 'JHN.3');
  assert.equal(m.color(111, 'JHN.3.16'), 'ffec5b');
  m.lag = 0; await m.sync(111, 'JHN.3'); assert.equal(m.color(111, 'JHN.3.16'), undefined);
});
test('a highlight YouVersion rejects is kept here', async () => {
  const { yv } = make((u, o) => o.method === 'POST' ? answer(422, {}) : answer(200, { data: [] }));
  const state = {}, m = new Marks(state, yv, () => {});
  session(yv); m.owner(); m.set(59, ['JHN.3.16'], 'ffec5b');
  await m.sync(59, 'JHN.3'); await m.sync(59, 'JHN.3');
  assert.equal(m.color(59, 'JHN.3.16'), 'ffec5b'); assert.deepEqual(state.queue, {});
});
test('every language in the list has a name', () => {
  const names = require('../data/languages.json'), codes = new Set(require('../data/versions.json').map(v => v.language_tag.split('-')[0]));
  assert.deepEqual([...codes].filter(k => !names[k]), []);
});
