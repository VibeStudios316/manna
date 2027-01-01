// Sends one notification a day to whoever asked for it in Manna's Settings. Runs on Cloudflare Workers, see reminder.yml.
// A notification carries no words: it only wakes Manna on the phone, and sw.js there picks the verse of the day.
// Kept for each device: the address its browser gave out for notifications, the time, the time zone. No name, no account.
// It also keeps the profile of whoever links their devices, see link.js. That arrives locked, and the key never comes here.
// And it counts the devices that open Manna, see Visits.
import { DurableObject } from 'cloudflare:workers';

const SITE = 'https://scrollmanna.com';
const MOST = 20000;  // devices
const BATCH = 40;  // sent in one go: a free Worker may make 50 requests at a time
// Only the notification services of the browsers, so that nobody can make this server call another address.
const SERVICES = /^https:\/\/([\w-]+\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com)\/\S{20,}$/;

const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = o => b64(new TextEncoder().encode(JSON.stringify(o)));

// The next moment after `now` when a clock in `zone` shows `time`, also across a change to summer time.
export function next(time, zone, now = Date.now()) {
  const [h, m] = time.split(':').map(Number);
  const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const wall = t => { const p = Object.fromEntries(f.formatToParts(t).map(x => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); };
  const here = new Date(wall(now));
  for (let day = 0; day < 3; day++) {
    const want = Date.UTC(here.getUTCFullYear(), here.getUTCMonth(), here.getUTCDate() + day, h, m);
    let t = want - (wall(now) - Math.floor(now / 1000) * 1000);
    t += want - wall(t);  // the clock may have changed in between
    if (t > now) return t;
  }
}

const HOUR = 36e5, DAY = 864e5;
const NEW = 3e5;  // how big a profile may be when it is made; one that exists may grow to BIG
// Whose network an address belongs to: one home or phone gets a whole block of the long kind of address.
export function network(ip) {
  if (!ip.includes(':')) return ip;
  const [a, b] = ip.split('::').map(x => x ? x.split(':') : []);
  return [...a, ...Array(Math.max(0, 8 - a.length - (b?.length || 0))).fill('0'), ...(b || [])].slice(0, 4).join(':');
}
// The body as text, or null when it is longer than `most` bytes. Stops reading there.
export async function body(request, most) {
  if (+request.headers.get('Content-Length') > most) return null;
  const parts = [];
  let size = 0;
  for await (const p of request.body || []) { if ((size += p.byteLength) > most) return null; parts.push(p); }
  return new Blob(parts).text();
}
const hex = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');

export class Book extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS devices (endpoint TEXT PRIMARY KEY, time TEXT NOT NULL, zone TEXT NOT NULL, due INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS by_due ON devices (due); CREATE TABLE IF NOT EXISTS answers (at INTEGER, service TEXT, answer INTEGER, why TEXT)');
    // renewed: when the app last gave its time. failed: refusals in a row. good: when a service last took one. counts: see admit.
    this.sql.exec('CREATE TABLE IF NOT EXISTS renewed (endpoint TEXT PRIMARY KEY, at INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS failed (endpoint TEXT PRIMARY KEY, n INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS good (service TEXT PRIMARY KEY, at INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS counts (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS refused (day TEXT, why TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, why))');
    this.sql.exec('INSERT OR IGNORE INTO renewed SELECT endpoint, ? FROM devices', Date.now());  // those from before this was kept
  }
  // The key pair that proves to the notification services who is sending. It is made here once and the private half never leaves.
  async keys() {
    let k = await this.ctx.storage.get('keys');
    if (!k) {
      const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      k = { open: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), secret: await crypto.subtle.exportKey('jwk', pair.privateKey) };
      await this.ctx.storage.put('keys', k);
    }
    return k;
  }
  async key() { return (await this.keys()).open; }
  async plan() {
    const [first] = this.sql.exec('SELECT MIN(due) AS due FROM devices').toArray();
    if (first?.due) await this.ctx.storage.setAlarm(first.due); else await this.ctx.storage.deleteAlarm();
  }
  // A network address, scrambled with a word that changes every day.
  async who(ip, now = Date.now()) {
    const day = dayOf(now);
    let salt = await this.ctx.storage.get('salt');
    if (salt?.day !== day) await this.ctx.storage.put('salt', salt = { day, word: crypto.randomUUID() });
    return (await hex(salt.word + network(ip))).slice(0, 32);
  }
  // One more of something, if every [name, most, how long] still has room. A count ends with its hour or day (UTC).
  admit(limits, why, now = Date.now()) {
    this.sql.exec('DELETE FROM counts WHERE until <= ?', now);
    if (limits.some(([k, most]) => (this.sql.exec('SELECT n FROM counts WHERE k = ?', k).toArray()[0]?.n || 0) >= most)) {
      this.sql.exec('INSERT INTO refused VALUES (?, ?, 1) ON CONFLICT (day, why) DO UPDATE SET n = n + 1', dayOf(now), why);
      this.sql.exec('DELETE FROM refused WHERE day < ?', dayOf(now - 30 * DAY));
      return false;
    }
    for (const [k, , long] of limits) this.sql.exec('INSERT INTO counts VALUES (?, 1, ?) ON CONFLICT (k) DO UPDATE SET n = n + 1', k, (Math.floor(now / long) + 1) * long);
    return true;
  }
  async newProfile(ip) { return this.admit([[`p:${await this.who(ip)}`, 10, DAY], ['p', 500, DAY]], 'new profile'); }
  // True when kept, false when there is no room, null when too many new ones came from here or from everywhere.
  async remind(endpoint, time, zone, ip = '') {
    const known = this.sql.exec('SELECT 1 FROM devices WHERE endpoint = ?', endpoint).toArray().length;
    if (!known) {
      if (this.sql.exec('SELECT COUNT(*) AS n FROM devices').one().n >= MOST) return false;
      if (!this.admit([[`r:${await this.who(ip)}`, 10, DAY], ['r', 200, HOUR]], 'new reminder')) return null;
    }
    this.sql.exec('INSERT OR REPLACE INTO devices VALUES (?, ?, ?, ?)', endpoint, time, zone, next(time, zone));
    this.sql.exec('INSERT OR REPLACE INTO renewed VALUES (?, ?)', endpoint, Date.now());
    await this.plan();
    return true;
  }
  forget(endpoint) { for (const t of ['devices', 'renewed', 'failed']) this.sql.exec(`DELETE FROM ${t} WHERE endpoint = ?`, endpoint); }
  async stop(endpoint) { this.forget(endpoint); await this.plan(); }
  async alarm() {
    const now = Date.now();
    // A phone whose app has not given its time for over a year is gone.
    for (const d of this.sql.exec('SELECT endpoint FROM renewed WHERE at < ?', now - YEAR).toArray()) this.forget(d.endpoint);
    const due = this.sql.exec('SELECT * FROM devices WHERE due <= ? ORDER BY due LIMIT ?', now, BATCH).toArray();
    // Tomorrow is set before sending, so that a failure in between never sends the same one twice.
    for (const d of due) this.sql.exec('UPDATE devices SET due = ? WHERE endpoint = ?', next(d.time, d.zone, now), d.endpoint);
    await this.plan();
    if (due.length) await this.send(due, now);
  }
  // Wakes these devices.
  async send(due, now = Date.now()) {
    const { open, secret } = await this.keys(), signer = await crypto.subtle.importKey('jwk', secret, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), passes = {};
    const pass = async to => {
      const body = `${text({ typ: 'JWT', alg: 'ES256' })}.${text({ aud: to, exp: Math.floor(now / 1000) + 12 * 3600, sub: SITE })}`;
      return `vapid t=${body}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, new TextEncoder().encode(body)))}, k=${open}`;
    };
    await Promise.all(due.map(async d => {
      const to = new URL(d.endpoint).origin;
      let answer = 0, why = '';
      try {
        // Six hours is how long a phone that is switched off can still get it.
        const r = await fetch(d.endpoint, { method: 'POST', redirect: 'manual', headers: { TTL: '21600', Urgency: 'normal', 'Content-Length': '0', Authorization: await (passes[to] ||= pass(to)) } });
        answer = r.status;
        why = r.ok ? '' : (await r.text()).slice(0, 200);
        if (r.status === 404 || r.status === 410) this.forget(d.endpoint);  // switched off on the phone
        else if (r.ok) { this.sql.exec('INSERT OR REPLACE INTO good VALUES (?, ?)', to, now); this.sql.exec('DELETE FROM failed WHERE endpoint = ?', d.endpoint); }
        // Refused three times in a row while the same service takes others: the address is no good. Never when it takes none,
        // which would be this server's own fault.
        else if ((r.status === 400 || r.status === 403) && this.sql.exec('SELECT 1 FROM good WHERE service = ? AND at > ?', to, now - 7 * DAY).toArray().length) {
          this.sql.exec('INSERT INTO failed VALUES (?, 1) ON CONFLICT (endpoint) DO UPDATE SET n = n + 1', d.endpoint);
          if (this.sql.exec('SELECT n FROM failed WHERE endpoint = ?', d.endpoint).one().n >= 3) this.forget(d.endpoint);
        }
      } catch (e) { why = String(e).slice(0, 200); }
      // The last answers, without the address of the device, so that a fault can be found.
      this.sql.exec('INSERT INTO answers VALUES (?, ?, ?, ?)', now, to, answer, why);
      this.sql.exec('DELETE FROM answers WHERE rowid NOT IN (SELECT rowid FROM answers ORDER BY rowid DESC LIMIT 20)');
    }));
  }
  async state() {
    return { now: new Date().toISOString(), ...this.sql.exec('SELECT COUNT(*) AS devices, MIN(due) AS due FROM devices').one(), alarm: await this.ctx.storage.getAlarm(),
      times: this.sql.exec('SELECT time, COUNT(*) AS n FROM devices GROUP BY time ORDER BY n DESC LIMIT 5').toArray(), answers: this.sql.exec('SELECT * FROM answers ORDER BY rowid DESC').toArray(), refused: this.sql.exec('SELECT * FROM refused ORDER BY day DESC, why').toArray() };
  }
}

// One locked profile. The number goes up with every change, so that a device can tell whether another one was faster.
const YEAR = 400 * 864e5, BIG = 1.5e6;
export class Profile extends DurableObject {
  async read(have) {
    const p = await this.ctx.storage.get('p');
    if (!p) return null;
    if (await this.ctx.storage.getAlarm() < Date.now() + YEAR - 30 * 864e5) await this.ctx.storage.setAlarm(Date.now() + YEAR);
    return p.n === have ? { n: p.n } : p;
  }
  async write(after, data) {
    const p = await this.ctx.storage.get('p');
    if ((p?.n || 0) !== after) return p ? { late: true, ...p } : null;
    await this.ctx.storage.put('p', { n: after + 1, data });
    await this.ctx.storage.setAlarm(Date.now() + YEAR);
    return { n: after + 1 };
  }
  async drop() { await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); }
  async alarm() { await this.drop(); }  // nobody has asked for it in over a year
}

// How many devices open Manna. Each says so once a day, and whether it was the first time; it sends nothing that tells one
// from another, so only sums are kept. Days are counted in UTC, here and in app.js.
const OWNER_KEY = '11b08c00440ff690437cb7277d835d8bf10555d778d5e44e624ac488d44de926';  // SHA-256 of the owner's key: 32 random bytes, so the fingerprint gives nothing away
const dayOf = t => new Date(t).toISOString().slice(0, 10);
export class Visits extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, seen INTEGER NOT NULL, fresh INTEGER NOT NULL)');
  }
  add(first) { this.sql.exec('INSERT INTO days VALUES (?, 1, ?) ON CONFLICT (day) DO UPDATE SET seen = seen + 1, fresh = fresh + excluded.fresh', dayOf(Date.now()), first ? 1 : 0); }
  list() { return this.sql.exec('SELECT * FROM days ORDER BY day').toArray(); }
}
// The owner's page with the numbers.
export function visitsPage(rows, now = Date.now()) {
  const known = new Map(rows.map(r => [r.day, r])), at = n => known.get(dayOf(now - n * 864e5)) || { seen: 0, fresh: 0 };
  const total = rows.reduce((n, r) => n + r.fresh, 0), num = n => n.toLocaleString('en-US'), start = rows[0]?.day;
  const name = n => new Date(now - n * 864e5).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const days = [...Array(30).keys()].filter(n => n === 0 || start && dayOf(now - n * 864e5) >= start), most = Math.max(1, ...days.map(n => at(n).seen));
  const table = days.map(n => { const d = at(n); return `<tr><th>${n ? name(n) : 'Today'}<td>${num(d.seen)}<td>${num(d.fresh)}<td class="bar"><i style="width:${Math.round(100 * d.seen / most)}%"></i>`; }).join('');
  return `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Manna visitors</title>
<style>body{margin:0;background:#fdf3e3;color:#3b1a2e;font:17px/1.5 system-ui,sans-serif}main{max-width:560px;margin:auto;padding:32px 20px}h1{font-size:26px;margin:0 0 20px}
.big{display:flex;gap:12px}.big p{flex:1;margin:0;padding:14px;border-radius:16px;background:#fff}.big b{display:block;font-size:32px;line-height:1.2}table{width:100%;margin:28px 0;border-collapse:collapse}
th{text-align:left;font-weight:500;white-space:nowrap}td{text-align:right}th,td{padding:8px 10px 8px 0;border-bottom:1px solid #3b1a2e22}.bar{width:34%;padding-right:0}.bar i{display:block;height:12px;border-radius:6px;background:#d9694f}small{opacity:.8}</style>
<main><h1>Manna visitors</h1><div class="big"><p><b>${num(at(0).seen)}</b>today</p><p><b>${num(total)}</b>devices in all</p></div>
<table><tr><th>Day<td>Devices<td>New<td class="bar">${table}</table>
<p><small>Counted since ${start ? new Date(start).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'today'}. A phone and a computer count as two, and so do Safari and the home screen app. Someone who clears their browser counts as new again. A day begins at midnight UTC.</small></p></main></html>`;
}

const proper = zone => { try { new Intl.DateTimeFormat('en-US', { timeZone: zone }); return zone.length < 60; } catch { return false; } };
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url), services = env.TEST_SERVICE ? new RegExp(env.TEST_SERVICE) : SERVICES;
    const headers = { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store' };
    const say = (status, body) => Response.json(body, { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const ip = request.headers.get('CF-Connecting-IP') || '', owner = async key => await hex(key) === OWNER_KEY;
    if (request.method === 'GET' && (pathname === '/visits' || pathname === '/state')) {
      if (!(await env.OWNER.limit({ key: network(ip) })).success) return new Response('Too often', { status: 429 });
    }
    if (request.method === 'GET' && pathname === '/state') {
      if (!await owner((request.headers.get('Authorization') || '').replace(/^Bearer /, ''))) return new Response('Not allowed', { status: 401 });
      return Response.json(await env.BOOK.get(env.BOOK.idFromName('all')).state(), { headers: { 'Cache-Control': 'no-store' } });
    }
    if (request.method === 'GET' && pathname === '/visits') {
      if (!await owner(new URL(request.url).searchParams.get('key') || '')) return new Response('Not found', { status: 404 });
      return new Response(visitsPage(await env.VISITS.get(env.VISITS.idFromName('all')).list()), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
    }
    if (request.headers.get('Origin') !== SITE) return say(403, { error: 'Only for Manna' });
    if (request.method === 'POST' && pathname.startsWith('/profile/')) {
      if (!(await env.LIMIT.limit({ key: ip })).success) return say(429, { error: 'Too often' });
      const raw = await body(request, BIG);
      if (raw === null) return say(413, { error: 'Too big' });
      let o = null;
      try { o = JSON.parse(raw); } catch {}
      if (!/^[\w-]{43}$/.test(o?.id)) return say(400, { error: 'Not a profile' });
      const profile = env.PROFILE.get(env.PROFILE.idFromName(o.id));
      if (pathname === '/profile/drop') { await profile.drop(); return say(200, { ok: true }); }
      if (pathname === '/profile/read') { const p = await profile.read(o.have); return p ? say(200, p) : say(404, { error: 'No such profile' }); }
      if (pathname !== '/profile/write' || !Number.isInteger(o.after) || o.after < 0 || typeof o.data !== 'string' || !/^[\w-]{20,}$/.test(o.data)) return say(400, { error: 'Not a profile' });
      if (!o.after) {
        if (o.data.length > NEW) return say(413, { error: 'Too big' });
        if (!await env.BOOK.get(env.BOOK.idFromName('all')).newProfile(ip)) return say(429, { error: 'Too often' });
      }
      const p = await profile.write(o.after, o.data);
      return p ? say(p.late ? 409 : 200, p) : say(404, { error: 'No such profile' });
    }
    if (request.method === 'POST' && pathname === '/visit') {
      if (!(await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || '' })).success) return say(429, { error: 'Too often' });
      const said = await body(request, 20);
      if (said !== '{"first":true}' && said !== '{"first":false}') return say(400, { error: 'Not a visit' });
      await env.VISITS.get(env.VISITS.idFromName('all')).add(said.includes('true'));
      return say(200, { ok: true });
    }
    const book = env.BOOK.get(env.BOOK.idFromName('all'));
    if (request.method === 'GET' && pathname === '/key') return say(200, { key: await book.key() });
    if (request.method !== 'POST' || !['/remind', '/stop'].includes(pathname)) return say(404, { error: 'Not found' });
    if (!(await env.REMIND.limit({ key: network(ip) })).success) return say(429, { error: 'Too often' });
    const raw = await body(request, 3000);
    if (raw === null) return say(413, { error: 'Too big' });
    let o = null;
    try { o = JSON.parse(raw); } catch {}
    if (typeof o?.endpoint !== 'string' || o.endpoint.length > 1500 || !services.test(o.endpoint)) return say(400, { error: 'Not a notification address' });
    if (pathname === '/stop') { await book.stop(o.endpoint); return say(200, { ok: true }); }
    if (typeof o.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(o.time) || typeof o.zone !== 'string' || !proper(o.zone)) return say(400, { error: 'Not a time' });
    const kept = await book.remind(o.endpoint, o.time, o.zone, ip);
    return kept ? say(200, { ok: true }) : kept === false ? say(503, { error: 'Full' }) : say(429, { error: 'Too often' });
  },
};
