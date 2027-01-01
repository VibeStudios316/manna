// Talks to YouVersion, the makers of the Bible App: sign-in, highlights, and Bible versions other than the one built in.
// The app key is the app's public ID. deploy.yml puts it in youversion.json; without that file all of this stays switched off.
const YV_API = 'https://api.youversion.com';
// The app keeps to Protestant sources, so it leaves out Bibles made for other churches: the Catholic Public Domain Version, the Vulgate,
// the Dutch Canisius and Mashi Catholic Bibles, and the Orthodox New Testament in Church Slavonic.
const YV_HIDDEN = [42, 823, 2307, 3953, 45];

class YouVersion {
  constructor(store, go = url => { location.href = url; }) { this.store = store; this.go = go; this.key = ''; this.user = this.read('yv-user'); }
  read(k) { try { return JSON.parse(this.store?.getItem(k)); } catch { return null; } }
  write(k, v) { if (v === null) this.store?.removeItem(k); else this.store?.setItem(k, JSON.stringify(v)); }
  // back is the address registered at YouVersion that a sign-in comes back to, see deploy.yml.
  // The app key is kept, so that a slow or lost connection does not take YouVersion out of the Bible section. A newer one is
  // fetched behind it. Without one, it tries a few times.
  async start(pause = 3000) {
    const old = this.read('yv-app');
    if (old?.key) { ({ key: this.key, back: this.back } = old); this.fetchKey(); return true; }
    for (let n = 0; n < 4 && !await this.fetchKey(); n++) await new Promise(r => setTimeout(r, pause * (n + 1)));
    return !!this.key;
  }
  // True once it is known whether there is a key.
  async fetchKey() {
    try {
      const r = await fetch('youversion.json');
      if (!r.ok) return r.status === 404;
      const { key = '', back } = await r.json();
      if (key) { this.key = key; this.back = back; this.write('yv-app', { key, back }); }
      return true;
    } catch { return false; }
  }

  // ---------- sign-in (OAuth with PKCE, so there is no secret) ----------
  async signIn(back) {
    const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
    const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));
    const trip = { verifier: random(32), state: random(24), nonce: random(24), back };
    this.write('yv-trip', trip);
    const q = new URLSearchParams({ response_type: 'code', client_id: this.key, redirect_uri: back, scope: 'openid profile', state: trip.state, nonce: trip.nonce,
      code_challenge: b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(trip.verifier))), code_challenge_method: 'S256', requested_permissions: 'highlights' });
    this.go(`${YV_API}/auth/authorize?${q}`);
  }
  // Runs on signin.html. YouVersion comes back twice: first with only the state, which has to be handed back, then with the code.
  // True once signed in, false while going back to YouVersion.
  async finish(search) {
    const q = new URLSearchParams(search), trip = this.read('yv-trip');
    if (!trip || q.get('state') !== trip.state) throw new Error('This sign-in was started somewhere else or has already been used.');
    if (q.get('error')) { this.write('yv-trip', null); throw new Error(q.get('error') === 'access_denied' ? 'The sign-in was cancelled.' : q.get('error_description') || q.get('error')); }
    if (!q.get('code')) { this.go(`${YV_API}/auth/callback?${q}`); return false; }
    this.write('yv-trip', null);
    const t = await this.token({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: trip.back, code_verifier: trip.verifier });
    const who = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
    if (who.nonce && who.nonce !== trip.nonce || who.aud && ![].concat(who.aud).includes(this.key)) throw new Error('YouVersion sent back a sign-in for something else.');
    this.keep(t);
    this.write('yv-user', this.user = { id: who.sub, name: who.name || '' });
    return true;
  }
  async token(body) {
    const r = await fetch(`${YV_API}/auth/token`, { method: 'POST', body: new URLSearchParams({ ...body, client_id: this.key }) });
    if (!r.ok) throw Object.assign(new Error(`YouVersion answered ${r.status}.`), { status: r.status });
    return r.json();
  }
  keep(t) { this.write('yv-session', { access: t.access_token, refresh: t.refresh_token, until: Date.now() + t.expires_in * 1000 }); }
  signOut() { this.user = null; this.write('yv-user', null); this.write('yv-session', null); }
  // A refresh token works once, so two tabs must not use it at the same time.
  access(spent) {
    const get = async () => {
      const s = this.read('yv-session');
      if (!s) throw Object.assign(new Error('Not signed in'), { status: 401 });
      if (s.access !== spent && s.until > Date.now() + 60e3) return s.access;
      try { this.keep(await this.token({ grant_type: 'refresh_token', refresh_token: s.refresh })); }
      catch (e) { if (e.status === 400 || e.status === 401) { this.signOut(); e.status = 401; } throw e; }
      return this.read('yv-session').access;
    };
    return this.turn = navigator.locks ? navigator.locks.request('yv-session', get) : (this.turn || Promise.resolve()).catch(() => {}).then(get);
  }

  // ---------- requests ----------
  // YouVersion counts the requests of everyone who uses the app together, and asking again too soon makes the wait longer.
  // So after a refusal, leave it alone for a while. The browser is not told the reason: it only sees that the request failed.
  rest() { this.tired = Math.min(6, (this.tired || .5) * 2); this.write('yv-rest', Date.now() + this.tired * 60e3); }  // 1, 2, 4, then 6 minutes
  resting() { return Math.max(0, (this.read('yv-rest') || 0) - Date.now()); }
  async call(path, { method = 'GET', body, mine } = {}) {
    if (this.resting()) throw Object.assign(new Error('Waiting for YouVersion'), { status: 429 });
    let access = mine && await this.access();
    for (let again = false; ; again = true) {
      const r = await fetch(YV_API + path, { method, body: body && JSON.stringify(body),
        headers: { 'X-YVP-App-Key': this.key, ...(body && { 'Content-Type': 'application/json' }), ...(mine && { Authorization: `Bearer ${access}` }) } })
        .catch(e => { if (globalThis.navigator?.onLine === false) throw e; this.rest(); throw Object.assign(e, { status: 429 }); });
      if (r.status === 429) this.rest();
      if (r.status === 401 && mine && !again) { access = await this.access(access); continue; }
      if (!r.ok) throw Object.assign(new Error(`YouVersion answered ${r.status}`), { status: r.status });
      this.tired = 0;
      const text = await r.text();
      return text ? JSON.parse(text) : null;
    }
  }
  // Highlights are kept for each version and verse, such as 3034 and JHN.3.16. Returns { 'JHN.3.16': 'ffec5b' }.
  async highlights(version, chapter) {
    const out = {};
    let page = '';
    do {
      const r = await this.call(`/v1/highlights?${new URLSearchParams({ bible_id: version, passage_id: chapter, ...(page && { page_token: page }) })}`, { mine: true });
      for (const h of r?.data || []) {
        const [, start, from, to] = h.passage_id.match(/^(\w+\.\d+\.)(\d+)(?:-(?:\w+\.\d+\.)?(\d+))?$/) || [];
        if (start && /^[0-9a-f]{6}$/i.test(h.color)) for (let v = +from; v <= +(to || from); v++) out[start + v] = h.color.toLowerCase();
      }
      page = r?.next_page_token;
    } while (page);
    return out;
  }
  // Sets the colour of a verse, or clears it with null.
  async highlight(version, verse, color) {
    if (color) return this.call('/v1/highlights', { method: 'POST', mine: true, body: { request_id: crypto.randomUUID(), highlight: { bible_id: +version, passage_id: verse, color } } });
    try { await this.call(`/v1/highlights/${encodeURIComponent(verse)}?bible_id=${version}`, { method: 'DELETE', mine: true }); }
    catch (e) { if (e.status !== 404) throw e; }  // it was already gone
  }
  // Every Bible this key may open. deploy.yml makes the list once a day; without it, YouVersion is asked.
  async list(language) {
    this.all ||= await fetch('data/versions.json').then(r => r.ok ? r.json() : null).catch(() => null);
    const rows = this.all || (await this.call(`/v1/bibles?${language
      ? new URLSearchParams({ 'language_ranges[]': language, page_size: 99 })
      : 'language_ranges%5B%5D=*&page_size=*&fields%5B%5D=id&fields%5B%5D=language_tag'}`)).data;
    return rows.filter(v => !YV_HIDDEN.includes(v.id) && (!language || v.language_tag.split('-')[0] === language));
  }
  // The languages, with how many versions each has: { en: 10, de: 6 }.
  async languages() {
    const out = {};
    for (const v of await this.list()) { const k = v.language_tag.split('-')[0]; out[k] = (out[k] || 0) + 1; }
    return out;
  }
  async versions(language) {
    return (await this.list(language)).map(v => ({ id: v.id, tag: v.language_tag, abbr: v.localized_abbreviation, title: v.localized_title, copyright: v.copyright || '', books: v.books }));
  }
  // The books of a version, with their names and how many chapters: { JHN: ['Johannes', 21] }.
  async books(version) { return Object.fromEntries((await this.call(`/v1/bibles/${version}/books`)).data.map(b => [b.id, [b.title, b.chapters?.length || 0]])); }
  async chapter(version, passage) {
    const r = await this.call(`/v1/bibles/${version}/passages/${passage}?format=html&include_headings=false&include_notes=true`);
    return YouVersion.verses(new DOMParser().parseFromString(r.content, 'text/html').body);
  }
  // ---------- recordings ----------
  // Which part of the Bible a version has been recorded in: full, new_testament, old_testament or portions. '' for none.
  async recorded(version) { return (this.key && !YV_HIDDEN.includes(version) && (await this.list()).find(v => v.id === version)?.audio) || ''; }
  // One chapter read aloud: { url, title, copyright, timings: [[verse, verse, from second, to second]] }. The address
  // works for a while only, so it is not kept. A recording's number can change too, so it is asked for once a visit.
  async voices(version) {
    const tapes = this.tapes ||= {};
    const all = tapes[version] ||= (await this.call(`/v1/audio-bibles?bible_id=${version}`))?.data || [];
    return all.filter(t => !/synthetic/i.test(t.title));  // only people read in Manna
  }
  async spoken(version, passage, pick) {  // pick: the recording chosen before, see voices
    const [book, n] = passage.split('.'), chosen = t => (t.stable_id || t.id) === pick;
    const list = [...await this.voices(version)].sort((a, b) => chosen(b) - chosen(a));
    let missing = Object.assign(new Error('No recording'), { status: 404 });
    for (const t of list) {  // the most complete comes first, plain reading before drama
      try {
        const c = await this.call(`/v1/audio-bibles/${encodeURIComponent(t.id)}/books/${book}/chapters/${n}`);
        const url = c.playback_sources.find(s => s.format === 'mp3')?.url || c.playback_sources[0]?.url;
        if (url) return { url, title: t.title, copyright: t.copyright || '', timings: YouVersion.timings(c.timings) };
      } catch (e) { if (e.status !== 404) throw e; missing = e; }
    }
    throw missing;
  }
  static timings(rows) {
    return (rows || []).flatMap(t => t.passage_id.split('+').map(p => {
      const [, from, to] = p.match(/\.(\d+)(?:-(?:\w+\.\d+\.)?(\d+))?$/) || [];
      return from && [+from, +(to || from), t.start_ms / 1000, t.end_ms / 1000];
    })).filter(Boolean);
  }
  // Takes only the words of each verse out of YouVersion's page, unchanged: [{ verse, text }].
  static verses(body) {
    const rows = [];
    let row = null, title = '';  // the title of a psalm stands before its first verse, and the built-in Bible has it in verse 1
    const walk = n => {
      if (n.nodeType === 3) {
        if (row) row.text += n.parentElement.closest('.nd') ? n.data.toUpperCase() : n.data;  // the name of God, printed as LORD
        else if (n.parentElement.closest('.d')) title += n.data;
        return;
      }
      if (n.nodeType !== 1 || n.classList.contains('yv-vlbl') || n.classList.contains('yv-h')) return;
      if (n.classList.contains('yv-n')) {  // a footnote, which publishers want shown; cross references are left out
        const note = n.cloneNode(true);
        note.querySelectorAll('.fr, .yv-n').forEach(x => x.remove());  // its own chapter and verse number
        const t = note.textContent.replace(/\s+/g, ' ').trim();
        if (row && t && n.classList.contains('f')) (row.notes ||= []).push(t);
        return;
      }
      if (n.classList.contains('yv-v')) { const verse = parseInt(n.getAttribute('v'), 10); row = rows.find(r => r.verse === verse); if (!row) { rows.push(row = { verse, text: '' }); if (rows.length === 1 && title.trim()) row.title = title; } }
      const block = /^(DIV|P|BR|TR|TD|LI)$/.test(n.tagName);
      if (block && row) row.text += ' ';
      for (const c of n.childNodes) walk(c);
      if (block && row) row.text += ' ';
    };
    walk(body);
    const tidy = t => t.replace(/\s+/g, ' ').trim();
    for (const r of rows) { r.text = tidy(r.text); if (r.title) { r.title = tidy(r.title); r.text = tidy(`${r.title} ${r.text}`); } }
    return rows.filter(r => r.text);
  }
}

// Highlights on this device, and the changes YouVersion has not been told about yet (made offline or signed out).
// Both are keyed by version and verse: '3034/JHN.3.16'.
const YV_ELSEWHERE = [59, 116, 114, 1713], YV_FREE = 3034;  // the BSB may be highlighted by everyone who allowed highlights at all
class Marks {
  constructor(state, yv, keep) { this.s = state; this.yv = yv; this.keep = keep; state.colors ||= {}; state.queue ||= {};
    // alone: highlights YouVersion has not got, so they must not go when its own come in. The ESV, NLT, NKJV and CSB, whose text
    // comes from elsewhere, were not synced before manna-148.
    state.alone ||= Object.fromEntries(Object.keys(state.colors).filter(k => YV_ELSEWHERE.includes(+k.split('/')[0])).map(k => [k, 1]));
    this.sent = {}; this.lag = 30e3;  // YouVersion can take a moment to show what it was just told, so its older answer does not count
    this.closed = new Set();  // versions YouVersion takes no highlights for
  }
  color(version, verse) { return this.s.colors[`${version}/${verse}`]; }
  set(version, verses, color) {
    for (const v of verses) {
      const k = `${version}/${v}`;
      if (color) this.s.colors[k] = color; else delete this.s.colors[k];
      this.s.queue[k] = color; delete this.s.alone[k];
    }
    this.keep();
  }
  // One account's highlights must not end up in another's.
  owner() {
    const id = this.yv.user?.id;
    if (!id || this.s.owner === id) return;
    if (this.s.owner) { this.s.colors = {}; this.s.queue = {}; this.s.alone = {}; }
    this.s.owner = id; this.keep();
  }
  send() { return this.sending ||= this.sendAll().finally(() => { this.sending = null; }); }
  async sendAll() {
    this.owner();
    const refused = new Set([...this.closed].map(String));  // versions YouVersion takes no highlights for: they must not hold up the others, or what comes in
    for (let k; k = Object.keys(this.s.queue).find(k => !refused.has(k.split('/')[0]));) {
      const color = this.s.queue[k], [version, verse] = k.split('/');
      let told = false;
      try { await this.yv.highlight(version, verse, color); told = true; }
      catch (e) {
        if (e.status === 403) { refused.add(version); continue; }
        if (![400, 404, 422].includes(e.status)) throw e;
        if (color && this.s.queue[k] === color) this.s.alone[k] = 1;
      }  // YouVersion will never take this one, so do not hold up the rest
      if (this.s.queue[k] === color) { delete this.s.queue[k]; if (told) { delete this.s.alone[k]; this.sent[k] = Date.now(); } }  // unless it was changed again meanwhile
      this.keep();
    }
  }
  // Sends what is waiting, then takes over what YouVersion has for one chapter.
  async sync(version, chapter) {
    if (!this.yv.user) return;
    await this.send();
    let theirs;
    try { theirs = await this.yv.highlights(version, chapter); }
    catch (e) {  // 403 says that highlights were not allowed at all, or not for this version. The BSB tells which.
      if (e.status === 403 && version !== YV_FREE && await this.yv.highlights(YV_FREE, chapter).then(() => true, () => false)) { this.closed.add(version); e.closed = true; }
      throw e;
    }
    const start = `${version}/${chapter}.`, ours = k => k in this.s.queue || Date.now() - this.sent[k] < this.lag;
    for (const k of Object.keys(this.s.alone)) if (k.startsWith(start) && this.s.colors[k] && !(k.split('/')[1] in theirs) && !(k in this.s.queue) && !this.offered?.has(k)) {
      this.s.queue[k] = this.s.colors[k];  // made before this version was synced: YouVersion gets it now
      (this.offered ||= new Set()).add(k);
    }
    for (const k of Object.keys(this.s.colors)) if (k.startsWith(start) && !ours(k) && !(k in this.s.alone)) delete this.s.colors[k];
    for (const [verse, color] of Object.entries(theirs)) if (!ours(`${version}/${verse}`)) { this.s.colors[`${version}/${verse}`] = color; delete this.s.alone[`${version}/${verse}`]; }
    this.keep();
    await this.send();
  }
}
if (typeof module !== 'undefined') module.exports = { YouVersion, Marks };
