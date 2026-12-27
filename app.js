{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let store = null;
try { store = window.localStorage; } catch {}
const taste = new Taste(store), feed = $('feed'), sheet = $('sheet');
const all = new Map();        // id -> item
const items = [];
let path = [];               // the Gospel section, in order
let cards = [], now = -1, only = '', audio = null, audioCard = null, sound = false, lastSearch = '';

// A preview inside Claude blocks players from other sites, so videos and podcasts become links there.
const PREVIEW = document.documentElement.dataset.preview === 'yes';

const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const THUMB = '<path d="M7 11v9H4v-9zM7 11l4-8c1.7 0 2.6 1.2 2.3 2.800L12.7 9H18c1.4 0 2.3 1.2 2 2.500l-1.5 6.700c-.3 1.1-1.2 1.8-2.3 1.800H7"/>';
const LOUD = '<path d="M4 9v6h4l5 4V5L8 9zM16.5 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12"/>', QUIET = '<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/>';
const PLAY = '<path d="M8 5v14l11-7z" fill="currentColor"/>', PAUSE = '<path d="M7 5h4v14H7zM14 5h4v14h-4z" fill="currentColor"/>';

// ---------- cards ----------
const mins = s => s ? `${Math.max(1, Math.round(s / 60))} min` : '';
const day = d => { const [m, n] = d.split('-'); return m[0].toUpperCase() + m.slice(1) + ' ' + n; };
const clip = (t, n) => t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n)).replace(/[,;:—-]+$/, '') + '…';
const size = t => t.length < 90 ? 'xl' : t.length < 190 ? 'l' : t.length < 330 ? 'm' : 's';

const isBible = i => i.source === 'Berean Standard Bible';
const today = new Date(), dates = Array.from({ length: 7 }, (_, n) => { const d = new Date(today); d.setDate(d.getDate() - n); return `${d.getMonth() + 1}-${d.getDate()}`; });

const BODY = {
  verse: i => `<blockquote class="big ${size(i.text)}">${esc(i.text)}</blockquote><p class="by">${esc(i.ref)}</p>`,
  prayer: i => `<p class="big ${size(i.text)} soft">${esc(i.text.length > 600 ? clip(i.text, 430) : i.text)}</p>${i.text.length > 600 ? '<button type="button" class="more" data-do="read">Read it all</button>' : ''}<p class="by">${isBible(i) ? esc(i.ref) : `${esc(i.source)}<span>${esc(i.ref)}</span>`}</p>`,
  devotional: i => `<h2>${esc(i.quote)}</h2><p class="by">${esc(i.ref)}, King James Version</p><p class="read">${esc(clip(i.text, 300))}</p><button type="button" class="more" data-do="read">Read it all</button><p class="by">${esc(i.source)}, Morning and Evening, ${esc(day(i.date))}</p>`,
  author: i => `<blockquote class="big ${size(i.text)}${LINES(i)}">${esc(clip(i.text, 430))}</blockquote>${i.text.length > 430 ? '<button type="button" class="more" data-do="read">Read it all</button>' : ''}<p class="by">${esc(i.source)}<span>${esc(i.ref)}</span></p>`,
  hymn: i => `<h2>${esc(i.title)}</h2><p class="read verse">${esc(i.stanzas[0])}</p>${i.stanzas.length > 1 ? '<button type="button" class="more" data-do="read">All verses</button>' : ''}<p class="by">${esc(i.source)}</p>`,
  podcast: i => `<h2>${esc(i.title)}</h2><p class="by">${esc(i.source)}<span>${mins(i.seconds)}</span></p>${PREVIEW
    ? `<a class="more" target="_blank" rel="noopener" href="${esc(i.audio)}">Listen to this episode</a>`
    : `<div class="player"><button type="button" data-do="play" aria-label="Play">${icon(PLAY)}</button><input type="range" min="0" max="1000" value="0" aria-label="Position"><output>${mins(i.seconds)}</output></div>`}`,
  video: i => `<div class="frame ${i.tall ? 'tall' : ''}">${poster(i)}</div><h2 class="small">${esc(i.title)}</h2><p class="by">${esc(i.source)}</p>`,
};
const LINES = i => i.poem || i.text.includes('\n') ? ' poem' : '';
BODY.gospel = i => i.type === 'links' ? `<ul class="links">${i.links.map(l => `<li>${l.url[0] === '#'
    ? `<button type="button" data-do="book" data-book="${esc(l.url.slice(1))}">${esc(l.name)}<small>${esc(l.by)}</small></button>`
    : `<a target="_blank" rel="noopener" href="${esc(l.url)}">${esc(l.name)}<small>${esc(l.by)}</small></a>`}</li>`).join('')}</ul>`
  : i.type === 'question' ? `<h2>${esc(i.title)}</h2><p class="read">${esc(i.text)}</p><p class="by">${esc(i.source)}<span>${esc(i.ref)}</span></p>`
  : i.type === 'verse' ? BODY.verse(i) : BODY.author(i);
BODY.music = BODY.short = BODY.video;
const watch = i => `https://www.youtube.com/${i.tall ? 'shorts/' : 'watch?v='}${encodeURIComponent(i.video)}`;
const poster = i => PREVIEW
  ? `<a target="_blank" rel="noopener" href="${watch(i)}">${drawScene(i)}<b>${icon(PLAY)}</b><span>Watch on YouTube</span></a>`
  : `<button type="button" data-do="video" aria-label="Play ${esc(i.title)}">${drawScene(i)}<img alt="" src="https://i.ytimg.com/vi/${encodeURIComponent(i.video)}/hqdefault.jpg"><b>${icon(PLAY)}</b></button>`;

const isVideo = i => i.kind === 'video' || i.kind === 'music' || i.kind === 'short';

function fill(card) {
  const i = card.item, v = taste.votes[i.id]?.v || 0, why = taste.why(i);
  card.el.innerHTML = `${isVideo(i) ? '' : drawScene(i)}
    <div class="body"><p class="kind">${KINDS[i.kind].one}<span>${esc(i.part || why || i.theme)}</span></p>${BODY[i.kind](i)}</div>
    <div class="acts">
      ${i.kind === 'short' && !PREVIEW ? `<button type="button" data-do="sound" aria-pressed="${sound}" aria-label="Sound">${icon(sound ? LOUD : QUIET)}</button>` : ''}
      <button type="button" data-do="up" aria-pressed="${v === 1}" aria-label="More like this">${icon(THUMB)}</button>
      <button type="button" data-do="down" aria-pressed="${v === -1}" aria-label="Less like this">${icon(`<g transform="rotate(180 12 12)">${THUMB}</g>`)}</button>
      <button type="button" data-do="save" aria-pressed="${taste.saved.includes(i.id)}" aria-label="Save">${icon('<path d="M6 4h12v16l-6-4.500L6 20z"/>')}</button>
      <button type="button" data-do="share" aria-label="Share">${icon('<path d="M12 15V4M8 7.5 12 3.500l4 4M5 12v8h14v-8"/>')}</button>
    </div>`;
  card.el.querySelector('img')?.addEventListener('error', e => e.target.remove());
  card.full = true;
  if (!isVideo(i)) fit(card.el);
}
// Long text gets less landscape, then smaller type, until it fits the card.
function fit(el) {
  const body = el.querySelector('.body'), spills = () => {
    const s = getComputedStyle(body), room = body.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
    return body.lastElementChild.getBoundingClientRect().bottom - body.firstElementChild.getBoundingClientRect().top > room + 1;
  };
  el.classList.remove('long'); el.style.setProperty('--fit', 1);
  if (spills()) el.classList.add('long');
  for (let f = 1; f > .7 && spills(); f -= .05) el.style.setProperty('--fit', f);
}
let resized;
addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(() => { cards.forEach(c => c.full && !isVideo(c.item) && fit(c.el)); placeStage(); }, 150); });
document.fonts?.ready.then(() => cards.forEach(c => c.full && !isVideo(c.item) && fit(c.el)));
function empty(card) {
  if (audioCard === card) return;
  card.el.textContent = ''; card.full = false;
}

function dress({ el, item }) {
  const c = sceneFor(item);
  el.className = 'card ' + item.kind;
  el.style.cssText = `--sky:${c.sky};--low:${c.low};--ink:${c.ink};--near:${c.near};--orb:${c.orb}`;
  el.setAttribute('aria-label', KINDS[item.kind].one);
}
function add(item) {
  const el = document.createElement('article'), card = { el, item, full: false };
  el.card = card;
  dress(card);
  cards.push(card);
  feed.append(el);
  near.observe(el); here.observe(el);
}
function more(n = 8) {
  // The Gospel section goes through its cards in order, then carries on with gospel verses, videos and authors.
  if (only === 'gospel') {
    for (let k = 0; k < n; k++) {
      const step = path[cards.length], i = step || taste.pick(items.filter(i => i.theme === 'gospel' && i.kind !== 'gospel'), '');
      if (step) taste.took(step);
      if (i) add(i);
    }
    return;
  }
  for (let k = 0; k < n; k++) { const i = taste.pick(items, only); if (i) add(i); }
}
// After a vote, drop the cards that have not been reached yet and pick them again.
function rethink() {
  const keep = now + 1;
  for (const c of cards.splice(keep)) { near.unobserve(c.el); here.unobserve(c.el); c.el.remove(); }
  const last = cards.at(-1);
  if (last) taste.lastKind = last.item.kind;
  taste.recent = cards.map(c => c.item.id).slice(-600);
  more();
}
function restart() {
  stopAudio(); stopShort();
  for (const c of cards) { near.unobserve(c.el); here.unobserve(c.el); clearTimeout(c.timer); clearTimeout(c.liked); c.el.remove(); }
  cards = []; now = -1; feed.scrollTop = 0;
  more();
}

// Only cards close to the screen hold content, so a long session stays light.
const near = new IntersectionObserver(es => es.forEach(e => {
  const c = e.target.card;
  if (e.isIntersecting && !c.full) fill(c);
  else if (!e.isIntersecting && c.full) empty(c);
}), { root: feed, rootMargin: '250% 0px' });

const here = new IntersectionObserver(es => {
  for (const e of es) {
    const c = e.target.card;
    if (!e.isIntersecting) { stopVideo(c); clearTimeout(c.timer); if (audioCard === c) stopAudio(); continue; }
    now = cards.indexOf(c);
    if (!c.full) fill(c);
    const s = sceneFor(c.item);
    const dark = isVideo(c.item);
    document.body.style.cssText = `--ink:${dark ? '#fff' : s.ink};--sky:${dark ? s.near : s.sky};--near:${s.near};--orb:${s.orb}`;
    document.querySelector('meta[name=theme-color]').content = dark ? s.near : s.sky;
    if (!c.shown) { c.shown = true; taste.show(c.item); }
    if (isVideo(c.item) && taste.autoplay && !PREVIEW) c.timer = setTimeout(() => startVideo(c, true), c.item.kind === 'short' ? 150 : 500);
    if (now >= cards.length - 5) more();
  }
}, { root: feed, threshold: .6 });

// ---------- players ----------
function startVideo(c, quiet) {
  if (c.item.kind === 'short') return startShort(c, !quiet);
  const box = c.el.querySelector('.frame');
  if (!box) return;
  const playing = box.querySelector('iframe');
  if (playing) {  // a tap on a video that started by itself: sound on, and the player takes touches from now on
    if (!quiet && !playing.classList.contains('live')) {
      playing.classList.add('live');
      playing.contentWindow.postMessage('{"event":"command","func":"unMute","args":[]}', 'https://www.youtube-nocookie.com');
    }
    return;
  }
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(c.item.video)}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${quiet ? '&mute=1' : ''}`;
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  f.allowFullscreen = true;
  f.referrerPolicy = 'strict-origin-when-cross-origin';
  f.title = c.item.title;
  if (!quiet) f.className = 'live';
  box.append(f);
  c.liked = setTimeout(() => taste.enjoyed(c.item), 20000);
}
function stopVideo(c) { if (shortCard === c) stopShort(); clearTimeout(c.liked); c.el.querySelector('iframe')?.remove(); }

// Shorts share one YouTube player that moves from card to card. Phones only allow sound in a player
// the person has already tapped, so with one player the sound stays on for every Short after that.
// It is hidden until the video is running and its length is known.
const SHORTEST = 15, LONGEST = 60;
const stage = document.createElement('div');
stage.id = 'stage';
let yt = null, ytReady = false, shortCard = null;

function startShort(c, tapped) {
  if (shortCard === c && ytReady) {
    if (tapped) yt.getPlayerState() === 1 ? yt.pauseVideo() : yt.playVideo();
    return;
  }
  if (tapped && yt && !ytReady) return window.open(watch(c.item), '_blank', 'noopener');  // YouTube's player could not load
  stage.className = '';
  shortCard = c;
  if (!yt) return loadPlayer();
  if (ytReady) playShort();
}
function loadPlayer() {
  yt = {};
  feed.append(stage);
  stage.append(document.createElement('div'));
  window.onYouTubeIframeAPIReady = () => {
    yt = new YT.Player(stage.firstChild, {
      host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
      playerVars: { autoplay: 1, mute: 1, playsinline: 1, controls: 0, disablekb: 1, rel: 0, origin: location.origin },
      events: {
        onReady: () => { ytReady = true; if (shortCard) playShort(); },
        onStateChange: e => { if (shortCard) e.data === 1 ? shortRunning() : e.data === 0 && shortEnded(); },
        onError: e => { if (shortCard && [2, 100, 101, 150].includes(e.data)) swapShort(); },  // removed, or not allowed in other apps
        onAutoplayBlocked: () => { if (sound) { setSound(false); yt.playVideo(); } },
      },
    });
  };
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = () => { s.remove(); yt = null; shortCard = null; stage.textContent = ''; };
  document.head.append(s);
}
function placeStage() {
  const box = shortCard?.el.querySelector('.frame');
  if (!box) return;
  const b = box.getBoundingClientRect(), f = feed.getBoundingClientRect();
  stage.style.cssText = `left:${b.left - f.left}px;top:${b.top - f.top + feed.scrollTop}px;width:${b.width}px;height:${b.height}px`;
}
function playShort() {
  placeStage();
  sound ? yt.unMute() : yt.mute();
  yt.loadVideoById(shortCard.item.video);
}
function shortRunning() {
  // A late event from the Short before this one is not about this card.
  if (yt.getVideoData && yt.getVideoData().video_id !== shortCard.item.video) return;
  const s = Math.round(yt.getDuration());
  if (s && (s < SHORTEST || s > LONGEST)) return swapShort();
  stage.className = 'on';
}
function shortEnded() {
  if (!shortCard.enjoyed) { shortCard.enjoyed = true; taste.enjoyed(shortCard.item); }
  yt.seekTo(0); yt.playVideo();
}
function swapShort() {
  const c = shortCard;
  taste.drop(c.item);
  stage.className = '';
  const i = taste.pick(items.filter(i => i.kind === 'short'), 'short');
  if (!i) return stopShort();
  c.item = i; c.enjoyed = false;
  taste.show(i); dress(c); fill(c);
  playShort();
}
function stopShort() {
  shortCard = null; stage.className = '';
  if (ytReady) yt.pauseVideo();
}
function setSound(on) {
  sound = on;
  if (ytReady) on ? yt.unMute() : yt.mute();
  for (const b of feed.querySelectorAll('[data-do=sound]')) { b.ariaPressed = on; b.innerHTML = icon(on ? LOUD : QUIET); }
}
const rest = away => { if (shortCard && ytReady) away ? yt.pauseVideo() : taste.autoplay && yt.playVideo(); };
document.addEventListener('visibilitychange', () => rest(document.hidden || sheet.open));
sheet.addEventListener('close', () => rest(false));

function stopAudio() {
  if (!audio) return;
  audio.pause();
  const b = audioCard.el.querySelector('[data-do=play]');
  if (b) { b.innerHTML = icon(PLAY); b.ariaLabel = 'Play'; }
  audio = audioCard = null;
}
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function toggleAudio(c, b) {
  if (audioCard === c) { audio.paused ? audio.play() : audio.pause(); return; }
  stopAudio();
  const bar = c.el.querySelector('input'), out = c.el.querySelector('output'), a = new Audio(c.item.audio);
  audio = a; audioCard = c;
  let told = false;
  a.onplay = () => { b.innerHTML = icon(PAUSE); b.ariaLabel = 'Pause'; };
  a.onpause = () => { b.innerHTML = icon(PLAY); b.ariaLabel = 'Play'; };
  a.ontimeupdate = () => {
    if (a.duration) bar.value = 1000 * a.currentTime / a.duration;
    out.textContent = clock(a.currentTime);
    if (!told && a.currentTime > 60) { told = true; taste.enjoyed(c.item); }
  };
  a.onerror = () => { if (audio === a) { stopAudio(); toast('This episode would not play. Try another one.'); } };
  bar.oninput = () => { if (a.duration) a.currentTime = a.duration * bar.value / 1000; };
  a.play().catch(() => {});
}

// ---------- actions ----------
let toastTimer;
function toast(t) {
  $('toast').textContent = t; $('toast').className = 'on';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').className = '', 2200);
}
const label = i => isVideo(i) || i.kind === 'podcast' ? i.source : i.theme;
const asText = i => {
  if (isVideo(i)) return `${i.title}\n${i.source}\n${watch(i)}`;
  if (i.kind === 'podcast') return `${i.title}\n${i.source}\n${i.audio}`;
  if (i.links) return `${i.part}\n\n${i.links.filter(l => l.url[0] !== '#').map(l => `${l.name}, ${l.by}\n${l.url}`).join('\n\n')}`;
  if (i.kind === 'hymn') return `${i.title}\n\n${i.stanzas[0]}\n\n${i.source}`;
  if (i.kind === 'devotional') return `“${i.quote}” ${i.ref}\n\n${i.text}\n\n${i.source}`;
  return `${i.title ? i.title + '\n\n' : ''}${i.text}\n\n${[isBible(i) ? '' : i.source, i.ref].filter(Boolean).join(', ')}`;
};
async function share(i) {
  const text = asText(i);
  try {
    if (navigator.share && !PREVIEW) return await navigator.share({ text });
    await navigator.clipboard.writeText(text); toast('Copied. Paste it anywhere to share it.');
  } catch (e) { if (e.name !== 'AbortError') toast('Sharing is not available here.'); }
}
function step(d) { cards[Math.max(0, now + d)]?.el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }

feed.addEventListener('click', e => {
  const b = e.target.closest('[data-do]');
  if (!b) return;
  const c = b.closest('.card').card, i = c.item;
  switch (b.dataset.do) {
    case 'up': case 'down': {
      const v = taste.vote(i, b.dataset.do === 'up' ? 1 : -1);
      c.el.querySelector('[data-do=up]').ariaPressed = v === 1;
      c.el.querySelector('[data-do=down]').ariaPressed = v === -1;
      if (cards[now] === c) rethink();
      toast(v === 1 ? `You’ll see more ${label(i)}` : v === -1 ? `You’ll see less ${label(i)}` : 'Vote removed');
      if (v === -1) setTimeout(() => { if (cards[now] === c) step(1); }, 500);
      break;
    }
    case 'save': b.ariaPressed = taste.save(i); toast(taste.saved.includes(i.id) ? 'Saved' : 'Removed from saved'); break;
    case 'share': share(i); break;
    case 'read': readAll(i); break;
    case 'book': loadSearch().then(() => { lastSearch = ''; if (search.verses.length) chapterPage(b.dataset.book, 1, 0, 0); else toast('The Bible could not load. Check your connection.'); }); break;
    case 'play': toggleAudio(c, b); break;
    case 'sound': setSound(!sound); break;
    case 'video': startVideo(c, false); break;
  }
});

// Puts one chosen item in the feed as the next card and goes to it, so it plays there.
function goTo(item) {
  if (sheet.open) sheet.close();
  if (only && only !== item.kind) { only = item.kind === 'short' ? 'short' : ''; chips(); restart(); }
  for (const c of cards.splice(now + 1)) { near.unobserve(c.el); here.unobserve(c.el); c.el.remove(); }
  taste.took(item); add(item); more();
  cards[now + 1].el.scrollIntoView();
}

// ---------- search ----------
const search = new Search();
let bibleLoad = null, shown = {};
function loadSearch() {
  search.loadItems(items.filter(i => i.kind !== 'verse'));
  bibleLoad ||= fetch('data/bible.txt').then(r => r.ok ? r.text() : Promise.reject()).then(t => {
    const known = new Set(items.filter(i => i.kind === 'verse').flatMap(i => {
      const m = /^(.+:)(\d+)(?:-(\d+))?$/.exec(i.ref);
      return m ? Array.from({ length: (m[3] || m[2]) - m[2] + 1 }, (_, n) => m[1] + (+m[2] + n)) : [];
    }));
    search.loadBible(t, known);
  }).catch(() => { bibleLoad = null; });
  return bibleLoad;
}
function searchPage() {
  open(`<h1>Search</h1><form id="search" role="search"><input type="search" id="q" value="${esc(lastSearch)}" placeholder="Word, topic, verse or preacher" aria-label="Search" autocomplete="off" enterkeyhint="search"></form><div id="results" aria-live="polite"></div>`);
  $('q').focus();
  results();
  loadSearch().then(() => $('q') && results());
}
const GROUPS = [['The Gospel', ['gospel']], ['Shorts', ['short']], ['Sermons and videos', ['video']], ['Podcasts', ['podcast']], ['Prayers', ['prayer']], ['Devotionals', ['devotional']], ['Authors', ['author']], ['Hymns and music', ['hymn', 'music']]];
function mark(text, marks) {
  if (!marks) return esc(text);
  let out = '', at = 0;
  for (const m of text.matchAll(marks)) { out += esc(text.slice(at, m.index)) + `<mark>${esc(m[0])}</mark>`; at = m.index + m[0].length; }
  return out + esc(text.slice(at));
}
// The part of a long text around the first word that matched.
function around(text, marks) {
  const at = text.search(marks);
  if (text.length < 180 || at < 90) return clip(text, 170);
  const from = text.indexOf(' ', at - 70) + 1;
  return '…' + clip(text.slice(from), 170);
}
const verseRow = (v, marks) => `<li><button type="button" data-chapter="${esc(v.book)}|${v.chapter}|${v.verse}|${v.verse}"><small>${esc(v.ref)}</small>${mark(v.text, marks)}</button></li>`;
const itemRow = (i, marks) => {
  const name = i.title || i.quote || (i.links && i.part), body = i.text || i.stanzas?.join(' ');
  return `<li><button type="button" data-open="${esc(i.id)}"><small>${esc(i.source)}${i.kind === 'devotional' ? `, ${esc(day(i.date))}` : ''}</small>${name ? `<b>${mark(name, marks)}</b>` : ''}${body ? `<span>${mark(around(body, marks), marks)}</span>` : ''}</button></li>`;
};
function results() {
  const q = lastSearch.trim(), out = $('results');
  if (!q) { out.innerHTML = `<p>Try a word, a reference such as John 3:16, or a name.</p><p class="tries">${['anxiety', 'forgiveness', 'Psalm 23', 'marriage', 'Spurgeon', 'grief'].map(t => `<button type="button" class="more" data-try="${t}">${t}</button>`).join('')}</p>`; return; }
  const ready = search.verses.length, ref = search.reference(q), r = search.find(q);
  const part = (name, rows, row, first) => {
    if (!rows.length) return '';
    const n = shown[name] || first;
    return `<h3>${name} <small>${rows.length}</small></h3><ul>${rows.slice(0, n).map(x => row(x, r.marks)).join('')}</ul>${rows.length > n ? `<button type="button" class="more" data-more="${name}">Show more</button>` : ''}`;
  };
  const verses = ref ? search.chapter(ref.book, ref.chapter).filter(v => !ref.from || v.verse >= ref.from && v.verse <= ref.to) : r.bible;
  const found = GROUPS.map(([name, kinds]) => part(name, r.items.filter(i => kinds.includes(i.kind)), itemRow, 4)).join('');
  out.innerHTML = (r.related.length && !ref ? `<p>Also looking for ${esc(r.related.slice(0, 6).join(', '))}.</p>` : '')
    + (ready ? part('Bible', verses, ref ? v => verseRow(v) : verseRow, ref ? 200 : 6) : bibleLoad ? '<p>Opening the Bible…</p>' : '<p>The Bible could not load. Check your connection and search again.</p>')
    + found || '<p>Nothing found. Try one word, or a different spelling.</p>';
}
const back = () => lastSearch ? '<button type="button" id="back" class="more">Back to search</button>' : '';
function chapterPage(book, n, from, to) {
  const rows = search.chapter(book, n), other = d => search.chapter(book, n + d).length ? `<button type="button" class="more" data-chapter="${esc(book)}|${n + d}|0|0">${esc(book)} ${n + d}</button>` : '';
  open(`${back()}<h2>${esc(book)} ${n}</h2>${rows.map(v => `<p class="line${v.verse >= from && v.verse <= to ? ' here' : ''}"><sup>${v.verse}</sup> ${esc(v.text)}</p>`).join('')}<p class="by">Berean Standard Bible</p><p class="tries">${other(-1)}${other(1)}</p>`);
  $('page').querySelector('.here')?.scrollIntoView({ block: 'center' });
}
let typing;
$('page').addEventListener('input', e => { if (e.target.id === 'q') { lastSearch = e.target.value; shown = {}; clearTimeout(typing); typing = setTimeout(() => $('q') && results(), 180); } });
$('page').addEventListener('submit', e => { e.preventDefault(); clearTimeout(typing); results(); $('q').blur(); });
$('find').onclick = searchPage;

// ---------- sheets ----------
function open(html) { rest(true); $('page').innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
const paras = t => t.split(/\n+/).map(p => `<p>${esc(p)}</p>`).join('');
function readAll(i) {
  if (i.kind === 'devotional') open(`<h2>${esc(i.quote)}</h2><p class="by">${esc(i.ref)}, King James Version</p>${paras(i.text)}<p class="by">${esc(i.source)}, Morning and Evening, ${esc(day(i.date))}, ${esc(i.period)}</p>`);
  else if (i.kind === 'hymn') open(`<h2>${esc(i.title)}</h2>${i.stanzas.map(s => `<p class="verse">${esc(s)}</p>`).join('')}<p class="by">${esc(i.source)}</p>`);
  else if (i.kind === 'podcast' || isVideo(i)) {
    const link = i.audio || watch(i);
    open(`<h2>${esc(i.title)}</h2><p class="by">${esc(i.source)}</p><p><a target="_blank" rel="noopener" href="${esc(link)}">${i.audio ? 'Listen to this episode' : 'Watch on YouTube'}</a></p>`);
  } else open(`${i.title ? `<h2>${esc(i.title)}</h2>` : ''}<p class="poem">${esc(i.text)}</p><p class="by">${esc([isBible(i) ? '' : i.source, i.ref].filter(Boolean).join(', '))}</p>`);
  taste.enjoyed(i);
}
function savedPage() {
  const list = taste.saved.map(id => all.get(id)).filter(Boolean);
  open(`<h1>Saved</h1>${list.length ? `<ul>${list.map(i => `<li><button type="button" data-open="${esc(i.id)}"><small>${KINDS[i.kind].one}</small>${esc(clip(i.title || i.quote || i.text || i.part, 90))}<small>${esc(i.ref || i.source)}</small></button></li>`).join('')}</ul>` : '<p>Tap the bookmark on anything in the feed and it will be kept here.</p>'}`);
}
function tastePage() {
  const rows = prefix => Object.entries(taste.w).filter(([k, v]) => k.startsWith(prefix) && Math.abs(v) >= .2)
    .sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => {
      const name = k.slice(prefix.length);
      return `<li><span>${esc(prefix === 'kind:' ? KINDS[name]?.name : name)}</span><i><b class="${v < 0 ? 'less' : ''}" style="width:${Math.min(100, Math.abs(v) * 20)}%"></b></i><em>${v < 0 ? 'less' : 'more'}</em></li>`;
    }).join('');
  const part = (t, p) => rows(p) ? `<h3>${t}</h3><ul class="bars">${rows(p)}</ul>` : '';
  const any = Object.keys(taste.w).length;
  open(`<h1>My likes</h1>${any ? `<p>This is what the feed has learned from your thumbs, and from what you play or read.</p>${part('Kinds', 'kind:')}${part('Topics', 'theme:')}${part('People', 'source:')}` : '<p>Nothing yet. Give a few cards a thumbs up or down and this page will fill in.</p>'}
    <h3>Settings</h3><label class="switch"><input type="checkbox" id="autoplay" ${taste.autoplay ? 'checked' : ''}> Start videos on their own, with the sound off</label>
    ${any ? '<button type="button" id="reset" class="more">Start over</button>' : ''}
    <h3>About</h3><p>Your likes stay on this device. Verses are from the Berean Standard Bible, which is in the public domain. Prayers come from the Bible or from historic Christian prayer books. Videos and podcasts play from the ministries that made them. The older books, such as Spurgeon’s, are in the public domain. Newer authors appear only in short quotes.</p>`);
}
$('page').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { open: id, chapter, more: group, try: word } = b.dataset;
  if (id) {
    const i = all.get(id);
    if (isVideo(i) || i.kind === 'podcast' || i.links) goTo(i);
    else { const fromSearch = !!$('q'); readAll(i); if (fromSearch) $('page').insertAdjacentHTML('afterbegin', back()); }
  }
  if (chapter) { const [book, ...n] = chapter.split('|'); chapterPage(book, ...n.map(Number)); }
  if (group) { shown[group] = (shown[group] || 6) + 40; results(); }
  if (word) { lastSearch = $('q').value = word; shown = {}; results(); }
  if (b.id === 'back') searchPage();
  if (e.target.id === 'reset') { taste.reset(); tastePage(); rethink(); toast('The feed has forgotten your likes'); }
});
$('page').addEventListener('change', e => { if (e.target.id === 'autoplay') { taste.autoplay = e.target.checked; taste.keep(); } });
$('close').onclick = () => sheet.close();
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
function show(kind) {
  only = kind; chips(); restart();
  const row = $('kinds'), b = row.querySelector('[aria-pressed=true]');
  row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2;
}
$('tab-feed').onclick = () => show(only === 'short' ? '' : only);
$('tab-shorts').onclick = () => show('short');
$('tab-saved').onclick = savedPage;
$('tab-taste').onclick = tastePage;
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
addEventListener('keydown', e => {
  if (sheet.open || e.target.matches('input') || e.metaKey || e.ctrlKey) return;
  if (e.key === '/') { e.preventDefault(); searchPage(); return; }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); turn(e.key === 'ArrowRight' ? 1 : -1); return; }
  const d = { ArrowDown: 1, j: 1, PageDown: 1, ArrowUp: -1, k: -1, PageUp: -1 }[e.key];
  if (d) { e.preventDefault(); step(d); }
});

// ---------- swiping between sections, and pulling down to refresh ----------
const still = matchMedia('(prefers-reduced-motion: reduce)');
function slide(from, to, ms) { return still.matches ? null : feed.animate({ transform: [`translateX(${from})`, `translateX(${to})`] }, { duration: ms, easing: 'ease-out' }); }
// Goes to the section on the right (1) or left (-1) in the row at the top. False at either end.
function turn(d) {
  const row = [...$('kinds').children].map(b => b.dataset.kind), to = row[row.indexOf(only) + d];
  if (to === undefined) return false;
  show(to);
  slide(`${d * 100}%`, '0', 220);
  return true;
}
let drag = null;
feed.addEventListener('touchstart', e => {
  const t = e.touches[0], edge = 20;  // the very edges belong to the phone's own back gesture
  drag = e.touches.length > 1 || e.target.matches('input') || t.clientX < edge || t.clientX > innerWidth - edge ? null : { x: t.clientX, y: t.clientY, dx: 0, side: false, down: 0, top: feed.scrollTop <= 0 };
  // Listen on the touched element itself: a card can be redrawn under the finger, and then nothing reaches the feed.
  const t0 = e.target, end = ev => { t0.removeEventListener('touchmove', move); t0.removeEventListener('touchend', end); t0.removeEventListener('touchcancel', end); drop(ev); };
  t0.addEventListener('touchmove', move, { passive: false });
  t0.addEventListener('touchend', end); t0.addEventListener('touchcancel', end);
}, { passive: true });
function move(e) {
  if (!drag) return;
  const t = e.touches[0], dx = t.clientX - drag.x, dy = t.clientY - drag.y;
  if (drag.down || drag.top && dy > 0 && dy > Math.abs(dx)) {
    e.preventDefault();
    pull(drag.down = Math.max(1, dy));
    return;
  }
  if (!drag.side) {
    if (Math.hypot(dx, dy) < 10) return;
    if (Math.abs(dx) < 1.3 * Math.abs(dy)) { drag = null; return; }  // an up or down swipe
    drag.side = true;
  }
  e.preventDefault();
  drag.dx = dx;
  feed.style.transform = `translateX(${dx}px)`;
}
const PULL = 130;  // how far a finger has to travel
let refreshing = false;
function pull(y) {
  if (refreshing) return;
  const far = Math.min(1.15, y / PULL), p = $('pull');
  p.style.cssText = `opacity:${Math.min(1, far * 1.3)};transform:translateY(${far * 84}px) rotate(${far * 300}deg)${far >= 1 ? ' scale(1.12)' : ''}`;
}
// Fetches what was added since the app was opened, then deals a new set of cards.
async function refresh() {
  if (refreshing) return;
  refreshing = true;
  const p = $('pull');
  p.className = 'spin'; p.style.cssText = 'opacity:1;transform:translateY(84px)';
  const [rows] = await Promise.all([
    Promise.race([Promise.all([get('shorts', 'short'), get('videos'), get('podcasts', 'podcast'), get('passages', 'author')]), new Promise(r => setTimeout(r, 4000, []))]),
    new Promise(r => setTimeout(r, 600))]);
  rows.forEach(load);
  chips(); restart();
  p.className = ''; p.style.cssText = 'transition:opacity .2s;opacity:0;transform:translateY(84px)';
  refreshing = false;
}
function drop(e) {
  if (drag?.down) {
    const far = drag.down;
    drag = null;
    if (e.type === 'touchend' && far >= PULL) refresh(); else if (!refreshing) $('pull').style.cssText = 'transition:all .2s;opacity:0';
    return;
  }
  if (!drag?.side) { drag = null; return; }
  const { dx } = drag;
  drag = null; feed.style.transform = '';
  if (e.type === 'touchcancel' || Math.abs(dx) < 60 || !turn(dx < 0 ? 1 : -1)) slide(`${dx}px`, '0', 160);
}
// Two fingers sideways on a laptop's touchpad. One swipe sends many small moves, so wait for it to end.
let wheelX = 0, wheelDone = false, wheelRest;
feed.addEventListener('wheel', e => {
  if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  e.preventDefault();
  clearTimeout(wheelRest); wheelRest = setTimeout(() => { wheelX = 0; wheelDone = false; }, 180);
  wheelX += e.deltaX;
  if (!wheelDone && Math.abs(wheelX) > 60) { wheelDone = true; turn(wheelX > 0 ? 1 : -1); }
}, { passive: false });

// ---------- start ----------
const get = (f, kind) => fetch(`data/${f}.json`).then(r => r.ok ? r.json() : []).catch(() => [])
  .then(rows => rows.map(r => ({ ...r, kind: kind || r.kind })));
function load(rows) { for (const r of rows) if (KINDS[r.kind] && !all.has(r.id)) { all.set(r.id, r); items.push(r); } }

function chips() {
  $('tab-feed').ariaCurrent = only === 'short' ? null : 'page';
  $('tab-shorts').ariaCurrent = only === 'short' ? 'page' : null;
  $('kinds').innerHTML = [['', 'For you'], ...Object.entries(KINDS).map(([k, v]) => [k, v.name])]
    .filter(([k]) => !k || items.some(i => i.kind === k))
    .map(([k, n]) => `<button type="button" data-kind="${k}" aria-pressed="${k === only}">${n}</button>`).join('');
}
$('kinds').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  show(b.dataset.kind);
});

(async () => {
  const slow = get('devotionals', 'devotional');
  for (const rows of await Promise.all([get('gospel', 'gospel'), get('verses', 'verse'), get('bible_prayers', 'prayer'), get('author_prayers', 'prayer'), get('hymns', 'hymn'),
    get('library', 'author'), get('passages', 'author'), get('old_soul', 'author').then(r => r.filter(i => dates.includes(i.date))), get('shorts', 'short'), get('videos'), get('podcasts', 'podcast')])) load(rows);
  if (!items.length) { $('loading').textContent = 'The feed could not load. Check your connection and open the app again.'; return; }
  path = items.filter(i => i.part).map(i => i.use ? all.get(i.use) : i).filter(Boolean);
  for (const i of items.filter(i => i.use)) items.splice(items.indexOf(i), 1);  // a pointer to a video, not a card
  $('loading').remove(); chips(); more();
  load(await slow); chips();
})();
if (!PREVIEW && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
