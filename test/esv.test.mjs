import test from 'node:test'; import assert from 'node:assert';
import worker, { reference, bare } from '../esv/worker.js';
test('a passage becomes words for Crossway, and nothing else gets through', () => {
  assert.equal(reference('JHN.3.16'), 'John 3:16'); assert.equal(reference('GEN.1'), 'Genesis 1'); assert.equal(reference('PSA.119.9-11'), 'Psalm 119:9-11');
  for (const bad of ['', 'XXX.1', 'JHN', 'JHN.0', 'JHN.3.0', 'JHN.3.9-2', 'JHN.3;GEN.1', 'JHN.3.16-17-18']) assert.equal(reference(bad), null, bad);
});
test('never more than half a book at once', () => {
  for (const b of ['OBA.1', 'HAG.2', 'PHM.1', 'JUD.1', 'JUD.01', 'JUD.1.1-13', '3JN.1.1-8']) assert.equal(reference(b), null, b);
  assert.ok(reference('JUD.1.1-12')); assert.ok(reference('HAG.1'));
});
test('the key is found behind the words that stand before it', () => { for (const k of ['abc', 'Token abc', ' Authorization: Token abc\n']) assert.equal(bare(k), 'abc'); assert.equal(bare(undefined), ''); });
test('the server answers Manna only, hides the key and keeps nothing', async () => {
  const went = []; let status = 200, passages = ['<p>MADE UP</p>'], room = true;
  globalThis.fetch = async (u, o) => { went.push([String(u), o.headers.Authorization]); return new Response(JSON.stringify({ passages }), { status }); };
  const env = { ESV_API_KEY: 'Token abc', LIMIT: { limit: async () => ({ success: room }) } }, ask = (path, origin = 'https://scrollmanna.com', e = env) => worker.fetch(new Request('https://w.test/' + path, { headers: { Origin: origin } }), e);
  const r = await ask('JHN.3.16');
  assert.equal(await r.text(), '<p>MADE UP</p>'); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.equal(went[0][1], 'Token abc'); assert.match(went[0][0], /q=John\+3%3A16&/);
  assert.equal((await ask('JHN.3.16', 'https://other.test')).status, 403); assert.equal((await ask('JUD.1')).status, 404); assert.equal((await ask('JHN.3', undefined, { ...env, ESV_API_KEY: '' })).status, 503);
  room = false; assert.equal((await ask('JHN.3')).status, 429); room = true; assert.equal(went.length, 1);
  status = 429; assert.equal((await ask('JHN.3')).status, 429); status = 401; const no = await ask('JHN.3'); assert.equal(no.status, 502); assert.equal(await no.text(), '');
  status = 200; passages = []; assert.equal((await ask('JHN.3.99')).status, 404);
});
test('the recording is asked of Crossway and only its address comes back', async () => {
  let asked, to = 'https://audio.example/a.mp3';
  globalThis.fetch = async (u, o) => { asked = [String(u), o.redirect]; return new Response(null, { status: 302, headers: { Location: to } }); };
  const env = { ESV_API_KEY: 'sekret', LIMIT: { limit: async () => ({ success: true }) } }, ask = p => worker.fetch(new Request('https://w.test/' + p, { headers: { Origin: 'https://scrollmanna.com' } }), env);
  assert.deepEqual(await (await ask('audio/JHN.3')).json(), { url: to });
  assert.match(asked[0], /passage\/audio\/\?q=John\+3$/); assert.equal(asked[1], 'manual');
  assert.equal((await ask('audio/JUD.1')).status, 404);
  to = 'https://audio.example/a.mp3?key=sekret'; assert.equal((await ask('audio/JHN.3')).status, 502);
});
