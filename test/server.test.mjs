// The limits of the reminder server and the Bible servers, and how the workflows that put them online are set up.
import test from 'node:test'; import assert from 'node:assert'; import { register } from 'node:module';
import { DatabaseSync } from 'node:sqlite'; import fs from 'node:fs';
// The reminder server runs on Cloudflare. This stands in for the one thing it takes from there.
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) {
  return s === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }', shortCircuit: true } : next(s, c);
}`));
const { default: worker, Book, Profile, network, body } = await import('../reminder/worker.js');

function storage(db = new DatabaseSync(':memory:')) {
  const kept = new Map();
  let alarm = null;
  const sql = { exec(q, ...args) {
    if (!args.length && q.includes(';')) { db.exec(q); return { toArray: () => [], one: () => undefined }; }
    const s = db.prepare(q), rows = /^\s*SELECT/i.test(q) ? s.all(...args).map(r => ({ ...r })) : (s.run(...args), []);
    return { toArray: () => rows, one: () => rows[0] };
  } };
  return { sql, get: async k => kept.get(k), put: async (k, v) => { kept.set(k, v); }, getAlarm: async () => alarm, setAlarm: async t => { alarm = t; }, deleteAlarm: async () => { alarm = null; }, deleteAll: async () => kept.clear() };
}
const SITE = 'https://scrollmanna.com', apple = n => `https://web.push.apple.com/${'Q'.repeat(30)}${n}`;
function server(db) {
  const book = new Book({ storage: storage(db) }, {}), profiles = new Map(), open = { limit: async () => ({ success: true }) };
  const env = { LIMIT: open, REMIND: open, OWNER: open, BOOK: { idFromName: n => n, get: () => book }, PROFILE: { idFromName: n => n, get: n => profiles.get(n) || profiles.set(n, new Profile({ storage: storage() }, {})).get(n) } };
  const ask = (path, o, { ip = '1.2.3.4', headers = {} } = {}) => worker.fetch(new Request('https://w.test' + path, { method: o === undefined ? 'GET' : 'POST', body: o === undefined ? undefined : typeof o === 'string' ? o : JSON.stringify(o), headers: { Origin: SITE, 'CF-Connecting-IP': ip, ...headers } }), env);
  return { book, env, ask, count: () => book.sql.exec('SELECT COUNT(*) AS n FROM devices').one().n };
}
const at = (n, time = '08:00') => ({ endpoint: apple(n), time, zone: 'Europe/Berlin' });

test('one network can add only a few reminders a day, and those it has can still be changed', async () => {
  const s = server();
  for (let n = 0; n < 10; n++) assert.equal((await s.ask('/remind', at(n))).status, 200);
  assert.equal((await s.ask('/remind', at(10))).status, 429);
  assert.equal((await s.ask('/remind', at(3, '21:30'))).status, 200);
  assert.equal((await s.ask('/remind', at(10), { ip: '5.6.7.8' })).status, 200);
  assert.equal(s.count(), 11);
  assert.equal(network('2001:db8:1:2:aaaa::1'), network('2001:db8:1:2:bbbb::9'));
  assert.notEqual(network('2001:db8:1:2::1'), network('2001:db8:1:3::1'));
});
test('the rate limit, long requests and wrong values are turned away', async () => {
  const s = server();
  for (const [o, status] of [['x'.repeat(10000), 413], [{ ...at(1), time: ['08:00'] }, 400], [{ ...at(1), endpoint: 'https://web.push.apple.com/x' }, 400], [{ ...at(1), endpoint: 'https://evil.test/' + 'x'.repeat(30) }, 400]]) assert.equal((await s.ask('/remind', o)).status, status);
  s.env.REMIND = { limit: async () => ({ success: false }) };
  assert.equal((await s.ask('/remind', at(1))).status, 429); assert.equal((await s.ask('/stop', at(1))).status, 429);
  assert.equal(await body(new Request('https://w.test', { method: 'POST', body: new Blob(['x'.repeat(30)]).stream(), duplex: 'half' }), 20), null);
});
test('the reminders from before stay as they were and are still sent', async () => {
  const db = new DatabaseSync(':memory:'), now = Date.now();
  db.exec('CREATE TABLE devices (endpoint TEXT PRIMARY KEY, time TEXT NOT NULL, zone TEXT NOT NULL, due INTEGER NOT NULL)');
  for (let n = 0; n < 3; n++) db.prepare('INSERT INTO devices VALUES (?, ?, ?, ?)').run(apple(n), '08:00', 'Europe/Berlin', now - 1000);
  const s = server(db), went = [];
  globalThis.fetch = async (u, o) => { went.push([u, o.redirect]); return new Response(null, { status: 201 }); };
  await s.book.alarm();
  assert.equal(went.length, 3); assert.equal(went[0][1], 'manual'); assert.equal(s.count(), 3);
  assert.ok(await s.book.ctx.storage.getAlarm() > now);
});
test('an address that is refused again and again goes, but not when the service takes none', async () => {
  const s = server(), status = {};
  for (let n = 0; n < 2; n++) await s.ask('/remind', at(n));
  const send = () => s.book.send(s.book.sql.exec('SELECT * FROM devices').toArray());
  globalThis.fetch = async u => new Response('no', { status: status[u] || 403 });
  for (let n = 0; n < 5; n++) await send();
  assert.equal(s.count(), 2);  // nothing goes through: the fault may be the server's own
  status[apple(0)] = 201;
  for (let n = 0; n < 3; n++) await send();
  assert.deepEqual(s.book.sql.exec('SELECT endpoint FROM devices').toArray(), [{ endpoint: apple(0) }]);
});
test('a reminder that no app has renewed for over a year is dropped', async () => {
  const s = server();
  await s.ask('/remind', at(1)); await s.ask('/remind', at(2));
  s.book.sql.exec('UPDATE renewed SET at = ? WHERE endpoint = ?', Date.now() - 401 * 864e5, apple(1));
  await s.book.alarm();
  assert.equal(s.count(), 1);
});
test('new profiles are limited in size and number, and those that exist are not', async () => {
  const s = server(), id = n => String(n).padStart(43, 'a'), data = 'd'.repeat(40);
  assert.equal((await s.ask('/profile/write', { id: id(0), after: 0, data: 'd'.repeat(300001) })).status, 413);
  for (let n = 0; n < 10; n++) assert.equal((await s.ask('/profile/write', { id: id(n), after: 0, data })).status, 200);
  assert.equal((await s.ask('/profile/write', { id: id(10), after: 0, data })).status, 429);
  assert.equal((await s.ask('/profile/write', { id: id(1), after: 1, data: 'd'.repeat(400000) })).status, 200);
  assert.equal((await s.ask('/profile/read', { id: id(1) })).status, 200);
});
test('the status and visitor pages open only with the owner\'s key', async () => {
  const s = server();
  assert.equal((await s.ask('/state')).status, 401);
  assert.equal((await s.ask('/state', undefined, { headers: { Authorization: 'Bearer wrong' } })).status, 401);
  assert.equal((await s.ask('/visits?key=wrong')).status, 404);
  assert.equal((await s.ask('/greet')).status, 404);
  assert.equal((await s.ask('/key')).status, 200);
  if (process.env.OWNER_KEY) {  // only on the machine that made the key
    assert.equal((await s.ask('/state', undefined, { headers: { Authorization: 'Bearer ' + process.env.OWNER_KEY } })).status, 200);
    s.env.VISITS = { idFromName: n => n, get: () => ({ list: async () => [] }) };
    assert.equal((await s.ask('/visits?key=' + process.env.OWNER_KEY)).status, 200);
  }
  s.env.OWNER = { limit: async () => ({ success: false }) };
  assert.equal((await s.ask('/visits?key=wrong')).status, 429);
});
for (const [name, path, env, one] of [['esv', 'JHN.3', { ESV_API_KEY: 'k' }, 200], ['apibible', 'NLT/JHN.3', { API_BIBLE_KEY: 'k' }, 60]]) test(`the ${name} server stops at its daily limit without asking the publisher`, async () => {
  const { default: w, Count } = await import(`../${name}/worker.js`);
  let asked = 0;
  globalThis.fetch = async () => { asked++; return Response.json({ passages: ['<p>MADE UP</p>'], data: { content: '<p>MADE UP</p>' } }); };
  const counter = new Count({ storage: storage() }), all = { ...env, LIMIT: { limit: async () => ({ success: true }) }, COUNT: { idFromName: n => n, get: () => ({ fetch: (u, o) => counter.fetch(new Request(u, o)) }) } };
  const ask = ip => w.fetch(new Request('https://w.test/' + path, { headers: { Origin: SITE, 'CF-Connecting-IP': ip } }), all);
  for (let n = 0; n < Math.min(one, 100); n++) assert.equal((await ask('1')).status, 200);
  const more = name === 'esv' ? 100 : 0;
  for (let n = 0; n < more; n++) assert.equal((await ask('1')).status, 200);
  assert.equal((await ask('1')).status, 429); assert.equal(asked, one);
  assert.equal((await ask('2')).status, 200);
});
test('workflows keep secrets to one step, name actions by commit and install from the lock file', () => {
  const dir = new URL('../.github/workflows/', import.meta.url);
  for (const f of fs.readdirSync(dir)) {
    const y = fs.readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(y, /\n {4}env:.*\$\{\{ secrets\.\w+ \}\}/, f);
    assert.doesNotMatch(y, /npx --yes/, f);
    for (const [, use] of y.matchAll(/uses: (\S+)/g)) assert.match(use, /@[0-9a-f]{40}$/, f);
  }
  assert.match(fs.readFileSync(new URL('../tools/wrangler/package-lock.json', import.meta.url), 'utf8'), /node_modules\/wrangler/);
});
