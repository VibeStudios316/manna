// Talks to YouVersion, the makers of the Bible App: sign-in, highlights, and Bible versions other than the one built in.
// The app key is the app's public ID. deploy.yml puts it in youversion.json; without that file all of this stays switched off.
const YV_API = 'https://api.youversion.com';
const YV_HIDDEN = [42];  // the Catholic Public Domain Version: the app keeps to Protestant sources

class YouVersion {
  constructor(store, go = url => { location.href = url; }) { this.store = store; this.go = go; this.key = ''; this.user = this.read('yv-user'); }
  read(k) { try { return JSON.parse(this.store?.getItem(k)); } catch { return null; } }
  write(k, v) { if (v === null) this.store?.removeItem(k); else this.store?.setItem(k, JSON.stringify(v)); }
  async start() {
    try { const r = await fetch('youversion.json'); if (r.ok) this.key = (await r.json()).key || ''; } catch {}
    return !!this.key;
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
  async call(path, { method = 'GET', body, mine } = {}) {
    let access = mine && await this.access();
    for (let again = false; ; again = true) {
      const r = await fetch(YV_API + path, { method, body: body && JSON.stringify(body),
        headers: { 'X-YVP-App-Key': this.key, ...(body && { 'Content-Type': 'application/json' }), ...(mine && { Authorization: `Bearer ${access}` }) } });
      if (r.status === 401 && mine && !again) { access = await this.access(access); continue; }
      if (!r.ok) throw Object.assign(new Error(`YouVersion answered ${r.status}`), { status: r.status });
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
  // The English versions this key may open.
  async versions() {
    const r = await this.call(`/v1/bibles?${new URLSearchParams({ 'language_ranges[]': 'en', page_size: 99 })}`);
    return r.data.filter(v => !YV_HIDDEN.includes(v.id)).map(v => ({ id: v.id, abbr: v.localized_abbreviation || v.abbreviation, title: v.localized_title || v.title, copyright: v.copyright || '', books: v.books }));
  }
  async chapter(version, passage) {
    const r = await this.call(`/v1/bibles/${version}/passages/${passage}?format=html&include_headings=false&include_notes=false`);
    return YouVersion.verses(new DOMParser().parseFromString(r.content, 'text/html').body);
  }
  // Takes only the words of each verse out of YouVersion's page, unchanged: [{ verse, text }].
  static verses(body) {
    const rows = [];
    let row = null, title = '';  // the title of a psalm stands before its first verse, and the built-in Bible has it in verse 1
    const walk = n => {
      if (n.nodeType === 3) { if (row) row.text += n.data; else if (n.parentElement.closest('.d')) title += n.data; return; }
      if (n.nodeType !== 1 || n.classList.contains('yv-vlbl') || n.classList.contains('yv-n') || n.classList.contains('yv-h')) return;
      if (n.classList.contains('yv-v')) { const verse = parseInt(n.getAttribute('v'), 10); row = rows.find(r => r.verse === verse); if (!row) rows.push(row = { verse, text: rows.length ? '' : title + ' ' }); }
      const block = /^(DIV|P|BR|TR|TD|LI)$/.test(n.tagName);
      if (block && row) row.text += ' ';
      for (const c of n.childNodes) walk(c);
      if (block && row) row.text += ' ';
    };
    walk(body);
    for (const r of rows) r.text = r.text.replace(/\s+/g, ' ').trim();
    return rows.filter(r => r.text);
  }
}

// Highlights on this device, and the changes YouVersion has not been told about yet (made offline or signed out).
// Both are keyed by version and verse: '3034/JHN.3.16'.
class Marks {
  constructor(state, yv, keep) { this.s = state; this.yv = yv; this.keep = keep; state.colors ||= {}; state.queue ||= {}; }
  color(version, verse) { return this.s.colors[`${version}/${verse}`]; }
  set(version, verses, color) {
    for (const v of verses) {
      const k = `${version}/${v}`;
      if (color) this.s.colors[k] = color; else delete this.s.colors[k];
      this.s.queue[k] = color;
    }
    this.keep();
  }
  // One account's highlights must not end up in another's.
  owner() {
    const id = this.yv.user?.id;
    if (!id || this.s.owner === id) return;
    if (this.s.owner) { this.s.colors = {}; this.s.queue = {}; }
    this.s.owner = id; this.keep();
  }
  send() { return this.sending ||= this.sendAll().finally(() => { this.sending = null; }); }
  async sendAll() {
    this.owner();
    for (let k; k = Object.keys(this.s.queue)[0];) {
      const color = this.s.queue[k], [version, verse] = k.split('/');
      try { await this.yv.highlight(version, verse, color); }
      catch (e) { if (![400, 404, 422].includes(e.status)) throw e; }  // YouVersion will never take this one, so do not hold up the rest
      if (this.s.queue[k] === color) delete this.s.queue[k];  // unless it was changed again meanwhile
      this.keep();
    }
  }
  // Sends what is waiting, then takes over what YouVersion has for one chapter.
  async sync(version, chapter) {
    if (!this.yv.user) return;
    await this.send();
    const theirs = await this.yv.highlights(version, chapter), start = `${version}/${chapter}.`;
    for (const k of Object.keys(this.s.colors)) if (k.startsWith(start) && !(k in this.s.queue)) delete this.s.colors[k];
    for (const [verse, color] of Object.entries(theirs)) if (!(`${version}/${verse}` in this.s.queue)) this.s.colors[`${version}/${verse}`] = color;
    this.keep();
  }
}
if (typeof module !== 'undefined') module.exports = { YouVersion, Marks };
