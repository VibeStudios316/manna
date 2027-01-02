// One profile on several devices, without an account. A code of 20 letters and digits, made on the first device, opens it on the
// others. The code never leaves the devices: it gives the name under which the server in reminder/ keeps the profile, and
// the key that locks it before it is sent. So the server cannot read what somebody likes, and nobody can restore a lost code.
const LINK_SERVER = 'https://manna-reminder.scrollmanna.workers.dev';
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';  // without I, L, O and U, which are easy to misread

const same = (a, b) => a === b || steady(a) === steady(b);
const steady = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(n => [n, v[n]])) : v);
const isObject = x => !!x && typeof x === 'object' && !Array.isArray(x);
const stored = (store, k) => { try { return JSON.parse(store.getItem(k)); } catch { return store.getItem(k); } };

const Link = {
  // ---------- the code ----------
  make() { return Link.neat([...crypto.getRandomValues(new Uint8Array(20))].map(b => LETTERS[b & 31]).join('')); },
  neat(code) { return code.match(/.{4}/g).join('-'); },
  // What somebody typed or pasted, also a whole email with the code in it. Empty when there is no code.
  clean(text) {
    const up = String(text).toUpperCase(), found = (/(?<![0-9A-Z])(?:[0-9A-Z]{4}[–—-]){4}[0-9A-Z]{4}(?![0-9A-Z])/.exec(up)?.[0] || up).replace(/[\s–—-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    return found.length === 20 && [...found].every(c => LETTERS.includes(c)) ? Link.neat(found) : '';
  },
  async keys(code) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code.replace(/-/g, '')), 'HKDF', false, ['deriveBits', 'deriveKey']);
    const how = info => ({ name: 'HKDF', hash: 'SHA-256', salt: new TextEncoder().encode('manna-profile'), info: new TextEncoder().encode(info) });
    return { id: Link.text(await crypto.subtle.deriveBits(how('name'), base, 256)), key: await crypto.subtle.deriveKey(how('key'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) };
  },
  text(bytes) { let s = ''; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''); },
  bytes(text) { return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); },
  squeeze: (bytes, Way) => new Response(new Blob([bytes]).stream().pipeThrough(new Way('gzip'))).arrayBuffer(),
  async lock(key, o) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), packed = await Link.squeeze(new TextEncoder().encode(JSON.stringify(o)), CompressionStream);
    const locked = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, packed)), out = new Uint8Array(12 + locked.length);
    out.set(iv); out.set(locked, 12);
    return Link.text(out);
  },
  async unlock(key, text) {
    const all = Link.bytes(text);
    return JSON.parse(new TextDecoder().decode(await Link.squeeze(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12)), DecompressionStream)));
  },

  // ---------- what goes along ----------
  // The sign-in at YouVersion, the daily reminder, the size of the letters and what only this device has learned stay here.
  OWN: { manna: ['skip', 'fits'], 'manna-bible': ['queue', 'alone', 'owner', 'wanted', 'top', 'size', 'book', 'chapter', 'saved', 'reading'] },
  // The words of other Bible versions may not be stored elsewhere, so such a verse travels without them.
  bare(i) { if (!(i.abbr && !['BSB', 'KJV'].includes(i.abbr)) && !(/^b-/.test(i.id) && !['Berean Standard Bible', 'King James Version'].includes(i.source))) return i; const { text, notes, ...rest } = i; return rest; },
  take(store) {
    const out = {}, by = (list, id) => Object.fromEntries((Array.isArray(list) ? list : []).filter(x => id(x)).map(x => [id(x), x]));
    for (const k of ['manna', 'manna-bible']) {
      const o = stored(store, k);
      if (isObject(o)) out[k] = Object.fromEntries(Object.entries(o).filter(([n]) => !Link.OWN[k].includes(n)));
    }
    const bible = stored(store, 'manna-bible');
    if (bible?.book) out['manna-bible'].place = [bible.book, bible.chapter];
    out.marked = Object.fromEntries(Object.entries(by(bible?.saved, x => x?.id)).map(([id, i]) => [id, Link.bare(i)]));
    out.kept = Object.fromEntries(Object.entries(stored(store, 'manna-kept') || {}).map(([id, i]) => [id, Link.bare(i)]));
    out.played = by(stored(store, 'manna-played'), e => e?.item?.id);
    for (const k of ['manna-mode', 'manna-look', 'manna-still']) if (store.getItem(k)) out[k] = store.getItem(k);
    return out;
  },
  put(store, all) {
    const own = k => Object.fromEntries(Object.entries(stored(store, k) || {}).filter(([n]) => Link.OWN[k].includes(n)));
    const bible = own('manna-bible'), kept = stored(store, 'manna-kept') || {}, words = Object.fromEntries((bible.saved || []).map(i => [i.id, i]));
    const { place, ...rest } = all['manna-bible'] || {};
    const save = (k, v) => store.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    const whole = (i, here) => here?.text && !i.text ? { ...i, text: here.text, ...(here.notes && { notes: here.notes }) } : i;
    if (all.manna) save('manna', { ...own('manna'), ...all.manna });
    save('manna-bible', { ...bible, ...rest, ...(Array.isArray(place) && { book: place[0], chapter: place[1], ...((place[0] !== bible.book || place[1] !== bible.chapter) && { top: 0 }) }), saved: Object.entries(all.marked || {}).map(([id, i]) => whole(i, words[id])) });
    save('manna-kept', Object.fromEntries(Object.entries(all.kept || {}).map(([id, i]) => [id, whole(i, kept[id])])));
    save('manna-played', Object.values(all.played || {}).sort((a, b) => b.when - a.when));
    for (const k of ['manna-mode', 'manna-look', 'manna-still']) if (typeof all[k] === 'string') save(k, all[k]);
  },

  // ---------- bringing two devices together ----------
  // base is what both had the last time. What only one of them changed since then counts, also something taken off a list.
  // Where both changed the same thing, this device wins; on its first time here, what comes from the other one does.
  WHOLE: ['order', 'hidden', 'books', 'topics', 'version', 'place', 'quiet'],
  merge(base, here, there, first, name = '', inside = '') {
    if (same(here, there) || same(base, there)) return here;
    if (same(base, here)) return there;
    if (inside === 'played' && here && there) return (first ? here.when > there.when : here.when >= there.when) ? here : there;
    if (!Link.WHOLE.includes(name) && isObject(here) && isObject(there)) {
      const out = {};
      for (const k of new Set([...Object.keys(there), ...Object.keys(here)])) {
        if (k === '__proto__') continue;
        const v = Link.merge(isObject(base) ? base[k] : undefined, here[k], there[k], first, k, name || (inside ? inside : ''));
        if (v !== undefined) out[k] = v;
      }
      return out;
    }
    if (!Link.WHOLE.includes(name) && Array.isArray(here) && Array.isArray(there)) {
      const was = new Set(Array.isArray(base) ? base : []), h = new Set(here), t = new Set(there);
      return [...here.filter(x => !t.has(x) && !was.has(x)), ...there.filter(x => h.has(x) || !was.has(x))];
    }
    if (here === undefined || there === undefined) return here ?? there;
    if (inside === 'seen' || inside === 'watched') return Math.max(here, there);
    return first ? there : here;
  },
};

// The link this device has: { code, n, base, when }.
class Linked {
  constructor(store, { fetch: ask = (...a) => fetch(...a), arrived = () => {} } = {}) {
    this.store = store; this.ask = ask; this.arrived = arrived; this.busy = null;
    try { this.now = JSON.parse(store?.getItem('manna-link')); } catch {}
    if (!Link.clean(this.now?.code || '')) this.now = null;
  }
  get code() { return this.now?.code || ''; }
  keep() { if (!this.now) return this.store.removeItem('manna-link'); try { this.store.setItem('manna-link', JSON.stringify(this.now)); } catch {} }
  async call(what, body) {
    const r = await this.ask(`${LINK_SERVER}/profile/${what}`, { method: 'POST', body: JSON.stringify(body) });
    if (!r.ok && r.status !== 409) throw Object.assign(new Error(`${what} ${r.status}`), { status: r.status });
    return r.json();
  }
  // A new code for what is on this device.
  async create() {
    const code = Link.make(), { id, key } = await Link.keys(code), all = Link.take(this.store);
    const { n } = await this.call('write', { id, after: 0, data: await Link.lock(key, all) });
    this.now = { code, n, base: all, when: Date.now() }; this.keep();
    return code;
  }
  // Brings the profile behind a code here and adds what this device has.
  async join(code) {
    const { id, key } = await Link.keys(code), got = await this.call('read', { id });
    await Link.unlock(key, got.data);
    this.now = { code, n: 0, first: true }; this.keep();
    return this.sync();
  }
  sync() { return this.busy ||= this.run().finally(() => { this.busy = null; }); }
  async run() {
    if (!this.now) return;
    const link = this.now, { id, key } = await Link.keys(link.code);
    let got;
    try { got = await this.call('read', { id, have: link.n }); }
    catch (e) { if (e.status === 404 && this.now === link) { this.now = null; this.keep(); e.gone = true; } throw e; }
    for (let tries = 0; tries < 4; tries++) {
      const there = got.data ? await Link.unlock(key, got.data) : link.base;
      if (this.now !== link) return;
      const here = Link.take(this.store), all = Link.merge(link.base, here, there, link.first);
      if (!same(all, here)) { Link.put(this.store, all); this.arrived(); }
      // From here on both have had what came, also if sending fails.
      Object.assign(link, { n: got.n, base: there, first: undefined }); this.keep();
      if (same(all, there)) break;
      const sent = await this.call('write', { id, after: got.n, data: await Link.lock(key, all) });
      if (sent.late) { got = sent; continue; }  // the other device was faster
      Object.assign(link, { n: sent.n, base: all });
      break;
    }
    if (this.now !== link) return;
    link.when = Date.now(); this.keep();
  }
  // Whether something worth sending has changed here. What was merely scrolled past can wait until Manna is closed.
  get news() {
    if (!this.now?.base) return false;
    const less = o => ({ ...o, manna: { ...o.manna, seen: 0, watched: 0 }, 'manna-bible': { ...o['manna-bible'], place: 0 } });
    return !same(less(Link.take(this.store)), less(this.now.base));
  }
  leave() { this.now = null; this.keep(); }
  async drop() { const { id } = await Link.keys(this.code); await this.call('drop', { id }); this.leave(); }
}
if (typeof module !== 'undefined') module.exports = { Link, Linked };
