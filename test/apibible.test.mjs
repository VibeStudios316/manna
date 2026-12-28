import test from 'node:test'; import assert from 'node:assert';
import worker, { address, refusal } from '../apibible/worker.js';
test('only whole chapters of the three versions get through', () => {
  assert.match(address('NLT/JHN.3'), /bibles\/d6e14a625393b4da-01\/chapters\/JHN\.3\?/); assert.ok(address('NKJV/PSA.150')); assert.ok(address('CSB/JUD.1'));
  for (const bad of ['', 'NLT', 'NIV/JHN.3', 'toString/JHN.3', 'NLT/XXX.1', 'NLT/JHN.0', 'NLT/PSA.151', 'NLT/JHN.3.16', 'NLT/JHN.3?x=1', 'NLT/../JHN.3']) assert.equal(address(bad), null, bad);
});
test('a refusal says why', () => {
  assert.equal(refusal(403, 'Monthly limit exceeded for this application'), 429); assert.equal(refusal(403, 'You are not authorized to access that bible'), 403);
  assert.equal(refusal(403, 'Invalid API key'), 502); assert.equal(refusal(404), 404); assert.equal(refusal(undefined), 502);
});
test('the server answers Manna only, hides the key and keeps nothing', async () => {
  const went = []; let status = 200, body = { data: { content: '<p>MADE UP</p>', copyright: 'C' }, meta: { fumsToken: 'T' } }, room = true;
  globalThis.fetch = async (u, o) => { went.push([String(u), o.headers['api-key']]); return new Response(JSON.stringify(body), { status }); };
  const env = { API_BIBLE_KEY: ' abc\n', LIMIT: { limit: async () => ({ success: room }) } }, ask = (path, origin = 'https://scrollmanna.com', e = env) => worker.fetch(new Request('https://w.test/' + path, { headers: { Origin: origin } }), e);
  const r = await ask('NLT/JHN.3');
  assert.deepEqual(await r.json(), { html: '<p>MADE UP</p>', copyright: 'C', token: 'T' }); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.equal(went[0][1], 'abc');
  assert.equal((await ask('NLT/JHN.3', 'https://other.test')).status, 403); assert.equal((await ask('NIV/JHN.3')).status, 404); assert.equal((await ask('NLT/JHN.3', undefined, { ...env, API_BIBLE_KEY: '' })).status, 503);
  room = false; assert.equal((await ask('NLT/JHN.3')).status, 429); room = true; assert.equal(went.length, 1);
  status = 403; body = { message: 'Monthly limit exceeded' }; const no = await ask('NLT/JHN.3'); assert.equal(no.status, 429); assert.equal(await no.text(), '');
});
