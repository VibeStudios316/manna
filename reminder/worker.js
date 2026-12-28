// Sends one notification a day to whoever asked for it in Manna's Settings. Runs on Cloudflare Workers, see reminder.yml.
// A notification carries no words: it only wakes Manna on the phone, and sw.js there picks the verse of the day.
// Kept for each device: the address its browser gave out for notifications, the time, the time zone. No name, no account.
import { DurableObject } from 'cloudflare:workers';

const SITE = 'https://scrollmanna.com';
const MOST = 20000;  // devices
const BATCH = 40;  // sent in one go: a free Worker may make 50 requests at a time
// Only the notification services of the browsers, so that nobody can make this server call another address.
const SERVICES = /^https:\/\/([\w-]+\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w.-]+\.notify\.windows\.com)\//;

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

export class Book extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS devices (endpoint TEXT PRIMARY KEY, time TEXT NOT NULL, zone TEXT NOT NULL, due INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS by_due ON devices (due); CREATE TABLE IF NOT EXISTS answers (at INTEGER, service TEXT, answer INTEGER, why TEXT)');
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
  async remind(endpoint, time, zone) {
    const known = this.sql.exec('SELECT 1 FROM devices WHERE endpoint = ?', endpoint).toArray().length;
    if (!known && this.sql.exec('SELECT COUNT(*) AS n FROM devices').one().n >= MOST) return false;
    this.sql.exec('INSERT OR REPLACE INTO devices VALUES (?, ?, ?, ?)', endpoint, time, zone, next(time, zone));
    await this.plan();
    return true;
  }
  async stop(endpoint) { this.sql.exec('DELETE FROM devices WHERE endpoint = ?', endpoint); await this.plan(); }
  async alarm() {
    const now = Date.now(), due = this.sql.exec('SELECT * FROM devices WHERE due <= ? ORDER BY due LIMIT ?', now, BATCH).toArray();
    // Tomorrow is set before sending, so that a failure in between never sends the same one twice.
    for (const d of due) this.sql.exec('UPDATE devices SET due = ? WHERE endpoint = ?', next(d.time, d.zone, now), d.endpoint);
    await this.plan();
    if (due.length) await this.send(due, now);
  }
  // Wakes these devices. Gives back what each notification service answered.
  async send(due, now = Date.now()) {
    const { open, secret } = await this.keys(), signer = await crypto.subtle.importKey('jwk', secret, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), passes = {};
    const pass = async to => {
      const body = `${text({ typ: 'JWT', alg: 'ES256' })}.${text({ aud: to, exp: Math.floor(now / 1000) + 12 * 3600, sub: SITE })}`;
      return `vapid t=${body}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, new TextEncoder().encode(body)))}, k=${open}`;
    };
    return Promise.all(due.map(async d => {
      const to = new URL(d.endpoint).origin;
      let answer = 0, why = '';
      try {
        // Six hours is how long a phone that is switched off can still get it.
        const r = await fetch(d.endpoint, { method: 'POST', headers: { TTL: '21600', Urgency: 'normal', Topic: 'daily', 'Content-Length': '0', Authorization: await (passes[to] ||= pass(to)) } });
        answer = r.status;
        why = r.ok ? '' : (await r.text()).slice(0, 200);
        if (r.status === 404 || r.status === 410) this.sql.exec('DELETE FROM devices WHERE endpoint = ?', d.endpoint);  // switched off on the phone
      } catch (e) { why = String(e).slice(0, 200); }
      // The last answers, without the address of the device, so that a fault can be found.
      this.sql.exec('INSERT INTO answers VALUES (?, ?, ?, ?)', now, to, answer, why);
      this.sql.exec('DELETE FROM answers WHERE rowid NOT IN (SELECT rowid FROM answers ORDER BY rowid DESC LIMIT 20)');
      return answer;
    }));
  }
  // One notification right away, for the test button in Settings. Only for a device that is on the list, and not in quick succession.
  async test(endpoint) {
    const [d] = this.sql.exec('SELECT * FROM devices WHERE endpoint = ?', endpoint).toArray(), now = Date.now();
    if (!d) return { answer: 404 };
    this.tested ||= new Map();
    if (now - (this.tested.get(endpoint) || 0) < 10e3) return { answer: 429 };
    if (this.tested.size > 500) this.tested.clear();
    this.tested.set(endpoint, now);
    return { answer: (await this.send([d], now))[0] };
  }
  // How many devices there are and how the last ones went. No addresses.
  async state() {
    return { now: new Date().toISOString(), ...this.sql.exec('SELECT COUNT(*) AS devices, MIN(due) AS due FROM devices').one(), alarm: await this.ctx.storage.getAlarm(),
      times: this.sql.exec('SELECT time, COUNT(*) AS n FROM devices GROUP BY time ORDER BY n DESC LIMIT 5').toArray(), answers: this.sql.exec('SELECT * FROM answers ORDER BY rowid DESC').toArray() };
  }
}

const proper = zone => { try { new Intl.DateTimeFormat('en-US', { timeZone: zone }); return zone.length < 60; } catch { return false; } };
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url), services = env.TEST_SERVICE ? new RegExp(env.TEST_SERVICE) : SERVICES;
    const headers = { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin', 'Cache-Control': 'no-store' };
    const say = (status, body) => Response.json(body, { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.headers.get('Origin') !== SITE) return say(403, { error: 'Only for Manna' });
    const book = env.BOOK.get(env.BOOK.idFromName('all'));
    if (request.method === 'GET' && pathname === '/key') return say(200, { key: await book.key() });
    if (request.method === 'GET' && pathname === '/state') return say(200, await book.state());
    if (request.method !== 'POST' || !['/remind', '/stop', '/test'].includes(pathname)) return say(404, { error: 'Not found' });
    const raw = await request.text();
    let o = null;
    try { o = raw.length < 3000 && JSON.parse(raw); } catch {}
    if (typeof o?.endpoint !== 'string' || o.endpoint.length > 1500 || !services.test(o.endpoint)) return say(400, { error: 'Not a notification address' });
    if (pathname === '/stop') { await book.stop(o.endpoint); return say(200, { ok: true }); }
    if (pathname === '/test') return say(200, await book.test(o.endpoint));
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(o.time) || typeof o.zone !== 'string' || !proper(o.zone)) return say(400, { error: 'Not a time' });
    return await book.remind(o.endpoint, o.time, o.zone) ? say(200, { ok: true }) : say(503, { error: 'Full' });
  },
};
