// What the feed has learned, and how it picks the next item. Everything stays in this browser.
const KINDS = {
  short:      { name: 'Shorts', one: 'Short', base: 3 },
  devotional: { name: 'Devotionals', one: 'Devotional', base: 1.8 },
  verse:      { name: 'Verses', one: 'Bible verse', base: 5 },
  video:      { name: 'Videos', one: 'Video', base: 2, extra: true },
  music:      { name: 'Music', one: 'Music', base: 1.5 },
  podcast:    { name: 'Podcasts', one: 'Podcast', base: 1.3 },
  author:     { name: 'Authors', one: 'From the authors', base: 2, extra: true },
  prayer:     { name: 'Prayers', one: 'Prayer', base: 2, extra: true },
  hymn:       { name: 'Hymns', one: 'Hymn', base: 1, inFeedOnly: true },
  gospel:     { name: 'The Gospel', one: 'The Gospel', base: 1, inFeedOnly: true },
};
const THEMES = ['hope', 'peace', 'faith', 'love', 'strength', 'courage', 'grace', 'forgiveness', 'gospel', 'wisdom', 'comfort', 'praise', 'gratitude', 'humor'];
const SPEEDS = [1, 1.25, 1.5, 1.75, 2];
const FIRST = 60;  // Shorts
// New in Manna in the last two weeks. refresh.py gives Shorts the day they came out, and the rest the day it was added.
const isNew = i => (i.kind === 'short' ? i.date : i.added) > Taste.day(new Date(), 14);
// What a person can ask for more of. An item belongs to a topic by its theme, its kind, or the words in its title or text.
const TOPICS = {
  peace: { name: 'Peace and anxiety', themes: ['peace'], words: /anxi|worry|worried|panic|\bpeace|calm|afraid|\bfear/i },
  hope: { name: 'Hope in hard times', themes: ['hope', 'comfort'], words: /suffer|grief|griev|trials?\b|hard times|hardship|sorrow|lonel|depress/i },
  prayer: { name: 'Prayer', themes: [], kinds: ['prayer'], words: /\bpray(?!er book)/i },
  family: { name: 'Marriage and family', themes: ['love'], words: /marriage|\bmarry|husband|\bwi(fe|ves)\b|\bparent|famil|motherhood|\bdating|\bkids\b|household/i },
  bible: { name: 'Knowing the Bible', themes: [], words: /bible|scripture|testament|word of god|genesis|psalms|proverbs|hebrew|greek|commandment/i, sources: ['BibleProject', 'Spoken Gospel'] },
  forgiveness: { name: 'Forgiveness and grace', themes: ['forgiveness', 'grace'], words: /forgiv|mercy/i },
  purpose: { name: 'Purpose and work', themes: ['strength', 'courage'], words: /purpose|calling\b|vocation|\bwork(s|ing|place)?\b|\bjob\b|career|success|money|wealth|busy/i },
  new: { name: 'New to faith', themes: ['gospel'], kinds: ['gospel'], words: /who is jesus|good news|salvation|born again|gospel|doubt|who created|evidence/i },
};

// Whether something kept in the browser is an item the app can show. What is stored there can be damaged, or come from the text
// that a person pastes to bring their likes along (see move.js), so its links must be real web addresses.
const proper = i => !!i && typeof i.id === 'string' && Object.hasOwn(KINDS, i.kind) && ['audio', 'link', 'from', 'url'].every(k => i[k] === undefined || /^https:\/\/[\w.-]+\//.test(i[k]))
  && ['title', 'text', 'ref', 'source', 'theme', 'video', 'licence', 'date', 'abbr'].every(k => i[k] === undefined || typeof i[k] === 'string') && (i.year === undefined || Number.isInteger(i.year)) && (i.genre === undefined || Array.isArray(i.genre)) && !i.links;

class Taste {
  constructor(store) {
    this.store = store;
    let saved = {}, text = null;
    try { text = store?.getItem('manna'); saved = JSON.parse(text || '{}'); } catch {}
    if (!saved || typeof saved !== 'object') saved = {};
    for (const k of ['votes', 'watched', 'seen', 'fits']) if (typeof saved[k] !== 'object' || Array.isArray(saved[k])) delete saved[k];
    for (const k of ['saved', 'later', 'playlist', 'skip', 'days', 'order', 'hidden', 'blocked', 'books', 'topics']) saved[k] = Array.isArray(saved[k]) ? saved[k].filter(x => typeof x === 'string') : undefined;
    for (const [id, vote] of Object.entries(saved.votes || {})) if (!Array.isArray(vote?.keys)) delete saved.votes[id];
    this.votes = saved.votes || {};     // id -> { v: 1 or -1, keys }
    this.watched = saved.watched || {}; // key -> small bonus for playing or reading to the end
    this.seen = saved.seen || {};       // id -> number of times shown
    this.saved = saved.saved || [];
    this.later = saved.later || [];     // videos and podcasts to watch or hear another time
    this.playlist = saved.playlist || [];  // songs, a new one first
    this.kept = {};                     // id -> the item itself, for these lists and what is hidden, because Shorts, videos and podcasts leave the feed after a while
    try { for (const [id, i] of Object.entries(JSON.parse(store?.getItem('manna-kept') || '{}'))) if (proper(i) && i.id === id && this.wants(id)) this.kept[id] = i; } catch {}
    this.skip = saved.skip || [];       // videos that would not play or are the wrong length
    this.fits = saved.fits || {};       // Shorts known to be the right length
    this.autoplay = saved.autoplay ?? true;
    this.loud = saved.loud === true;  // videos start with the sound on
    this.subtitles = saved.subtitles ?? true;  // false takes YouTube's off
    this.days = saved.days || [];       // the days the app was used, oldest first, as 2026-12-27
    this.order = saved.order || [];     // the sections in the person's own order, empty for the standard one
    // The sections taken off the top row. Someone new starts without the extra ones, and finds those cards in For you.
    this.hidden = saved.hidden || (store && !text ? Object.keys(KINDS).filter(k => KINDS[k].extra) : []);
    this.blocked = saved.blocked || []; // YouTube channels never to show again, after a thumbs down on one of their Shorts
    this.books = saved.books || ['spurgeon'];  // the daily devotionals to show
    this.topics = saved.topics || [];  // keys of TOPICS
    this.asked = !!saved.asked;        // whether the question about them was shown
    this.adfree = !!saved.adfree;      // only music that plays without ads
    this.speed = SPEEDS.includes(saved.speed) ? saved.speed : 1;  // of podcasts
    this.recent = [];
    this.channels = [];  // of the last few Shorts
    this.lastKind = ''; this.row = 0;  // how many of that kind came one after another
    this.weigh();
  }
  keep() {
    const { votes, watched, seen, saved, later, playlist, skip, fits, autoplay, loud, subtitles, days, order, hidden, blocked, books, topics, asked, adfree, speed } = this;
    try { this.store?.setItem('manna', JSON.stringify({ votes, watched, seen, saved, later, playlist, skip, fits, autoplay, loud, subtitles, days, order, hidden, blocked, books, topics, asked, adfree, speed })); } catch {}
  }
  static keys(item) {
    const keys = ['kind:' + item.kind, 'theme:' + item.theme];
    return item.kind === 'verse' || item.kind === 'prayer' ? keys : [...keys, 'source:' + item.source];
  }
  weigh() {
    this.w = { ...this.watched };
    for (const { v, keys } of Object.values(this.votes)) for (const k of keys) this.w[k] = (this.w[k] || 0) + v;
  }
  weight(key) { return Math.max(-5, Math.min(5, this.w[key] || 0)); }
  vote(item, v) {
    if (this.votes[item.id]?.v === v) delete this.votes[item.id];
    else this.votes[item.id] = { v, keys: Taste.keys(item) };
    const now = this.votes[item.id]?.v || 0;
    if (item.kind === 'short' && now < 0) this.blocked = [...new Set([...this.blocked, item.source])];
    else if (Taste.onYouTube(item)) this.blocked = this.blocked.filter(s => s !== item.source);
    this.weigh(); this.prune(now < 0 ? [item] : []); this.keep();
    return now;
  }
  choose(topics) { this.topics = topics; this.asked = true; this.fitting = new Map(); this.keep(); }
  // The topic the person asked for that an item belongs to, if any.
  topic(i) {
    if (!this.topics.length) return;
    this.fitting ||= new Map();
    if (!this.fitting.has(i.id)) this.fitting.set(i.id, this.topics.find(k => {
      const t = TOPICS[k];
      return t && (t.themes.includes(i.theme) || t.kinds?.includes(i.kind) || t.sources?.includes(i.source) || t.words.test(i.title || i.text || ''));
    }));
    return this.fitting.get(i.id);
  }
  // Topics give the feed its start. With every vote they count for less, down to a third.
  lean(i) { return this.topic(i) ? 2.2 * Math.max(1 / 3, 1 - Object.keys(this.votes).length / 30) : 0; }
  static heat(i) { return (i.views || 0) + 20 * (i.likes ?? (i.views || 0) / 30); }  // about one viewer in twenty to thirty taps like
  static onYouTube(item) { return ['short', 'video', 'music'].includes(item.kind) && !item.audio; }
  hides(item) { return Taste.onYouTube(item) && this.blocked.includes(item.source); }
  unblock(source) {  // its Shorts with a thumbs down lose that vote too
    this.blocked = this.blocked.filter(s => s !== source);
    for (const [id, { v, keys }] of Object.entries(this.votes)) if (v < 0 && keys.includes('kind:short') && keys.includes('source:' + source)) delete this.votes[id];
    this.weigh(); this.prune(); this.keep();
  }
  get down() { return Object.keys(this.votes).filter(id => this.votes[id].v < 0).reverse(); }  // hidden by a thumbs down, newest first
  restore(item) {  // takes a thumbs down back
    if (this.blocked.includes(item.source) && item.kind === 'short') this.unblock(item.source);
    if (this.votes[item.id]?.v < 0) this.vote(item, -1);
  }
  enjoyed(item) {
    for (const k of Taste.keys(item)) this.watched[k] = Math.min(2, (this.watched[k] || 0) + .2);
    this.weigh(); this.keep();
  }
  // Every section in order. One that is newer than the saved order goes after the section it normally follows.
  sections() {
    const all = Object.keys(KINDS).filter(k => !KINDS[k].inFeedOnly), row = this.order.filter((k, n, a) => all.includes(k) && a.indexOf(k) === n);
    if (!row.length) return all;
    for (const [n, k] of all.entries()) if (!row.includes(k)) row.splice(n ? row.indexOf(all[n - 1]) + 1 : 0, 0, k);
    return row;
  }
  arrange(order, hidden) {
    this.order = order.join() === Object.keys(KINDS).filter(k => !KINDS[k].inFeedOnly).join() ? [] : order;
    this.hidden = hidden;
    this.keep();
  }
  static day(date, back = 0) {  // in the person's own time zone, a number of days earlier
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() - back, 12);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  }
  visit(now = new Date()) {
    const today = Taste.day(now);
    if (!this.days.includes(today)) { this.days.push(today); this.days.sort(); this.keep(); }
  }
  // The days of a run that ends at this date, newest first. One day may be missed in between, two in a row end it.
  run(date) {
    const used = new Set(this.days), out = [];
    for (let n = 0, missed = 0; missed < 2; n++) { const d = Taste.day(date, n); if (used.has(d)) { out.push(d); missed = 0; } else missed++; }
    return out;
  }
  // The run up to today, which may still be open, and the longest one so far.
  streak(now = new Date()) {
    const today = Taste.day(now), open = !this.days.includes(today), recent = this.run(open ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12) : now);
    const longest = Math.max(0, ...this.days.map(d => { const [y, m, n] = d.split('-').map(Number); return this.run(new Date(y, m - 1, n, 12)).length; }));
    return { current: recent.length, longest, total: this.days.length, recent };
  }
  // The verse of the day out of a list, the same for everybody. sw.js picks it the same way for the daily reminder.
  static verseOf(list, d = new Date()) {
    const short = list.filter(v => v.text.length < 180), day = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
    return short[day * 389 % short.length];
  }
  show(item) { this.seen[item.id] = (this.seen[item.id] || 0) + 1; this.keep(); }
  drop(item) { if (!this.skip.includes(item.id)) this.skip.push(item.id); this.keep(); }
  wants(id) { return this.saved.includes(id) || this.later.includes(id) || this.playlist.includes(id) || this.votes[id]?.v < 0; }
  save(item, list = this.saved) {  // or this.later, this.playlist
    const i = list.indexOf(item.id);
    i < 0 ? list.unshift(item.id) : list.splice(i, 1);
    this.prune(i < 0 ? [item] : []);
    this.keep();
    return i < 0;
  }
  // The playlist in a new order. Songs that are not in Manna any more, so not in ids, stay at the end.
  reorder(ids) { this.playlist = [...ids, ...this.playlist.filter(id => !ids.includes(id))]; this.keep(); }
  prune(more = []) {  // copies of what is on no list any more
    for (const id of Object.keys(this.kept)) if (!this.wants(id)) delete this.kept[id];
    this.hold(more);
  }
  hold(items) {
    for (const i of items) this.kept[i.id] = i;
    try { this.store?.setItem('manna-kept', JSON.stringify(this.kept)); } catch {}
  }
  reset() { this.votes = {}; this.watched = {}; this.blocked = []; this.choose([]); this.weigh(); this.prune(); this.keep(); }

  // Disliked items never come back. Everything else can, but items seen least come first, so the feed cannot run out.
  // lead: how much Shorts lead the feed, see lead().
  pick(items, only, lead = 0) {
    let pool = items.filter(i => this.votes[i.id]?.v !== -1 && !this.skip.includes(i.id) && (!only || i.kind === only));
    const open = pool.filter(i => !this.hides(i));
    if (open.length) pool = open;  // someone who hid every channel still gets something
    if (!pool.length) return null;
    const by = {};
    for (const i of pool) (by[i.kind] ||= []).push(i);
    const kind = Taste.draw(Object.keys(by), k => (KINDS[k].base + (k === 'short' ? 35 * lead : 0)) * Math.exp(.35 * this.weight('kind:' + k) + (this.topics.some(t => TOPICS[t]?.kinds?.includes(k)) ? .8 : 0)) * (k !== this.lastKind ? 1 : k !== 'short' || this.row > 3 ? .25 * (1 - lead * .9) : Math.max(.25, lead)));
    let list = by[kind];
    const mine = new Set(list.map(i => i.id)), gap = Math.min(mine.size - 1, 60);
    const last = gap ? new Set(this.recent.filter(id => mine.has(id)).slice(-gap)) : new Set();
    list = list.filter(i => !last.has(i.id));
    const item = Taste.draw(list, i => Math.exp(.45 * this.weight('theme:' + i.theme) + .5 * this.weight('source:' + i.source) + this.lean(i)) * (isNew(i) ? 4 : 1) / (1 + (this.seen[i.id] || 0)) ** 1.5);
    this.took(item);
    return item;
  }
  // For you is mostly Shorts (1) until the person likes or saves other things more, about six times. After that they stay a smaller part.
  lead() {
    const others = Object.keys(KINDS).filter(k => k !== 'short').reduce((n, k) => n + Math.max(0, this.w['kind:' + k] || 0), 0) + this.saved.filter(id => this.kept[id] && this.kept[id].kind !== 'short').length;
    return Math.max(.15, Math.min(1, 1 - (others - (this.w['kind:short'] || 0)) / 6));
  }
  // The Shorts that may come next: those seen least, so that none returns before the others have had their turn.
  // Among them the ones known to have the right length go first, and the last few channels wait.
  shortlist(shorts, known) {
    const open = shorts.filter(i => this.votes[i.id]?.v !== -1 && !this.skip.includes(i.id) && !this.hides(i)), taken = new Set(this.recent);
    const free = open.filter(i => !taken.has(i.id)), pool = free.length ? free : open.length ? open : shorts;
    const least = Math.min(...pool.map(i => this.seen[i.id] || 0));
    let list = pool.filter(i => (this.seen[i.id] || 0) === least);
    for (const test of [known, i => !this.channels.includes(i.source)]) if (list.some(test)) list = list.filter(test);
    // Someone new sees what most people watched and liked on YouTube first. After that, their own votes decide.
    if (shorts.filter(i => this.seen[i.id]).length < FIRST && list.some(i => i.views)) list = list.sort((a, b) => Taste.heat(b) * Math.exp(this.lean(b)) - Taste.heat(a) * Math.exp(this.lean(a))).slice(0, 5);
    else if (list.some(isNew) && Math.random() < .4) list = list.filter(isNew);  // new ones come up soon, but not all in a row
    return list;
  }
  took(item) {
    if (item.kind === 'short') this.channels = [...this.channels, item.source].slice(-4);
    this.row = item.kind === this.lastKind ? this.row + 1 : 1;
    this.lastKind = item.kind;
    this.recent.push(item.id);
    if (this.recent.length > 600) this.recent.shift();
  }
  why(item) {
    if (this.weight('source:' + item.source) >= 1) return `Because you like ${item.source}`;
    if (this.weight('theme:' + item.theme) >= 2) return `Because you like ${item.theme}`;
    const topic = this.topic(item);
    return topic ? `You chose ${TOPICS[topic].name}` : '';
  }
  static draw(list, weight) {
    const w = list.map(weight);
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    return list[Math.max(0, w.findIndex(x => (r -= x) <= 0))];
  }
}
// What was played, newest first, and how far each podcast episode got. It keeps the items themselves, because the feed changes.
class Played {
  constructor(store) {
    this.store = store;
    this.list = [];  // { item, when, at, long }: at and long are seconds, only for podcasts
    try { this.list = JSON.parse(store?.getItem('manna-played') || '[]').filter(e => proper(e?.item) && Number.isFinite(e.when)); } catch {}
  }
  keep() { try { this.store?.setItem('manna-played', JSON.stringify(this.list)); } catch {} }
  get(id) { return this.list.find(e => e.item.id === id); }
  add(item, when = Date.now()) {
    const old = this.get(item.id);
    this.list = [{ ...old, item, when }, ...this.list.filter(e => e !== old)];
    this.list = this.list.filter((e, n) => n < 200 || e.at).slice(0, 300);  // unfinished episodes stay longer
    this.keep();
  }
  place(id, at, long) {
    const e = this.get(id);
    if (!e || !long) return;
    Object.assign(e, { at: long - at < 15 ? 0 : Math.floor(at), long: Math.round(long), ...(long - at < 15 && { done: true }) });
    this.keep();
  }
  finish(id) { const e = this.get(id); if (e) { e.at = 0; e.done = true; this.keep(); } }
  at(id) { const at = this.get(id)?.at || 0; return at < 10 ? 0 : at; }  // the first seconds are not worth keeping
  part(id) { return this.at(id) ? Math.min(1, this.at(id) / this.get(id).long) : 0; }
  left(id) { return this.at(id) ? `${Math.max(1, Math.round((this.get(id).long - this.at(id)) / 60))} min left` : ''; }
  clear(list = []) { this.list = list; this.keep(); }
}
if (typeof module !== 'undefined') module.exports = { Taste, Played, KINDS, THEMES, proper };
