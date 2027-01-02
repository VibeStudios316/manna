{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let store = null;
try { store = window.localStorage; } catch {}
const cameBefore = !!store?.getItem('manna');
const taste = new Taste(store), played = new Played(store), feed = $('feed'), sheet = $('sheet');
const all = new Map();        // id -> item
const items = [];
let cards = [], now = -1, only = '', sound = taste.loud, lastSearch = '';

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

// The Devotionals section holds only what belongs to today: the two readings, and the chapter of Proverbs with the number of the day.
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const dateToday = () => { const d = new Date(); return `${MONTHS[d.getMonth()]}-${d.getDate()}`; };
// The daily devotionals to choose from. Those with a file are in the public domain and are read here, from data/daily/ (made by
// scripts/build_daily.py). The others are still under copyright, so they open today's reading on the publisher's own site.
const BOOKS = {
  spurgeon: { name: 'Morning and Evening', by: 'Charles Spurgeon' },
  checkbook: { name: 'Faith’s Checkbook', by: 'Charles Spurgeon', file: true },
  light: { name: 'Daily Light on the Daily Path', by: 'Bible verses for morning and evening, chosen by Jonathan Bagster', source: 'Daily Light', file: true },
  jowett: { name: 'My Daily Meditation', by: 'John Henry Jowett', file: true },
  quiet: { name: 'Thoughts for the Quiet Hour', by: 'D. L. Moody and others', file: true },
  soul: { name: 'The Diary of an Old Soul', by: 'George MacDonald, a prayer in verse for each day', source: 'George MacDonald' },
  chambers: { name: 'My Utmost for His Highest', by: 'Oswald Chambers', url: 'https://utmost.org/classic/today/' },
  piper: { name: 'Solid Joys', by: 'John Piper', url: 'https://www.desiringgod.org/solid-joys' },
  graham: { name: 'Daily Devotion', by: 'Billy Graham', url: 'https://billygraham.org/devotions/today' },
  begg: { name: 'Truth For Life Daily Devotional', by: 'Alistair Begg', url: 'https://www.truthforlife.org/devotionals/' },
  tada: { name: 'Daily Devotional', by: 'Joni Eareckson Tada', url: 'https://www.joniandfriends.org/daily-devotional/' },
  stanley: { name: 'In Touch Daily Devotions', by: 'Charles Stanley', url: 'https://www.intouch.org/index.php/read/daily-devotions' },
};
const bookOf = i => i.book || 'spurgeon', chosen = i => i.day || taste.books.includes(bookOf(i));
const short = d => { const [m, n] = d.split('-'); return `${MONTHS.indexOf(m) + 1}-${n}`; };  // december-27 -> 12-27
const website = (book, date) => ({ id: `w-${book}-${short(date)}`, kind: 'devotional', theme: 'faith', book, date, title: BOOKS[book].name, source: BOOKS[book].by, url: BOOKS[book].url });
// The readings of one month, or of one book that comes as a whole.
async function daily(book, month) {
  if (book === 'spurgeon') return get(`months/spurgeon-${month}`, 'devotional');
  if (book === 'soul') return (await get(`months/soul-${month}`, 'devotional')).map(i => { const n = i.date.split('-')[1]; return { ...i, id: `r-soul-${month}-${n}`, book, date: `${MONTHS[month - 1]}-${n}` }; });
  return (await get(`daily/${book}-${month}`, 'devotional')).map(i => ({ ...i, book, source: i.by || BOOKS[book].source || (book === 'quiet' ? BOOKS[book].name : BOOKS[book].by) }));
}
async function loadBooks() {
  const month = new Date().getMonth() + 1;
  for (const rows of await Promise.all(taste.books.filter(b => BOOKS[b]?.file || b === 'soul' || b === 'spurgeon').map(b => daily(b, month)))) load(rows);
}
const isToday = i => { const d = new Date(); return i.day ? i.day === d.getDate() : i.date === dateToday(); };
const readings = () => {
  const order = Object.keys(BOOKS), sites = order.filter(b => BOOKS[b].url && taste.books.includes(b)).map(b => website(b, dateToday()));
  for (const i of sites) all.set(i.id, i);
  return [...items.filter(i => i.kind === 'devotional' && isToday(i) && chosen(i)), ...sites].filter(i => taste.votes[i.id]?.v !== -1)
    .sort((a, b) => (b.day || 0) - (a.day || 0) || order.indexOf(bookOf(a)) - order.indexOf(bookOf(b)) || (a.period < b.period) - (a.period > b.period));
};
// Whole verses, as many as fit in n letters.
const opening = (i, n) => { const out = []; let size = 0; for (const [k, t] of i.verses.entries()) { size += t.length; if (k && size > n) break; out.push(`<sup>${k + 1}</sup>${esc(t)}`); } return out.join(' '); };

// Which version a verse was brought in from, with its footnotes and a link to the publisher, as the licences ask.
const PUBLISHERS = [[/Biblica/, 'Biblica', 'https://www.biblica.com/'], [/Lockman/i, 'The Lockman Foundation', 'https://www.lockman.org/'], [/Crossway/, 'Crossway', 'https://www.esv.org/'],
  [/Tyndale House Foundation/, 'Tyndale House Foundation', 'https://www.tyndale.com/'], [/Thomas Nelson/, 'Thomas Nelson', 'https://www.thomasnelson.com/'], [/Holman Bible Publishers/, 'Holman Bible Publishers', 'https://csbible.com/']];  // saved verses hold a number in this list, so add at the end
const publisherOf = v => PUBLISHERS.findIndex(([name]) => name.test(v.copyright || ''));
const VIA = '<a target="_blank" rel="noopener" href="https://api.bible">API.Bible</a>';
const fromVersion = i => { const p = PUBLISHERS[i.publisher]; return i.abbr || isBible(i) ? `<small class="version">${(i.notes || []).map(n => `Footnote: ${esc(n)}<br>`).join('')}${esc(i.abbr || BSB.abbr)}${p ? `, © <a target="_blank" rel="noopener" href="${p[2]}">${p[1]}</a>` : ''}${i.api ? `, from ${VIA}` : ''}</small>` : ''; };
const refButton = ref => `<button type="button" class="ref" data-do="chapter" aria-label="Read ${esc(ref)} in its chapter">${esc(ref)}</button>`;

const HEART = '<path d="M12 20 4.800 12.900a4.700 4.700 0 0 1 6.600-6.700l.6.600.6-.6a4.700 4.700 0 0 1 6.600 6.700z"/>', LISTED = '<circle cx="12" cy="12" r="9"/><path d="m8 12.500 3 3 5.500-6"/>', TO_LIST = '<path d="M4 7h10M4 12h10M4 17h6M17.500 13v7M14 16.500h7"/>';
const laterButton = i => { const on = taste.later.includes(i.id); return `<button type="button" class="info" data-do="later" aria-pressed="${on}" aria-label="Save for later">${icon(on ? '<circle cx="12" cy="12" r="9"/><path d="m8 12.500 3 3 5.500-6"/>' : '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.500l3.500 2"/>')}Later</button>`; };
const songButton = i => { const on = taste.playlist.includes(i.id); return `<button type="button" class="info" data-do="playlist" aria-pressed="${on}" aria-label="My playlist">${icon(on ? LISTED : TO_LIST)}Playlist</button>`; };
// The name on a song opens everything there is by the same artist (artistPage).
const singer = i => i.kind === 'music' && !i.live ? `<button type="button" class="artist" data-do="artist" aria-haspopup="dialog" aria-label="${esc(i.source)}. All their music">${esc(i.source)}</button>` : esc(i.source);
// And the name on a quote, prayer or hymn opens everything by the same author (authorPage).
const penName = i => i.kind === 'hymn' ? i.source.split(', ')[0] : i.source;
const writings = name => items.filter(i => (i.kind === 'author' || i.kind === 'prayer' && !isBible(i) || i.kind === 'hymn' || i.kind === 'gospel' && i.type === 'quote') && penName(i) === name && !(taste.votes[i.id]?.v < 0));
const writer = i => `<button type="button" class="artist" data-do="author" aria-haspopup="dialog" aria-label="${esc(penName(i))}. Everything by this author">${esc(penName(i))}</button>${esc(i.source.slice(penName(i).length))}`;
// What a ministry asks to stand wherever its videos do, word for word. BibleProject: help.bibleproject.com, "I'm building an app. Can I use your content in it?"
const CREDITS = { BibleProject: 'BibleProject is the author and owner of this content. To find more BibleProject resources, visit <a target="_blank" rel="noopener" href="https://bibleproject.com/">bibleproject.com</a>.' };
const credit = i => Object.hasOwn(CREDITS, i.source) ? `<p class="credit">${CREDITS[i.source]}</p>` : '';
const infoButton = `<button type="button" class="info" data-do="info">${icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.1"/>')}Info</button>`;
const oneMore = document.body.dataset.more === 'one';  // set in index.html
const infoAndLater = i => oneMore ? `<button type="button" class="info" data-do="info" aria-haspopup="dialog">${icon('<circle cx="12" cy="12" r="9"/><path stroke-width="2.600" d="M8 12v.1M12 12v.1M16 12v.1"/>')}More</button>` : infoButton + laterButton(i);
const laterHere = i => oneMore ? `<p class="tries"><button type="button" class="more" data-later="${esc(i.id)}" aria-pressed="${taste.later.includes(i.id)}">${taste.later.includes(i.id) ? 'Remove from Later' : 'Save for later'}</button></p>` : '';
const BODY = {
  verse: i => `<blockquote class="big ${size(i.text)}">${esc(i.text)}</blockquote>${refButton(i.ref)}${fromVersion(i)}`,
  prayer: i => `<p class="big ${size(i.text)} soft">${esc(i.text.length > 600 ? clip(i.text, 430) : i.text)}</p>${i.text.length > 600 ? '<button type="button" class="more" data-do="read">Read it all</button>' : ''}${isBible(i) ? refButton(i.ref) : `<p class="by">${writer(i)}<span>${esc(i.ref)}</span></p>`}`,
  devotional: i => (i.day ? `<h2>${esc(i.ref)}</h2><p class="read">${opening(i, innerHeight < 640 ? 200 : 330)}</p>${choices('<button type="button" class="more" data-do="chapter">Read the chapter</button>')}`
    : i.url ? `<h2>${esc(i.title)}</h2><p class="by">${esc(i.source)}</p>${choices(`<a class="more" target="_blank" rel="noopener" href="${esc(i.url)}">Read today’s devotional</a>`)}<p class="by"><span>Opens on ${esc(new URL(i.url).hostname.replace('www.', ''))}</span></p>`
    : `${devoHead(i)}<p class="read${i.poem ? ' verse' : ''}">${esc(i.poem ? i.text : clip(i.text || '', room(i)))}</p>${choices(!i.poem && (i.text || '').length > room(i) || i.title && i.quote ? '<button type="button" class="more" data-do="read">Read it all</button>' : '')}<p class="by">${devoBy(i)}</p>`),
  author: i => `<blockquote class="big ${size(i.text)}${LINES(i)}">${esc(clip(i.text, 430))}</blockquote>${i.text.length > 430 ? '<button type="button" class="more" data-do="read">Read it all</button>' : ''}<p class="by">${writer(i)}<span>${esc(i.ref)}</span></p>`,
  hymn: i => `<h2>${esc(i.title)}</h2><p class="read verse">${esc(i.stanzas[0])}</p>${i.stanzas.length > 1 ? '<button type="button" class="more" data-do="read">All verses</button>' : ''}<p class="by">${writer(i)}</p>`,
  podcast: i => `<h2>${esc(i.title)}</h2><p class="by">${singer(i)}<span>${i.year ? `Recorded in ${i.year}` : i.kind === 'music' ? 'No ads' : played.left(i.id) || mins(i.seconds)}</span></p>${i.about ? `<p class="about">${esc(i.about)}</p>` : ''}<div class="from">${infoAndLater(i)}${i.kind === 'music' ? songButton(i) : ''}</div>${PREVIEW
    ? `<a class="more" target="_blank" rel="noopener" href="${esc(i.audio)}">Listen</a>`
    : `<div class="player"><button type="button" data-do="play" aria-label="Play">${icon(PLAY)}</button><input type="range" min="0" max="1000" value="${Math.round(1000 * played.part(i.id))}" aria-label="Position"><output>${played.at(i.id) ? clock(played.at(i.id)) : mins(i.seconds)}</output></div>`}`,
  video: (i, b) => `<div class="frame${i.tall ? ' tall' : ''}${credit(i) && ' credited'}${taste.autoplay && !PREVIEW && !tube.small ? ' auto' : ''}">${poster(i, b)}</div><h2 class="small">${esc(i.title)}</h2><div class="from"><p class="by">${singer(i)}</p>${infoAndLater(i)}${i.kind === 'music' ? songButton(i) : ''}</div>${credit(i)}`,
};
// In the Devotionals section every card also leads to the list of authors.
const choices = button => only === 'devotional' ? `<div class="from">${button}<button type="button" class="info" data-do="books">Choose authors</button></div>` : button;
const room = i => Math.max(tube.small ? 60 : 90, (innerHeight < 640 ? 190 : tube.small ? 160 : 300) - Math.max(0, (i.title || i.quote || '').length - 50));  // letters of text under the heading
const devoHead = i => i.title ? `<h2>${esc(i.title)}</h2>${refButton(i.ref)}` : i.quote ? `<h2>${esc(i.quote)}</h2><p class="by">${esc(i.ref)}${bookOf(i) === 'quiet' ? '' : ', King James Version'}</p>` : i.poem ? '' : refButton(i.ref);
const devoFoot = i => [...new Set([i.source, BOOKS[bookOf(i)].name])].join(', ').replace('Daily Light, ', '') + `, ${day(i.date)}${i.period ? `, ${i.period}` : ''}`;
const devoBy = i => writings(i.source).length && devoFoot(i).startsWith(i.source) ? writer(i) + esc(devoFoot(i).slice(i.source.length)) : esc(devoFoot(i));
const LINES = i => i.poem || i.text.includes('\n') ? ' poem' : '';
BODY.gospel = i => i.type === 'links' ? `<ul class="links">${i.links.map(l => `<li>${l.url[0] === '#'
    ? `<button type="button" data-do="book" data-book="${esc(l.url.slice(1))}">${esc(l.name)}<small>${esc(l.by)}</small></button>`
    : `<a target="_blank" rel="noopener" href="${esc(l.url)}">${esc(l.name)}<small>${esc(l.by)}</small></a>`}</li>`).join('')}</ul>`
  : i.type === 'question' ? `<h2>${esc(i.title)}</h2><p class="read">${esc(i.text)}</p><p class="by">${esc(i.source)}<span>${esc(i.ref)}</span></p>`
  : i.type === 'verse' ? BODY.verse(i) : BODY.author(i);
BODY.short = BODY.video;
const linkList = i => `<ul class="links">${i.links.map(l => `<li><a target="_blank" rel="noopener" href="${esc(l.url)}">${esc(l.name)}<small>${esc(l.by)}</small></a></li>`).join('')}</ul>`;
BODY.radio = i => `<h2>${esc(i.title)}</h2><p class="by">${i.title.startsWith(i.source) ? '' : esc(i.source)}<span>${esc(i.about)}</span></p>${infoButton}${PREVIEW
  ? `<a class="more" target="_blank" rel="noopener" href="${esc(i.link)}">Listen</a>`
  : `<div class="player onair"><button type="button" data-do="play" aria-label="Play">${icon(PLAY)}</button><output>Live radio</output></div>`}`;
BODY.music = (i, b) => i.links ? `<h2>${esc(i.title)}</h2><p class="by"><span>${esc(i.source)}</span></p>${linkList(i)}` : i.live ? BODY.radio(i) : i.audio ? BODY.podcast(i) : BODY.video(i, b);
const watch = i => `https://www.youtube.com/${i.tall ? 'shorts/' : 'watch?v='}${encodeURIComponent(i.video)}`;
const poster = (i, b) => PREVIEW
  ? `<a target="_blank" rel="noopener" href="${watch(i)}">${drawScene(b)}<b>${icon(PLAY)}</b><span>Watch on YouTube</span></a>`
  : `<button type="button" data-do="video" aria-label="${i.kind === 'short' ? 'Turn the sound on, then pause or play' : `Play ${esc(i.title)}`}"><img alt="" src="${thumb(i)}"><b>${icon(PLAY)}</b></button>`;

const isVideo = i => i.kind === 'video' || i.kind === 'music' && !i.audio && !i.links || i.kind === 'short';

// Every item belongs to one of these. The label on a card opens the list (themesPage), and theme is the one that was picked.
const THEMES = ['comfort', 'courage', 'faith', 'forgiveness', 'gospel', 'grace', 'gratitude', 'hope', 'humor', 'love', 'peace', 'praise', 'strength', 'wisdom'];
const capital = s => s[0].toUpperCase() + s.slice(1);
let theme = '';
// What a search found, to scroll through as a feed for a while: the words, the cards of each type, and the type that is picked.
let hunt = null, scrollable = null;
const HUNTED = [['verse', 'Verses', ['verse']], ['short', 'Shorts', ['short']], ['author', 'Quotes', ['author']], ['video', 'Videos', ['video']], ['prayer', 'Prayers', ['prayer']],
  ['podcast', 'Podcasts', ['podcast']], ['song', 'Songs', ['music', 'hymn']], ['devotional', 'Devotionals', ['devotional']]];
function tag(i) {
  if (i.part || i.day) return `<span>${esc(i.part || 'Proverbs for the day')}</span>`;
  const music = !!i.genre?.length, name = music ? GENRES[inTune(i) || i.genre[0]] : !theme && taste.why(i) || capital(i.theme);
  return `<button type="button" data-do="${music ? 'genres' : 'themes'}" aria-haspopup="dialog" aria-label="${esc(name)}. ${music ? 'All kinds of music' : 'All categories'}">${esc(name)}${icon('<path d="m6 9.500 6 6 6-6"/>')}</button>`;
}
// A verse in the feed comes in the version picked in the Bible tab. If that version does not have it, or does not come in time, the verse
// stands there in the Berean Standard Bible, and changes to the picked version only while it is not in view.
const wanted = () => reader.wanted || reader.version;
function bring(card) {
  const v = wanted().api ? NIV : wanted(), base = card.base || card.item;
  if (base.kind !== 'verse' || !isBible(base) || base.abbr || card.asked === v.id) return;
  card.asked = v.id; card.base = base; card.item = base;
  if (v.id === BSB.id) return;
  const show = got => {
    if (!cards.includes(card) || card.asked !== v.id) return;
    card.waits = false; card.late = null;
    card.item = { ...base, ...(got || { abbr: BSB.abbr }) };
    if (card.full) fill(card);
  };
  let late = false;
  card.waits = true; card.late = null; card.missed = false;
  const timer = setTimeout(() => { late = true; show(); }, 6000);
  // A weak connection gets a second try right away. What the server refuses, or asks us to slow down for, does not.
  const lost = e => ![403, 404, 429].includes(e.status);
  inVersion(base.ref, v).catch(async e => { if (!lost(e)) return null; await wait(1000); return inVersion(base.ref, v); })
    .catch(e => { card.missed = lost(e) && (card.tries = (card.tries || 0) + 1) < 3; return null; }).then(got => {
      clearTimeout(timer);
      if (card.asked !== v.id) return;
      if (!late || got && (cards[now] !== card || $('opening'))) show(got); else if (got) card.late = () => show(got);
    });
}
// Fetches the next verses ahead, and puts right those nearby that had to stand there in the BSB.
function bringNext() {
  cards.slice(Math.max(0, now - 2), now + 5).forEach(c => {
    if (c === cards[now]) return;
    if (c.late) c.late(); else if (c.missed) { c.asked = null; bring(c); if (c.full) fill(c); } else if (cards.indexOf(c) > now) bring(c);
  });
}
function fill(card) {
  bring(card);
  const i = card.item, v = taste.votes[i.id]?.v || 0;
  if (i === END) { card.el.innerHTML = `${drawScene(card.bg)}<div class="body">${ending()}</div>`; card.full = true; return fit(card.el); }
  card.el.innerHTML = `${drawScene(card.bg)}
    <div class="body"><p class="kind">${card.bg.daily === Taste.day(new Date()) ? 'Today’s verse' : KINDS[i.kind].one}${tag(i)}</p>${card.waits ? `<p class="by">Opening ${esc(i.ref)}…</p>` : BODY[i.kind](i, card.bg)}</div>
    <div class="acts">
      ${i.kind === 'short' && !PREVIEW ? '<button type="button" data-do="pause"></button>' : ''}${isVideo(i) && !PREVIEW ? `<button type="button" data-do="sound" aria-pressed="${!heardIn(card)}" aria-label="Mute">${icon(heardIn(card) ? LOUD : QUIET)}</button>` : ''}
      <button type="button" data-do="up" aria-pressed="${v === 1}" aria-label="More like this">${icon(THUMB)}</button>
      <button type="button" data-do="down" aria-pressed="${v === -1}" aria-label="Less like this">${icon(`<g transform="rotate(180 12 12)">${THUMB}</g>`)}</button>
      <button type="button" data-do="save" aria-pressed="${taste.saved.includes(i.id)}" aria-label="Save">${icon(HEART)}</button>
      <button type="button" data-do="share" aria-label="Share">${icon('<path d="M12 15V4M8 7.5 12 3.500l4 4M5 12v8h14v-8"/>')}</button>
      ${pictured(i) && !PREVIEW ? `<button type="button" data-do="picture" aria-label="Save as picture">${icon(PICTURE)}</button>` : ''}
      ${calm ? `<button type="button" data-do="extras" aria-haspopup="dialog" aria-label="More choices">${icon('<path stroke-width="3" d="M6 12v.1M12 12v.1M18 12v.1"/>')}</button>` : ''}
    </div>`;
  card.el.classList.toggle('upright', !!i.tall);
  if (i.tall && document.body.dataset.buttons !== 'under') card.el.querySelector('.frame').after(card.el.querySelector('.acts'));  // a row under the video
  card.el.querySelector('img')?.addEventListener('error', e => { if (!flat(e.target)) e.target.remove(); });
  card.full = true;
  if (i.kind === 'short') pauseIcon(card);
  if (isVideo(i)) dimMoon(card.el); else fit(card.el);
  if (i.audio && i === onAir) drawAudio(card);
}
// Long text gets less landscape, then smaller type, until it fits the card.
function fit(el) {
  const body = el.querySelector('.body'), spills = () => {
    const s = getComputedStyle(body), room = body.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
    return body.lastElementChild.getBoundingClientRect().bottom - body.firstElementChild.getBoundingClientRect().top > room + 1;
  };
  el.classList.remove('long'); el.style.setProperty('--fit', 1);
  if (spills()) el.classList.add('long');
  const least = document.body.dataset.air === 'video' ? .6 : .7;  // the video in the bar takes much of the room
  for (let f = 1; f > least && spills(); f -= .05) el.style.setProperty('--fit', f);
  dimMoon(el);
}
  // Light words on a light moon cannot be read, so a moon behind the text is dimmed.
function dimMoon(el) {
  const body = el.querySelector('.body');
  const card = el.card && sceneFor(el.card.bg), moon = el.querySelector('.scene .sun')?.getBoundingClientRect();
  if (!moon || card.ink < '#888888') return;
  const over = [...body.children].some(b => { const t = b.getBoundingClientRect(); return t.bottom > moon.top && t.top < moon.bottom && t.right > moon.left && t.left < moon.right; });
  el.classList.toggle('behind', over);
}
let resized;
function refit() { cards.forEach(c => c.full && (isVideo(c.item) ? dimMoon : fit)(c.el)); if (live) place(live, shortCard); if (spare?.holds) place(spare, cards.find(c => c.item.video === spare.holds && c.full)); }
let drawnFor = innerWidth;
addEventListener('resize', () => { clearTimeout(resized); resized = setTimeout(() => { if (drawnFor !== innerWidth) repaint(true); drawnFor = innerWidth; refit(); }, 150); });  // the pictures are drawn for the width
document.fonts?.ready.then(() => cards.forEach(c => c.full && !isVideo(c.item) && fit(c.el)));
function empty(card) {
  card.el.textContent = ''; card.full = false;
  if (card.item.abbr === ESV.abbr && card.base) { card.item = card.base; card.asked = null; }  // only a few ESV verses may be kept at a time
}

function dress({ el, item, bg }) {
  const c = sceneFor(bg);
  el.className = 'card ' + (item.kind === 'music' && !isVideo(item) ? 'song' : item.kind) + (look === 'plain' ? ' plain' : look === 'paintings' ? ' painted' : '') + (el.classList.contains('upright') && item.tall ? ' upright' : '');
  el.style.cssText = `--sky:${c.sky};--low:${c.low};--ink:${c.ink};--near:${c.near};--orb:${c.orb}`;
  el.setAttribute('aria-label', KINDS[item.kind].one);
}
let viewed = null, lastBgs = [];  // the backdrop in view, and those of the last few cards, so that the next one looks different
function add(item, bg = backdrop(lastBgs), shown = false) {
  const el = document.createElement('article'), card = { el, item, full: false, bg, shown };
  lastBgs = [...lastBgs, card.bg].slice(-6);
  el.card = card;
  dress(card);
  cards.push(card);
  feed.append(el);
  near.observe(el); here.observe(el);
}
// The last card of the Devotionals section. It is nobody's reading, so it cannot be liked, saved or shared.
const END = { id: 'end', kind: 'devotional' };
const ending = () => { const all = Object.keys(BOOKS).every(b => taste.books.includes(b)); return `<h2>That’s all for today</h2><p class="read" style="text-align:center">${all ? 'New readings come tomorrow.' : 'Would you like to add more devotionals? New readings come every day.'}</p>
  <div class="from">${all ? '' : '<button type="button" class="more" data-do="books">Add devotionals</button>'}<button type="button" class="${all ? 'more' : 'info'}" data-do="foryou">Go to For you</button></div>`; };
// Music has genres, live radio stations (see data/radio.json), and a switch for the recordings that play in the app itself, without YouTube and its ads.
const GENRES = { mine: 'My playlist', radio: 'Radio', popular: 'On the chart now', worship: 'Modern worship', contemporary: 'Contemporary', hymns: 'Hymns', prayer: 'Prayer and meditation', gospel: 'Gospel', southern: 'Southern gospel', folk: 'Folk', rock: 'Rock', hiphop: 'Hip hop', choir: 'Choir and classical', instrumental: 'Instrumental', kids: 'Kids', holiday: 'Holiday' };
let tunes = new Set();  // the genres picked on genresPage, none for all music
// Christmas songs and the like come only to someone who picked Holiday, the children's only in the Music section.
const apart = i => i.genre.includes('holiday') || i.genre.includes('kids') && only !== 'music';
// The kind that was picked and that a song belongs to, if any. My playlist is one of them.
const inTune = i => tunes.has('mine') && taste.playlist.includes(i.id) ? 'mine' : i.genre.find(g => tunes.has(g));
const playlist = () => taste.playlist.map(id => all.get(id)).filter(i => i && taste.votes[i.id]?.v !== -1 && !taste.skip.includes(i.id) && (!taste.adfree || i.audio));
const listOnly = () => only === 'music' && tunes.size === 1 && tunes.has('mine');
// Radio stations come only to someone who picked Radio. The free recordings are mostly by lesser known artists, so they come with the
// ad-free switch, or to someone who picked their kind.
const sings = i => (only === 'music' && tunes.size ? inTune(i) && !i.links : !i.genre.includes('radio') && !apart(i) && (taste.adfree || !i.audio)) && (!taste.adfree || !!i.audio);
function genresThere() {
  const there = new Set(items.filter(i => i.kind === 'music' && (!taste.adfree || !isVideo(i))).flatMap(i => i.genre));
  if (playlist().length) there.add('mine');
  return Object.entries(GENRES).filter(([k]) => there.has(k));
}
function genres() {
  const nav = $('genres');
  nav.hidden = only !== 'music';
  document.body.toggleAttribute('data-genres', !nav.hidden);
  if (nav.hidden) return;
  const there = genresThere().map(([k]) => k);
  tunes = new Set([...tunes].filter(k => there.includes(k)));
  $('adfree').ariaChecked = taste.adfree;
}
$('adfree').onclick = () => {
  taste.adfree = !taste.adfree; taste.keep();
  toast(taste.adfree ? `Ad-free is on. There is less to choose from: ${items.filter(i => i.kind === 'music' && i.audio && !i.live).length} recordings, mostly by lesser known artists.` : 'All music is back. YouTube may show ads.', null, 6000);
  if (taste.adfree) closeSong();
  genres(); restart();
};
// The first cards of someone new show what there is: something to read at once, then mostly the most popular Shorts.
const MIX = ['verse', 'short', 'short', 'author', 'short', 'short', 'prayer', 'short', 'short', 'verse'], fresh = !Object.keys(taste.seen).length;
function more(n = 8) {
  if (hunt) return;  // what was found comes to an end
  if (only === 'devotional') {  // these come to an end, and the last card says so
    if (cards.at(-1)?.item === END) return;
    for (const i of readings()) if (!cards.some(c => c.item.id === i.id)) { taste.took(i); add(i); }
    add(END);
    return;
  }
  if (only === 'music' && tunes.size === 1 && tunes.has('radio')) {
    for (const i of items.filter(i => i.genre?.includes('radio') && taste.votes[i.id]?.v !== -1).slice(cards.length)) { taste.took(i); add(i); }
    return;
  }
  if (listOnly()) {  // in the person's order from the song that was tapped (begin), and round again after the last
    const list = playlist();
    for (let k = 0; k < n && list.length && (list.length > 3 || cards.length < list.length); k++) { const i = list[(begin + cards.length) % list.length]; taste.took(i); add(i); }
    return;
  }
  const pool = theme ? items.filter(i => i.theme === theme) : items;
  const shorts = pool.filter(i => i.kind === 'short'), others = only === 'short' ? [] : pool.filter(i => i.kind !== 'short' && (i.kind !== 'music' || sings(i)) && (i.kind !== 'devotional' || isToday(i) && chosen(i) && !taste.recent.includes(i.id)));
  for (let k = 0; k < n; k++) {
    // YouTube decides about ads and does not tell. So the app never opens on a video, but on something to read.
    const read = !only && !cards.length && others.filter(i => ['verse', 'author', 'prayer'].includes(i.kind));
    const list = read?.length ? read : !only || only === 'short' ? [...others, ...taste.shortlist(shorts, known)] : others, kind = !only && !theme && fresh && MIX[cards.length];
    // Several kinds of music take turns, so that a small one, such as Radio, is not lost among the large ones.
    const tune = only === 'music' && tunes.size > 1 && [...tunes][cards.length % tunes.size];
    const asked = tune ? list.filter(i => (tune === 'mine' ? taste.playlist.includes(i.id) : i.genre?.includes(tune)) && !cards.slice(-tunes.size * 3).some(c => c.item === i)) : kind ? list.filter(i => i.kind === kind && taste.topic(i)) : [], i = asked.length && taste.pick(asked, only || kind) || taste.pick(list, only || kind, only || theme ? 0 : taste.lead());
    if (i) add(i);
  }
  measure();
}
// After a vote, drop the cards that have not been reached yet and pick them again.
function rethink() {
  if (hunt) return;
  const keep = now + 1;
  lastBgs = cards.slice(0, keep).slice(-6).map(c => c.bg);
  for (const c of cards.splice(keep)) { near.unobserve(c.el); here.unobserve(c.el); c.el.remove(); }
  const last = cards.at(-1);
  if (last) { taste.lastKind = last.item.kind; taste.row = cards.length - 1 - cards.findLastIndex(c => c.item.kind !== taste.lastKind); }
  taste.recent = cards.map(c => c.item.id).slice(-600);
  more();
}
// Each section keeps its cards and the place in them until it is refreshed, so that a swipe sideways and back loses nothing.
const decks = new Map();
let dealt = '';  // which section the cards in the feed belong to
let begin = 0;  // where in My playlist its cards start
const deckName = () => JSON.stringify([only, theme, look, ...(hunt ? [hunt.q, hunt.type] : []), ...(only === 'music' ? [taste.adfree, ...tunes] : [])]);
function putAway() {
  if (!cards.length || dealt === deckName()) return;
  const at = Math.max(0, Math.min(cards.length - 1, Math.round(feed.scrollTop / feed.clientHeight))), from = Math.max(0, at - 40);
  decks.set(dealt, { day: Taste.day(new Date()), at: at - from, cards: cards.slice(from, at + 20).map(({ item, base, bg, shown }) => ({ item: base || item, bg, shown })) });
}
function bringBack() {
  const deck = decks.get(deckName());
  if (!deck || dealt === deckName() || listOnly()) return false;
  const here = deck.cards[deck.at], left = deck.cards.filter(c => c.item === END || taste.votes[c.item.id]?.v !== -1 && !taste.hides(c.item) && !taste.skip.includes(c.item.id));
  if (!left.length || deck.day !== Taste.day(new Date())) return false;
  if (only === 'devotional') {  // the authors may have been changed meanwhile
    restart(); cards.find(c => c.item.id === here.item.id)?.el.scrollIntoView({ behavior: 'instant' });
    return true;
  }
  clearFeed();
  for (const c of left) add(c.item, c.bg, c.shown);
  lastBgs = left.slice(-6).map(c => c.bg);
  const at = Math.max(0, left.includes(here) ? left.indexOf(here) : left.findIndex(c => deck.cards.indexOf(c) > deck.at));
  cards[at].el.scrollIntoView({ behavior: 'instant' });
  return true;
}
// The first time the feed is opened on a day, it begins with the verse of the day, which is also the one in the reminder.
let verses = [];  // as they came, in the Berean Standard Bible
function dayVerse() { const v = verses.length && Taste.verseOf(verses); return v && !taste.hides?.(v) && !taste.skip.includes(v.id) && taste.votes[v.id]?.v !== -1 ? all.get(v.id) : undefined; }
function restart(first) {
  clearFeed();
  if (hunt) {
    for (const i of hunted()) { if (!all.has(i.id)) all.set(i.id, i); add(i); }
    return measure();
  }
  const today = Taste.day(new Date()), verse = !only && !theme && dayVerse();
  if (!first && verse && note('manna-verse') !== today) first = verse;
  if (first) {
    taste.took(first);
    if (first === verse) { note('manna-verse', today); add(first, dayBackdrop(today)); } else add(first);
  }
  more();
}
function clearFeed() {
  putAway(); dealt = deckName();
  stopShort();
  if (tube.card) leaveSong();
  tube.back = tube.small;
  for (const c of cards) { near.unobserve(c.el); here.unobserve(c.el); clearTimeout(c.timer); clearTimeout(c.liked); c.el.remove(); }
  for (const p of [live, spare]) p?.box.classList.remove('on');
  lastBgs = viewed ? [viewed] : [];  // a swipe to another section changes the colours too
  cards = []; now = -1; feed.scrollTop = 0;
}

// A thumbnail shows once all of it is there, and those of the next few videos are fetched ahead. YouTube's stand-in for a missing one is 120 wide.
const thumb = i => `https://i.ytimg.com/vi/${encodeURIComponent(i.video)}/${i.kind === 'short' && !i.flat ? 'oardefault' : 'hqdefault'}.jpg`;  // a Short has an upright one, which looks like its first picture
const flat = img => { const i = img.closest('.card')?.card.item; if (i?.kind !== 'short' || i.flat) return false; i.flat = true; img.src = thumb(i); return true; };
feed.addEventListener('load', e => { if (e.target.matches('.frame img')) e.target.naturalWidth > 120 ? e.target.classList.add('in') : flat(e.target); }, true);
const fetchThumbs = () => { for (const c of cards.slice(now + 1, now + 7)) if (isVideo(c.item) && !PREVIEW && !c.thumb) (c.thumb = new Image()).src = thumb(c.item); };

// Only cards close to the screen hold content, so a long session stays light.
const near = new IntersectionObserver(es => es.forEach(e => {
  const c = e.target.card;
  if (e.isIntersecting && !c.full) fill(c);
  else if (!e.isIntersecting && c.full) empty(c);
}), { root: feed, rootMargin: '250% 0px' });

// Gives the bars at the top and bottom the colours of the card in view.
function tint(c) {
  viewed = c.bg;
  const s = sceneFor(c.bg);
  document.body.style.cssText = `--ink:${s.ink};--sky:${s.sky};--near:${s.near};--orb:${s.orb}`;
  edge();
}
// The strip with the clock gets the colour of what lies under it. Safari on newer iPhones no longer reads theme-color. It
// takes the background of a fixed element at the top edge, at least 11 pixels high, and looks again when that is a new one.
// #edge is that element: background-clip in style.css keeps it unseen. An open page darkens what is behind it, so it goes on top.
// Safari's bar at the bottom is coloured the same way, by #foot: the ground under the hills, or the paper of an open page.
function footColor() {
  if (sheet.open) return getComputedStyle(sheet).backgroundColor;
  if (!$('bible').hidden) return getComputedStyle($('bible')).backgroundColor;
  if (document.body.style.getPropertyValue('--near') === '') return getComputedStyle(document.body).getPropertyValue('--near').trim();
  return look === 'plain' && viewed ? sceneFor(viewed).low : document.body.style.getPropertyValue('--near');
}
function edge() {
  const dawn = $('opening') && !$('opening').classList.contains('gone') && getComputedStyle($('opening')).getPropertyValue('--up').trim();
  let [r, g, b] = dawn ? rgb(dawn) : getComputedStyle($('bible').hidden ? document.body : $('bible')).backgroundColor.match(/[\d.]+/g).map(Number);
  if (sheet.open) [r, g, b] = [r, g, b].map(v => Math.round(v * (1 - 0x88 / 255)));  // dialog::backdrop
  const color = `rgb(${r}, ${g}, ${b})`, old = $('edge');
  const under = $('foot'), foot = dawn ? color : footColor();
  if (under?.dataset.color !== foot || under.matches(':popover-open') !== sheet.open) {
    const el = document.createElement('div');  // a new one, so that Safari looks again
    el.id = 'foot'; el.popover = 'manual'; el.ariaHidden = 'true'; el.style.backgroundColor = el.dataset.color = foot;
    under?.remove(); document.body.append(el);
    if (sheet.open) el.showPopover?.();
  }
  if (old?.style.backgroundColor === color && old.matches(':popover-open') === sheet.open) return;
  const el = document.createElement('div');
  el.id = 'edge'; el.popover = 'manual'; el.ariaHidden = 'true'; el.style.backgroundColor = color;
  old?.remove(); document.body.append(el);
  if (sheet.open) el.showPopover?.();
  document.querySelector('meta[name=theme-color]').content = color;
  document.documentElement.style.backgroundColor = color;  // what a phone shows around the page
}
// An iPhone held sideways leaves a strip free at each side and gives it a colour of its own. There the page takes the whole screen.
// Upright it does not, because that would move the bars.
const lying = matchMedia('(orientation:landscape) and (max-height:500px)');
const cover = () => { document.querySelector('meta[name=viewport]').content = `width=device-width, initial-scale=1${lying.matches ? ', viewport-fit=cover' : ''}`; };
lying.addEventListener?.('change', cover); cover();
new MutationObserver(edge).observe(document.documentElement, { attributeFilter: ['data-mode'] });
for (const [id, what] of [['sheet', 'open'], ['bible', 'hidden'], ['opening', 'class']]) if ($(id)) new MutationObserver(edge).observe($(id), { attributeFilter: [what] });
edge();
function setMode(dark) {
  if (dark) document.documentElement.dataset.mode = 'dark'; else delete document.documentElement.dataset.mode;
  try { store?.setItem('manna-mode', dark ? 'dark' : 'light'); } catch {}
  repaint(true);
}
function setLook(name, bg) {  // bg: the one background to keep, if any
  look = name;
  setStill(bg && { ...bg, theme: name });
  try { store?.setItem('manna-look', name); } catch {}
  repaint();
}
// With one background picked, it lies behind the feed and stays, and only what is on the cards moves.
function behind() {
  let el = $('behind');
  document.body.toggleAttribute('data-still', !!oneBg);
  if (!oneBg) return el?.remove();
  if (!el) { el = document.createElement('div'); el.id = 'behind'; el.setAttribute('aria-hidden', 'true'); feed.before(el); }
  const c = sceneFor(oneBg);
  el.className = 'card' + (look === 'plain' ? ' plain' : look === 'paintings' ? ' painted' : '');
  el.style.cssText = `--sky:${c.sky};--low:${c.low};--ink:${c.ink};--near:${c.near};--orb:${c.orb}`;
  el.innerHTML = drawScene(stillBackdrop(look));
}
function repaint(same) {  // same: the pictures stay, in their colours for light or dark mode
  lastBgs = [];
  for (const c of cards) {  // new colours, without stopping what is playing
    if (!same) c.bg = c.bg.daily ? dayBackdrop(c.bg.daily) : backdrop(lastBgs);
    lastBgs = [...lastBgs, c.bg].slice(-6);
    dress(c);
    const scene = c.el.querySelector('.scene');
    if (scene) scene.outerHTML = drawScene(c.bg);
    if (c.full) (isVideo(c.item) ? dimMoon : fit)(c.el);
  }
  behind();
  if (cards[now]) tint(cards[now]);
}
let looked = 0, topicsSoon = 0;  // cards seen since Manna was opened
const here = new IntersectionObserver(es => {
  for (const e of es) {
    const c = e.target.card;
    if (!e.isIntersecting) { stopVideo(c); clearTimeout(c.timer); continue; }
    now = cards.indexOf(c);
    if (!c.full) fill(c);
    tint(c);
    if (!c.shown) { c.shown = true; looked++; if (c.item !== END) taste.show(c.item); taste.visit(); }
    if (isVideo(c.item) && taste.autoplay && !PREVIEW) c.item.kind === 'short' ? startVideo(c, true) : tube.item ? startVideo(c, true) : c.timer = setTimeout(() => startVideo(c, true), 500);
    if (now >= cards.length - 5) more();
    fetchThumbs(); bringNext(); readyAudio(c.item);
    if (!isVideo(c.item)) ahead();
    clearTimeout(topicsSoon); topicsSoon = setTimeout(askTopics, 900);  // once the card has come to rest
  }
}, { root: feed, threshold: .51 });  // YouTube asks that a video starts only once more than half of it can be seen

// ---------- players ----------
function startVideo(c, quiet) {
  if (tube.small && c.item.kind !== 'music') { if (quiet) return waits(c); closeSong(); }  // only one video at a time: a tap on this one ends the song
  if (c.item.kind === 'short') return startShort(c, !quiet);
  if (c.item.kind === 'music') return startSong(c, quiet);
  const box = c.el.querySelector('.frame');
  if (!box) return;
  const playing = box.querySelector('iframe');
  if (playing) {  // a tap on a video that started without sound: sound on, and the player takes touches from now on
    if (!quiet && !playing.classList.contains('live')) { playing.classList.add('live'); c.tapped = true; setSound(true); tell(c, 'playVideo'); }
    return;
  }
  const loud = !quiet && sound;
  c.tapped = loud; c.runs = false; c.asked = 0;
  const f = tubeFrame(c.item, loud);
  const ready = f.onload;
  f.onload = () => { ready(); box.classList.remove('wait'); };  // the thumbnail stays until the player is there
  box.classList.add('auto', 'wait');
  box.append(f);
  c.liked = setTimeout(() => taste.enjoyed(c.item), 20000);
  heard(c);
}
function tubeFrame(i, loud) {
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(i.video)}?autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${loud ? '' : '&mute=1'}`;
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  f.allowFullscreen = true;
  f.referrerPolicy = 'strict-origin-when-cross-origin';
  f.title = i.title;
  f.onload = () => {
    f.classList.add('ready');
    f.contentWindow.postMessage('{"event":"listening","id":1,"channel":"widget"}', TUBE);
    f.contentWindow.postMessage('{"event":"command","func":"addEventListener","args":["onError"]}', TUBE);
  };
  if (loud) f.className = 'live';
  return f;
}

// ---------- songs on YouTube ----------
// All of them share one player, #tube, which lies over the card's picture. When a song with sound leaves the screen, the player
// moves into the bar with the controls and plays on there. YouTube allows neither a player that cannot be seen nor one smaller
// than 200 by 200, nor anything in front of it, so on a low screen the song stops instead.
const tube = { item: null, card: null, frame: null, small: false, back: false, paused: false, runs: false, at: 0, long: 0, heard: 0 };
const ROOM = 600;
const song = () => tube.item && (tube.small || tube.card?.runs && (heardIn(tube.card) || tube.card.hushed)) ? tube.item : null;  // the song on YouTube that can be heard
const current = () => song() || onAir;
const say = (func, ...args) => tube.frame?.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), TUBE);
const frameOf = c => tube.card === c ? tube.frame : c.el.querySelector('.frame iframe');
function loadSong(i, loud) {
  Object.assign(tube, { item: i, paused: false, runs: false, at: 0, long: 0, carry: false });
  clearTimeout(tube.heard);
  tube.heard = setTimeout(() => played.add(i), 5000);
  if (tube.frame) { tube.frame.title = i.title; say('loadVideoById', i.video); return; }
  tube.frame = tubeFrame(i, loud);
  const ready = tube.frame.onload;
  tube.frame.onload = () => { ready(); tube.card?.el.querySelector('.frame')?.classList.remove('wait'); };
  $('tube').append(tube.frame);
  requestAnimationFrame(follows);
}
function startSong(c, quiet) {
  const box = c.el.querySelector('.frame');
  if (!box) return;
  if (tube.card === c) {  // a tap on a video that started without sound
    if (!quiet && !tube.frame.classList.contains('live')) { tube.frame.classList.add('live'); c.tapped = true; setSound(true); say('playVideo'); }
    return;
  }
  const same = tube.item === c.item;
  const back = tube.back;
  tube.back = false;
  if (quiet && tube.small && !same && (back || only !== 'music')) return waits(c);  // the song that is on goes first, until someone swipes to another one in the Music section
  const loud = same && tube.small || !quiet && sound;
  if (tube.card) unpin();
  c.tapped = loud; c.runs = same && tube.runs; c.asked = 0; c.hushed = false;
  tube.card = c; tube.small = false;
  tube.frame?.classList.toggle('live', loud);
  if (!same) loadSong(c.item, loud);
  box.classList.add('auto'); box.classList.toggle('wait', !tube.frame.classList.contains('ready'));
  c.liked = setTimeout(() => taste.enjoyed(c.item), 20000);
  drawAir(); showAudio();
}
const waits = c => c.el.querySelector('.frame')?.classList.remove('auto');  // shows its play sign
function unpin() { clearTimeout(tube.card.liked); tube.card.el.querySelector('.frame')?.classList.remove('auto', 'wait'); tube.card = null; }
// The song's card goes out of view.
function leaveSong() {
  // A song that ended and hands on to the next keeps its player: a phone lets a new one start only without sound.
  const on = song() && !tube.card?.hushed && (!tube.paused || tube.carry) && innerHeight >= ROOM;
  if (!on) return closeSong();
  unpin();
  tube.small = true;
  tube.frame.classList.add('live');  // so that an ad can be skipped
  drawAir(); showAudio();
}
function closeSong() {
  if (!tube.item) return;
  if (tube.card) unpin();
  clearTimeout(tube.heard);
  tube.frame.remove();
  Object.assign(tube, { item: null, card: null, frame: null, small: false, paused: false, runs: false });
  drawAir(); if (audio) showAudio();
}
// Another song in the bar, one that no card shows.
function playSong(i) {
  if (tube.card) unpin();
  tube.small = true;
  loadSong(i, true);
  setSound(true);
  tube.frame.classList.add('live');
  remember(i); drawAir(); showAudio();
}
// Keeps the player over its card, or over the free place in the bar.
let lies = '';
function follows() {
  const box = $('tube');
  if (!tube.frame) { box.hidden = true; lies = ''; return; }
  const at = tube.small ? $('air-video') : tube.card?.el.querySelector('.frame'), b = at?.getBoundingClientRect();
  if (b?.width) {
    const css = `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`;
    if (css !== lies) box.style.cssText = lies = css;
    box.hidden = false; box.classList.toggle('small', tube.small);
  }
  requestAnimationFrame(follows);
}
function tubeSays(m) {
  if (typeof m.currentTime === 'number') tube.at = m.currentTime;
  if (typeof m.duration === 'number') tube.long = m.duration;
  if (m.playerState === 1) { tube.paused = false; tube.runs = true; if (tube.small) subtitles(tube.frame, say); }
  if (m.playerState === 2 || m.playerState === 0) tube.paused = true;
  if (m.playerState === 0 && tube.small) return hop(1);
  if (song()) { remember(song()); showAudio(); }
  if (!!song() !== (document.body.dataset.air === (tube.small ? 'video' : 'songs'))) drawAir();
}
// Sound in videos. They always start without it, because phones may refuse to start them otherwise, and get it once they run.
// A phone that then stops the video allows sound only after a tap on that video, so it goes on without sound.
const TUBE = 'https://www.youtube-nocookie.com';
let shy = false;
const heardIn = c => sound && (c.item.kind === 'short' || !shy || !!c.tapped);
const tell = (c, func, args = []) => frameOf(c)?.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), TUBE);
// YouTube shows subtitles as each person set them there, and often by itself while a video has no sound. Its player has no
// setting to keep them off, but it takes its subtitles away when asked. Words that are part of the picture stay.
// A player remembers that it was asked, also for its next videos, until it is given a language again. "silenced" holds those players.
const silenced = new WeakSet();
function subtitles(player, send, asked) {
  if (!taste.subtitles) silenced.add(player);
  else if (!asked && !silenced.has(player)) return;  // YouTube decides, as each person set it there
  else if (!asked) silenced.delete(player);
  send(taste.subtitles ? 'loadModule' : 'unloadModule', 'captions');
  send('setOption', 'captions', 'track', taste.subtitles ? { languageCode: 'en' } : {});
}
const plain = (p, asked) => subtitles(p, (func, ...args) => { try { p.yt[func](...args); } catch {} }, asked);
// The switch in Settings was changed: every player that is there follows at once.
function subtitlesNow() {
  for (const p of [live, spare]) if (p?.ready) plain(p, true);
  if (tube.frame) subtitles(tube.frame, say, true);
  const c = cards[now], f = c && c !== tube.card && frameOf(c);
  if (f) subtitles(f, (func, ...args) => tell(c, func, args), true);
}
addEventListener('message', e => {
  if (e.origin !== TUBE) return;
  const mine = tube.frame && e.source === tube.frame.contentWindow, c = mine ? tube.card : cards[now], f = mine ? tube.frame : c && frameOf(c);
  if (!f || e.source !== f.contentWindow) return;
  let m; try { m = JSON.parse(e.data); m = m.event === 'onStateChange' ? { playerState: m.info } : m.event === 'onError' ? { error: m.info } : m.info; } catch {}
  if ([2, 100, 101, 150].includes(m?.error)) return unplayable(mine ? tube.item : c.item);
  if (!m || typeof m !== 'object') return;
  if (mine && again && m.playerState === 0) { say('seekTo', 0, true); say('playVideo'); return; }
  if (mine) { tubeSays(m); if (!c || tube.card !== c) return; }
  if (m.playerState === 1) subtitles(f, (func, ...args) => tell(c, func, args));
  if (m.playerState === 1 && !c.runs) {
    c.runs = true;
    if (heardIn(c) && !c.tapped) { c.asked = performance.now(); tell(c, 'unMute'); }
    if (mine) { drawAir(); showAudio(); }
  } else if (m.playerState === 0 && c.item.kind === 'music') { const next = nextSong(c.item); if (next) playAudio(next, null, spent); }
  else if (m.playerState === 2 && c.asked && performance.now() - c.asked < 1500) {
    c.asked = 0; shy = true;
    tell(c, 'mute'); tell(c, 'playVideo'); soundIcons(); drawAir();
  }
  // Someone used YouTube's own sound button.
  if (typeof m.muted === 'boolean' && c.runs && f.classList.contains('live') && performance.now() - (c.told || 0) > 1000 && m.muted === heardIn(c)) { c.tapped = true; setSound(!m.muted); }
});
// YouTube would not play it: taken down, not allowed in other apps, or blocked in this country. It is not shown on this device
// again, and something else takes its place.
function unplayable(i) {
  if (!i || taste.skip.includes(i.id)) return;
  taste.drop(i);
  const c = cards.find(c => c.item === i);
  if (tube.item === i) { if (tube.small) return hop(1); closeSong(); }
  if (!c) return;
  c.el.querySelector('iframe')?.remove();
  const pool = items.filter(x => x.kind === i.kind && !taste.skip.includes(x.id) && !taste.hides(x) && (!taste.adfree || !isVideo(x)));
  const other = taste.pick(pool.filter(x => !cards.some(k => k.item === x)), i.kind);
  if (!other) return;
  clearTimeout(c.liked); clearTimeout(c.heard);
  c.item = other; c.enjoyed = false; dress(c);
  if (c.full) fill(c);
  if (c === cards[now] && taste.autoplay) startVideo(c, true);
  toast('That one can’t be played where you are, so here is another.');
}
// A video belongs in the history once it has played for a few seconds, not when it was only scrolled past.
function heard(c) { clearTimeout(c.heard); c.heard = setTimeout(() => played.add(c.item), 5000); }
function stopVideo(c) { if (tube.card === c) return leaveSong(); if (shortCard === c) stopShort(); clearTimeout(c.liked); clearTimeout(c.heard); c.el.querySelector('iframe')?.remove(); c.el.querySelector('.frame')?.classList.remove('wait'); }

// Shorts share two YouTube players that move from card to card: one plays, the other already holds the next
// Short, so it starts without a wait. Phones may allow sound only in a player the person has tapped, so a tap
// for sound goes to both. If a phone still refuses, "solo" stays with the player that has sound.
// A player is hidden until its video is running.
const SHORTEST = 15, LONGEST = 60;
let live = null, spare = null, solo = false;  // { yt, box, ready, holds, heard }
let shortCard = null, paused = false;

// YouTube's players are large and slow a phone down while it opens, so none is made ready before the first touch, turn of the
// wheel or key, or until Manna has stood still for a while. A video that is in view gets its player right away all the same.
let awake = false;
function stir() {
  if (awake) return;
  awake = true;
  ahead(); measure();
}
for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) addEventListener(type, stir, { capture: true, passive: true });
let apiLoad = null;
const youtube = () => apiLoad ||= new Promise((ok, no) => {
  window.onYouTubeIframeAPIReady = ok;
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = () => { s.remove(); apiLoad = null; no(new Error('YouTube did not load')); };
  document.head.append(s);
});

// ---------- lengths ----------
// YouTube tells how long a Short is only to a player that holds it. A second, unseen player holds the ones that
// could come next, without playing them, so the feed picks Shorts that are known to be 15 to 60 seconds long.
const STOCK = 24;
const tried = new Set();
let gauge = null, measuring = false;
const known = i => i.kind !== 'short' || PREVIEW || !!i.long || !!taste.fits[i.id];
function judge(item, seconds) {
  const s = Math.round(seconds);
  if (!s) return true;
  if (s >= SHORTEST && s <= LONGEST) { taste.fits[item.id] = s; taste.keep(); return true; }
  taste.drop(item);
  return false;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function measure() {
  if (measuring || PREVIEW || !awake) return;
  measuring = true;
  try {
    for (let n = 0; n < 16 && taste.autoplay && !(live?.ready && spare?.ready); n++) await wait(500);  // the players that people see go first
    if (!gauge) {
      await youtube();
      const box = document.createElement('div');
      box.id = 'gauge'; box.inert = true; box.append(document.createElement('div')); document.body.append(box);
      await new Promise(ok => {
        gauge = new YT.Player(box.firstChild, { host: 'https://www.youtube-nocookie.com', width: 200, height: 200,
          playerVars: { controls: 0, origin: location.origin }, events: { onReady: ok, onError: e => { gauge.bad = [2, 100, 101, 150].includes(e.data); } } });
      });
    }
    for (;;) {
      if (document.hidden) { await wait(2000); continue; }
      if (shortCard && live?.ready && !paused && !live.box.classList.contains('on')) { await wait(400); continue; }  // the Short that is about to play goes first
      const open = i => i.kind === 'short' && !i.long && !taste.hides(i) && !taste.fits[i.id] && !taste.skip.includes(i.id) && !tried.has(i.id);
      const card = cards.slice(now + 1).find(c => open(c.item));
      const stock = items.filter(i => i.kind === 'short' && known(i) && !taste.seen[i.id] && !taste.hides(i)).length;
      const left = items.filter(open), item = card?.item || (stock < STOCK && left.length && Taste.draw(left, () => 1));
      if (!item) break;
      tried.add(item.id); gauge.bad = false;
      gauge.cueVideoById(item.video);
      let s = 0;
      for (let n = 0; n < 25 && !s && !gauge.bad; n++) { await wait(120); if (gauge.getVideoData()?.video_id === item.video) s = gauge.getDuration(); }
      if (gauge.bad) taste.drop(item);
      if (gauge.bad || !judge(item, s)) for (const c of cards.slice(now + 1)) if (c.item === item) replace(c);
    }
  } catch {}
  measuring = false;
}
// Gives a card that nobody has reached yet another Short.
function replace(c) {
  const all = items.filter(i => i.kind === 'short'), fits = all.filter(i => !theme || i.theme === theme);
  const i = taste.pick(taste.shortlist(fits.length ? fits : all, known), 'short');
  if (!i) return;
  c.item = i; c.enjoyed = false; dress(c);
  if (c.full) fill(c);
  if (shortCard) ahead();
}

function startShort(c, tapped) {
  if (shortCard === c && live?.ready) {
    if (tapped) sound || paused || live.yt.getPlayerState() === 2 ? pauseShort(c) : setSound(true);  // the first tap turns the sound on, later ones pause and play
    return;
  }
  if (tapped && live && !live.ready) return window.open(watch(c.item), '_blank', 'noopener');  // YouTube's player could not load
  if (!solo && spare?.ready && spare.holds === c.item.video) {
    [live, spare] = [spare, live];
    spare.yt.pauseVideo();
  }
  live?.box.classList.remove('on');
  shortCard = c; paused = false;
  pauseIcon(c);
  if (!live) return void (live = loadPlayer(() => { if (shortCard) playShort(); }, noPlayer));
  if (live.ready) playShort();
}
// YouTube could not be reached: the card shows a play sign again, for another try.
function noPlayer() {
  const c = shortCard;
  live = shortCard = null;
  c?.el.querySelector('.frame')?.classList.remove('auto', 'wait');
}
function loadPlayer(ready, failed) {
  const p = { yt: null, box: document.createElement('div'), ready: false, holds: '', heard: false };
  p.box.className = 'stage';
  p.box.append(document.createElement('div'));
  feed.append(p.box);
  youtube().then(() => {
    p.yt = new YT.Player(p.box.firstChild, {
      host: 'https://www.youtube-nocookie.com', width: '100%', height: '100%',
      playerVars: { autoplay: 1, mute: 1, playsinline: 1, controls: 0, disablekb: 1, rel: 0, origin: location.origin },
      events: {
        onReady: () => { p.ready = true; ready(); },
        onApiChange: () => { if (!taste.subtitles) plain(p); },  // the subtitles are there
        onStateChange: e => { if (e.data === 1) plain(p); if (p === live && shortCard) e.data === 1 ? shortRunning() : e.data === 0 ? shortEnded() : e.data === 2 && !refused() && pauseIcon(shortCard); },
        onError: e => {
          if (![2, 100, 101, 150].includes(e.data)) return;  // removed, or not allowed in other apps
          if (p === live) { if (shortCard) swapShort(); }
          else { p.holds = ''; for (const c of cards.slice(now + 1)) if (c.item.video === p.bad) { taste.drop(c.item); replace(c); } }
        },
        onAutoplayBlocked: () => {
          if (p !== live || refused()) return;
          if (sound) { setSound(false); p.yt.playVideo(); } else if (shortCard) { paused = true; pauseIcon(shortCard); }
        },
      },
    });
  }).catch(() => { p.box.remove(); failed(); });
  return p;
}
function place(p, c) {
  const box = c?.el.querySelector('.frame');
  if (!box) return;
  const b = box.getBoundingClientRect(), f = feed.getBoundingClientRect();
  p.box.style.cssText = `left:${b.left - f.left}px;top:${b.top - f.top + feed.scrollTop}px;width:${b.width}px;height:${b.height}px`;
}
function playShort() {
  const id = shortCard.item.video, c = shortCard;
  place(live, c);
  sound ? live.yt.unMute() : live.yt.mute();
  if (live.holds === id) live.yt.playVideo(); else live.yt.loadVideoById(id);
  live.holds = id;
  clearTimeout(c.check);
  if (sound && !live.heard) c.check = setTimeout(() => { if (shortCard === c && ![1, 3].includes(live.yt.getPlayerState())) refused(); }, 2500);
}
// The next Short, held ready under its card. It does not play until that card is in view.
function ahead() {
  if (solo || PREVIEW || !taste.autoplay || !awake) return;
  const c = cards.slice(now + 1, now + 4).find(c => c.item.kind === 'short');
  if (!c && navigator.connection?.saveData) return;  // otherwise both players get ready early, so that the first Short finds them there
  if (!live) live = loadPlayer(() => shortCard ? playShort() : ahead(), noPlayer);  // so the first Short does not wait for a player
  if (!live.ready) return;
  if (!spare) return void (spare = loadPlayer(ahead, () => { spare = null; }));
  if (!spare.ready || !c) return;
  if (spare.holds === c.item.video) return;
  spare.box.classList.remove('on');
  spare.holds = spare.bad = c.item.video;
  place(spare, c);
  spare.yt.cueVideoById(c.item.video);
}
// A phone that will not play sound in the second player: go back to the first, which has it, and stay there.
function refused() {
  if (!sound || paused || !shortCard || live.heard || !spare?.heard || document.hidden || sheet.open) return false;
  solo = true;
  live.yt.pauseVideo(); live.box.classList.remove('on');
  [live, spare] = [spare, live];
  live.box.classList.remove('on');
  playShort();
  return true;
}
// Notes that a player really plays with sound on this phone.
function prove() {
  const p = live;
  if (sound && !p.heard) setTimeout(() => { if (sound && p === live && p.yt.getPlayerState() === 1) p.heard = true; }, 1000);
}
function shortRunning() {
  // A late event from the Short before this one is not about this card.
  if (live.yt.getVideoData && live.yt.getVideoData().video_id !== shortCard.item.video) return;
  // Lengths are checked before a Short comes into view (see measure). If this one was not, it plays once and
  // does not come back, because changing the video while someone watches looks like a glitch.
  judge(shortCard.item, live.yt.getDuration());
  const first = !live.box.classList.contains('on');
  live.box.classList.add('on');
  if (first && paused) return live.yt.pauseVideo();  // paused while it was still loading
  if (first) heard(shortCard);
  paused = false;
  pauseIcon(shortCard);
  prove();
  ahead();
}
function shortEnded() {
  if (!shortCard.enjoyed) { shortCard.enjoyed = true; taste.enjoyed(shortCard.item); }
  // The next card comes by itself, in the Shorts section and in For you. Behind an open page the Short plays again.
  if (cards[now] === shortCard && cards[now + 1] && $('bible').hidden && !sheet.open && !document.hidden) { live.box.classList.remove('on'); return step(1); }
  live.yt.seekTo(0); live.yt.playVideo();
}
function swapShort() {
  const c = shortCard;
  clearTimeout(c.heard);
  taste.drop(c.item);
  live.box.classList.remove('on');
  const was = c.item;
  replace(c);
  if (c.item === was) return stopShort();
  taste.show(c.item);
  playShort();
}
function stopShort() {
  const c = shortCard;
  clearTimeout(c?.heard);
  shortCard = null; paused = false;  // the last picture stays on the card while it moves away
  if (c) pauseIcon(c);
  if (live?.ready) live.yt.pauseVideo();
}
function setSound(on) {
  sound = on;
  if (!on && tube.small) closeSong();
  if (on) { if (audio && !audio.paused) audio.pause(); if (tape && !tape.a.paused) tape.a.pause(); }
  const c = cards[now];
  if (c && isVideo(c.item) && c.item.kind !== 'short') { c.told = performance.now(); c.asked = 0; tell(c, heardIn(c) ? 'unMute' : 'mute'); }
  for (const p of [live, spare]) if (p?.ready) on ? p.yt.unMute() : p.yt.mute();
  if (shortCard && live?.ready) prove();
  soundIcons();
  if (tube.card) { drawAir(); showAudio(); }
}
function soundIcons() {
  for (const b of feed.querySelectorAll('[data-do=sound]')) { const on = heardIn(b.closest('.card').card); b.ariaPressed = !on; b.innerHTML = icon(on ? LOUD : QUIET); }
}
// The pause button of a Short. It stays paused until the button or the video is pressed again.
function pauseShort(c) {
  if (shortCard !== c) return startShort(c, true);
  paused = !(paused || live?.ready && live.yt.getPlayerState() === 2);
  if (live?.ready) paused ? live.yt.pauseVideo() : live.yt.playVideo();
  pauseIcon(c);
}
function pauseIcon(c) {
  const b = c.el.querySelector('[data-do=pause]');
  if (!b) return;
  const still = shortCard !== c ? !taste.autoplay || tube.small : paused || live?.ready && live.box.classList.contains('on') && live.yt.getPlayerState() === 2;
  b.innerHTML = icon(still ? PLAY : PAUSE);
  b.ariaLabel = still ? 'Play' : 'Pause';
  const f = c.el.querySelector('.frame');  // a play sign only on a Short that waits for a tap
  f.classList.toggle('auto', !still); f.classList.toggle('wait', !still && shortCard === c && !live?.box.classList.contains('on'));
}
// The video in view starts after all when the song in the bar is over.
function wake() { const c = cards[now]; if (c && isVideo(c.item) && c.item.kind !== 'music' && taste.autoplay && $('bible').hidden && !sheet.open) startVideo(c, true); }
const rest = away => { if (shortCard && live?.ready) away ? live.yt.pauseVideo() : taste.autoplay && !paused && live.yt.playVideo(); };
let lastDay = new Date().getDate();
document.addEventListener('visibilitychange', () => {  // left open overnight
  if (document.hidden || lastDay === new Date().getDate()) return;
  lastDay = new Date().getDate();
  loadBooks().then(() => { if (only === 'devotional' || !hunt && !only && !theme && !onAir && !tube.small && !sheet.open && $('bible').hidden) restart(); });
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) taste.visit(); });
document.addEventListener('visibilitychange', () => rest(document.hidden || sheet.open || !$('bible').hidden));
sheet.addEventListener('close', () => $('bible').hidden && rest(false));

// Podcasts, recordings and radio play on while the person scrolls, reads the Bible or changes the section. The bar above the
// bottom row (#air) shows what is on, and so does its card when that is in the feed.
let audio = null, onAir = null, airs = '', nap = null, spent = null;  // the player, its item, what a station is doing, the sleep timer, and the player used last
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function stopAudio(going) {  // going: the next recording follows in the same player, see below
  if (!audio) return;
  keepPlace();
  const a = audio, i = onAir;
  audio = onAir = null; spent = a; sleep(0);
  a.onpause = a.onerror = null;
  // Off the screen a phone lets a player go on only if it is never emptied in between.
  if (!going) { a.pause(); a.removeAttribute('src'); a.load(); }
  for (const c of cards) if (c.item === i && c.full) drawAudio(c);
  drawAir();
  if ('mediaSession' in navigator && !going) navigator.mediaSession.metadata = null;
}
function toggleAudio(c) {
  if (onAir === c.item) return pauseAudio();
  const bar = c.el.querySelector('input');
  // Goes on where the person stopped, or where they have moved the bar to before pressing play.
  playAudio(c.item, bar && bar.value !== bar.defaultValue ? bar.value / 1000 : null);
}
// A radio station has no place to go back to. After a pause it goes on with what is on the air by then.
function pauseAudio() { if (!audio.paused) audio.pause(); else if (onAir.live) playAudio(onAir); else audio.play().catch(() => {}); }
let missed = 0;  // songs in a row that would not load while the screen was off
let soon = null;  // the recording on the card in view, already loading, so that it starts at once
function readyAudio(i) {
  if (soon?.of === i || onAir === i) return;
  if (soon) { soon.removeAttribute('src'); soon = null; }
  if (i.kind !== 'music' || !i.audio || i.live || navigator.connection?.saveData) return;
  soon = new Audio(); soon.preload = 'auto'; soon.src = i.audio; soon.of = i;
}
function playAudio(i, part = null, player = null) {  // player: the one of the song before. A locked phone lets only that one go on.
  const timer = (onAir === i || player) && nap;  // the sleep timer stays when a station or the music goes on
  if (timer) nap = null;
  stopAudio(!!player && player === audio); stopTape();
  nap = timer || null;
  const a = player || (soon?.of === i ? soon : new Audio());
  soon = null;
  if (!a.of || player) a.src = i.audio;
  delete a.of; a.onloadedmetadata = null;
  audio = a; onAir = i; airs = '';
  remember(i);
  played.add(i);
  let told = false, start = i.live ? 0 : null, kept = 0;
  a.placed = false;
  if (i.kind === 'podcast') a.defaultPlaybackRate = a.playbackRate = taste.speed;
  if (!i.live) a.onloadedmetadata = () => { start = Math.min((part === null ? played.at(i.id) : a.duration * part) || 0, a.duration - 1); if (start > 0) a.currentTime = start; };
  if (!i.live && a.readyState > 0) a.onloadedmetadata();
  a.onplay = () => { airs = 'Connecting…'; if (sound) setSound(false); showAudio(); };  // one thing at a time: videos go on without sound
  a.onplaying = () => { missed = 0; airs = 'On the air'; showAudio(); };
  a.onwaiting = () => { airs = 'Connecting…'; showAudio(); };
  a.onpause = () => {
    if (i.live) { a.onerror = null; a.removeAttribute('src'); a.load(); } else keepPlace();
    showAudio();
  };
  a.onended = () => {
    if (again && i.kind === 'music') { a.currentTime = 0; return a.play().catch(() => {}); }
    played.finish(i.id);
    const next = i.kind === 'music' && nextSong(i);
    if (next) playAudio(next, null, a); else stopAudio();
  };
  a.ontimeupdate = () => {
    if (!a.placed && start !== null && !i.live) {  // some phones forget the first jump
      a.placed = true;
      if (a.currentTime < start - 5) { a.currentTime = start; return; }
    }
    if (!i.live) { showAudio(); if (Math.abs(a.currentTime - kept) > 5) { kept = a.currentTime; keepPlace(); } }
    if (!told && a.currentTime > start + 60) { told = true; taste.enjoyed(i); }
  };
  a.onerror = () => {
    if (audio !== a) return;
    // With the screen off nobody can pick another, so the music goes on to the next song.
    const next = document.hidden && i.kind === 'music' && !i.live && missed++ < 3 && nextSong(i);
    if (next) return playAudio(next, null, a);
    stopAudio(); toast(`This ${i.live ? 'station' : 'recording'} would not play. Try another one.`);
  };
  a.play().catch(() => {});
  drawAir(); showAudio();
  if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
  for (const [what, d] of [['previoustrack', -1], ['nexttrack', 1]]) try { navigator.mediaSession.setActionHandler(what, inList(i) ? () => hop(d) : null); } catch {}  // on the lock screen too
  navigator.mediaSession.metadata = new MediaMetadata({ title: i.title, artist: i.source, album: 'Manna', artwork: [{ src: 'icons/icon-192.png', sizes: '192x192' }] });
}
// The songs that were played, in order, for the buttons to the song before and the next one.
const trail = [];
let spot = -1;
function remember(i) { if (inList(i) && trail[spot] !== i) { trail.splice(++spot, Infinity, i); if (spot > 99) { trail.shift(); spot--; } } }
function hop(d) {
  const i = current(), video = !!song();
  if (!i || !inList(i)) return;
  let k = spot + d;
  while (trail[k] && taste.votes[trail[k].id]?.v === -1) k += d;
  // Back goes to the start of the song first, and from there to the song before.
  if (d < 0 && video && (tube.at > 3 || !trail[k])) { say('seekTo', 0, true); say('playVideo'); return; }
  if (d < 0 && !video && (audio.currentTime > 3 || !trail[k])) { audio.placed = true; audio.currentTime = 0; if (audio.paused) audio.play().catch(() => {}); return; }
  let to = trail[k];
  if (to) {
    spot = k;
    if (only === 'music' && cards[now]?.item === i && cards[now + d]?.item === to && $('bible').hidden && !sheet.open && !document.hidden) {  // its card is the one beside this
      step(d);
      if (to.video && taste.autoplay) { if (!video) { stopAudio(); setSound(true); } return; }
    }
  } else to = nextSong(i, true);
  if (to?.video) { stopAudio(); if (innerHeight >= ROOM) playSong(to); return; }
  if (to && video) closeSong();
  if (to) playAudio(to, 0, audio || spent); else if (!video) stopAudio();  // none: the next card is a video, which plays by itself
}
// Moves to a part of the recording, from 0 to 1.
function seekAudio(part) { if (audio?.duration && !onAir.live) { audio.placed = true; audio.currentTime = audio.duration * part; } }
const timeNow = () => onAir.live ? audio.paused ? 'Live radio' : airs : clock(audio.currentTime);
function drawAudio(c) {
  const mine = onAir === c.item, on = mine && !audio.paused, b = c.el.querySelector('[data-do=play]'), bar = c.el.querySelector('input'), out = c.el.querySelector('output');
  if (!b) return;
  if (b.ariaLabel !== (on ? 'Pause' : 'Play')) { b.innerHTML = icon(on ? PAUSE : PLAY); b.ariaLabel = on ? 'Pause' : 'Play'; }
  if (bar) bar.value = mine ? audio.duration ? 1000 * audio.currentTime / audio.duration : bar.value : 1000 * played.part(c.item.id);
  out.textContent = mine ? timeNow() : c.item.live ? 'Live radio' : played.at(c.item.id) ? clock(played.at(c.item.id)) : mins(c.item.seconds);
}
function showAudio() {
  if (!audio) return song() ? showSong() : undefined;
  airMarks();
  for (const c of cards) if (c.item === onAir && c.full) drawAudio(c);
  if (song()) return showSong();
  const on = !audio.paused;
  for (const b of document.querySelectorAll('#air-play, [data-air-go=play]')) if (b.ariaLabel !== (on ? 'Pause' : 'Play')) { b.innerHTML = icon(on ? PAUSE : PLAY); b.ariaLabel = on ? 'Pause' : 'Play'; }
  $('air-time').textContent = [timeNow(), nap && `stops in ${mins(Math.max(60, (nap.until - Date.now()) / 1000))}`].filter(Boolean).join(', ');
  $('air').style.setProperty('--part', !onAir.live && audio.duration ? audio.currentTime / audio.duration : 0);
  const bar = $('air-bar');
  if (bar && document.activeElement !== bar && audio.duration) bar.value = 1000 * audio.currentTime / audio.duration;
  if ($('air-now')) $('air-now').textContent = timeNow() + (!onAir.live && audio.duration ? ` of ${clock(audio.duration)}` : '');
}
function showSong() {
  airMarks();
  const on = !tube.paused, b = $('air-play');
  if (b.ariaLabel !== (on ? 'Pause' : 'Play')) { b.innerHTML = icon(on ? PAUSE : PLAY); b.ariaLabel = on ? 'Pause' : 'Play'; }
  $('air-time').textContent = clock(tube.at);
  $('air').style.setProperty('--part', tube.long ? tube.at / tube.long : 0);
}
// The thumbs, the heart and the playlist for what is on, wherever its card is. An episode or a station cannot go on the playlist.
const airActs = [['up', 'More like this', THUMB], ['down', 'Less like this', `<g transform="rotate(180 12 12)">${THUMB}</g>`], ['save', 'Save', HEART], ['playlist', 'My playlist', '']]
  .map(([k, name, path]) => `<button type="button" data-air-do="${k}" aria-label="${name}">${icon(path)}</button>`).join('');
$('air-acts').innerHTML = airActs;
// Like the first iPod touch: two triangles against a bar, filled.
const BACK = '<path d="M3.500 6.500h2v11h-2zM5.500 12l8-5.500v11zM13.500 12l8-5.500v11z" fill="currentColor"/>', NEXT = '<path d="M18.500 6.500h2v11h-2zM18.500 12l-8 5.500v-11zM10.500 12l-8 5.500v-11z" fill="currentColor"/>';
$('air-back').innerHTML = icon(BACK); $('air-next').innerHTML = icon(NEXT);
const inList = i => i.kind === 'music' && !i.live;
function airMarks() {
  const i = current();
  $('air-acts').hidden = !i || reading() && !song() || cards[now]?.item === i && $('bible').hidden;  // its card is in view, with the same buttons
  if (!i) return;
  const v = taste.votes[i.id]?.v, on = { up: v === 1, down: v === -1, save: taste.saved.includes(i.id), playlist: taste.playlist.includes(i.id) };
  for (const b of document.querySelectorAll('[data-air-do]')) {
    const k = b.dataset.airDo, is = String(on[k]);
    if (k === 'playlist') { b.hidden = !inList(i); if (b.ariaPressed !== is) b.innerHTML = icon(on[k] ? LISTED : TO_LIST); }
    b.ariaPressed = is;
  }
}
function airDo(b) {
  const i = current(), k = b.dataset.airDo, here = cards[now]?.item === i && cards[now].full && $('bible').hidden && !sheet.open && cards[now].el.querySelector(`[data-do=${k}]`);
  if (here && k !== 'save') return here.click();  // its card is in view, with the same buttons
  if (k === 'save' || k === 'playlist') {
    const on = taste.save(i, k === 'save' ? taste.saved : taste.playlist);
    protect();
    if (k === 'save' && on) heart(b);
    toast(k === 'save' ? on ? 'Saved' : 'Removed from saved' : on ? 'Added to My playlist' : 'Taken off My playlist');
  } else {
    const v = taste.vote(i, k === 'up' ? 1 : -1);
    if (v === -1 && song()) {
      hop(1);
      toast(`Hidden. You’ll see less ${label(i)}.`, () => { taste.restore(i); sameMarks(i); toast('It’s back.'); });
    } else if (v === -1) {
      const next = inList(i) && nextSong(i);
      if (next) playAudio(next, null, audio); else stopAudio();
      toast(`Hidden. You’ll see less ${label(i)}.`, () => { taste.restore(i); sameMarks(i); toast('It’s back.'); });
    } else toast(v === 1 ? `You’ll see more ${label(i)}` : k === 'down' ? 'Not hidden any more' : 'Vote removed');
  }
  sameMarks(i);
}
// Its card shows the same as the bar.
function sameMarks(i) {
  for (const { el } of cards.filter(c => c.item === i && c.full)) {
    for (const [k, on] of [['up', taste.votes[i.id]?.v === 1], ['down', taste.votes[i.id]?.v === -1], ['save', taste.saved.includes(i.id)]]) el.querySelector(`[data-do=${k}]`).ariaPressed = on;
    const list = el.querySelector('[data-do=playlist]');
    if (list) list.outerHTML = songButton(i);
  }
  airMarks();
}
// The Bible read aloud goes on too when the Bible is closed, and stands in the same bar.
// Its controls are the bar's, also on the Bible tab. Music that plays while the reading is paused has the bar to itself.
const reading = () => !!tape && !(tape.a.paused && audio && !audio.paused);
function showTape() {
  if (!reading() || song()) return;
  const { a, url } = tape, on = !a.paused, b = $('air-play');
  if (b.ariaLabel !== (on ? 'Pause' : 'Play')) { b.innerHTML = icon(on ? PAUSE : PLAY); b.ariaLabel = on ? 'Pause' : 'Play'; }
  $('air-time').textContent = [reader.version.abbr, url ? clock(a.currentTime) : 'Loading'].join(', ');
  $('air').style.setProperty('--part', url && a.duration ? a.currentTime / a.duration : 0);
}
function drawAir() {
  const video = song(), on = !!audio || reading() || !!video;
  $('air').hidden = !on;
  airMarks();
  // The bigger player goes along to the next song, and closes when nothing is on any more.
  if (sheet.open && $('air-now')) queueMicrotask(() => { if (sheet.open && $('air-now') && $('air-now').dataset.of !== onAir?.id) onAir ? airPage() : sheet.close(); });
  const songs = !!video || !reading() && !!onAir && inList(onAir), read = !video && reading(), shape = on ? video && tube.small ? 'video' : songs || read ? 'songs' : 'one' : '';
  $('air').classList.toggle('songs', songs || read); $('air').classList.toggle('read', read);
  $('air-b15').hidden = $('air-f15').hidden = $('air-speed').hidden = !read; $('air').classList.toggle('video', shape === 'video'); $('air-video').hidden = shape !== 'video'; $('air-back').hidden = $('air-next').hidden = !songs && !read; $('air-repeat').hidden = !songs;
  // AirPlay is only in Apple's browsers, and here only for the recordings that Manna plays itself.
  $('air-cast').hidden = !(window.WebKitPlaybackTargetAvailabilityEvent && !video && !read && onAir?.kind === 'music');
  $('air-back').ariaLabel = read ? 'Previous chapter' : 'Previous song'; $('air-next').ariaLabel = read ? 'Next chapter' : 'Next song';
  $('air-more').ariaLabel = video ? tube.small ? 'Show this song full size' : 'About this song' : reading() ? 'Open the Bible here' : 'Speed and sleep timer';
  if (on) $('air-title').textContent = video ? video.title : reading() ? `${inBook(reader.book)} ${reader.chapter}` : onAir.title;
  if (reading()) showTape();
  const old = document.body.dataset.air || '';
  if (old === shape) return;
  if (on) document.body.dataset.air = shape; else delete document.body.dataset.air;  // everything above the bottom bar moves up for it
  if (old === 'video' || shape === 'video') for (const c of cards) if (c.full && c.item.kind === 'devotional') fill(c);  // more or fewer words fit
  refit();
}
$('air-cast').addEventListener('click', () => {
  if (!audio?.webkitShowPlaybackTargetPicker) return;
  if (!audio.isConnected) document.body.append(audio);  // the list of speakers opens for a player that is on the page
  audio.webkitShowPlaybackTargetPicker();
});
// The sleep timer.
function sleep(minutes) {
  clearTimeout(nap?.timer);
  nap = minutes ? { minutes, until: Date.now() + minutes * 60e3, timer: setTimeout(() => { nap = null; if (audio && !audio.paused) audio.pause(); }, minutes * 60e3) } : null;
}
// A tap on the title: the place in the recording, the speed of a podcast, and the sleep timer.
function airPage() {
  const i = onAir, chips = (key, rows, here) => `<div class="tries chips" role="group">${rows.map(([k, n]) => `<button type="button" class="more" data-${key}="${k}" aria-pressed="${k === here}">${n}</button>`).join('')}</div>`;
  if (!i) return;
  open(`<h2>${esc(i.title)}</h2><p class="by">${singer(i)}</p>${i.live ? '' : '<input type="range" id="air-bar" min="0" max="1000" value="0" aria-label="Position">'}<p id="air-now" data-of="${esc(i.id)}"></p>
    <div class="air-acts air-go" role="group" aria-label="Player">${inList(i) ? `<button type="button" data-air-go="back" aria-label="Previous song">${icon(BACK)}</button>` : ''}<button type="button" data-air-go="play"></button>${inList(i) ? `<button type="button" data-air-go="next" aria-label="Next song">${icon(NEXT)}</button>` : ''}</div>
    <div class="air-acts" role="group" aria-label="This recording">${airActs}</div>
    ${i.kind === 'podcast' ? `<h3>Speed</h3>${chips('speed', SPEEDS.map(s => [s, `${s}×`]), taste.speed)}` : ''}
    <h3>Sleep timer</h3>${chips('nap', [[0, 'Off'], [15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 hour']], nap?.minutes || 0)}
    <h3>More</h3><button type="button" class="more" data-about="${esc(i.id)}">Info</button>`);
  airMarks(); showAudio();
}
$('page').addEventListener('click', e => {
  const { speed, nap: minutes, about } = e.target.dataset;
  const act = e.target.closest('[data-air-do]');
  if (act && onAir) return airDo(act);
  const go = e.target.closest('[data-air-go]')?.dataset.airGo;
  if (go && onAir) return go === 'play' ? pauseAudio() : hop(go === 'next' ? 1 : -1);
  if (about) return infoPage(all.get(about));
  if (e.target.closest('[data-catalog]')) return catalogPage();
  const picked = e.target.closest('[data-singer]')?.dataset.singer;
  if (picked) return artistPage(picked);
  if (e.target.dataset.do === 'artist') return artistPage(e.target.textContent);
  if (e.target.dataset.do === 'author') return authorPage(e.target.textContent);
  const card = e.target.closest('[data-card]')?.dataset.card;
  if (card) return void goTo(all.get(card));
  if (speed) { taste.speed = +speed; taste.keep(); if (audio && onAir.kind === 'podcast') audio.defaultPlaybackRate = audio.playbackRate = taste.speed; }
  if (minutes) sleep(+minutes);
  if (speed || minutes) { for (const b of e.target.parentElement.children) b.ariaPressed = b === e.target; showAudio(); }
});
$('page').addEventListener('input', e => { if (e.target.id === 'air-bar') seekAudio(e.target.value / 1000); });
feed.addEventListener('input', e => { const c = e.target.closest('.card')?.card; if (c && c.item === onAir) seekAudio(e.target.value / 1000); });
// A tap on the song in the small player: back to the Music section, with the song full size and still playing.
function fullSong() {
  const i = song();
  if (sheet.open) sheet.close();
  closeBible();
  if (only !== 'music') show('music');
  const c = goTo(i);
  if (!c.full) fill(c);
  startSong(c, true);
}
// Repeat: the song that is on starts over when it ends, until the button is pressed again.
let again = false;
$('air').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b?.id === 'air-repeat') { again = !again; b.ariaPressed = again; return toast(again ? 'This song will repeat' : 'Repeat is off'); }
  if (b?.dataset.airDo) return airDo(b);
  if (song()) {
    if (b?.id === 'air-back') hop(-1); else if (b?.id === 'air-next') hop(1); else if (b?.id === 'air-play') say(tube.paused ? 'playVideo' : 'pauseVideo');
    else if (b?.id === 'air-off') { const away = tube.small; closeSong(); if (away) wake(); } else if (b) tube.small ? fullSong() : infoPage(song());
    return;
  }
  if (reading()) {
    const id = b?.id;
    if (id === 'air-play') playTape(); else if (id === 'air-off') stopTape(); else if (id === 'air-speed') fasterTape();
    else if (id === 'air-b15' || id === 'air-f15') skipTape(id === 'air-b15' ? -15 : 15);
    else if (id === 'air-back' || id === 'air-next') hopTape(id === 'air-back' ? -1 : 1);
    else if (b) openBible();
    return;
  }
  if (b?.id === 'air-back') hop(-1); else if (b?.id === 'air-next') hop(1); else if (b?.id === 'air-play') pauseAudio(); else if (b?.id === 'air-off') stopAudio(); else if (b) airPage();
});
function keepPlace() { if (audio?.placed && !audio.ended && !onAir.live) played.place(onAir.id, audio.currentTime, audio.duration); }
addEventListener('pagehide', keepPlace);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepPlace(); });

// ---------- actions ----------
let toastTimer;
function toast(t, undo, ms = undo ? 7000 : 2200) {
  const over = sheet.open ? sheet : document.body;  // an open page covers everything else
  if ($('toast').parentElement !== over) over.append($('toast'));
  $('toast').textContent = t; $('toast').className = 'on';
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = 'Undo'; b.onclick = () => { $('toast').className = ''; undo(); };
    $('toast').append(b);
  }
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').className = '', ms);
}
const licence = ({source, licence: l, link}) => l === 'permission'
  ? `By ${esc(source)}, shared through ${/jesusfreakhideout/.test(link) ? 'Jesusfreak Hideout' : 'Worship Start'} and used with their permission.`
  : /^licenses\/by/.test(l)
  ? `Shared by ${esc(source)} under the <a target="_blank" rel="noopener" href="https://creativecommons.org/${esc(l)}/">Creative Commons Attribution${l.includes('by-sa') ? '-ShareAlike' : ''} ${esc(l.split('/')[2])}</a> license.`
  : `Sung or played by ${esc(source)} and in the public domain.`;
const label = i => isVideo(i) || i.audio ? i.source : i.theme;
// What a shared card is called: "Check out this short".
const NAMED = { short: 'this short', video: 'this video', devotional: 'this devotional', verse: 'this verse', podcast: 'this podcast', author: 'this quote', prayer: 'this prayer', hymn: 'this hymn' };
const named = i => i.live ? 'this radio station' : i.kind === 'music' && i.links ? 'these radio stations' : i.kind === 'music' ? 'this song' : i.kind === 'verse' && /[-–,]/.test(i.ref?.split(':')[1] || '') ? 'these verses' : NAMED[i.kind] || 'this';
// Sharing sends one sentence with a link to that very card. In a link, a verse from the Bible tab is written as b-John_3:16.
const site = () => location.origin === OLD && !Move.ready ? OLD + '/manna/' : HOME;
async function share(i) {
  const text = `Check out ${named(i)}: ${site()}#read=${encodeURI(i.id.replace(/ /g, '_'))}`;
  try {
    if (navigator.share && !PREVIEW) return await navigator.share({ text });
    await navigator.clipboard.writeText(text); toast('Copied. Paste it anywhere to share it.');
  } catch (e) { if (e.name !== 'AbortError') toast('Sharing is not available here.'); }
}
// data-calm on <body>: the card keeps only save, share, sound and "…", and on a phone the sections are in the menu. Taking it off brings
// every button back. "…" lists the rest, and each line presses the card's own button, which style.css keeps out of sight.
const calm = document.body.hasAttribute('data-calm');
function extrasPage(c) {
  const there = what => c.el.querySelector(what), label = there('.kind button')?.textContent.trim();
  const rows = [['[data-do=up]', there('[data-do=up]')?.ariaPressed === 'true' ? 'Undo “More like this”' : 'More like this'], ['[data-do=down]', 'Less like this'],
    ['[data-do=picture]', 'Save as picture'], ['.info[data-do=info]', 'About this, and Later'], ['.kind button', label && (c.item.genre?.length ? `Music: ${label}` : `Topic: ${label}`)]].filter(([what, name]) => name && there(what));
  open(`<ul class="extras">${rows.map(([what, name]) => `<li><button type="button" data-press="${esc(what)}">${esc(name)}</button></li>`).join('')}</ul>`);
  $('page').querySelector('.extras').onclick = e => {
    const what = e.target.closest('[data-press]')?.dataset.press;
    if (!what) return;
    sheet.close();
    there(what)?.click();
  };
}
// A card with words on it can also be saved as a picture: the words, the card's colors and its drawing. Sharing stays a link.
const PICTURE = '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9.500" r="1.500"/><path d="m5 18 5-5 3.500 3.500 2.500-2.500 4 4"/>';
const wordsOf = i => i.kind === 'hymn' ? i.stanzas?.[0] : i.text;
const pictured = i => (['verse', 'author', 'prayer', 'hymn'].includes(i.kind) || i.kind === 'gospel' && ['verse', 'quote'].includes(i.type)) && !!wordsOf(i) && wordsOf(i).length <= 600;
const underWords = i => i.kind === 'hymn' ? `${i.title}, ${i.source}` : i.kind === 'verse' || i.type === 'verse' || isBible(i) ? `${i.ref} · ${i.abbr || BSB.abbr}` : [...new Set([i.source, i.ref])].filter(Boolean).join(', ');
const loaded = src => new Promise((ok, no) => { const img = new Image(); img.onload = () => ok(img); img.onerror = no; img.src = src; });
// The choices on the picture page: shapes (the height of a picture 1080 wide, and where its drawing starts) and fonts.
const SHAPES = { square: ['Square', 1080, 620], tall: ['Tall', 1350, 810], story: ['Story', 1920, 1200] };
const PICTURE_FONTS = { serif: ['Serif', '"Young Serif", Georgia, serif'], sans: ['Simple', 'Figtree, system-ui, sans-serif'], clear: ['Easy to read', 'Atkinson, system-ui, sans-serif'] };
// how: { theme, bg, shape, font, scale, align }
async function drawPicture(i, how) {
  const { theme, bg } = how, [, H, top] = SHAPES[how.shape], W = 1080, canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = canvas.getContext('2d');
  const colors = sceneFor(bg, theme), family = PICTURE_FONTS[how.font][1], plain = getComputedStyle(document.body).fontFamily;
  await Promise.all([document.fonts.load(`68px ${family}`, wordsOf(i)), document.fonts.load(`600 34px ${plain}`)]).catch(() => {});
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(.45, colors.sky); sky.addColorStop(1, colors.low);
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  if (theme === 'paintings') {
    const art = await loaded(`data/art/${bg.place}.webp`), tall = H - top, k = Math.max(W / art.width, tall / art.height);
    const part = Object.assign(document.createElement('canvas'), { width: W, height: tall }), p = part.getContext('2d'), fade = p.createLinearGradient(0, 0, 0, 140);
    p.drawImage(art, (art.width - W / k) * ART[bg.place].x / 100, (art.height - tall / k) / 2, W / k, tall / k, 0, 0, W, tall);
    fade.addColorStop(0, '#000'); fade.addColorStop(1, '#0000');
    p.globalCompositeOperation = 'destination-out'; p.fillStyle = fade; p.fillRect(0, 0, W, 140);  // the painting comes softly out of the sky
    c.drawImage(part, 0, top);
  } else {
    const box = document.createElement('div');
    box.innerHTML = drawScene(bg, theme, W / (H - top - 60));
    // The whole picture is one drawing, so that the sun's rays and the stars run on up behind the words.
    const svg = box.firstElementChild, [, , wide, high] = svg.getAttribute('viewBox').split(' ').map(Number), all = (H - 60) * high / (H - top - 60);
    svg.setAttribute('viewBox', `0 ${high - all} ${wide} ${all}`);
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', W); svg.setAttribute('height', H - 60);
    c.drawImage(await loaded(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`), 0, 0, W, H - 60);
  }
  if (theme !== 'plain' && theme !== 'paintings') { c.fillStyle = colors.near; c.fillRect(0, H - 61, W, 61); }
  // The words, made smaller until they fit above the drawing.
  const room = top - 210;
  let size = Math.round(68 * how.scale), lines;
  const wrap = () => {
    c.font = `${size}px ${family}`;
    return wordsOf(i).split('\n').flatMap(p => p.split(/\s+/).reduce((out, w) => {
      const longer = out.length ? `${out[out.length - 1]} ${w}` : w;
      if (out.length && c.measureText(longer).width <= W - 160) out[out.length - 1] = longer; else out.push(w);
      while (c.measureText(out[out.length - 1]).width > W - 160 && out[out.length - 1].length > 1) {  // writing without spaces
        const long = [...out.pop()];
        let n = long.length - 1;
        while (n > 1 && c.measureText(long.slice(0, n).join('')).width > W - 160) n--;
        out.push(long.slice(0, n).join(''), long.slice(n).join(''));
      }
      return out;
    }, []));
  };
  while ((lines = wrap()).length * size * 1.35 > room && size > 20) size -= 2;
  const x = { left: 80, center: W / 2, right: W - 80 }[how.align];
  c.textAlign = how.align; c.textBaseline = 'middle'; c.fillStyle = colors.ink;
  let y = Math.max(90, (top - lines.length * size * 1.35 - 70) / 2) + size * .7;
  for (const line of lines) { c.fillText(line, x, y); y += size * 1.35; }
  c.font = `600 34px ${plain}`;
  c.fillText(underWords(i), x, y + 36, W - 160);
  c.textAlign = 'center'; c.fillStyle = theme === 'plain' ? colors.ink : theme === 'paintings' ? '#fff' : colors.orb; c.shadowColor = '#000a'; c.shadowBlur = theme === 'paintings' ? 8 : 0; c.font = `600 28px ${plain}`;
  c.fillText('scrollmanna.com', W / 2, H - 30);
  return canvas;
}
// The backgrounds to pick from: the one to start with, every drawing, a few plain colors and the paintings.
const backgrounds = (theme, bg) => [{ theme, bg },
  ...Object.entries(LOOKS.landscapes.places).map(([place, hues], n) => ({ theme: 'landscapes', bg: { place, hue: hues[0], seed: 7919 + n } })),
  ...[0, 1, 2, 3, 5, 7].map(hue => ({ theme: 'plain', bg: { place: 'plain', hue, seed: 1 } })),
  ...Object.keys(ART).map((place, hue) => ({ theme: 'paintings', bg: { place, hue, seed: 1 } }))];
// i is what the words are. start is the background it had, and its font.
async function picturePage(i, start) {
  const list = backgrounds(start.theme, start.bg), how = { ...start, shape: 'tall', scale: 1, align: 'center' };
  const chips = (name, label, choices) => `<div class="chips" role="group" aria-label="${label}">${choices.map(([k, n]) => `<button type="button" class="more" data-set="${name}" data-to="${k}" aria-pressed="${how[name] === k}">${n}</button>`).join('')}</div>`;
  const swatch = ({ theme, bg }, n) => {
    const c = sceneFor(bg, theme);
    return `<button type="button" data-bg="${n}" aria-pressed="${!n}" aria-label="Background ${n + 1}" style="background:linear-gradient(${c.sky} 45%,${c.low})">${theme === 'plain' ? '' : drawScene(bg, theme, .8).replace(' alt=""', ' loading="lazy" alt=""')}</button>`;
  };
  open(`<h1>Your picture</h1><img class="picture" alt="The words as a picture"><p class="tries"><button type="button" class="more" id="picture-save">Save picture</button><button type="button" class="more" id="picture-send" hidden>Send picture</button></p>
    <div class="studio"><h3>Background</h3><div class="swatches">${list.map(swatch).join('')}</div>
    <h3>Font</h3>${chips('font', 'Font', Object.entries(PICTURE_FONTS).map(([k, f]) => [k, f[0]]))}
    <h3>Text size</h3><div class="chips"><button type="button" class="more" data-size="-1" aria-label="Smaller text">A−</button><button type="button" class="more" data-size="1" aria-label="Bigger text">A+</button></div>
    <h3>Layout</h3>${chips('align', 'Where the words line up', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']])}${chips('shape', 'Shape', Object.entries(SHAPES).map(([k, s]) => [k, s[0]]))}</div>
    ${matchMedia('(pointer: coarse)').matches ? '<p><small>You can also press and hold the picture to save it.</small></p>' : ''}`);
  const page = $('page'), img = page.querySelector('.picture');
  let file, latest = 0;
  const draw = async () => {
    const mine = ++latest;
    file = null;
    try {
      const canvas = await drawPicture(i, how), made = new File([await new Promise(ok => canvas.toBlob(ok, 'image/png'))], 'manna.png', { type: 'image/png' });
      if (mine !== latest || !img.isConnected) return;
      // Sending opens the phone's own menu, which only comes right after a tap, so the picture is made first.
      file = made; img.src = canvas.toDataURL('image/png');
      $('picture-send').hidden = !navigator.canShare?.({ files: [file] });
    } catch { if (mine === latest) toast('The picture could not be made here.'); }
  };
  // An iPhone lets a page into Photos only through its own menu, with "Save Image".
  const apple = /iP(hone|od|ad)/.test(agent) || isIPad;
  $('picture-save').onclick = () => {
    if (!file) return;
    if (apple && navigator.canShare?.({ files: [file] })) { toast('Tap “Save Image” to put it in Photos.'); return navigator.share({ files: [file] }).catch(() => {}); }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  };
  $('picture-send').onclick = () => file && navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') toast('Sharing is not available here.'); });
  page.querySelector('.studio').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const pressed = (group, on) => group.forEach(x => { x.ariaPressed = x === on; });
    if (b.dataset.bg) { Object.assign(how, list[b.dataset.bg]); pressed(page.querySelectorAll('[data-bg]'), b); }
    else if (b.dataset.size) how.scale = Math.min(1.6, Math.max(.6, how.scale + .15 * b.dataset.size));
    else { how[b.dataset.set] = b.dataset.to; pressed(page.querySelectorAll(`[data-set=${b.dataset.set}]`), b); }
    draw();
  };
  await draw();
}
// The font to start with is the one in use for reading, if the person chose one.
const pictureFont = (sans = false) => ({ atkinson: 'clear', opendyslexic: 'clear' })[document.documentElement.dataset.font] || (sans ? 'sans' : 'serif');
// A verse from the Bible. abbr is its version, which a saved verse has in its id.
function versePicture(i, abbr = i.id.slice(2, -(i.ref.length + 1))) {
  const theme = look, bg = backdrop([], theme);
  return picturePage({ ...i, abbr: i.abbr || abbr || BSB.abbr }, { theme, bg, font: pictureFont() });
}
// A reading of any day, by its id: r-jowett-12-27, r-light-12-27-morning, w-chambers-12-27.
async function fromBook(id) {
  const [, kind, book, m, d] = id.match(/^([rw])-([a-z]+)-(\d+)-(\d+)/) || [];
  if (!Object.hasOwn(BOOKS, book || '') || !MONTHS[m - 1]) return null;
  if (kind === 'w') return BOOKS[book].url ? website(book, `${MONTHS[m - 1]}-${+d}`) : null;
  return BOOKS[book].file || book === 'soul' ? (await daily(book, +m)).find(i => i.id === id) : null;
}
// A video that has left the feed, by its id: s- for a Short, y- for a video. Only from the channels in Manna, so nobody can make a link that shows something else here.
async function fromYouTube(id) {
  const [, kind, video] = id.match(/^([sy])-([\w-]{11})$/) || [];
  if (!video) return null;
  const about = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${video}`)}`).then(r => r.ok ? r.json() : null).catch(() => null);
  const source = ACCOUNTS[about?.author_name] || about?.author_name;
  return items.some(i => isVideo(i) && i.source === source) ? { id, kind: kind === 's' ? 'short' : 'video', theme: 'faith', video, title: about.title, source, ...(kind === 's' && { tall: true }) } : null;
}
// Finds what was saved and is no longer in the feed, and keeps a copy of everything saved.
async function recover() {
  await findLost();
  const news = [...taste.saved, ...taste.later, ...taste.playlist, ...taste.down].filter(id => !taste.kept[id] && all.has(id));
  if (news.length) taste.hold(news.map(id => all.get(id)));
}
async function findLost() {
  const lost = taste.saved.filter(id => !all.has(id) && /^[rwocsyd]-/.test(id)).slice(0, 40);
  if (!lost.length) return;
  const old = lost.some(id => id[0] === 'c') ? await get('older_podcasts', 'podcast') : [], soul = lost.some(id => id[0] === 'o') ? await get('old_soul', 'author') : [], year = lost.some(id => id[0] === 'd') ? await get('devotionals', 'devotional') : [];
  for (const id of lost) { const i = [...old, ...soul, ...year].find(i => i.id === id) || (/^[rw]/.test(id) ? await fromBook(id) : /^[sy]/.test(id) ? await fromYouTube(id) : null); if (i) all.set(id, i); }
}
// Asks the browser to leave the likes, the streak and the saved items alone when it needs space. Firefox would interrupt with a question.
const protect = () => { if (!/Firefox/.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {}); };
// The card a shared link points to, also when it has left the feed since. It comes first in the feed.
const ACCOUNTS = { 'THE BEAT by Allen Parr': 'Allen Parr', 'Got Questions Ministries': 'Got Questions', 'The Village Church - Flower Mound': 'The Village Church', 'Cross Examined': 'Frank Turek' };  // where YouTube has another name
let linked = 0;  // when a shared link was opened
async function shared() {
  if (!location.hash.startsWith('#read=')) return null;
  let id = '';
  try { id = decodeURIComponent(location.hash.slice(6)); } catch {}
  history.replaceState(null, '', './');
  const find = async (file, kind) => (await get(file, kind)).find(r => r.id === id);
  const verse = id.match(/^b-(?:.*-)?([^-]+)_(\d+):(\d+)(?:.*?(\d+))?$/);
  if (/^y-/.test(id) && !all.has(id)) await loadSearch();
  let item = all.get(id) || (id === 'gospel' ? items.find(i => i.kind === 'gospel') : null);
  if (verse) {
    await loadSearch();
    const [, book, chapter, from, to = from] = verse, list = [];
    for (const v of search.verses) if (v.book === book.replace(/_/g, ' ') && v.chapter === +chapter && v.verse >= from && v.verse <= to) {
      if (list.length && list.reduce((n, x) => n + x.text.length, v.text.length) > 700) break;  // whole verses, as many as a card holds
      list.push(v);
    }
    const [a, b] = [list[0], list.at(-1)];
    item = a && { id: `b-${a.ref}${a === b ? '' : '-' + b.verse}`, kind: 'verse', theme: 'faith', text: list.map(v => v.text).join(' '), ref: `${a.ref}${a === b ? '' : '-' + b.verse}`, source: BSB.title };
  } else if (!item) item = id.startsWith('d-') ? await find('devotionals', 'devotional') : id.startsWith('o-') ? await find('old_soul', 'author') : /^[rw]-/.test(id) ? await fromBook(id) : id.startsWith('c-') ? await find('older_podcasts', 'podcast') : await fromYouTube(id);
  if (!item) { toast('This is no longer in Manna.'); return null; }
  if (!all.has(item.id)) all.set(item.id, item);
  linked = Date.now();
  return item;
}
addEventListener('hashchange', async () => {
  const item = await shared();
  if (!item) return;
  if (sheet.open) sheet.close();
  closeBible(); hunt = null; only = theme = ''; chips(); restart(item);
});
// After a reload, Manna opens where it was: the section, the card, the Bible. A new visit begins as always.
const PLACE = 'manna-place';
function notePlace() {
  try {
    const c = cards[now];
    if (c) sessionStorage.setItem(PLACE, JSON.stringify({ at: Date.now(), only, theme, id: (c.base || c.item).id, bible: !$('bible').hidden }));
  } catch {}
}
addEventListener('pagehide', notePlace);
document.addEventListener('visibilitychange', () => { if (document.hidden) notePlace(); });
function lastPlace() {
  try {
    const p = JSON.parse(sessionStorage.getItem(PLACE));
    return p && Date.now() - p.at < 6 * 3600e3 && (!p.only || Object.hasOwn(KINDS, p.only)) && (!p.theme || THEMES.includes(p.theme)) ? p : null;
  } catch { return null; }
}
function goBack(p) {
  only = p.only; theme = p.theme; chips();
  const ends = only === 'devotional', item = all.get(p.id);
  restart(!ends && item && !taste.hides?.(item) && taste.votes[item.id]?.v !== -1 ? item : undefined);
  if (ends) cards.find(c => c.item.id === p.id)?.el.scrollIntoView({ behavior: 'instant' });
  if (p.bible) openBible();
}
// The next song comes by itself when one is over. In the Music section that is the next card. Someone who is reading
// something else meanwhile, or has locked the phone, gets another recording. Gives back what the app's own player should play.
function nextSong(i, asked) {  // asked: someone pressed the button
  const c = cards[now + 1], here = only === 'music' && cards[now]?.item === i && $('bible').hidden && !sheet.open && !document.hidden;
  if (here && c) {
    if (i.audio && !c.item.audio) setSound(true);  // from a recording to a video: the music goes on being heard
    step(1);
    if (c.item.audio) { if (!c.full) fill(c); return c.item; }
    if (taste.autoplay && isVideo(c.item)) tube.carry = true;
    if (!taste.autoplay) setTimeout(() => { if (cards[now] === c) startVideo(c, true); }, 900);
    return null;
  }
  if (!i.audio && !tube.small && !asked) return null;
  const like = s => i.audio ? s.audio : s.video, mine = playlist().filter(like), at = mine.indexOf(i);
  if (tunes.has('mine') && at >= 0 && mine.length > 1) return mine[(at + 1) % mine.length];
  const free = items.filter(s => s.kind === 'music' && like(s) && !s.live && !s.links && s !== i && !(taste.votes[s.id]?.v < 0)), kind = free.filter(s => tunes.size ? inTune(s) : !s.genre.includes('kids') && !apart(s));
  return taste.pick(kind.length ? kind : free, 'music');
}
function step(d) { cards[Math.max(0, now + d)]?.el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }

// Back to the first card. From far down, jump most of the way and glide the rest.
function toTop() {
  if (now > 3) cards[2].el.scrollIntoView({ behavior: 'instant' });
  feed.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
// A tap at the top of the screen: the free part of the bar, or the strip with the card's label under it.
$('top').addEventListener('click', e => { if (!e.target.closest('button, a, #shade, #menu')) toTop(); });
feed.addEventListener('click', e => { if (e.clientY < $('top').offsetHeight + 44 && !e.target.closest('button, a, input, iframe, .frame')) toTop(); });

// A tap on the clock of an iPhone. iOS tells the page nothing about it and only scrolls the window to its top, never
// the feed. So while the feed, a chapter or a sheet is scrolled down, the window is held 2 pixels down, where nothing
// visible moves. If it then goes back to 0 with no finger on the page, that was a tap on the clock.
if (/iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) {
  const root = document.documentElement, quiet = 400;  // after a touch or a change of size, the window can move by itself
  let held = false, busy = 0, frame = 0, later = 0;
  const scroller = () => sheet.open ? sheet : $('bible').hidden ? feed : $('bible');
  const typing = () => document.activeElement?.matches('input, textarea');  // the keyboard moves the window too
  const letGo = () => { held = false; if (root.dataset.held) { scrollTo(0, 0); delete root.dataset.held; } };
  const look = () => {
    frame = 0;
    const el = scroller();
    if (el.scrollTop <= 0 || typing()) return letGo();
    if (scrollY >= 1) { held = true; return; }
    const wait = busy - performance.now();
    if (wait > 0) {  // look again once the finger is off; touchend asks for that itself
      held = false; clearTimeout(later);
      if (wait < Infinity) later = setTimeout(soon, wait + 20);
      return;
    }
    if (held) {
      letGo();
      busy = performance.now() + 1000;
      el.style.overflowY = 'hidden';  // one frame of this stops a feed that is still gliding
      requestAnimationFrame(() => {
        el.style.overflowY = '';
        if (el === feed) toTop(); else el.scrollTo({ top: 0, behavior: still.matches ? 'instant' : 'smooth' });
      });
      return;
    }
    root.dataset.held = 'yes';
    root.offsetHeight;  // the room to scroll comes with the layout
    scrollTo(0, 2);
  };
  const soon = () => { frame ||= requestAnimationFrame(look); };
  addEventListener('scroll', soon, { capture: true, passive: true });
  for (const t of ['touchstart', 'touchend', 'touchcancel']) addEventListener(t, e => { busy = e.touches.length ? Infinity : performance.now() + quiet; soon(); }, { capture: true, passive: true });
  for (const w of [window, window.visualViewport]) w?.addEventListener('resize', () => { busy = Math.max(busy, performance.now() + quiet); held = false; soon(); });
}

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
      if (v === -1) {
        const back = takeOut(c);
        toast(i.kind === 'short' ? `Hidden, with everything from ${i.source}.` : `Hidden. You’ll see less ${label(i)}.`, () => { taste.restore(i); back(); toast('It’s back.'); });
      } else toast(v === 1 ? `You’ll see more ${label(i)}` : b.dataset.do === 'down' ? 'Not hidden any more' : 'Vote removed');
      break;
    }
    case 'save': if (tooMany(i)) break; b.ariaPressed = taste.save(i); if (b.ariaPressed === 'true') heart(b); if (i.abbr) all.set(i.id, b.ariaPressed === 'true' ? i : card.base || i); protect(); toast(taste.saved.includes(i.id) ? 'Saved' : 'Removed from saved'); break;
    case 'later': { const on = taste.save(i, taste.later); protect(); b.outerHTML = laterButton(i); toast(on ? 'Saved for later' : 'Removed from Later'); break; }
    case 'playlist': { const on = taste.save(i, taste.playlist); protect(); b.outerHTML = songButton(i); toast(on ? 'Added to My playlist' : 'Taken off My playlist'); break; }
    case 'share': share(i); break;
    case 'picture': picturePage(c.item, { theme: look, bg: c.bg, font: pictureFont(!c.el.querySelector('.body blockquote, .body .big')) }); break;
    case 'extras': extrasPage(c); break;
    case 'read': readAll(i); break;
    case 'info': infoPage(i); break;
    case 'themes': themesPage(i.theme); break;
    case 'genres': genresPage(); break;
    case 'artist': artistPage(i.source); break;
    case 'author': authorPage(penName(i)); break;
    case 'books': booksPage(); break;
    case 'foryou': show(''); break;
    case 'book': openBible(b.dataset.book, 1); break;
    case 'chapter': { const [, book, n, from, to] = /^(.+?) (\d+)(?::(\d+)(?:[-,] ?(\d+)\b(?!:))?)?/.exec(i.ref); openBible(book.replace('Psalms', 'Psalm'), +n, +(from || 0), +(to || from || 0)); break; }
    case 'play': toggleAudio(c); break;
    case 'sound': { const on = !heardIn(c); if (on) c.tapped = true; c.hushed = !on && song() === c.item; setSound(on); break; }
    case 'pause': pauseShort(c); break;
    case 'video': startVideo(c, false); break;
  }
  if (onAir === i) airMarks();
});

// Takes a card out of the feed, so that the next one comes up in its place. Gives back a function that puts it in again.
// A heart rises where something was saved.
function heart(from) {
  if (still.matches) return;
  const b = from.getBoundingClientRect(), el = document.createElement('div');
  el.className = 'heart'; el.ariaHidden = 'true'; el.style.cssText = `left:${b.left + b.width / 2}px;top:${b.top + b.height / 2}px`;
  el.innerHTML = '<i></i><i></i><i></i>'.replaceAll('<i></i>', `<svg viewBox="0 0 24 24"><path d="M12 20 4.800 12.900a4.700 4.700 0 0 1 6.600-6.700l.6.600.6-.6a4.700 4.700 0 0 1 6.600 6.700z"/></svg>`);
  (from.closest('dialog') || document.body).append(el);
  setTimeout(() => el.remove(), 1100);
}
function takeOut(c) {
  const run = cards;
  if (onAir === c.item) stopAudio();
  if (tube.item === c.item) closeSong();
  stopVideo(c); clearTimeout(c.timer);
  c.el.inert = true;
  const out = () => {
    if (c.back || run !== cards) return;
    near.unobserve(c.el); here.unobserve(c.el);
    cards.splice(cards.indexOf(c), 1); c.el.remove(); empty(c);
    c.gone = true;
    if (!cards.length) show(''); else if (now >= cards.length) now = cards.length - 1;
  };
  let fade;
  if (still.matches) out(); else (fade = c.el.animate({ opacity: [1, 0], scale: [1, .94] }, { duration: 220, easing: 'ease-in', fill: 'forwards' })).finished.then(out, out);
  return () => {
    c.back = true; c.el.inert = false;
    fade?.cancel();
    if (run !== cards) return;  // another section is open by now
    if (c.gone) {
      const at = Math.max(0, now), next = cards[at]?.el || null;
      cards.splice(at, 0, c); feed.insertBefore(c.el, next);
      near.observe(c.el); here.observe(c.el);
    }
    now = cards.indexOf(c);
    fill(c); rethink();
    c.el.scrollIntoView({ behavior: 'instant' });
  };
}

// Puts one chosen item in the feed as the next card and goes to it, so it plays there.
function goTo(item) {
  if (item.links) return gospelPage();
  if (sheet.open) sheet.close();
  closeBible();
  if (hunt) show('');
  if (only && only !== item.kind || theme && theme !== item.theme) { only = only && item.kind === 'short' ? 'short' : ''; theme = ''; chips(); restart(); }
  lastBgs = cards.slice(0, now + 1).slice(-6).map(c => c.bg);
  for (const c of cards.splice(now + 1)) { near.unobserve(c.el); here.unobserve(c.el); c.el.remove(); }
  taste.took(item); add(item); more();
  const c = cards[now + 1];
  c.el.scrollIntoView();
  return c;
}

// The categories, or the kinds of music, with the one that was tapped marked.
const pickList = (key, rows, here) => `<div class="topics">${rows.map(([k, n]) => `<button type="button" data-${key}="${k}"${k === here ? ' aria-current="true"' : ''}>${n}</button>`).join('')}</div>`;
// In a section, a category keeps to that section. In For you it holds everything there is about it.
const inside = () => ['verse', 'prayer', 'author', 'video', 'podcast'].includes(only);
function themesPage(here) { open(`<h1>Categories${inside() ? ` in ${KINDS[only].name}` : ''}</h1>${pickList('theme', [['', 'Everything'], ...THEMES.filter(t => !inside() || items.some(i => i.kind === only && i.theme === t)).map(t => [t, capital(t)])], here)}`); }
// "Shane & Shane" is also "Shane and Shane", and a song by two artists together belongs to both.
const sameName = s => s.toLowerCase().replace(/ & /g, ' and ').trim();
const together = s => [sameName(s), ...sameName(s).split(/ and |, /)];
const guests = i => (/(?: \(?feat\. | \(with |, )(.+)$/.exec(i.title)?.[1] || '').split(/[()[\]]/)[0];  // Church Clap, KB feat. Lecrae
const by = name => items.filter(i => i.kind === 'music' && !i.live && !i.links && !(taste.votes[i.id]?.v < 0)
  && ([i.source, ...guests(i).split(' feat. ')].some(n => together(n).includes(sameName(name))) || together(name).includes(sameName(i.source))));
function artistPage(name) {
  const songs = by(name).sort((a, b) => a.title.localeCompare(b.title)), list = taste.adfree ? songs.filter(i => i.audio) : songs, n = songs.length - list.length;
  open(`<h1>${esc(name)}</h1><p>${list.length === 1 ? 'One song' : `${list.length} songs`} in Manna.${n ? ` ${n} more ${n === 1 ? 'is' : 'are'} left out while “ad-free” is on.` : ''}</p>
    <ul>${list.map(i => `<li><button type="button" data-open="${esc(i.id)}">${esc(i.title)}<small>${esc([sameName(i.source) === sameName(name) ? '' : i.source, i.genre?.map(g => GENRES[g]).filter(Boolean).join(', '), i.audio ? 'No ads' : ''].filter(Boolean).join(' · '))}</small></button></li>`).join('')}</ul><p><button type="button" class="more" data-catalog>Artist catalog</button></p>`);
}
// Every artist with free songs, which have no ads. A tap opens all their songs.
function catalogPage() {
  const artists = new Map();  // name as compared -> [name as written, songs]
  for (const i of items) {
    if (i.kind !== 'music' || !i.audio || i.live || i.links || taste.votes[i.id]?.v < 0) continue;
    const key = sameName(i.source), row = artists.get(key) || artists.set(key, [i.source, 0]).get(key);
    row[1]++;
  }
  const list = [...artists.values()].sort((a, b) => a[0].localeCompare(b[0]));
  open(`<h1>Artist catalog</h1><p>${list.length} artists with free songs, which have no ads.</p>
    <ul>${list.map(([name, n]) => `<li><button type="button" data-singer="${esc(name)}">${esc(name)}<small>${n === 1 ? 'One song' : `${n} songs`}</small></button></li>`).join('')}</ul>`);
}
// Everything by one author. A tap brings it into the feed, where it can be liked, saved and shared.
function authorPage(name) {
  const list = writings(name), groups = [['Quotes', i => i.kind === 'author' || i.kind === 'gospel'], ['Prayers', i => i.kind === 'prayer'], ['Hymns', i => i.kind === 'hymn']].map(([n, f]) => [n, list.filter(f)]).filter(([, l]) => l.length);
  const count = groups.map(([n, l]) => l.length === 1 ? `one ${n.slice(0, -1).toLowerCase()}` : `${l.length} ${n.toLowerCase()}`).join(' and ');
  open(`<h1>${esc(name)}</h1><p>${count ? `${capital(count)} in Manna.` : 'Nothing else in Manna right now.'}</p>${groups.map(([n, l]) => `${groups.length > 1 ? `<h3>${n}</h3>` : ''}
    <ul>${l.map(i => `<li><button type="button" data-card="${esc(i.id)}">${esc(i.title || clip(i.text, 220))}<small>${esc(i.title ? i.source : i.ref || '')}</small></button></li>`).join('')}</ul>`).join('')}`);
}
// Any number of kinds of music. They count when the page closes, however it is closed.
function genresPage() {
  const button = (k, n, on) => `<button type="button" data-genre="${k}" aria-pressed="${on}">${n}</button>`;
  open(`<h1>Music</h1><p>Pick as many as you like.${genresThere().some(([k]) => k === 'mine') ? '' : ' Tap Playlist on a song to start a list of your own.'}</p><div class="topics" role="group" aria-label="Kinds of music">${button('', 'All music', !tunes.size)}${genresThere().map(([k, n]) => button(k, n, tunes.has(k))).join('')}</div><button type="button" class="more" id="genres-go">Show music</button>`);
  const before = [...tunes].join(), go = $('genres-go');
  let picked = new Set(tunes);
  go.previousElementSibling.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (!b.dataset.genre) picked.clear(); else if (!picked.delete(b.dataset.genre)) picked.add(b.dataset.genre);
    for (const x of b.parentElement.children) x.ariaPressed = x.dataset.genre ? picked.has(x.dataset.genre) : !picked.size;
  };
  go.onclick = () => { go.dataset.on = 'yes'; sheet.close(); };
  sheet.addEventListener('close', () => {
    const changed = [...picked].join() !== before;
    if (!changed && (!go.dataset.on || only === 'music')) return;
    tunes = picked; now = -1;  // deals a new set of cards
    show('music');
  }, { once: true });
}
$('page').addEventListener('click', e => {
  const t = e.target.closest('.topics button')?.dataset.theme;
  if (t === undefined) return;
  sheet.close();
  now = -1;  // deal a new set of cards, also for the category that is open already
  show(inside() ? only : '', t);
});

// ---------- search ----------
const search = new Search();
let bibleLoad = null, yearLoad = null, shown = {};
const findable = () => search.loadItems(items.filter(i => i.kind !== 'verse' && !i.day));
// The feed has only this month of Morning and Evening. Search looks through the whole year.
const loadYear = () => yearLoad ||= get('devotionals', 'devotional').then(rows => { if (!rows.length) yearLoad = null; load(rows); findable(); });
function loadSearch() {
  findable();
  bibleLoad ||= Promise.all(['data/bible.txt', 'data/stories.txt', 'data/help.json'].map(f => fetch(f).then(r => r.ok ? r.text() : Promise.reject()))).then(([t, told, help]) => {
    const known = new Set(items.filter(i => i.kind === 'verse').flatMap(i => {
      const m = /^(.+:)(\d+)(?:-(\d+))?$/.exec(i.ref);
      return m ? Array.from({ length: (m[3] || m[2]) - m[2] + 1 }, (_, n) => m[1] + (+m[2] + n)) : [];
    }));
    search.loadBible(t, known);
    search.loadStories(told);
    search.help = JSON.parse(help);
    // These talks are only for someone who looks for them, so they are not among the cards the feed picks from.
    for (const t of search.help) for (const v of t.videos) if (!all.has(v.id)) all.set(v.id, v);
  }).catch(() => { bibleLoad = null; });
  return bibleLoad;
}
function searchPage() {
  open(`<h1>Search</h1><form id="search" role="search"><input type="search" id="q" value="${esc(lastSearch)}" placeholder="Word, topic, verse or preacher" aria-label="Search" autocomplete="off" enterkeyhint="search"></form><div id="results" aria-live="polite"></div>`);
  $('q').focus();
  results();
  loadSearch().then(() => $('q') && results());
  loadYear().then(() => $('q') && results());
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
// A common story of the Bible: its name opens the first place it is told, and the other places stand beside it.
const storyRow = s => {
  const go = ref => { const p = storyPlace(ref); return `data-chapter="${esc(p.book)}|${p.chapter}|${p.from}|${p.from}"`; };
  return `<li><button type="button" ${go(s.refs[0])}><b>${esc(s.name)}</b><small>${esc(s.refs[0])}</small></button>${s.refs.length > 1 ? `<p class="also">Also in ${s.refs.slice(1).map(r => `<button type="button" ${go(r)}>${esc(r)}</button>`).join('')}</p>` : ''}</li>`;
};
function storiesPage() {
  const old = s => search.books.indexOf(storyPlace(s.refs[0]).book) < search.books.indexOf('Matthew');
  open(`<h1>Bible stories</h1>${[['Old Testament', search.stories.filter(old)], ['New Testament', search.stories.filter(s => !old(s))]].map(([name, list]) => `<h3>${name} <small>${list.length}</small></h3><ul class="stories">${list.map(storyRow).join('')}</ul>`).join('')}`);
}
const verseRow = (v, marks) => `<li><button type="button" data-chapter="${esc(v.book)}|${v.chapter}|${v.verse}|${v.verse}"><small>${esc(v.ref)}</small>${mark(v.text, marks)}</button></li>`;
const itemRow = (i, marks) => {
  const name = i.title || i.quote || (i.links && i.part), body = i.text || i.stanzas?.join(' ');
  return `<li><button type="button" data-open="${esc(i.id)}"><small>${esc(i.source)}${i.kind === 'devotional' ? `, ${esc(day(i.date))}` : ''}</small>${name ? `<b>${mark(name, marks)}</b>` : ''}${body ? `<span>${mark(around(body, marks), marks)}</span>` : ''}</button></li>`;
};
// For a word spelled wrong, the nearest one that Manna knows.
function nothing(q) {
  const near = search.nearest(q);
  return `<p>Nothing found${near ? `. Did you mean this?</p><p class="tries"><button type="button" class="more" data-try="${esc(near)}">${esc(near)}</button>` : '. Try one word, or a different spelling.'}</p>`;
}
function results() {
  const q = lastSearch.trim(), out = $('results');
  if (!q) { out.innerHTML = `<p>Try a word, a reference such as John 3:16, or a name.</p><p class="tries">${['anxiety', 'forgiveness', 'Psalm 23', 'David and Goliath', 'marriage', 'Spurgeon', 'grief'].map(t => `<button type="button" class="more" data-try="${t}">${t}</button>`).join('')}</p><p><button type="button" class="more" id="all-stories">Browse Bible stories</button></p>`; return; }
  const ready = search.verses.length, ref = search.reference(q), r = search.find(q);
  const part = (name, rows, row, first) => {
    if (!rows.length) return '';
    const n = shown[name] || first;
    return `<h3>${name} <small>${rows.length}</small></h3><ul>${rows.slice(0, n).map(x => row(x, r.marks)).join('')}</ul>${rows.length > n ? `<button type="button" class="more" data-more="${name}">Show more</button>` : ''}`;
  };
  const verses = ref ? search.chapter(ref.book, ref.chapter).filter(v => !ref.from || v.verse >= ref.from && v.verse <= ref.to) : r.bible;
  const help = ref ? [] : search.findHelp(q).map(t => ({ ...t, talks: [...t.videos.map(v => v.id), ...t.ids].map(id => all.get(id)).filter(i => i && !(taste.votes[i.id]?.v < 0)) }));
  const helpPart = help.map(t => `<h3>Help: ${esc(t.name)}</h3><p class="passages">${t.refs.map(ref => { const p = storyPlace(ref); return `<button type="button" data-chapter="${esc(p.book)}|${p.chapter}|${p.from}|${p.from}">${esc(ref)}</button>`; }).join('')}</p><ul>${t.talks.slice(0, shown.Help || 6).map(i => itemRow(i)).join('')}</ul>${t.talks.length > (shown.Help || 6) ? '<button type="button" class="more" data-more="Help">Show more</button>' : ''}`).join('');
  const stories = ref ? [] : search.findStories(q), told = shown.Stories || 3;
  const storyPart = stories.length ? `<h3>Bible stories <small>${stories.length}</small></h3><ul class="stories">${stories.slice(0, told).map(storyRow).join('')}</ul>${stories.length > told ? '<button type="button" class="more" data-more="Stories">Show more</button>' : ''}` : '';
  const found = GROUPS.map(([name, kinds]) => part(name, r.items.filter(i => kinds.includes(i.kind)), itemRow, 4)).join('');
  const wanted = i => !i.links && !(i.kind === 'music' && apart(i)) && !(taste.votes[i.id]?.v < 0) && !taste.hides(i) && (i.kind !== 'music' || !taste.adfree || !!i.audio);
  // Manna's own verse cards first, then the others from the Bible.
  const helps = (ref ? [] : search.findHelp(q)).flatMap(t => [...t.videos.map(v => v.id), ...t.ids]).map(id => all.get(id)).filter(Boolean), first = new Set(helps.map(i => i.id));
  const picked = r.items.filter(i => i.kind === 'verse'), had = new Set(picked.map(i => i.ref));
  const cardsOf = [...picked, ...verses.filter(v => !had.has(v.ref)).map(v => ({ id: `b-${v.ref}`, kind: 'verse', theme: THEMES.includes(q.toLowerCase()) ? q.toLowerCase() : 'faith', text: v.text, ref: v.ref, source: BSB.title })), ...helps, ...r.items.filter(i => i.kind !== 'verse' && !first.has(i.id))];
  scrollable = { q, lists: HUNTED.map(([type, name, kinds]) => ({ type, name, list: cardsOf.filter(i => kinds.includes(i.kind) && wanted(i)).slice(0, 60) })).filter(t => t.list.length) };
  out.innerHTML = (scrollable.lists.length ? '<p><button type="button" class="more" id="hunt">Scroll these as a feed</button></p>' : '') + (r.related.length && !ref ? `<p>Also looking for ${esc(r.related.slice(0, 6).join(', '))}.</p>` : '')
    + helpPart + storyPart + (ready ? part('Bible', verses, ref ? v => verseRow(v) : verseRow, ref ? 200 : 6) : bibleLoad ? '<p>Opening the Bible…</p>' : '<p>The Bible could not load. Check your connection and search again.</p>')
    + found || nothing(q);
}
const back = () => lastSearch ? '<button type="button" id="back" class="more">Back to search</button>' : '';
let typing;
$('page').addEventListener('input', e => { if (e.target.id === 'tongue') tongues(); if (e.target.id === 'q') { lastSearch = e.target.value; shown = {}; clearTimeout(typing); typing = setTimeout(() => $('q') && results(), 180); } });
$('page').addEventListener('submit', e => { if (!$('q')) return; e.preventDefault(); clearTimeout(typing); results(); $('q').blur(); });
$('find').onclick = searchPage;
$('page').addEventListener('click', async e => { if (e.target.id !== 'all-stories') return; await loadSearch(); if (search.stories.length) storiesPage(); else toast('The stories could not load. Check your connection.'); });
$('page').addEventListener('click', e => { if (e.target.id !== 'hunt' || !scrollable) return; sheet.close(); closeBible(); hunting(scrollable, ''); });
// With every type, they take turns, so that the feed begins with a verse and not with a video.
function hunted() {
  const one = hunt.lists.find(t => t.type === hunt.type);
  if (one) return one.list;
  const mixed = [];
  for (let n = 0; n < 60; n++) for (const { list } of hunt.lists) if (list[n]) mixed.push(list[n]);
  return mixed;
}
function hunting(what, type) {
  putAway();
  hunt = { q: what.q, lists: what.lists, type }; only = theme = '';
  chips(); restart();
}

// ---------- sheets ----------
sheet.addEventListener('close', () => { if (sheet.contains($('toast'))) document.body.append($('toast')); });
function open(html) { rest(true); sheet.className = ''; $('page').innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; }
const paras = t => t.split(/\n+/).map(p => `<p>${esc(p)}</p>`).join('');
// A verse that was saved in another Bible version on another device comes without its words, see link.js.
async function fetchWords(i) {
  const [, chapter] = /^(.+ \d+):/.exec(i.ref) || [], place = chapter && `${chapter.slice(0, chapter.lastIndexOf(' '))}|${chapter.slice(chapter.lastIndexOf(' ') + 1)}`;
  open(`<p>Opening ${esc(i.ref)}…</p>`);
  const page = $('page').firstElementChild, version = [ESV, NIV, ...SHARED, reader.version].find(v => v.title === i.source) || (await yv.versions().catch(() => [])).find(v => v.title === i.source);
  const got = version && await inVersion(i.ref, version).catch(() => null);
  if (got) { i.text = got.text; if (i.api) i.at = Date.now(); keepReader(); }
  if (!page.isConnected) return;
  if (got) readAll(i); else open(`<h2>${esc(i.ref)}</h2><p class="by">${esc(i.source)}</p>${place ? `<button type="button" class="more" data-chapter="${esc(place)}">Read the chapter</button>` : ''}`);
}
function readAll(i) {
  if (i.day) open(`<h2>${esc(i.ref)}</h2>${i.verses.map((t, k) => `<p class="line"><sup>${k + 1}</sup>${esc(t)}</p>`).join('')}<p class="by">${esc(i.source)}</p>`);
  else if (i.url) open(`<h2>${esc(i.title)}</h2><p class="by">${esc(i.source)}</p><p><a class="more" target="_blank" rel="noopener" href="${esc(i.url)}">Read today’s devotional</a></p>`);
  else if (i.kind === 'devotional') open(`${i.title ? `<h2>${esc(i.title)}</h2>${i.quote ? `<blockquote>${esc(i.quote)}</blockquote>` : ''}<p class="by">${esc(i.ref)}</p>` : i.poem ? '' : `<h2>${esc(i.quote || i.ref)}</h2>${i.quote ? `<p class="by">${esc(i.ref)}${bookOf(i) === 'quiet' ? '' : ', King James Version'}</p>` : ''}`}${i.poem ? `<p class="poem">${esc(i.text)}</p>` : paras(i.text || '')}<p class="by">${devoBy(i)}</p>`);
  else if (i.kind === 'hymn') open(`<h2>${esc(i.title)}</h2>${i.stanzas.map(s => `<p class="verse">${esc(s)}</p>`).join('')}<p class="by">${writer(i)}</p>`);
  else if (i.audio || isVideo(i)) infoPage(i);
  else if (!i.text) return fetchWords(i);
  else open(`${i.title ? `<h2>${esc(i.title)}</h2>` : ''}<p class="poem">${esc(i.text)}</p><p class="by">${isBible(i) ? '' : `${writings(i.source).length ? writer(i) : esc(i.source)}${i.ref ? ', ' : ''}`}${esc(i.ref || '')}</p>`);
  taste.enjoyed(i);
}
// 'Who Is Jesus? (Part 2 of 6)' is part 2 of the series 'who is jesus'. scripts/refresh.py keeps the parts that have left the feed.
function seriesOf(i) {
  if (i.series) return { name: i.series, key: `${i.source} ${i.series}`, n: i.no, of: i.of };  // scripts/sermons.json
  const m = i.kind === 'podcast' && /^(.+?)[\s,(:–—-]+(?:Part|Pt\.?)\s+(\d+)\b(?:\s+of\s+(\d+))?/i.exec(i.title);
  return m ? { name: m[1], key: `${i.source} ${m[1].toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`, n: +m[2], of: +(m[3] || 0) } : null;
}
// The parts in order. A show can air a series again, so of two episodes with one number the one nearest in time counts.
async function partsOf(i) {
  const mine = seriesOf(i), away = x => Math.abs(new Date(x.date) - new Date(i.date)), parts = [];
  for (const x of await get('older_podcasts', 'podcast')) if (!all.has(x.id)) all.set(x.id, x);
  for (const x of all.values()) {
    const s = seriesOf(x);
    if (s?.key === mine.key && s.of === mine.of && (!parts[s.n] || away(x) < away(parts[s.n]))) parts[s.n] = x;
  }
  parts[mine.n] = i;
  return Array.from({ length: Math.max(mine.of, parts.length - 1) }, (_, n) => parts[n + 1]);
}
async function listParts(i) {
  const list = await partsOf(i), box = $('parts');
  if (box?.dataset.of !== i.id) return;  // another page was opened meanwhile
  box.innerHTML = list.map((x, n) => {
    if (!x) return `<li class="gone"><b>Part ${n + 1}</b><small>Not in the show’s podcast feed${i.link ? `. <a target="_blank" rel="noopener" href="${esc(new URL(i.link).origin)}">Look on ${esc(new URL(i.link).hostname.replace('www.', ''))}</a>` : ''}</small></li>`;
    const part = played.part(x.id), date = x.date && new Date(x.date + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(x.series && { year: 'numeric' }) });
    return `<li><button type="button" data-part="${esc(x.id)}" ${x === i ? 'aria-current="true"' : ''} aria-label="Play part ${n + 1}">${icon(PLAY)}<span><b>${x.series ? `${n + 1}. ${esc(x.title)}` : `Part ${n + 1}`}</b><small>${esc([x === i && 'This episode', date, played.left(x.id) || (played.get(x.id)?.done ? 'Played' : mins(x.seconds))].filter(Boolean).join(', '))}</small>${part ? `<i class="part"><b style="width:${100 * part}%"></b></i>` : ''}</span></button></li>`;
  }).join('');
}
// Where a video or podcast episode comes from, and its links.
function infoPage(i) {
  keepPlace();
  const series = seriesOf(i);
  const link = (url, open) => `<p class="tries"><a class="more" target="_blank" rel="noopener" href="${esc(url)}">${open}</a><button type="button" class="more" data-copy="${esc(url)}">Copy link</button></p>`;
  const date = i.date && new Date(i.date + 'T12:00').toLocaleDateString('en-US', { dateStyle: 'long' });
  open(`<h2>${esc(i.title)}</h2><p class="by">${singer(i)}<span>${esc([i.live ? 'Live radio' : KINDS[i.kind].one, date, i.live ? '' : mins(i.seconds)].filter(Boolean).join(', '))}</span></p>${credit(i)}${i.about ? `<p>${esc(i.about)}</p>` : ''}${i.live || i.links ? '' : laterHere(i)}
    ${series ? `<h3>All parts of ${esc(series.name)}</h3><ul id="parts" data-of="${esc(i.id)}"><li>Loading…</li></ul>` : ''}
    ${isVideo(i) ? link(watch(i), 'Open in YouTube') : i.live ? `<p>Plays the station’s own live stream.</p>${link(i.link, 'Open the station’s site')}` : i.kind === 'music' ? `<p>${i.year ? `Recorded in ${i.year}. It is in the public domain and comes from the <a target="_blank" rel="noopener" href="${esc(i.from)}">National Jukebox of the Library of Congress</a>.` : licence(i)}</p>${link(i.link, 'Open the page')}`
      : `${i.link ? `<h3>Episode page</h3>${link(i.link, 'Open the page')}<h3>Audio file</h3>` : ''}${link(i.audio, 'Open the audio')}`}`);
  if (series) listParts(i);
}
// One page that stays the same, built from the cards of data/gospel.json marked for it.
function gospelPage() {
  let part;
  open('<h1>The Gospel</h1>' + items.filter(i => i.page).map(i => (i.part === part ? '' : `<h3>${esc(part = i.part)}</h3>`) + (i.links
    ? `<ul>${i.links.map(l => `<li>${l.url[0] === '#' ? `<button type="button" data-book="${esc(l.url.slice(1))}">` : `<a target="_blank" rel="noopener" href="${esc(l.url)}">`}<b>${esc(l.name)}</b><small>${esc(l.by)}</small>${l.url[0] === '#' ? '</button>' : '</a>'}</li>`).join('')}</ul>`
    : `<blockquote>${esc(i.text)}</blockquote>${isBible(i) ? `<button type="button" class="ref" data-chapter="${esc(i.ref.replace(/ (\d+):(\d+)(?:-(\d+))?$/, (_, c, a, b) => `|${c}|${a}|${b || a}`))}">${esc(i.ref)}</button>` : `<p class="by">${esc(i.source)}<span>${esc(i.ref)}</span></p>`}`)).join(''));
}
const CONTACT = 'hello@scrollmanna.com';
function aboutText() {
  return `<p>Manna helps you replace doomscrolling with spiritual food. It is for anyone who wants less negative content on their phone and is seeking to grow in their relationship with Christ.</p>
    <p>Manna is free to use. There is no account to make, no subscription and no ads of our own. Videos from YouTube can show YouTube’s ads.</p>
    <p>Scroll through Bible verses, prayers, devotionals, hymns, music, podcasts and short videos from Christian pastors, authors and artists. You can also read the whole Bible and learn what the gospel is.</p>
    <p>The name comes from Exodus 16, where God fed His people in the wilderness with manna, bread from heaven, day by day. We hope what you find here encourages you every day.</p>
    <h3>Where the words come from</h3>
    <p>Every verse names the Bible version it is taken from. Prayers come from the Bible or from historic Christian prayer books. The older books, such as Spurgeon’s, are in the public domain, and newer authors appear only in short quotes. Every prayer, quote and devotional names its author or source. Videos and podcasts play from the ministries that made them.</p>
    <h3>Contact Us</h3><p class="link">${CONTACT}</p><p class="tries"><a class="more" href="mailto:${CONTACT}">Send an email</a><button type="button" class="more" data-copy="${CONTACT}">Copy address</button></p>
    <h3>Your privacy</h3>
    <p>No account needed. Your likes and history stay on your device.</p>
    <details class="fine"><summary>Privacy details</summary>
    <p>If you link devices, our server keeps a locked copy that only your code opens.</p>
    <p>For the daily reminder we keep your notification address, time and time zone until you switch it off or leave it unused for over a year.</p>
    <p>Google Analytics measures visits and may use cookies. Our own visit count does not know who you are. API.Bible counts NLT, NKJV and CSB chapters with a random number.</p>
    <p>To stop abuse, our server keeps a scrambled form of your network address for up to a day.</p>
    <p>Videos, podcasts and Bible versions come from other services, such as YouTube, which can see your network address, as with any website.</p>
    </details>
    <details class="fine"><summary>Copyright</summary>
    <p><small>© 2026 ScrollManna. All rights reserved. Bible versions, quotes, music, videos and podcasts belong to their own publishers and authors, or are in the public domain.</small></p>
    <p><small>${esc(ESV.copyright)} <a target="_blank" rel="noopener" href="https://www.esv.org/">www.esv.org</a></small></p>
    </details>`;
}
const aboutPage = () => open(`<h1>About Manna</h1>${aboutText()}`);
// The words about giving are the person's own.
const supportPage = () => open('<h1>Support Us</h1><p>If you’ve been blessed by Manna and would like the work to continue, consider supporting us so we can keep improving it and sharing the Gospel with others.</p><p>Manna is free to use either way.</p><p><a class="more" href="https://buymeacoffee.com/scrollmanna" target="_blank" rel="noopener">Support Manna</a></p>');
// How to save Manna to this device, for Profile. Nothing once it is saved.
function installPart() {
  if (PREVIEW || inApp) return '';
  const steps = guideSteps();
  return dropdown('install-part', 'Add to home screen', `<div class="guide"><p>It opens like an app, with one tap. Free, with no account.</p>${!steps ? '<p>Look in your browser’s menu for <b>Install</b>, <b>Add to Dock</b> or <b>Add to Home screen</b>.</p>'
    : steps.length ? `<ol>${steps.map(([i, t]) => `<li><span>${t}</span>${i}</li>`).join('')}</ol>` : '<button type="button" class="more" id="install">Install</button>'}</div>`);
}
const RESOURCES = [
  ['Blue Letter Bible', 'Greek and Hebrew, commentaries, cross references', 'https://www.blueletterbible.org/'],
  ['BibleProject', 'Videos on the books and themes of the Bible', 'https://bibleproject.com/'],
  ['Desiring God', 'Sermons, articles and books, John Piper', 'https://www.desiringgod.org/'],
  ['Ligonier Ministries', 'Teaching and articles, R.C. Sproul', 'https://www.ligonier.org/'],
];
function resourcesPage() {
  open(`<h1>Resources</h1><ul>${RESOURCES.map(([name, by, url]) => `<li><a target="_blank" rel="noopener" href="${url}"><b>${name}</b><small>${by}</small></a></li>`).join('')}</ul>`);
}
// Each person's own order of the sections in the top row and the menu, and which of them to show.
function sectionsPage() {
  const arrow = (k, to) => `<button type="button" data-move="${to}" aria-label="Move ${KINDS[k].name} ${to}">${icon(to === 'up' ? '<path d="m6 15 6-6 6 6"/>' : '<path d="m6 9 6 6 6-6"/>')}</button>`;
  open(`<h1>Edit sections</h1><p>Tap an arrow to move a section. Switch it off to hide it.</p>
    <ul id="sections" class="sections"><li class="fixed"><span>For you</span><small>Always first</small></li>${taste.sections().map(k => `<li data-section="${k}">
      ${arrow(k, 'up')}${arrow(k, 'down')}<span>${KINDS[k].name}</span>
      <button type="button" class="onoff" role="switch" aria-checked="${!taste.hidden.includes(k)}" aria-label="Show ${KINDS[k].name}"><i></i></button></li>`).join('')}</ul>
    <button type="button" id="standard" class="later">Back to the standard order</button>`);
  endArrows();
}
// The first section cannot go up, and the last one cannot go down.
function endArrows() {
  const rows = [...document.querySelectorAll('[data-section]')];
  for (const b of document.querySelectorAll('[data-move]')) b.disabled = b.closest('li') === (b.dataset.move === 'up' ? rows[0] : rows.at(-1));
}
// Which daily devotionals to show: any number of them.
function booksPage() {
  const list = site => `<ul class="sections">${Object.entries(BOOKS).filter(([, b]) => !b.url === !site).map(([k, b]) => `<li><span>${esc(b.name)}<small>${esc(b.by)}</small></span>
    <button type="button" class="onoff" role="switch" data-devo="${k}" aria-checked="${taste.books.includes(k)}" aria-label="${esc(b.name)}, ${esc(b.by)}"><i></i></button></li>`).join('')}</ul>`;
  open(`<h1>Daily devotionals</h1><p>Switch on the ones you want to read each day.</p><h3>Read in Manna</h3>${list(false)}<h3>Open on their own website</h3>${list(true)}`);
}
async function keepBooks() {
  taste.books = Object.keys(BOOKS).filter(k => document.querySelector(`[data-devo=${k}]`)?.ariaChecked === 'true');
  taste.keep();
  await loadBooks();
  if (only === 'devotional') restart(); else rethink();
}
function keepSections() {
  const rows = [...document.querySelectorAll('[data-section]')];
  taste.arrange(rows.map(r => r.dataset.section), rows.filter(r => r.querySelector('.onoff').ariaChecked !== 'true').map(r => r.dataset.section));
  if (taste.hidden.includes(only) && only !== 'short') show(''); else chips();  // Shorts keep their button at the bottom
}
$('page').addEventListener('click', e => {
  const b = e.target.closest('.onoff');
  if (b) { b.ariaChecked = b.ariaChecked !== 'true'; b.dataset.devo ? keepBooks() : keepSections(); }
  if (e.target.id === 'standard') { taste.arrange([], []); chips(); sectionsPage(); }
});
$('page').addEventListener('click', e => {
  const b = e.target.closest('[data-move]'), row = b?.closest('li');
  if (!row) return;
  const up = b.dataset.move === 'up', other = up ? row.previousElementSibling : row.nextElementSibling, from = [row, other].map(r => r.getBoundingClientRect().top);
  up ? row.after(other) : row.before(other);  // the row itself stays in the page, so its button keeps the focus
  if (!still.matches) [row, other].forEach((r, n) => r.animate({ translate: [`0 ${from[n] - r.getBoundingClientRect().top}px`, '0 0'] }, { duration: 180, easing: 'ease-out' }));
  endArrows();
  if (b.disabled) row.querySelector('[data-move]:not(:disabled)')?.focus();
  keepSections();
});
// A small picture of a video, a Short or a song from YouTube, for the lists. This size of picture has no black bars above and
// below; a Short stands upright in the middle of it, and style.css shows just that part.
const small = i => i.video && !PREVIEW ? `<img class="pic${i.kind === 'short' || i.tall ? ' tall' : ''}" alt="" loading="lazy" src="https://i.ytimg.com/vi/${encodeURIComponent(i.video)}/mqdefault.jpg">` : '';
for (const what of ['load', 'error']) $('page').addEventListener(what, e => { if (e.target.matches?.('img.pic') && e.target.naturalWidth <= 120) e.target.remove(); }, true);
const nameOf = i => clip(i.title || i.quote || i.text || i.part || i.verses?.[0] || i.ref, 90);
const savedTabs = on => `<div class="two">${['Saved', 'Later', 'Playlist'].map(t => `<button type="button" data-list="${t}" ${t === on ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</div>`;
const hiddenCards = () => taste.down.map(id => all.get(id)).filter(Boolean);
// What got a thumbs down, newest first, and the YouTube channels that went with it.
function hiddenList() {
  const list = hiddenCards(), row = (what, key, name) => `<button type="button" data-${what}="${esc(key)}" aria-label="Show ${esc(name)} again">Show again</button>`;
  return `${list.length ? `<ul class="later-list">${list.map(i => `<li><button type="button" data-open="${esc(i.id)}"><small>${KINDS[i.kind].one}</small>${esc(nameOf(i))}<small>${esc(i.ref || i.source)}</small></button>${row('restore', i.id, nameOf(i))}</li>`).join('')}</ul>` : '<p>Nothing is hidden. Give a card a thumbs down and it will be listed here.</p>'}
    ${taste.blocked.length ? `<h2>Hidden channels</h2><p>A thumbs down on a Short hides its YouTube channel.</p><ul class="blocked">${taste.blocked.map(s => `<li><span>${esc(s)}</span>${row('unblock', s, s)}</li>`).join('')}</ul>` : ''}`;
}
function savedPage() {
  const list = taste.saved.map(id => all.get(id)).filter(Boolean);
  open(`${savedTabs('Saved')}${list.length ? `<ul>${list.map(i => `<li><button type="button" data-open="${esc(i.id)}">${small(i)}<small>${KINDS[i.kind].one}</small>${esc(nameOf(i))}<small>${esc(i.ref || i.source)}</small></button></li>`).join('')}</ul>` : '<p>Tap the heart on anything in the feed and it will be kept here.</p>'}`);
}
// What was put aside to watch or hear another time. It stays until it is taken off.
function laterPage() {
  const list = taste.later.map(id => all.get(id)).filter(Boolean);
  open(`${savedTabs('Later')}${list.length ? `<ul class="later-list">${list.map(i => `<li><button type="button" data-open="${esc(i.id)}">${small(i)}<small>${KINDS[i.kind].one}</small>${esc(nameOf(i))}<small>${esc([i.source, i.audio && (played.left(i.id) || mins(i.seconds))].filter(Boolean).join(', '))}</small></button><button type="button" data-done="${esc(i.id)}" aria-label="Remove ${esc(nameOf(i))}">${icon('<path d="M6 6l12 12M18 6 6 18"/>')}</button></li>`).join('')}</ul>` : '<p>Tap Later on a video, Short or podcast and it will wait for you here.</p>'}`);
}
// A tap on a song in My playlist: it plays at once, and the others follow in their order.
function playFrom(id) {
  const k = playlist().findIndex(i => i.id === id), i = playlist()[k];
  if (!i) return toast(taste.adfree ? 'Ad-free is on, so songs from YouTube do not play. You can switch it off at the top of Music.' : 'This song cannot be played.');
  sheet.close(); closeBible();
  if (hunt) { putAway(); hunt = null; }
  if (i.audio) closeSong(); else stopAudio();
  only = 'music'; theme = ''; tunes = new Set(['mine']); begin = k; chips(); restart();
  // Started within the tap itself, or a phone may keep it silent.
  if (i.audio) playAudio(i, 0, audio || spent); else { setSound(true); if (innerHeight >= ROOM) playSong(i); }
}
// My playlist, in the order it plays.
function playlistPage() {
  const list = taste.playlist.map(id => all.get(id)).filter(Boolean), arrow = (i, to) => `<button type="button" data-song="${to}" aria-label="Move ${esc(nameOf(i))} ${to}">${icon(to === 'up' ? '<path d="m6 15 6-6 6 6"/>' : '<path d="m6 9 6 6 6-6"/>')}</button>`;
  open(`${savedTabs('Playlist')}${list.length ? `<button type="button" class="more" id="play-list">Play my playlist</button><ul id="songs" class="sections">${list.map((i, n) => `<li data-id="${esc(i.id)}">
      ${arrow(i, 'up')}${arrow(i, 'down')}<span><button type="button" data-song="play">${small(i)}${esc(nameOf(i))}<small>${esc(i.source)}</small></button></span><button type="button" data-song="off" aria-label="Take ${esc(nameOf(i))} off the playlist">${icon('<path d="M6 6l12 12M18 6 6 18"/>')}</button></li>`).join('')}</ul>` : '<p>Tap Playlist on a song in Music and it will be kept here. You can then put the songs in your own order.</p>'}`);
  songEnds();
}
function songEnds() { const rows = [...document.querySelectorAll('#songs li')]; for (const b of document.querySelectorAll('#songs [data-song]')) b.disabled = b.dataset.song === 'up' && b.closest('li') === rows[0] || b.dataset.song === 'down' && b.closest('li') === rows.at(-1); }
$('page').addEventListener('click', e => {
  if (e.target.closest('#play-list')) { tunes = new Set(['mine']); begin = 0; now = -1; sheet.close(); return show('music'); }
  const b = e.target.closest('[data-song]'), row = b?.closest('li'), what = b?.dataset.song;
  if (!b) return;
  if (what === 'play') return playFrom(row.dataset.id);
  if (what === 'off') { const top = sheet.scrollTop; taste.save(all.get(row.dataset.id), taste.playlist); playlistPage(); sheet.scrollTop = top; if (listOnly()) rethink(); return; }
  const other = what === 'up' ? row.previousElementSibling : row.nextElementSibling;
  if (!other) return;
  const from = [row, other].map(r => r.getBoundingClientRect().top);
  what === 'up' ? other.before(row) : other.after(row);
  if (!still.matches) [row, other].forEach((r, n) => r.animate({ transform: [`translateY(${from[n] - r.getBoundingClientRect().top}px)`, 'none'] }, { duration: 180, easing: 'ease-out' }));
  taste.reorder([...document.querySelectorAll('#songs li')].map(l => l.dataset.id)); songEnds();
  if (b.disabled) row.querySelector('[data-song]:not(:disabled)')?.focus(); else b.focus();
  if (listOnly()) rethink();
});
// The podcasts, videos, music and Shorts that were played, newest first, with the unfinished episodes on top.
function historyList() {
  const row = ({ item: i, long }) => {
    const part = played.part(i.id);
    return `<li><button type="button" data-open="${esc(i.id)}">${small(i)}<small>${KINDS[i.kind].one}</small>${esc(nameOf(i))}<small>${esc([i.source, i.live ? 'Live radio' : played.left(i.id) || i.audio && mins(long || i.seconds)].filter(Boolean).join(', '))}</small>${part ? `<i class="part"><b style="width:${100 * part}%"></b></i>` : ''}</button></li>`;
  };
  const unfinished = played.list.filter(e => played.at(e.item.id)).slice(0, 5), rest = played.list.filter(e => !unfinished.includes(e));
  const days = new Map();
  for (const e of rest) { const d = Taste.day(new Date(e.when)); if (!days.has(d)) days.set(d, []); days.get(d).push(e); }
  const now = new Date(), called = d => d === Taste.day(now) ? 'Today' : d === Taste.day(now, 1) ? 'Yesterday' : new Date(d + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  return played.list.length
    ? `${unfinished.length ? `<h3>Continue listening</h3><ul>${unfinished.map(row).join('')}</ul>` : ''}${[...days].map(([d, list]) => `<h3>${called(d)}</h3><ul>${list.map(row).join('')}</ul>`).join('')}<button type="button" id="forget" class="later">Clear history</button>`
    : '<p>Podcasts, videos and Shorts you play will show here.</p>';
}
// The four parts of the Profile open and close where they stand. The headings inside are one step smaller.
const dropdown = (id, name, html) => `<details class="drop" id="${id}"><summary><h2>${name}</h2>${icon('<path d="m6 9.500 6 6 6-6"/>')}</summary>${html.replace(/<(\/?)h2/g, '<$1h3')}</details>`;
// Draws the Profile anew after a change, with the same parts open and at the same place.
function profileAgain(note) {
  const top = sheet.scrollTop, were = [...document.querySelectorAll('.drop[open]')].map(d => d.id);
  profilePage(note);
  for (const id of were) $(id).open = true;
  sheet.scrollTop = top;
}
function profilePage(note = '') {
  keepPlace();
  const rows = prefix => Object.entries(taste.w).filter(([k, v]) => k.startsWith(prefix) && Math.abs(v) >= .2)
    .sort((a, b) => b[1] - a[1]).map(([k, v]) => {
      const name = k.slice(prefix.length);
      return `<li><span>${esc(prefix === 'kind:' ? KINDS[name]?.name : name)}</span><i><b class="${v < 0 ? 'less' : ''}" style="width:${Math.min(100, Math.abs(v) * 20)}%"></b></i><em>${v < 0 ? 'less' : 'more'}</em></li>`;
    }).join('');
  const part = (t, p) => rows(p) ? `<h3>${t}</h3><ul class="bars">${rows(p)}</ul>` : '';
  const any = Object.keys(taste.w).length;
  const { current, longest, total, recent } = taste.streak(), days = n => `${n} ${n === 1 ? 'day' : 'days'}`;
  // The week looks ahead: at most four days that were used, then the days to come. A missed day is never shown.
  const opened = taste.days.includes(Taste.day(new Date())), back = recent.slice(0, opened ? 4 : 3).reverse();
  const week = [0, 1, 2, 3, 4, 5, 6].map(k => {
    const used = k < back.length, n = k - back.length + (opened ? 1 : 0), [y, m, day] = used ? back[k].split('-').map(Number) : [], d = used ? new Date(y, m - 1, day, 12) : new Date(), today = used ? opened && k === back.length - 1 : !n;
    if (!used) { d.setHours(12); d.setDate(d.getDate() + n); }
    return `<li class="${used ? 'used' : ''}${today ? ' today' : ''}" aria-label="${today ? 'Today' : d.toLocaleDateString('en', { weekday: 'long' })}, ${used ? 'used' : 'still to come'}"><i>${used ? icon('<path d="m6 12.500 4 4 8-9"/>') : ''}</i>${d.toLocaleDateString('en', { weekday: 'short' })}</li>`;
  }).join('');
  open(`<h1>Profile</h1><section class="streak"><p><b>${current}</b> day streak</p><ul>${week}</ul><p>Longest streak: ${days(longest)}<br>Days with Manna: ${total}</p></section>
    ${dropdown('history-part', 'History', historyList())}
    ${dropdown('likes-part', 'My likes', any ? `<p>This is what the feed has learned from your thumbs, and from what you play or read.</p>${part('Kinds', 'kind:')}${part('Topics', 'theme:')}${part('People', 'source:')}<button type="button" id="reset" class="more">Start over</button>` : '<p>Nothing yet. Give a few cards a thumbs up or down and your likes will show here.</p>')}
    ${dropdown('hidden-part', 'Hidden', hiddenList())}
    ${PREVIEW ? '' : dropdown('devices-part', 'Your other devices', devicesList('', note))}
    ${installPart()}`);
}
// ---------- one profile on several devices ----------
// See link.js. The code is made here, saved or emailed by the person, and entered on the other device.
const link = new Linked(store, { arrived });
const invitation = code => `My Manna code: ${code}

It opens my Manna profile on another phone or computer.
1. Open ${HOME}#link=${code}
2. Or open Manna, tap Profile, then "Your other devices", and enter the code. In the app on an iPhone's home screen, do it this way.

Keep this code private. Anyone who has it can see and change the profile, and a lost code cannot be restored.`;
function linkPage(code = '', note = '') {
  if (!code && sheet.open && $('devices-part')) { $('devices-part').open = true; return profileAgain(note); }
  open(`<h1>${link.code ? 'My code' : 'Move or link my profile'}</h1>${devicesList(code, note)}`);
}
function devicesList(code, note) {
  const said = `<p id="link-note" role="status">${esc(note)}</p>`;
  if (!link.code) return `<p>Your likes, saved items, playlist, history, highlights, streak and settings can come along to another phone or computer. After that, both stay the same. You need no account and no password, only a private code.</p>
    ${code ? '' : '<h2>Start on this device</h2><p>Make a code for the profile on this device. Then you can save it or email it to yourself.</p><button type="button" id="link-make" class="more">Create my code</button>'}
    <h2>${code ? 'Bring your profile here' : 'I already have a code'}</h2><p>${code ? 'Only go on if this is your own code. ' : ''}What is on this device now is kept and added to your profile.</p>
    <form id="link-form"><input type="text" id="link-code" aria-label="Your code" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(code)}"><button class="more">Use this code</button></form>${said}`;
  const when = link.now.when;
  return `<p class="code">${link.code.split('-').map(p => `<span>${p}</span>`).join('-')}</p>
    <p class="tries"><a class="more" href="mailto:?subject=${encodeURIComponent('My Manna code')}&amp;body=${encodeURIComponent(invitation(link.code))}">Email it</a><button type="button" class="more" id="link-save">Save it</button><button type="button" class="more" data-copy="${link.code}">Copy</button></p>
    <p>On your other device, open Manna and go to Profile, then “Your other devices”, and enter this code.</p>
    <p>Keep it private. Anyone who has it can see and change your profile, and we cannot restore a lost code.</p>
    <p id="link-note" role="status">${esc(note || (when ? `Up to date, ${new Date(when).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.` : 'Not sent yet.'))}</p><button type="button" class="more" id="link-now">Update now</button>
    <h2>Stop</h2><p>Unlinking leaves everything on this device. Deleting removes the copy on our server, and your other devices are then no longer linked. Each keeps what it has.</p>
    <p class="tries"><button type="button" class="more" id="link-off">Unlink this device</button><button type="button" class="more" id="link-drop">Delete the copy</button></p>`;
}
const trouble = e => e.status === 404 ? 'There is no profile with this code. Check each letter, or make a new code on your other device.' : e.status === 429 ? 'That was a bit fast. Try again in a minute.' : e.status || navigator.onLine === false || e.name === 'TypeError' ? 'Manna could not reach the server. Check your connection and try again.' : 'This did not work here. Update your browser and try again.';
async function linkDo(b, busy, act) {
  if (b.disabled) return;
  const was = b.textContent;
  b.disabled = true; b.textContent = busy;
  try { await act(); }
  catch (e) { if (e.gone) return linkPage('', 'The copy was deleted on another device. Everything is still here.'); if ($('link-note')) $('link-note').textContent = trouble(e); }
  if (b.isConnected) { b.disabled = false; b.textContent = was; }
}
$('page').addEventListener('submit', e => {
  if (e.target.id !== 'link-form') return;
  e.preventDefault();
  const code = Link.clean($('link-code').value);
  if (!code) { $('link-note').textContent = 'A code has 20 letters and digits. Check that all of it is there.'; return; }
  linkDo(e.target.querySelector('button'), 'Bringing it here…', async () => {
    try { await link.join(code); } catch (e) { if (!link.now?.n) link.leave(); throw e; }
    linkPage('', 'Your profile is here now.'); rethink();
  });
});
$('page').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b?.id === 'link-make') linkDo(b, 'Making your code…', async () => { await link.create(); protect(); linkPage('', 'Your profile is ready. Save or email the code now.'); });
  if (b?.id === 'link-now') linkDo(b, 'Updating…', async () => { await link.sync(); linkPage('', 'Everything is up to date.'); });
  if (b?.id === 'link-save') saveCode();
  if (b?.id === 'link-off') { link.leave(); linkPage('', 'This device is no longer linked.'); }
  if (b?.id === 'link-drop') {
    if (!b.dataset.sure) { b.dataset.sure = 'yes'; b.textContent = 'Tap again to delete'; return; }
    linkDo(b, 'Deleting…', async () => { await link.drop(); linkPage('', 'The copy was deleted. Everything is still on this device.'); });
  }
});
// A phone offers its own ways to save it, such as Files or Notes. Elsewhere it becomes a small text file.
async function saveCode() {
  const file = new File([invitation(link.code)], 'My Manna code.txt', { type: 'text/plain' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
// Something came from another device and stands in the browser's storage already. Now the open app takes it over.
function arrived() {
  const { recent, channels, lastKind } = taste;
  Object.assign(taste, new Taste(store), { recent, channels, lastKind, fitting: new Map() });
  played.list = new Played(store).list;
  const bible = JSON.parse(store.getItem('manna-bible') || '{}');
  if (!$('bible').hidden) for (const k of ['book', 'chapter', 'top', 'version', 'picked']) delete bible[k];  // someone is reading
  Object.assign(reader, bible); keepReader();
  for (const i of [...reader.saved, ...played.list.map(e => e.item), ...Object.values(taste.kept).map(lapse)]) if (!all.has(i.id)) all.set(i.id, i);
  const dark = store.getItem('manna-mode') === 'dark', name = store.getItem('manna-look');
  if (dark !== (document.documentElement.dataset.mode === 'dark')) setMode(dark);
  if (Object.hasOwn(LOOKS, name) && name !== look) setLook(name);
  chips();
}
function keepLinked() {
  if (!PREVIEW && link.code) link.sync().catch(e => { if (e.gone) toast('Your devices are no longer linked. Everything is still here.', null, 6000); });
}
document.addEventListener('visibilitychange', keepLinked);
addEventListener('online', keepLinked);
setInterval(() => { if (!document.hidden && link.news) keepLinked(); }, 60e3);
// The link in the email brings the code along.
let invited = '';
function invite() {
  if (!location.hash.startsWith('#link=')) return;
  invited = Link.clean(location.hash.slice(6)); history.replaceState(null, '', './');
  const show = () => { if ($('opening')) return setTimeout(show, 300); if (invited) invited === link.code ? linkPage('', 'This device is linked with this code already.') : link.code ? linkPage('', 'This device is linked with another code. Unlink it first to use the one you opened.') : linkPage(invited); invited = ''; };
  show();
}
if (!PREVIEW) { invite(); addEventListener('hashchange', invite); setTimeout(keepLinked, 4000); }
// How Manna looks and plays, apart from the Profile.
// ---------- the daily reminder ----------
// One notification a day with a verse, sent by the small server in reminder/. It knows the address the browser gives out for
// notifications, the time and the time zone. Without an address here, the reminder stays out of Settings.
const REMINDER = 'https://manna-reminder.scrollmanna.workers.dev';
let remind = { on: false, time: '08:00', sent: '' };
try { const r = JSON.parse(store?.getItem('manna-remind') || '{}'); if (/^\d\d:\d\d$/.test(r.time)) remind = { on: r.on === true, time: r.time, sent: String(r.sent || ''), at: +r.at || 0 }; } catch {}
const keepRemind = () => { try { store?.setItem('manna-remind', JSON.stringify(remind)); } catch {} };
const canRemind = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const post = async (path, body) => { const r = await fetch(REMINDER + path, body && { method: 'POST', body: JSON.stringify(body) }); if (!r.ok) throw new Error(r.status); return r.json(); };
async function subscribe() {
  const worker = await navigator.serviceWorker.ready, old = await worker.pushManager.getSubscription();
  if (old) return old;
  const { key } = await post('/key'), raw = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, c => c.charCodeAt(0)) });
}
// Tells the server the time. Also at every start, in case the phone has moved to another time zone or has a new address.
async function setReminder() {
  const { endpoint } = await subscribe(), o = { endpoint, time: remind.time, zone: Intl.DateTimeFormat().resolvedOptions().timeZone }, text = JSON.stringify(o);
  if (text === remind.sent && Date.now() - remind.at < 30 * 864e5) return;  // also once a month, or the server drops it in the end
  await post('/remind', o);
  remind.sent = text; remind.at = Date.now(); keepRemind();
}
async function stopReminder() {
  const old = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  remind.sent = ''; keepRemind();
  if (old) { await post('/stop', { endpoint: old.endpoint }).catch(() => {}); await old.unsubscribe(); }  // without an address, nothing can arrive
}
const remindNote = t => { const el = $('remind-note'); if (el) el.textContent = t; };
async function switchReminder(box) {
  remind.on = false; keepRemind();
  if (!box.checked) { remindNote('Off.'); return stopReminder().catch(() => {}); }
  const may = await Notification.requestPermission();  // the phone asks
  if (may !== 'granted') { box.checked = false; return remindNote('Notifications for Manna are switched off on this device. Allow them in its settings, then try again.'); }
  remindNote('Setting it up…');
  try { remind.on = true; await setReminder(); keepRemind(); remindNote(`You will get a verse every day at ${timeOf(remind.time)}.`); }
  catch { remind.on = box.checked = false; keepRemind(); remindNote('That did not work. Check your connection and try again.'); }
}
const timeOf = t => new Date(`2026-01-01T${t}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
// Tells the server once a day that a device opened Manna, and whether it was the first time. Nothing else goes along, and
// this device only remembers the day. Three seconds, and no robots, so that a glance by a search engine is no visitor.
async function countVisit() {
  const today = new Date().toISOString().slice(0, 10);
  if (location.origin !== 'https://scrollmanna.com' || PREVIEW || document.hidden || navigator.webdriver || /bot|crawl|spider|preview/i.test(navigator.userAgent)) return;
  try {
    const last = localStorage.getItem('manna-visit');
    if (last === today) return;
    localStorage.setItem('manna-visit', today);  // first, so that two open tabs count once
    await post('/visit', { first: !last }).catch(() => last ? localStorage.setItem('manna-visit', last) : localStorage.removeItem('manna-visit'));
  } catch {}  // a browser that keeps nothing would count again every time
}
setTimeout(countVisit, 3000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(countVisit, 3000); });
const remindBox = () => !REMINDER || PREVIEW ? '' : `<h2>Daily reminder</h2>${canRemind() ? `<label class="switch"><input type="checkbox" id="remind" ${remind.on ? 'checked' : ''}> Send me a verse every day</label>
    <label class="switch">Time <input type="time" id="remind-time" value="${remind.time}" required></label><p id="remind-note" role="status">${remind.on ? `You will get a verse every day at ${esc(timeOf(remind.time))}.` : ''}</p>`
  : `<p>${inApp ? 'This device cannot get notifications from Manna.' : 'On an iPhone, save Manna to your home screen first and open it from there. Then you can switch it on here.'}</p>`}`;
if (REMINDER && remind.on && canRemind() && !PREVIEW) setTimeout(() => { if (Notification.permission === 'granted') setReminder().catch(() => {}); }, 6000);
function artPage() {
  open(`<h1>Paintings</h1><p>All are from the Smithsonian American Art Museum, which shares them for free use (CC0). They change with the time of day.</p>${Object.entries({ morning: 'Morning', day: 'Day', evening: 'Evening', night: 'Night' }).map(([t, name]) =>
    `<h3>${name}</h3>${Object.values(ART).filter(a => a.times.split(' ')[0] === t).map(a => `<p><a target="_blank" rel="noopener" href="https://americanart.si.edu/collections/search/artwork/?id=${a.link}">${esc(a.title)}</a><br>${esc(a.by)}${a.year ? `, ${a.year}` : ''}</p>`).join('')}`).join('')}`);
}
// One still background for every card: any painting or drawing, and for a drawing its colours too.
const DRAWN = () => Object.entries(LOOKS).filter(([k]) => k !== 'paintings').flatMap(([theme, { places }]) => (Array.isArray(places) ? places.map((p, i) => [p, theme === 'plain' ? 0 : i]) : Object.entries(places).map(([p, hues]) => [p, hues[0]])).map(([place, hue]) => ({ theme, place, hue, seed: 11 })));
function stillPage() {
  const tile = (b, name) => {
    const c = sceneFor(b, b.theme), on = oneBg?.theme === b.theme && oneBg.place === b.place && oneBg.hue === b.hue;
    return `<button type="button" data-still="${b.theme}|${b.place}|${b.hue}" aria-pressed="${on}" aria-label="${esc(name)}"><i style="background:linear-gradient(${c.sky} 45%,${c.low})">${b.theme === 'plain' ? '' : drawScene(b, b.theme, 1).replace('decoding="async"', 'decoding="async" loading="lazy"')}</i></button>`;
  };
  const grid = (list) => `<div class="looks">${list.join('')}</div>`;
  const colours = oneBg && oneBg.theme !== 'paintings' ? `<h2>Colors</h2>${grid(LOOKS[oneBg.theme].colors.map((_, hue) => tile({ ...oneBg, hue }, `Color ${hue + 1}`)))}` : '';
  open(`<h1>Still background</h1><p>The one you pick stays behind every card.</p><p><button type="button" class="more" data-still="" aria-pressed="${!oneBg}">Change with every card</button></p>${colours}
    <h2>Drawings</h2>${grid(DRAWN().map((b, n) => tile(b, `Drawing ${n + 1}`)))}
    <h2>Paintings</h2>${grid(Object.entries(ART).map(([place, a], hue) => tile({ theme: 'paintings', place, hue, seed: 11 }, a.title)))}`);
}
function settingsPage() { open(`<h1>Settings</h1>${settingsList()}`); }
// Letters that are easier to read for some: kept on this device.
const FONTS = [['', 'Standard'], ['atkinson', 'Atkinson Hyperlegible'], ['opendyslexic', 'OpenDyslexic']];
function setFont(k) {
  if (FONTS.some(f => f[0] && f[0] === k)) document.documentElement.dataset.font = k; else delete document.documentElement.dataset.font;
  try { k ? store?.setItem('manna-font', k) : store?.removeItem('manna-font'); } catch {}
}
try { setFont(store?.getItem('manna-font') || ''); } catch {}
function settingsList() {
  return `<h2 id="theme">Theme</h2><div class="looks" role="radiogroup" aria-labelledby="theme">${Object.entries(LOOKS).map(([k, l]) => {
      const b = { place: Array.isArray(l.places) ? l.places[0] : Object.keys(l.places)[0], hue: 0, seed: 11 }, c = sceneFor(b, k);
      return `<label><input type="radio" name="look" value="${k}" ${k === look ? 'checked' : ''}><i style="background:linear-gradient(${c.sky} 45%,${c.low})">${drawScene(b, k)}</i>${l.name}</label>`;
    }).join('')}</div>
    <p><button type="button" class="more" id="still-too">Keep one still background</button></p>
    <p id="art-too"${look === 'paintings' ? '' : ' hidden'}><button type="button" class="more">See the list of paintings</button></p>
    <h2>Font</h2><div class="topics" role="radiogroup" aria-label="Font">${FONTS.map(([k, n]) => `<label class="switch"><input type="radio" name="font" value="${k}" ${k === (document.documentElement.dataset.font || '') ? 'checked' : ''}> <span data-sample="${k}">${n}</span></label>`).join('')}</div>
    <h2>Videos</h2><label class="switch"><input type="checkbox" id="autoplay" ${taste.autoplay ? 'checked' : ''}> Play videos automatically</label>
    <label class="switch"><input type="checkbox" id="loud" ${taste.loud ? 'checked' : ''}> Sound after first tap</label>
    <label class="switch"><input type="checkbox" id="subtitles" ${taste.subtitles ? 'checked' : ''}> Subtitles from YouTube</label>
    ${remindBox()}
    <h2>Your feed</h2><button type="button" id="books-too" class="more">Daily devotionals</button> <button type="button" id="topics-too" class="more">Topics</button>`;
}
$('page').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { open: id, chapter, more: group, try: word, copy } = b.dataset;
  if (copy) navigator.clipboard.writeText(copy).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Press and hold the text to copy'; });
  if (id) {
    const i = all.get(id);
    if (isVideo(i) || i.audio || i.links) goTo(i);
    else { const fromSearch = !!$('q'); readAll(i); if (fromSearch) $('page').insertAdjacentHTML('afterbegin', back()); }
  }
  if (chapter) { const [book, ...n] = chapter.split('|'); openBible(book, ...n.map(Number)); }
  if (planTap(b)) return;
  if (b.dataset.book) chooseChapter(b.dataset.book);
  if (b.id === 'all-books') chooseBook();
  if (group) { shown[group] = (shown[group] || 6) + 40; results(); }
  if (word) { lastSearch = $('q').value = word; shown = {}; results(); }
  if (b.dataset.unblock) { taste.unblock(b.dataset.unblock); profileAgain(); rethink(); toast(`${b.dataset.unblock} is back.`); }
  if (b.dataset.restore) { taste.restore(all.get(b.dataset.restore)); profileAgain(); rethink(); toast('It’s back.'); }
  if (b.dataset.part) {  // plays at once, unless it is playing already
    const i = all.get(b.dataset.part);
    if (onAir === i) { sheet.close(); if (audio.paused) pauseAudio(); return; }
    const c = cards[now]?.item === i ? cards[now] : goTo(i);
    if (sheet.open) sheet.close();
    if (!c.full) fill(c);
    playAudio(i);
  }
  if (b.dataset.list) ({ Saved: savedPage, Later: laterPage, Playlist: playlistPage })[b.dataset.list]();
  if (b.dataset.later) {
    const i = all.get(b.dataset.later) || song() || onAir, on = taste.save(i, taste.later);
    protect(); b.ariaPressed = on; b.textContent = on ? 'Remove from Later' : 'Save for later'; toast(on ? 'Saved for later' : 'Removed from Later');
  }
  if (b.dataset.done) {
    const i = all.get(b.dataset.done), top = sheet.scrollTop;
    taste.save(i, taste.later); laterPage(); sheet.scrollTop = top;
    const c = cards[now]; if (c?.item === i) { const l = c.el.querySelector('[data-do=later]'); if (l) l.outerHTML = laterButton(i); }
  }
  if (b.id === 'forget') { const was = played.list; stopAudio(); played.clear(); profileAgain(); toast('History cleared.', () => { played.clear(was); if (sheet.open && $('history-part')) profileAgain(); }); }
  if (b.id === 'back') searchPage();
  if (b.dataset.version) setVersion(+b.dataset.version, b.dataset.of);
  if (b.id === 'languages') languagePage();
  if (b.id === 'all-tongues') { const top = sheet.scrollTop; tongues(true); sheet.scrollTop = top; }
  if (b.dataset.language) versionPage(b.dataset.language);
  if (b.id === 'sync-now') syncTold(b);
  if (b.id === 'allow-marks') signIn();
  if (b.id === 'sign-out') { yv.signOut(); sheet.close(); drawChapter(); toast('Signed out. Your highlights stay on this device.'); }
  if (e.target.closest('#art-too button')) artPage();
  if (b.id === 'still-too') stillPage();
  if (b.dataset.still !== undefined) {
    const [theme, place, hue] = b.dataset.still.split('|'), top = sheet.scrollTop;
    setLook(theme || look, theme ? { place, hue: +hue } : null); stillPage(); sheet.scrollTop = top;
  }
  if (e.target.id === 'books-too') booksPage();
  if (e.target.id === 'reset') { taste.reset(); decks.clear(); profileAgain(); rethink(); toast('The feed has forgotten your likes'); }
});
$('page').addEventListener('change', e => { if (e.target.name === 'font') setFont(e.target.value); if (e.target.name === 'look') { setLook(e.target.value); $('art-too').hidden = look !== 'paintings'; } if (e.target.id === 'autoplay') { taste.autoplay = e.target.checked; taste.keep(); } if (e.target.id === 'subtitles') { taste.subtitles = e.target.checked; taste.keep(); subtitlesNow(); } if (e.target.id === 'loud') { taste.loud = e.target.checked; taste.keep(); setSound(taste.loud); }
  if (e.target.id === 'remind') switchReminder(e.target);
  if (e.target.id === 'remind-time' && e.target.value) { remind.time = e.target.value.slice(0, 5); keepRemind(); if (remind.on) setReminder().then(() => remindNote(`You will get a verse every day at ${timeOf(remind.time)}.`), () => remindNote('The new time could not be saved. Check your connection and try again.')); } });
$('close').onclick = () => sheet.close();
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
// Every page closes with a swipe down from its top. Further down, the same swipe scrolls.
let tug = null;
sheet.addEventListener('touchstart', e => {
  const t = e.touches[0];
  tug = e.touches.length > 1 || sheet.scrollTop > 0 || e.target.closest('input[type=search]') ? null : { x: t.clientX, y: t.clientY, at: e.timeStamp, far: 0, on: false };
}, { passive: true });
sheet.addEventListener('touchmove', e => {
  if (!tug) return;
  const dx = e.touches[0].clientX - tug.x, dy = e.touches[0].clientY - tug.y;
  if (!tug.on) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
    if (dy <= Math.abs(dx) || !e.cancelable) { tug = null; return; }
    tug.on = true;
  }
  e.preventDefault();
  tug.far = Math.max(0, dy);
  sheet.style.translate = `0 ${tug.far}px`;
}, { passive: false });
for (const type of ['touchend', 'touchcancel']) sheet.addEventListener(type, e => {
  const t = tug;
  tug = null;
  if (!t?.on) return;
  const away = type === 'touchend' && (t.far > 110 || t.far > 30 && t.far / (e.timeStamp - t.at) > .5);
  sheet.style.translate = '';
  const glide = sheet.animate({ translate: [`0 ${t.far}px`, away ? '0 100%' : '0 0'] }, { duration: still.matches ? 0 : 180, easing: 'ease-out' });
  if (away) glide.onfinish = () => sheet.close();
});
// Saved, Later and Playlist also change with a swipe to the side. The list follows the finger, the row of buttons stays.
let across = null;
const list = () => $('page').querySelectorAll('.two ~ *');
$('page').addEventListener('touchstart', e => {
  const t = e.touches[0];
  across = e.touches.length > 1 || !list().length || t.clientX < 20 || t.clientX > innerWidth - 20 ? null : { x: t.clientX, y: t.clientY, dx: 0, on: false };
}, { passive: true });
$('page').addEventListener('touchmove', e => {
  if (!across) return;
  const dx = e.touches[0].clientX - across.x, dy = e.touches[0].clientY - across.y;
  if (!across.on) {
    if (Math.hypot(dx, dy) < 10) return;
    if (Math.abs(dx) < 1.3 * Math.abs(dy) || !e.cancelable) { across = null; return; }
    across.on = true;
  }
  e.preventDefault();
  across.dx = dx;
  for (const el of list()) el.style.translate = `${dx}px 0`;
}, { passive: false });
for (const type of ['touchend', 'touchcancel']) $('page').addEventListener(type, () => {
  const t = across;
  across = null;
  if (!t?.on) return;
  const d = t.dx < 0 ? 1 : -1, here = $('page').querySelector('.two [aria-current]'), to = type === 'touchend' && Math.abs(t.dx) > 60 && (d > 0 ? here.nextElementSibling : here.previousElementSibling);
  to?.click?.();
  for (const el of list()) {
    el.style.translate = '';
    if (!still.matches) el.animate({ translate: [to ? `${d * 100}% 0` : `${t.dx}px 0`, '0 0'] }, { duration: 200, easing: 'ease-out' });
  }
});
function show(kind, about = '') {
  if (kind === 'gospel') return gospelPage();  // a page, not a feed
  const was = hunt;
  if (was) { putAway(); hunt = null; }
  else if (kind === only && about === theme && now > 0) return toTop();
  only = kind; theme = about; chips(); if (!bringBack()) restart();
  const row = $('kinds'), b = row.querySelector('[aria-pressed=true]');
  if (b) row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2;
}
$('tab-feed').onclick = () => { if (closeBible() && only !== 'short') return; show(only === 'short' ? '' : only, theme); };
$('tab-shorts').onclick = () => { if (closeBible() && only === 'short') return; show('short'); };
$('tab-bible').onclick = () => openBible();
$('tab-saved').onclick = savedPage;
$('tab-taste').onclick = () => profilePage();
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
addEventListener('keydown', e => {
  if (sheet.open || $('opening') || e.target.matches('input') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '/') { e.preventDefault(); searchPage(); return; }
  if (!$('bible').hidden) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); turnChapter(e.key === 'ArrowRight' ? 1 : -1); }
    return;
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); turn(e.key === 'ArrowRight' ? 1 : -1); return; }
  const d = { ArrowDown: 1, j: 1, PageDown: 1, ArrowUp: -1, k: -1, PageUp: -1 }[e.key];
  if (d) { e.preventDefault(); step(d); }
});

// ---------- Bible ----------
// The codes that YouVersion's Bible App uses for the 66 books, in order. 3034 is its number for the Berean Standard Bible.
const CODES = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');
const NAMES = 'Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalm|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'.split('|');
const codeOf = book => CODES[NAMES.indexOf(book)], code = (book, n) => `${codeOf(book)}.${n}`;  // JHN.3
const BSB = { id: 3034, abbr: 'BSB', title: 'Berean Standard Bible', copyright: 'Public domain' };
// The NIV comes from YouVersion; without a connection the BSB stands in.
const NIV = { id: 111, tag: 'en', abbr: 'NIV', title: 'New International Version', copyright: 'The Holy Bible, New International Version® NIV® Copyright © 1973, 1978, 1984, 2011 by Biblica, Inc.® Used by Permission of Biblica, Inc.® All rights reserved worldwide.' };
const KJV = { id: 1, abbr: 'KJV', title: 'King James Version', copyright: 'Public domain', file: 'data/kjv.txt' };
// The ESV comes from Crossway through a small server of our own, which keeps the key secret (esv/worker.js). 59 is its number in the Bible App.
const ESV = { id: 59, tag: 'en', abbr: 'ESV', title: 'English Standard Version', esv: true, copyright: 'Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. The ESV text may not be quoted in any publication made available to the public by a Creative Commons license. The ESV may not be translated in whole or in part into any other language. Users may not copy or download more than 500 verses of the ESV Bible or more than one half of any book of the ESV Bible.' };
const ESV_SERVER = 'https://manna-esv.scrollmanna.workers.dev/';
// These come from API.Bible through another small server of our own (apibible/worker.js). It allows 5,000 requests a month for everybody
// together, so they are for the Bible tab only and the feed takes the NIV. The numbers are those of the Bible App.
const SHARED = [
  { id: 116, tag: 'en', abbr: 'NLT', title: 'New Living Translation', api: true, copyright: 'Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Foundation. All rights reserved. Used by permission of Tyndale House Publishers, Carol Stream, Illinois 60188. All rights reserved.' },
  { id: 114, tag: 'en', abbr: 'NKJV', title: 'New King James Version', api: true, copyright: 'New King James Version®, Copyright© 1982, Thomas Nelson. All rights reserved.' },
  { id: 1713, tag: 'en', abbr: 'CSB', title: 'Christian Standard Bible', api: true, copyright: '© 2017 Holman Bible Publishers' }];
const API_SERVER = 'https://manna-apibible.scrollmanna.workers.dev/', FEW = 480, SOON = 13 * 864e5;  // fewer than 500 verses may be kept, and for at most 14 days
let recent = [];  // the chapters read last, so that leafing back costs no request
async function fromApiBible(version, passage) {
  const at = `${version.abbr}/${passage}`;
  let got = recent.find(c => c.at === at);
  if (!got) {
    const r = await fetch(API_SERVER + at);
    if (!r.ok) throw Object.assign(new Error(`The API.Bible server answered ${r.status}`), { status: r.status });
    const { html, copyright, token } = await r.json();
    got = { at, list: apiVerses(new DOMParser().parseFromString(html, 'text/html').body) };
    if (copyright) version.copyright = new DOMParser().parseFromString(copyright, 'text/html').body.textContent.trim();
    wasRead(token);
  }
  recent = [got, ...recent.filter(c => c !== got)];
  let n = 0;
  recent = recent.filter((c, k) => (n += c.list.length) < FEW || !k);
  return got.list;
}
// API.Bible asks to be told of every chapter that is read, so that the publishers can count them. The two numbers are random and say nothing about the reader.
let visit = '';
function wasRead(token) {
  if (!token) return;
  visit ||= [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  let device = visit;
  try { device = store.getItem('manna-count') || visit; store.setItem('manna-count', device); } catch {}
  fetch(`https://fums.api.bible/f3?${new URLSearchParams({ t: token, dId: device, sId: visit })}`, { mode: 'no-cors', referrerPolicy: 'no-referrer' }).catch(() => {});
}
// Takes only the words of each verse out of API.Bible's page, unchanged: [{ verse, text }].
function apiVerses(body) {
  const out = [], tidy = t => t.replace(/\s+/g, ' ').trim();
  let row = null, title = '';
  const walk = n => {
    if (n.nodeType === 3) { if (row) row.text += n.parentElement.closest('.nd, .sc') ? n.data.toUpperCase() : n.data; return; }
    if (n.nodeType !== 1 || n.matches('sup, script, style, .f, .x, .note')) return;
    if (n.matches('.v')) {
      const verse = parseInt(n.dataset.number, 10);
      row = out.find(r => r.verse === verse);
      if (!row) { out.push(row = { verse, text: '', ...(title && { title }) }); title = ''; }
      return;
    }
    if (n.matches('p')) {
      if (n.matches('.d')) { title = tidy(n.textContent); return; }  // the title of a psalm belongs to its first verse
      if (/^(m?[st]\d?|mt\d?|mte\d?|imt\d?|m?r|sr|sp|qa|cl|cp|cd|h|ib|ip|b)$/.test(n.className)) return;  // headings, which are not part of the text
      if (row) row.text += ' ';
    }
    n.childNodes.forEach(walk);
  };
  walk(body);
  for (const r of out) r.text = tidy(`${r.title || ''} ${r.text}`);
  return out.filter(r => r.text);
}
// The words of a saved verse may stay for 14 days. After that they are fetched again when someone opens it.
const lapse = i => { if (i.api && !(Date.now() - i.at < SOON)) delete i.text; return i; };
// Crossway allows at most half a book on a page. These chapters are longer than that and come in parts: [verses, at most at once].
const HALVES = { 'OBA.1': [21, 10], 'HAG.2': [23, 19], 'PHM.1': [25, 12], '2JN.1': [13, 6], '3JN.1': [15, 7], 'JUD.1': [25, 12] };
function parts(version, passage) {
  const [n, most] = version.esv && HALVES[passage] || [];
  if (!n) return [];
  const size = Math.ceil(n / Math.ceil(n / most)), out = [];
  for (let v = 1; v <= n; v += size) out.push([v, Math.min(n, v + size - 1)]);
  return out;
}
async function fromCrossway(passage) {
  const r = await fetch(ESV_SERVER + passage);
  if (!r.ok) throw Object.assign(new Error(`The ESV server answered ${r.status}`), { status: r.status });
  return crossway(new DOMParser().parseFromString(await r.text(), 'text/html').body, +passage.split('.')[2]?.split('-')[0] || 1);
}
// Takes only the words of each verse out of Crossway's page, unchanged: [{ verse, text }]. A verse number is a <b> whose id holds it, such as v43011035-1.
function crossway(body, first) {
  const out = [], tidy = t => t.replace(/\s+/g, ' ').trim();
  let row = null, title = '', notes = [];
  const begin = verse => { row = out.find(r => r.verse === verse); if (!row) { out.push(row = { verse, text: '', ...(title && { title }), ...(notes.length && { notes }) }); title = ''; notes = []; } };
  const walk = n => {
    if (n.nodeType === 3) { if (!row && n.data.trim()) begin(first); if (row) row.text += n.parentElement.closest('.divine-name') ? n.data.toUpperCase() : n.data; return; }
    if (n.nodeType !== 1 || n.matches('sup, .footnote, .footnotes, .extra_text, .copyright, .audio, script, style')) return;
    const verse = /^v\d{5}(\d{3})\b/.exec(n.id);
    if (n.matches('b, .verse-num, .chapter-num') && (verse || n.matches('.verse-num, .chapter-num'))) return begin(+(verse?.[1] || n.textContent.match(/\d+/g)?.at(-1) || first));
    if (/^H\d$/.test(n.tagName)) {  // the title of a psalm belongs to its first verse; a remark in brackets is about old manuscripts
      const t = tidy(n.textContent);
      if (n.matches('.psalm-title')) title = t; else if (t.startsWith('[')) notes.push(t);
      return;
    }
    const block = /^(DIV|P|BR|SECTION|BLOCKQUOTE)$/.test(n.tagName);
    if (block && row) row.text += ' ';
    for (const c of n.childNodes) walk(c);
    if (block && row) row.text += ' ';
  };
  walk(body);
  for (const r of out) r.text = tidy(`${r.title || ''} ${r.text}`);
  return out.filter(r => r.text);
}
// Crossway allows at most 500 verses, or half of a book, to be kept. True, with a word about it, if saving this verse would go over that.
function tooMany(i) {
  if (i.abbr !== ESV.abbr || taste.saved.includes(i.id)) return false;
  const count = {}, books = {};
  for (const { ref } of [i, ...taste.saved.map(id => all.get(id)).filter(s => s?.abbr === ESV.abbr)]) {
    const [, book, list] = /^(.+) \d+:(.+)$/.exec(ref), n = list.split(', ').reduce((n, p) => { const [a, b = a] = p.split('-'); return n + (b - a) + 1; }, 0);
    count[book] = (count[book] || 0) + n;
  }
  for (const v of search.verses) books[v.book] = (books[v.book] || 0) + 1;
  if (Object.values(count).reduce((a, b) => a + b) <= 500 && !Object.entries(count).some(([b, n]) => n > books[b] / 2)) return false;
  toast('The ESV allows only so many saved verses. Remove some first, or save this one in another version.');
  return true;
}
// Blue Letter Bible has its own codes for some books. It does not carry the Berean Standard Bible, so links open the King James Version.
const BLB = { RUT: 'rth', EZK: 'eze', JOL: 'joe', NAM: 'nah', MRK: 'mar', PHP: 'phl', '1JN': '1jo', '2JN': '2jo', '3JN': '3jo', JUD: 'jde' };
const blueLetter = (book, n, verse = 1) => { const c = codeOf(book); return `https://www.blueletterbible.org/kjv/${BLB[c] || c.toLowerCase()}/${n}/${verse}/`; };
// Well-known versions that Manna may not show itself unless the publisher allows it. They open at the same place in the Bible App.
const ELSEWHERE = [[111, 'NIV', 'New International Version'], [116, 'NLT', 'New Living Translation'], [114, 'NKJV', 'New King James Version'], [1713, 'CSB', 'Christian Standard Bible'], [2692, 'NASB2020', 'New American Standard Bible'], [1588, 'AMP', 'Amplified Bible']];
const files = {};  // versions that come with the app: { 'data/kjv.txt': Map of chapter -> verses }
const fromFile = async (f, book, n) => {
  files[f] ||= fetch(f).then(r => r.ok ? r.text() : Promise.reject(new Error(r.status))).then(t => {
    const out = new Map();
    for (const l of t.trimEnd().split('\n')) { const [, c, v, text] = /^(.+):(\d+)\t(.*)$/.exec(l); if (!out.has(c)) out.set(c, []); out.get(c).push({ verse: +v, text }); }
    return out;
  }).catch(e => { delete files[f]; throw e; });
  return (await files[f]).get(`${book} ${n}`) || [];
};
const COLORS = { ffec5b: 'Yellow', b4ffc1: 'Green', bbf4ff: 'Blue', ffdca7: 'Orange', ffcff8: 'Pink', dfdcff: 'Purple' };  // the Bible App's own
const reader = { book: 'John', chapter: 1, size: 19, saved: [], version: BSB };
try { Object.assign(reader, JSON.parse(store?.getItem('manna-bible') || '{}')); } catch {}
if (!Array.isArray(reader.quiet)) reader.quiet = [];  // commentary writers switched off
if (!reader.plans || typeof reader.plans !== 'object') reader.plans = {};  // the reading plans started: { id: { done: [day numbers] } }
reader.saved = Array.isArray(reader.saved) ? reader.saved.filter(proper).map(lapse) : [];
if (!Number.isInteger(reader.version?.id) || reader.version.file && reader.version.file !== KJV.file) reader.version = BSB;
// Whoever read or highlighted in a version before the NIV became the first one stays with it.
reader.picked ??= reader.version.id !== BSB.id || Object.keys(reader.colors || {}).some(k => k.startsWith(BSB.id + '/')) || !!reader.marks;
if (reader.wanted?.id) reader.version = reader.wanted;
delete reader.wanted;
const keepReader = () => { try { store?.setItem('manna-bible', JSON.stringify(reader)); } catch {} };
// Someone new starts with the BSB, which is built in: YouVersion allows only so many requests for everybody together. Whoever was
// here before, without picking a version, keeps the NIV.
if (!reader.picked) { reader.version = cameBefore ? NIV : BSB; reader.picked = true; keepReader(); }
const yv = new YouVersion(store), marks = new Marks(reader, yv, keepReader);
let rows = [];  // the verses on the page
for (const i of reader.saved) all.set(i.id, i);
let picked = new Set();
const yvStart = PREVIEW ? Promise.resolve() : yv.start(), yvReady = Promise.race([yvStart, new Promise(r => setTimeout(r, 1500))]);
yvStart.then(ok => { if (ok && !$('bible').hidden && !$('account') && $('bible').scrollTop < 200) drawChapter(); });  // it came late
const shelf = book => reader.version.shelf?.[codeOf(book)];  // what another version has for a book
const chaptersIn = book => shelf(book)?.[1] || search.verses.reduce((n, v) => v.book === book ? Math.max(n, v.chapter) : n, 0);
const niceBook = book => shelf(book)?.[0] || (book === 'Psalm' ? 'Psalms' : book);
const inBook = book => shelf(book) ? niceBook(book) : book;  // Psalm 23, but the book of Psalms

async function openBible(book, n, from = 0, to = from) {
  const same = !book, box = $('bible');
  if (sheet.open) sheet.close();
  if (cards[now]) { clearTimeout(cards[now].timer); stopVideo(cards[now]); }
  if (!box.hidden && same) return chooseBook();
  box.hidden = false; $('window').inert = $('top').inert = true; tabs(); drawAir();
  if (!search.verses.length) {
    $('where').textContent = 'Bible'; $('chapter').innerHTML = '<p>Opening the Bible…</p>';
    await loadSearch();
    if (!search.verses.length) { $('chapter').innerHTML = '<p>The Bible could not load. Check your connection and tap Bible again.</p>'; return; }
  }
  if (!search.books.includes(reader.book)) Object.assign(reader, { book: 'John', chapter: 1 });
  if (!search.chapter(reader.book, reader.chapter).length && !(reader.chapter <= chaptersIn(reader.book) && reader.chapter > 0)) reader.chapter = 1;
  if (reader.marks) {  // highlights from before there were colours and versions
    const old = reader.marks.map(m => m.match(/^(.+) (\d+):(\d+)$/)).filter(Boolean).map(([, b, c, v]) => `${code(b, c)}.${v}`);
    delete reader.marks;
    marks.set(BSB.id, old, 'ffec5b');
  }
  if (!same) { reader.book = book; reader.chapter = n; reader.top = 0; }
  yvReady.then(() => { if (!box.hidden) drawChapter(from, to); });
  box.focus({ preventScroll: true });
}
// Goes back to the feed. True if the Bible was open.
function closeBible() {
  if ($('bible').hidden) return false;
  $('bible').hidden = true; $('window').inert = $('top').inert = false; drawAir();
  pick(); tabs();
  const c = cards[now];
  tube.back = tube.small;
  if (c && isVideo(c.item) && taste.autoplay && !PREVIEW) startVideo(c, true);
  return true;
}
let drawing = 0, part = 0, partOf = '';  // part: which part of a chapter that comes in parts
const footnotes = rows => { const all = rows.flatMap(r => (r.notes || []).map(n => `<li>${r.verse}: ${esc(n)}</li>`)); return all.length ? `<div class="notes" dir="auto"><b>Footnotes</b><ul>${all.join('')}</ul></div>` : ''; };
// The Berean Standard Bible's own section headings, see scripts/build_headings.py. Other versions' words are shown without them.
let headingsLoad = null;
const headings = () => headingsLoad ||= fetch('data/headings.txt').then(r => r.ok ? r.text() : Promise.reject()).then(t => new Map(t.split('\n').map(l => l.split('\t'))))
  .catch(() => { headingsLoad = null; return new Map(); });
async function drawChapter(from = 0, to = 0, instead = '') {  // instead: why the BSB stands in for the version that was picked
  if (!instead && reader.wanted) { reader.version = reader.wanted; delete reader.wanted; }
  if (tape && tape.of !== hereNow()) stopTape();
  const { book, chapter: n, version } = reader, next = nextChapter(1), turn = ++drawing, top = reader.top || 0;
  document.documentElement.style.setProperty('--read', reader.size + 'px');
  $('where').textContent = `${niceBook(book)} ${n}`; $('where').ariaLabel = `${niceBook(book)} ${n}, choose a book and chapter`;
  $('bar').querySelector('[data-turn="-1"]').disabled = !nextChapter(-1);
  $('bar').querySelector('[data-turn="1"]').disabled = !next;
  const head = `${from && lastSearch ? '<p><button type="button" class="more" id="results-back">Back to search</button></p>' : ''}<h1 dir="auto">${esc(inBook(book))} ${n}</h1>
    <p class="how"><button type="button" id="listen" hidden></button><button type="button" id="version" aria-label="Version: ${esc(version.abbr)}, ${esc(version.title)}. Change">Version: ${esc(version.abbr)}</button><button type="button" id="plans">${activePlans().length ? 'My plan' : 'Reading plans'}</button>${yv.key ? `<button type="button" id="account">${yv.user ? 'YouVersion account' : 'Sign in with YouVersion'}</button>` : ''}</p>`;
  const planned = planFoot(book, n), before = nextChapter(-1), end = `${planned}<div class="end"><button type="button" class="more" id="read-mark"></button></div><div class="end">${before ? `<button type="button" class="more" data-turn="-1">← ${esc(niceBook(before[0]))} ${before[1]}</button>` : ''}${next && !planned.includes(`data-read="${esc(next[0])}|${next[1]}|`) ? `<button type="button" class="more" data-turn="1">${esc(niceBook(next[0]))} ${next[1]} →</button>` : ''}</div><div class="end"><a class="more" target="_blank" rel="noopener" href="${esc(blueLetter(book, n))}">Study in Blue Letter Bible</a></div><small>${esc(version.title)}. ${PUBLISHERS.reduce((t, [name, , url]) => t.replace(name, w => `<a target="_blank" rel="noopener" href="${url}">${w}</a>`), esc(version.copyright))}${version.api ? ` The text comes from ${VIA}.` : ''}</small>`;
  const pieces = parts(version, code(book, n));
  if (from) part = Math.max(0, pieces.findIndex(([a, b]) => from >= a && from <= b)); else if (partOf !== hereNow()) part = 0;
  partOf = hereNow();
  const more = pieces.map(([a, b], k) => k === part ? '' : `<button type="button" class="more" data-part="${k}">Verses ${a} to ${b}</button>`).join('');
  rows = version.id === BSB.id ? search.chapter(book, n) : [];
  pick(); keepReader();
  if (version.id !== BSB.id) {
    $('chapter').innerHTML = `${head}<p>Opening ${esc(version.abbr)}…</p>`; $('bible').scrollTop = 0;
    let why = '', broken = false;
    if (version.books && !version.books.includes(codeOf(book))) why = `${version.title} does not include ${niceBook(book)}.`;
    else try { const got = version.file ? await fromFile(version.file, book, n) : version.api ? await fromApiBible(version, code(book, n)) : version.esv ? await fromCrossway(code(book, n) + (pieces.length ? '.' + pieces[part].join('-') : '')) : await yv.chapter(version.id, code(book, n)); if (turn !== drawing) return; rows = got; }
    catch (e) { broken = ![403, 404].includes(e.status); why = version.api && e.status === 429 ? `Manna has reached its limit for the ${version.abbr} for now, so this is the ${BSB.title}.` : e.status === 403 ? `${version.title} is not open to this app.` : e.status === 404 ? `${version.title} does not include this chapter.` : `The ${version.abbr} could not load just now${e.status ? ` (${version.esv ? 'Crossway' : version.api ? 'API.Bible' : 'YouVersion'}, ${e.status})` : ''}, so this is the ${BSB.title}.`; }
    if (turn !== drawing) return;
    if (!rows.length && broken) { reader.wanted = version; reader.version = BSB; reader.top = top; return drawChapter(from, to, why); }
    if (!rows.length) { stopTape(); $('chapter').innerHTML = `${head}<p>${esc(why || 'This chapter is empty in this version.')}</p><p><button type="button" class="more" data-version="${BSB.id}">Read it in the ${BSB.title}</button></p>${end}`; return; }
  }
  const titled = version.id === BSB.id ? await headings() : null;
  if (turn !== drawing) return;
  const title = v => { const t = titled?.get(`${book} ${n}:${v.verse}`); return t ? t.split(' / ').map(x => `<h2 class="section">${esc(x)}</h2>`).join('') : ''; };
  $('chapter').innerHTML = head + (instead && `<p class="instead">${esc(instead)} <button type="button" class="info" id="once-more">Try again</button></p>`)
    + rows.map(v => title(v) + `<p class="line${v.verse >= from && v.verse <= to ? ' marked' : ''}" data-verse="${v.verse}" role="button" tabindex="0" aria-pressed="false" lang="${esc(version.tag || 'en')}" dir="auto"><sup>${v.verse}</sup>${esc(v.text)}</p>`).join('') + footnotes(rows) + (more && `<div class="end">${more}</div>`) + end;
  paint(); offerTape(); readButton();
  if (seen.of !== hereNow()) seen = { of: hereNow(), at: Date.now(), by: false };
  clearTimeout(readSoon); readSoon = setTimeout(seeEnd, Math.max(0, seen.at + 20e3 - Date.now()) + 100);
  const at = from && $('chapter').querySelector(`[data-verse="${from}"]`);
  if (at) at.scrollIntoView({ block: 'center' }); else $('bible').scrollTop = top;
  syncMarks();
}
function paint() {
  for (const p of $('chapter').querySelectorAll('.line')) {
    const c = marks.color(reader.version.id, `${code(reader.book, reader.chapter)}.${p.dataset.verse}`);
    p.classList.toggle('colored', !!c);
    p.style.backgroundColor = c ? `#${c}` : '';
    // A dark colour, set in another app, needs light letters.
    p.style.color = c && [0, 2, 4].reduce((s, i, k) => s + parseInt(c.slice(i, i + 2), 16) * [.299, .587, .114][k], 0) < 110 ? '#fff' : '';
  }
}
// ---------- listening to the Bible ----------
// A recording of the version on the page, from YouVersion. It goes on with the next chapter by itself.
let tape = null, handled = 0;
const hereNow = () => `${reader.version.id}/${code(reader.book, reader.chapter)}`;
// An iPhone only plays sound that starts right at the tap. This moment of silence holds the place while the recording is looked up.
const SILENCE = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';
async function canListen(version, book) {
  const part = version.id === BSB.id || version.id === WEB || version.esv ? 'full' : version.file || version.api ? '' : await yv.recorded(version.id).catch(() => '');
  return part === 'new_testament' ? search.books.indexOf(book) > 38 : part === 'old_testament' ? search.books.indexOf(book) < 39 : !!part;
}
async function offerTape() {
  const of = hereNow(), can = await canListen(reader.version, reader.book);
  if (of === hereNow() && $('listen')) { $('listen').hidden = !can; tapeIcon(); }
}
// The Berean Standard Bible has more readers than YouVersion's one: their recordings are public domain (CC0) and come from
// openbible.com. They have no verse times, so no verse is marked while they read. [name, what ends the file's name]
const WEB = 206;
const READERS = { souer: ['Bob Souer', ''], hays: ['Barry Hays', '_H'], gilbert: ['Jordan Gilbert', '_G'] };
const voiceOf = version => { const v = reader.voice?.[version.id]; return version.id === BSB.id && (Object.hasOwn(READERS, v) || !yv.key) ? (Object.hasOwn(READERS, v) ? v : 'souer') : v; };
async function recording(version, book, chapter) {
  const who = voiceOf(version), passage = code(book, chapter);
  if (version.esv) {  // Crossway's own recording, through Manna's ESV server
    const pieces = parts(version, passage), r = await fetch(`${ESV_SERVER}audio/${passage}${pieces.length ? '.' + pieces[part].join('-') : ''}`);
    if (!r.ok) throw Object.assign(new Error(`The ESV server answered ${r.status}`), { status: r.status });
    return { url: (await r.json()).url, title: 'English Standard Version', copyright: 'Audio from Crossway', timings: [] };
  }
  // The World English Bible: David Williams reads all of it, YouVersion's recording only the New Testament.
  if (version.id === WEB && (who === 'williams' || search.books.indexOf(book) < 39)) return { url: `https://archive.org/download/whetstone-web-david-williams/${passage.replace('.', '_').replace(/_(\d+)$/, (m, c) => `_${c.padStart(3, '0')}`)}.mp3`, title: 'World English Bible, read by David Williams', copyright: 'Public domain, David Williams', timings: [] };
  if (version.id !== BSB.id || !Object.hasOwn(READERS, who)) return yv.spoken(version.id, passage, who);
  const [name, end] = READERS[who], [b] = passage.split('.'), n = String(search.books.indexOf(book) + 1).padStart(2, '0');
  const short = b.replace(/[A-Z]/g, (c, k) => k && /[A-Z]/.test(b[k - 1]) ? c.toLowerCase() : c);  // JHN is Jhn, 1SA is 1Sa
  return { url: `https://openbible.com/audio/${who}/BSB_${n}_${short}_${String(chapter).padStart(3, '0')}${end}.mp3`, title: `Berean Standard Bible, read by ${name}`, copyright: 'Public domain (CC0), openbible.com', timings: [] };
}
// Who reads, and whether the page moves along.
async function voicePage() {
  const version = reader.version;
  open('<h1>Voice</h1><p id="voices">Loading…</p>');
  const old = version.id === WEB && search.books.indexOf(reader.book) < 39;  // only David Williams reads this half
  const theirs = yv.key && !version.esv && !old ? await yv.voices(version.id).catch(() => []) : [];
  if (!$('voices')) return;
  const list = [...theirs.map((t, k) => [t.stable_id || t.id, t.title + (t.dramatized ? ' (drama)' : ''), k ? '' : 'Marks each verse']), ...(version.id === BSB.id ? Object.entries(READERS).map(([k, [name]]) => [k, name, '']) : []), ...(version.id === WEB ? [['williams', 'David Williams', '']] : [])];
  const now = voiceOf(version) || list[0]?.[0];
  $('voices').outerHTML = `<ul class="voices">${list.map(([k, name, note]) => `<li><button type="button" data-voice-of="${esc(k)}" aria-pressed="${k === now}">${esc(name)}${note && `<small>${note}</small>`}</button></li>`).join('') || `<li>${version.esv ? 'The ESV is read by Crossway’s own recording.' : 'No recording for this version.'}</li>`}</ul>
    <label class="switch"><input type="checkbox" id="autoscroll" ${reader.still ? '' : 'checked'}> Scroll the page as it reads</label>`;
}
$('page').addEventListener('click', e => {
  const b = e.target.closest('[data-voice-of]');
  if (!b) return;
  reader.voice = { ...reader.voice, [reader.version.id]: b.dataset.voiceOf }; keepReader(); sheet.close();
  if (tape) { $('tape-by')?.remove(); tape.a.pause(); loadTape(); }
});
$('page').addEventListener('change', e => { if (e.target.id === 'autoscroll') { reader.still = !e.target.checked; keepReader(); } });
function tapeIcon() {
  const on = tape && !tape.a.paused;
  showTape();
  $('tape-play').innerHTML = icon(on ? PAUSE : PLAY); $('tape-play').ariaLabel = on ? 'Pause' : 'Play';
  if ($('listen')) $('listen').innerHTML = `${icon(on ? PAUSE : PLAY)}${on ? 'Pause' : 'Listen'}`;
}
// How fast the Bible is read, kept for next time. A new recording starts at the default rate, so both are set.
const SPEEDS = [1, 1.25, 1.5, 2, 0.75];
function paceTape() {
  const speed = SPEEDS.includes(reader.speed) ? reader.speed : 1;
  $('air-speed').textContent = `${speed}×`; $('air-speed').ariaLabel = `Reading speed ${speed} times. Change`;
  if (tape) tape.a.defaultPlaybackRate = tape.a.playbackRate = speed;
}
function fasterTape() { reader.speed = SPEEDS[(SPEEDS.indexOf(reader.speed || 1) + 1) % SPEEDS.length]; keepReader(); paceTape(); }
function skipTape(s) { if (tape?.url && tape.a.duration) { tape.a.currentTime = Math.max(0, Math.min(tape.a.duration - .5, tape.a.currentTime + s)); follow(); } }
// A chapter back or on. Back first starts this one over, like a song.
async function hopTape(d) {
  const t = tape;
  if (d > 0) return nextTape();
  if (t.a.currentTime > 3) return skipTape(-t.a.currentTime);
  if (part > 0) { part--; reader.top = 0; drawChapter(); return loadTape(); }
  const to = nextChapter(-1);
  if (!to || !await canListen(reader.version, to[0]) || tape !== t) return;
  [reader.book, reader.chapter] = to; reader.top = 0;
  t.of = hereNow();
  drawChapter(); loadTape(); drawAir();
}
function playTape() {
  if (tape) { tape.a.paused ? tape.a.play().catch(() => {}) : tape.a.pause(); return; }
  stopAudio();
  const a = new Audio(SILENCE);
  tape = { a };
  a.play().catch(() => {});
  a.onplay = () => { if (sound) setSound(false); tapeIcon(); drawAir(); }; a.onpause = tapeIcon;
  a.onended = () => { if (tape?.a !== a || !tape.url) return; if (lastPart()) markRead(reader.book, reader.chapter); nextTape(); };
  a.ontimeupdate = () => tape?.a === a && tape.url && follow();
  a.onerror = () => { if (tape?.a === a && tape.url) tape.again ? stopTape('The recording could not play. Check your connection.') : loadTape(a.currentTime, true); };  // its address may be too old
  $('tape').hidden = false;
  paceTape();
  loadTape();
  drawAir();
}
async function loadTape(at = 0, again = false) {
  const t = tape, of = t.of = hereNow(), { version, book, chapter } = reader;
  t.url = ''; t.again = again;
  $('tape').querySelector('input').value = 0; $('tape').querySelector('output').textContent = at ? clock(at) : 'Loading';
  try {
    const got = await recording(version, book, chapter);
    if (tape !== t || t.of !== of) return;
    Object.assign(t, got);
    t.a.src = got.url;
    paceTape();
    if (at) t.a.addEventListener('loadedmetadata', () => { t.a.currentTime = at; }, { once: true });
    t.a.play().catch(e => { if (e.name === 'NotAllowedError' && tape === t) tapeIcon(); });
    const about = $('chapter').querySelector('small');
    if (about && !$('tape-by')) about.insertAdjacentHTML('beforeend', `<span id="tape-by">Recording: ${esc(got.title)}. ${esc(got.copyright)}</span>`);
    if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: `${inBook(book)} ${chapter}`, artist: version.title, album: 'Manna', artwork: [{ src: 'icons/icon-192.png', sizes: '192x192' }] });
  } catch (e) {
    if (tape === t && t.of === of) stopTape(e.status === 404 ? 'There is no recording of this chapter.' : e.status === 429 ? `YouVersion is taking a break from requests. Try again in ${Math.max(1, Math.ceil(yv.resting() / 60e3))} minutes.` : 'The recording could not load. Check your connection.');
  }
}
async function nextTape() {
  const t = tape, pieces = parts(reader.version, code(reader.book, reader.chapter));
  // Six short books come in two parts in the ESV: the second follows the first.
  if (part + 1 < pieces.length) { part++; reader.top = 0; drawChapter(); return loadTape(); }
  const to = nextChapter(1);
  if (!to || !await canListen(reader.version, to[0])) return stopTape();
  if (tape !== t) return;
  [reader.book, reader.chapter] = to; reader.top = 0;
  t.of = hereNow();
  drawChapter(); loadTape(); drawAir();
}
function stopTape(why) {
  if (!tape) return;
  const { a } = tape;
  tape = null;
  a.pause(); a.removeAttribute('src');
  $('tape').hidden = true; drawAir();
  for (const p of $('chapter').querySelectorAll('.spoken')) p.classList.remove('spoken');
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  tapeIcon();
  if (why) toast(why);
}
// Marks the verse that is being read, and keeps it in view unless the person has just scrolled.
// Only some recordings say when each verse is read. For the others it is judged from the length of the verses, so the mark
// can run a little ahead or behind.
function judged(lines, part) {
  const sizes = [...lines].map(p => p.textContent.length), lead = 40;  // the reader names the chapter first
  let at = part * (lead + sizes.reduce((a, b) => a + b, 0)) - lead, k = 0;
  while (k < sizes.length - 1 && at >= sizes[k]) at -= sizes[k++];
  return at < 0 ? null : lines[k];
}
function follow() {
  showTape();
  const { a, timings, url } = tape, bar = $('tape').querySelector('input');
  if (a.duration) { bar.value = 1000 * a.currentTime / a.duration; $('tape').querySelector('output').textContent = clock(a.currentTime); }
  if (tape.again && a.currentTime > 30 && !a.paused) tape.again = false;
  const spoken = timings.filter(([, , from, to]) => a.currentTime >= from && a.currentTime < to);
  const lines = $('chapter').querySelectorAll('.line'), guess = !timings.length && url && a.duration ? judged(lines, a.currentTime / a.duration) : null;
  for (const p of lines) {
    const on = p === guess || spoken.some(([from, to]) => +p.dataset.verse >= from && +p.dataset.verse <= to);
    if (on === p.classList.contains('spoken')) continue;
    p.classList.toggle('spoken', on);
    if (!on || a.paused || picked.size || reader.still || Date.now() - handled < 6000) continue;
    p.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
  }
}
$('tape').querySelector('input').oninput = e => { if (tape?.url && tape.a.duration) { tape.a.currentTime = tape.a.duration * e.target.value / 1000; follow(); } };
for (const t of ['touchmove', 'wheel', 'keydown']) $('bible').addEventListener(t, () => { handled = Date.now(); }, { passive: true });

let told = false, syncing, unsynced = null;  // unsynced: why the last sync did not work
const synced = {};  // chapter -> when, so that leafing through the Bible does not use up YouVersion's requests
const syncable = () => !!yv.key && !!yv.user && !marks.closed.has(reader.version.id);
const waiting = () => Object.keys(reader.queue).some(k => k.startsWith(`${reader.version.id}/`));
function saySync() {
  const b = $('account');
  if (!b || !yv.user) return;
  b.dataset.allow = unsynced === 403 ? 'yes' : '';
  b.textContent = !syncable() ? `${reader.version.abbr} highlights stay in Manna` : unsynced === 401 ? 'Sign in with YouVersion' : unsynced === 403 ? 'Allow highlights in YouVersion' : unsynced ? 'Highlights will sync later' : 'Highlights synced';
}
function syncMarks(wait = 60e3) {
  clearTimeout(syncing);
  if (!syncable()) return saySync();
  const k = `${reader.version.id}/${code(reader.book, reader.chapter)}`;
  if (Date.now() - synced[k] < wait && !waiting()) return saySync();
  syncing = setTimeout(syncNow, 1500, k);
}
async function syncNow(k) {
  const { version, book, chapter } = reader;
  try {
    await marks.sync(version.id, code(book, chapter));
    told = false; unsynced = null; synced[k] = Date.now();
    if (reader.version.id === version.id && reader.book === book && reader.chapter === chapter) { paint(); saySync(); }
  } catch (e) {
    unsynced = e.closed ? null : e.status || 1; saySync();
    if (e.closed) return;
    if ($('account') && unsynced === 401) $('account').textContent = 'Sign in with YouVersion';
    if (told || ![401, 403].includes(e.status)) return;
    told = true;
    toast(e.status === 401 ? 'Please sign in to YouVersion again' : 'YouVersion has not allowed Manna to use your highlights');
  }
}
const syncAgain = () => { if (!$('bible').hidden && search.verses.length) syncMarks(5e3); };
addEventListener('online', syncAgain);
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncAgain(); });  // back from the Bible App
const signIn = () => yv.signIn(location.href.startsWith(HOME) && yv.back || new URL('signin.html', location.href.split('#')[0]).href).catch(() => toast('Sign-in could not start. Try again.'));
function accountPage(say = '') {
  const v = reader.version, here = `${niceBook(reader.book)} ${reader.chapter} in the ${v.abbr}`, wait = Math.ceil(yv.resting() / 60e3);
  open(`<h1>YouVersion</h1><p>${yv.user.name ? `Signed in as ${esc(yv.user.name)}.` : 'You are signed in.'} Highlights you make here also show in the Bible App, and the other way around, in the same Bible version.</p>
    <p role="status">${esc(say || (!syncable() ? `YouVersion does not share ${v.abbr} highlights with other apps, so the ones you make here stay in Manna. Pick another version, such as the NIV, to see your highlights from the Bible App.`
    : wait ? `YouVersion is not answering at the moment. Try again in ${wait === 1 ? 'a minute' : `${wait} minutes`}.` : unsynced ? 'The last sync did not work.' : `You are in ${here}.`))}</p>
    ${syncable() ? '<button type="button" class="more" id="sync-now">Sync now</button>' : ''}
    <button type="button" class="more" id="allow-marks">Allow highlights again</button><button type="button" class="more" id="sign-out">Sign out</button>
    <p>No highlights from the Bible App? Tap “Allow highlights again” and leave the highlights switch on when YouVersion asks.</p>`);
}
// Fetches the open chapter's highlights and says what came of it.
async function syncTold(b) {
  const { version: v, book, chapter } = reader, passage = code(book, chapter), here = `${niceBook(book)} ${chapter} in the ${v.abbr}`;
  b.disabled = true; b.textContent = 'Syncing…';
  clearTimeout(syncing);
  await syncNow(`${v.id}/${passage}`);
  if (!sheet.open || !b.isConnected) return;
  if (!yv.user) { sheet.close(); return drawChapter(); }
  const n = Object.keys(reader.colors).filter(k => k.startsWith(`${v.id}/${passage}.`)).length;
  accountPage(!syncable() ? '' : !unsynced ? `Synced. ${here}: ${n ? `${n} highlighted verse${n === 1 ? '' : 's'}.` : 'no highlights in YouVersion.'}`
    : unsynced === 403 ? 'YouVersion says that Manna may not see your highlights. Tap “Allow highlights again”.' : unsynced === 401 ? 'YouVersion wants you to sign in again. Tap “Allow highlights again”.' : '');
}
let versions = {}, languages = null, names = null;  // versions by language, how many there are, and what the languages are called
const base = v => (v.tag || 'en').split('-')[0];
const language = k => names?.[k]?.at(-1) || k;
async function versionPage(k = base(reader.version)) {
  open(`<h1>Bible versions</h1><p id="versions" data-of="${esc(k)}">Loading…</p>`);
  names ||= await fetch('data/languages.json').then(r => r.json()).catch(() => null);
  if (yv.key && !versions[k]) versions[k] = await yv.versions(k).catch(() => null);
  const box = $('versions');
  if (box?.dataset.of !== k) return;  // something else was opened meanwhile
  const got = versions[k], own = k === 'en' ? [...FIRST.map(id => id === ESV.id ? ESV : SHARED.find(v => v.id === id) || got?.find(v => v.id === id)).filter(Boolean), BSB, KJV] : [], others = (got || []).filter(v => !own.some(o => o.id === v.id)).sort((a, b) => a.title.localeCompare(b.title));
  const list = (rows, id = '') => `<ul${id}>${rows.map(v => `<li><button type="button" data-version="${v.id}" data-of="${esc(k)}" ${v.id === reader.version.id ? 'aria-current="true"' : ''}><small>${esc(v.abbr)}</small><b lang="${esc(v.tag || 'en')}" dir="auto">${esc(v.title)}</b></button></li>`).join('')}</ul>`;
  const links = ELSEWHERE.filter(([id]) => ![...own, ...others].some(v => v.id === id)).map(([id, abbr, title]) => `<li><a target="_blank" rel="noopener" href="https://www.bible.com/bible/${id}/${code(reader.book, reader.chapter)}.${abbr}"><small>${abbr}</small><b>${title}</b></a></li>`).join('');
  box.outerHTML = `${yv.key ? `<p><button type="button" class="more" id="languages">Language: ${esc(language(k))}</button></p>` : ''}${list(own.length ? own : others, ' id="versions"')}
    ${own.length ? `${others.length ? `<h3>More versions here</h3>${list(others)}` : ''}${links ? `<h3>Read in the Bible App</h3><ul>${links}</ul>` : ''}` : ''}
    ${got ? '<p>Verses in the feed use your version too, except that the NIV stands in for the NLT, NKJV and CSB. Search and reading offline use the BSB.</p>' : '<p>Other versions could not load. They need a connection to YouVersion.</p>'}`;
}
const FIRST = [111, 59, 116, 114, 1713, 2692, 100, 1588];  // NIV, ESV, NLT, NKJV, CSB, NASB, NASB 1995 and Amplified stand at the top of the English versions
const MAIN = 'en es de fr pt it nl pl uk ru ro hu cs sv no nb da fi el hr sr bg zh ko ja vi th hi ur bn ta te ar fa he tr id tl fil sw am'.split(' ');  // listed first; the rest, by name, once someone asks for them
async function languagePage() {
  open('<h1>Languages</h1><p id="tongues">Loading…</p>');
  languages ||= await yv.languages().catch(() => null);
  if (!$('tongues')) return;
  if (!languages) { $('tongues').textContent = 'The languages could not load. Check your connection.'; return; }
  $('tongues').outerHTML = '<input type="search" id="tongue" aria-label="Find a language" placeholder="Find a language" autocomplete="off"><ul id="tongues"></ul>';
  tongues();
}
function tongues(all = false) {
  const flat = t => t.normalize('NFD').replace(/[\p{M}'’ʼ]/gu, '').toLowerCase(), q = flat($('tongue').value.trim()), called = k => names?.[k] || [k];
  const rank = k => MAIN.includes(k) ? MAIN.indexOf(k) : 99;
  const known = Object.keys(languages).filter(k => k === base(reader.version) || names?.[k]);
  const list = known.filter(k => q ? called(k).some(n => flat(n).includes(q)) : all || MAIN.includes(k) || k === base(reader.version)).sort((a, b) => rank(a) - rank(b) || called(a)[0].localeCompare(called(b)[0]));
  $('tongues').innerHTML = (list.map(k => `<li><button type="button" data-language="${esc(k)}" ${k === base(reader.version) ? 'aria-current="true"' : ''}><b lang="${esc(k)}">${esc(language(k))}</b><small>${called(k).length > 1 ? `${esc(called(k)[0])}, ` : ''}${languages[k]} ${languages[k] === 1 ? 'version' : 'versions'}</small></button></li>`).join('') || '<li>No language by that name.</li>')
    + (q || all ? '' : `<li><button type="button" id="all-tongues"><b>All ${known.length.toLocaleString('en')} languages</b></button></li>`);
}
async function setVersion(id, k) {
  const v = id === BSB.id ? BSB : id === KJV.id ? KJV : id === ESV.id ? ESV : SHARED.find(v => v.id === id) || versions[k]?.find(v => v.id === id);
  if (!v) return;
  if (sheet.open) sheet.close();
  if (v !== BSB && !v.file && !v.esv && !v.api && !v.shelf) v.shelf = await yv.books(v.id).catch(() => null);
  reader.version = v; reader.picked = true; reader.top = 0; delete reader.wanted;
  for (const c of cards) if (c.full && c.item.kind === 'verse') fill(c);
  reader.chapter = Math.min(reader.chapter, chaptersIn(reader.book));  // some versions divide a book differently
  drawChapter();
}
function nextChapter(d) {
  const b = search.books.indexOf(reader.book), n = reader.chapter + d;
  if (n >= 1 && n <= chaptersIn(reader.book)) return [reader.book, n];
  const other = search.books[b + d];
  return other && [other, d > 0 ? 1 : chaptersIn(other)];
}
function turnChapter(d) {
  const to = nextChapter(d);
  if (!to) return;
  [reader.book, reader.chapter] = to; reader.top = 0;
  drawChapter();
  if (!still.matches) $('chapter').animate({ transform: [`translateX(${d * 60}px)`, 'none'], opacity: [0, 1] }, { duration: 180, easing: 'ease-out' });
}
// A small bar under each book that has been started, and a tick once all of it is read.
function bookBar(k) {
  const n = readIn(k), all = chaptersIn(k);
  return !n ? '' : `${n === all ? ' ✓' : ''}<i style="--read-part:${Math.round(100 * n / all)}%"></i><span class="unseen">, ${n} of ${all} chapters read</span>`;
}
function chooseBook() {
  const list = (a, b) => `<div class="books">${search.books.slice(a, b).filter(k => !reader.version.shelf || shelf(k)).map(k => `<button type="button" data-book="${esc(k)}" ${k === reader.book ? 'aria-current="true"' : ''}>${esc(niceBook(k))}${bookBar(k)}</button>`).join('')}</div>`;
  const total = search.books.reduce((t, k) => t + chaptersIn(k), 0), done = search.books.reduce((t, k) => t + readIn(k), 0);
  open(`${bibleTabs('books')}<h1>Books</h1><p class="read-all"><progress max="${total}" value="${done}" aria-label="Chapters read"></progress><small>${done.toLocaleString('en')} of ${total.toLocaleString('en')} chapters read</small></p>${/<button/.test(list(0, 39)) ? `<h3>Old Testament</h3>${list(0, 39)}` : ''}<h3>New Testament</h3>${list(39)}`);
}
function chooseChapter(book) {
  const n = chaptersIn(book);
  if (n === 1) return openBible(book, 1);
  open(`<button type="button" class="more" id="all-books">All books</button><h2>${esc(niceBook(book))}</h2><div class="numbers">${Array.from({ length: n }, (_, k) => `<button type="button" data-chapter="${esc(book)}|${k + 1}" ${hasRead(book, k + 1) ? `class="done" aria-label="${k + 1}, read"` : ''} ${book === reader.book && k + 1 === reader.chapter ? 'aria-current="true"' : ''}>${k + 1}</button>`).join('')}</div>`);
}
// What has been read, as { 'John|3': 1 }. A chapter counts once its end has been in view (after long enough to have read some of it),
// or once its recording has played to the end. Nothing has to be ticked.
if (!reader.read || typeof reader.read !== 'object') reader.read = {};
const hasRead = (book, n) => !!reader.read[`${book}|${n}`];
const readIn = book => Array.from({ length: chaptersIn(book) }, (_, k) => k + 1).filter(n => hasRead(book, n)).length;
const lastPart = () => part + 1 >= Math.max(1, parts(reader.version, code(reader.book, reader.chapter)).length);
let seen = { of: '', at: 0, by: false }, readSoon = 0;  // by: unticked by hand here, so leave it
function markRead(book, n, on = true) {
  if (on === hasRead(book, n)) return;
  if (on) reader.read[`${book}|${n}`] = 1; else delete reader.read[`${book}|${n}`];
  keepReader(); readButton();
}
function readButton() {
  const b = $('read-mark'), on = hasRead(reader.book, reader.chapter);
  if (b) { b.textContent = '✓ Read'; b.ariaLabel = 'Read. Tap if you have not read it'; b.style.visibility = on ? '' : 'hidden'; }  // it keeps its place, which seeEnd() looks for
}
function seeEnd() {
  const b = $('read-mark');
  if (!b || $('bible').hidden || sheet.open || document.hidden || seen.by || seen.of !== hereNow() || !lastPart() || Date.now() - seen.at < 20e3) return;
  if (b.getBoundingClientRect().top < innerHeight) markRead(reader.book, reader.chapter);
}
$('bible').addEventListener('scroll', () => seeEnd(), { passive: true });
// Reading plans, see plans.js.
const planCache = {};
const planDays = id => planCache[id] ||= Plans.days(id, search.verses);
const doneIn = id => reader.plans[id]?.done || [];
const bibleTabs = on => `<div class="chips tabs2">${[['books', 'Books'], ['saved', 'Saved'], ['plans', 'Plans']].map(([k, t]) => `<button type="button" class="more" data-tab="${k}" aria-pressed="${k === on}">${t}</button>`).join('')}</div>`;
// The verses saved in the Bible, the last one first. A tap opens the chapter there.
function versesPage() {
  const list = reader.saved.filter(i => taste.saved.includes(i.id)).reverse();
  open(`${bibleTabs('saved')}<h1>Saved verses</h1>${list.length ? `<ul class="saved-verses">${list.map(i => {
    const [, book, c, from, to = from] = /^(.+) (\d+):(\d+)(?:.*?(\d+))?$/.exec(i.ref) || [];
    return `<li><button type="button" ${book ? `data-chapter="${esc(book)}|${c}|${from}|${to}"` : ''}><b>${esc(i.ref)}</b>${i.text ? `<span>${esc(clip(i.text, 160))}</span>` : ''}<small>${esc(i.source)}</small></button>${i.text && i.text.length <= 600 ? `<button type="button" class="more" data-picture="${esc(i.id)}">Make a picture</button>` : ''}</li>`;
  }).join('')}</ul>` : '<p>Nothing here yet. Tap a verse, then Save.</p>'}`);
}
$('page').addEventListener('click', e => { const b = e.target.closest('[data-picture]'), i = b && reader.saved.find(v => v.id === b.dataset.picture); if (i) versePicture(i); });
const planBar = (done, all) => `<progress max="${all}" value="${done}" aria-label="${done} of ${all} days done"></progress><small>${done} of ${all} days done</small>`;
// The plan being read: the one opened last, else any that is under way.
const activePlans = () => Plans.LIST.filter(p => reader.plans[p.id]).sort((a, b) => (b.id === reader.reading) - (a.id === reader.reading));
function plansPage() {
  const card = p => {
    const on = reader.plans[p.id], days = planDays(p.id), d = on && Plans.next(doneIn(p.id), days.length);
    return `<li><button type="button" data-plan="${p.id}"><b>${p.name}</b><span>${!on ? p.about : d ? `Day ${d}: ${esc(Plans.label(days[d - 1], niceBook))}` : 'Finished'}</span></button></li>`;
  };
  const mine = activePlans(), rest = Plans.LIST.filter(p => !reader.plans[p.id]);
  open(`${bibleTabs('plans')}<h1>Reading plans</h1>${mine.length ? `<h3>Yours</h3><ul class="plans">${mine.map(card).join('')}</ul>` : ''}${rest.length ? `<h3>${mine.length ? 'More plans' : 'Choose a plan'}</h3><ul class="plans">${rest.map(card).join('')}</ul>` : ''}`);
}
// One plan, showing one of its days: the next one, unless another was tapped.
function planPage(id, day = 0) {
  const p = Plans.LIST.find(x => x.id === id), days = planDays(id), on = reader.plans[id], done = new Set(doneIn(id));
  const d = day || Plans.next([...done], days.length) || days.length;
  const chapters = days[d - 1].map(([b, n]) => `<button type="button" data-read="${esc(b)}|${n}|${id}">${esc(niceBook(b))} ${n}</button>`).join('');
  open(`${bibleTabs('plans')}<h2>${p.name}</h2>${on ? planBar(done.size, days.length) : `<p>${p.about}</p>`}
    <h3>Day ${d}${done.has(d) ? ', done' : ''}</h3><div class="books">${chapters}</div>
    ${on ? `<button type="button" class="more" data-mark="${id}|${d}">${done.has(d) ? 'Mark as not done' : `Mark day ${d} done`}</button>
    <details${day ? ' open' : ''}><summary>All ${days.length} days</summary><div class="numbers">${days.map((_, k) => `<button type="button" data-planday="${id}|${k + 1}" class="${done.has(k + 1) ? 'done' : ''}" aria-label="Day ${k + 1}${done.has(k + 1) ? ', done' : ''}" ${k + 1 === d ? 'aria-current="true"' : ''}>${k + 1}</button>`).join('')}</div></details>
    <p><button type="button" class="info" data-stop="${id}">Stop this plan</button></p>` : `<button type="button" class="more" data-start="${id}">Start this plan</button>`}`);
}
// Under a chapter that belongs to today's reading: the way on to the next one, or marking the day done.
function planFoot(book, n) {
  for (const p of activePlans()) {
    const days = planDays(p.id), d = Plans.next(doneIn(p.id), days.length);
    const k = d ? days[d - 1].findIndex(([b, c]) => b === book && c === n) : -1;
    if (k < 0) {
      // Just finished: the chapter the day before ended with leads on to the next day.
      const last = d > 1 && days[d - 2].at(-1);
      if (!last || last[0] !== book || last[1] !== n) continue;
      const [b, c] = days[d - 1][0];
      return `<div class="planned"><small>${p.name}: day ${d - 1} done</small><button type="button" class="more" data-read="${esc(b)}|${c}|${p.id}">Start day ${d}: ${esc(niceBook(b))} ${c} →</button></div>`;
    }
    const next = days[d - 1][k + 1];
    return `<div class="planned"><small>${p.name}: day ${d} of ${days.length}</small>${next
      ? `<button type="button" class="more" data-read="${esc(next[0])}|${next[1]}|${p.id}">Next: ${esc(niceBook(next[0]))} ${next[1]} →</button>`
      : `<button type="button" class="more" data-mark="${p.id}|${d}">Mark day ${d} done</button>`}</div>`;
  }
  return '';
}
function planTap(b) {
  const { tab, plan, planday, read, mark, start, stop } = b.dataset;
  if (tab) tab === 'plans' ? plansPage() : tab === 'saved' ? versesPage() : chooseBook();
  else if (plan) planPage(plan);
  else if (planday) planPage(planday.split('|')[0], +planday.split('|')[1]);
  else if (read) { const [book, n, id] = read.split('|'); reader.reading = id; openBible(book, +n); }
  else if (start) { reader.plans[start] = { done: [] }; reader.reading = start; keepReader(); planPage(start); redraw(); }
  else if (stop) { const was = reader.plans[stop]; delete reader.plans[stop]; keepReader(); plansPage(); redraw(); toast('Plan stopped.', () => { reader.plans[stop] = was; keepReader(); if (sheet.open) plansPage(); redraw(); }); }
  else if (mark) {
    const [id, d] = mark.split('|'), list = doneIn(id), had = list.includes(+d);
    reader.plans[id] = { ...reader.plans[id], done: had ? list.filter(x => x !== +d) : [...list, +d] };
    reader.reading = id; keepReader();
    if (sheet.open) planPage(id); else toast(Plans.next(doneIn(id), planDays(id).length) ? `Day ${d} done.` : 'You finished the plan.');
    redraw();
  } else return false;
  return true;
}
const redraw = () => { if (!$('bible').hidden) { reader.top = $('bible').scrollTop; drawChapter(); } };
// Tapping verses picks them, and shows what can be done with them.
const runs = list => list.reduce((r, n) => { const last = r.at(-1); if (last && last[1] === n - 1) last[1] = n; else r.push([n, n]); return r; }, []);
function passagePicked() {
  const list = [...picked].sort((a, b) => a - b), { book, chapter } = reader, parts = runs(list);
  const words = ([a, b]) => rows.filter(v => v.verse >= a && v.verse <= b).map(v => v.text).join(' ');
  return { list, first: parts[0], ref: `${book} ${chapter}:${parts.map(([a, b]) => a === b ? a : `${a}-${b}`).join(', ')}`, text: parts.map(words).join(' … ') };
}
// One verse or a few, as { text, abbr, notes, publisher }, or null where the version has no such verse. Numbers differ between
// languages, so outside English a chapter must have as many verses as here, and the psalms, which often count differently, stay out.
const asked = {};
async function inVersion(ref, v) {
  if (!v.file && !v.esv && !v.api) await yvReady;  // only YouVersion's versions need its key
  const [, book, n, from, to = from] = /^(.+) (\d+):(\d+)(?:-(\d+))?$/.exec(ref) || [];
  if (!book || !v.file && !v.esv && !v.api && !yv.key) return null;
  const english = v.file || base(v) === 'en', here = code(book, n);
  if (v.books && !v.books.includes(codeOf(book)) || !english && book === 'Psalm') return null;
  if (!english && !search.verses.length) { await loadSearch(); if (!search.verses.length) return null; }
  const passage = english ? `${here}.${from}${+to > +from ? `-${to}` : ''}` : here;
  const all = v.file ? await fromFile(v.file, book, n) : v.esv ? await fromCrossway(passage) : v.api ? await fromApiBible(v, here) : await (asked[`${v.id}/${passage}`] ||= yv.chapter(v.id, passage).catch(e => { delete asked[`${v.id}/${passage}`]; throw e; }));
  if (!english && all.length !== search.chapter(book, +n).length) return null;
  const list = all.filter(r => r.verse >= +from && r.verse <= +to);
  if (list.length !== to - from + 1) return null;  // left out, or printed together with its neighbour
  const publisher = publisherOf(v);
  return { text: list.map(r => r.title ? r.text.slice(r.title.length).trim() : r.text).join(' '), abbr: v.abbr, notes: list.flatMap(r => r.notes || []), ...(publisher >= 0 && { publisher }) };
}
function pick(n) {
  if (n === undefined) picked.clear(); else picked.has(n) ? picked.delete(n) : picked.add(n);
  for (const p of $('chapter').querySelectorAll('.line')) { const on = picked.has(+p.dataset.verse); p.classList.toggle('on', on); p.ariaPressed = on; }
  const box = $('picked');
  box.hidden = !picked.size;
  if (box.hidden) return;
  const { ref, list, first } = passagePicked(), now = list.map(v => marks.color(reader.version.id, `${code(reader.book, reader.chapter)}.${v}`));
  box.innerHTML = `<p>${esc(ref.replace(reader.book, inBook(reader.book)))}</p><div class="colors">${Object.entries(COLORS).map(([c, name]) => `<button type="button" data-verses="mark" data-color="${c}" aria-label="Highlight in ${name.toLowerCase()}" aria-pressed="${now.every(x => x === c)}"><i style="background:#${c}"></i></button>`).join('')}${now.some(Boolean) ? '<button type="button" data-verses="mark" data-color="">Clear</button>' : ''}</div>
    <div><button type="button" data-verses="save">${taste.saved.includes(savedId(ref)) ? 'Unsave' : 'Save'}</button>${taste.saved.includes(savedId(ref)) ? MAKE_PICTURE(list) : ''}<button type="button" data-verses="share">Share</button><button type="button" data-verses="comments">Commentary</button><a target="_blank" rel="noopener" href="${esc(blueLetter(reader.book, reader.chapter, first[0]))}" aria-label="Study this verse in Blue Letter Bible">Study this verse</a></div>`;
}
// A saved verse can be made into a picture, if its words are few enough to fit one.
const MAKE_PICTURE = list => passagePicked().text.length <= 600 ? '<button type="button" data-verses="picture">Make a picture</button>' : '';
const savedId = ref => `b-${reader.version.id === BSB.id ? '' : reader.version.abbr + '-'}${ref}`;
$('picked').addEventListener('click', e => {
  const b = e.target.closest('[data-verses]'), what = b?.dataset.verses;
  if (!what) return;
  if (what === 'comments') return commentsPage();
  if (what === 'picture') { const p = passagePicked(); return versePicture({ id: savedId(p.ref), kind: 'verse', text: p.text, ref: p.ref.replace(reader.book, inBook(reader.book)), ...(reader.version.esv && { abbr: ESV.abbr }) }, reader.version.abbr); }
  const { ref, text, list } = passagePicked(), i = { id: savedId(ref), kind: 'verse', theme: 'faith', text, ref, source: reader.version.title, ...(reader.version.esv && { abbr: ESV.abbr, publisher: publisherOf(ESV) }), ...(reader.version.api && { abbr: reader.version.abbr, publisher: publisherOf(reader.version), api: true, at: Date.now() }) };
  if (what === 'share') return share({ ...i, ref: ref.replace(reader.book, inBook(reader.book)) });
  if (what === 'save') {
    if (tooMany(i)) return;
    all.set(i.id, i);
    const on = taste.save(i);
    reader.saved = reader.saved.filter(s => s.id !== i.id);
    if (on) reader.saved.push(i);
    if (on) heart(b);
    toast(on ? 'Saved' : 'Removed from saved');
    if (on) { b.textContent = 'Unsave'; b.insertAdjacentHTML('afterend', MAKE_PICTURE(list)); return keepReader(); }  // the verses stay picked, for the picture
  } else {
    marks.set(reader.version.id, list.map(v => `${code(reader.book, reader.chapter)}.${v}`), b.dataset.color || null);
    paint(); syncMarks();
  }
  keepReader(); pick();
});
// What two old writers said about the verses picked. scripts/build_comments.py makes the files, one for each book (for each psalm, with Spurgeon).
const VOICES = {
  henry: { name: 'Matthew Henry', from: 'Concise Commentary on the Whole Bible', file: c => `henry/${c}`, none: 'Nothing on this verse.' },
  spurgeon: { name: 'Charles Spurgeon', from: 'The Treasury of David', file: (c, n) => c === 'PSA' ? `spurgeon/PSA/${n}` : `spurgeon/${c}`, none: 'Nothing on this verse. Spurgeon’s commentary covers the Psalms. For the rest of the Bible, his daily readings appear here when one is about the verse.' },
};
const comments = {};  // the files that were read already
async function commentsOn(voice, book, chapter, list) {
  const c = codeOf(book), file = VOICES[voice].file(c, chapter);
  comments[file] ||= fetch(`data/comments/${file}.json`).then(r => r.ok ? r.json() : r.status === 404 ? {} : Promise.reject()).catch(e => { delete comments[file]; throw e; });
  return ((await comments[file])[chapter] || []).filter(([a, b]) => list.some(v => v >= a && v <= b));
}
const slanted = t => paras(t).replace(/\*([^*]+)\*/g, '<em>$1</em>').replaceAll('*', '');
async function commentsPage() {
  const { ref, list, text } = passagePicked(), { book, chapter } = reader;
  open(`<h2>${esc(ref.replace(book, inBook(book)))}</h2><blockquote>${esc(text)}</blockquote>
    <div class="chips" role="group" aria-label="Writers">${Object.entries(VOICES).map(([v, { name }]) => `<button type="button" class="more" data-voice="${v}" aria-pressed="${!reader.quiet.includes(v)}">${name}</button>`).join('')}</div>
    ${Object.entries(VOICES).map(([v, { name }]) => `<section class="voice" data-of="${v}" ${reader.quiet.includes(v) ? 'hidden' : ''}><h3>${name}</h3><p>Opening…</p></section>`).join('')}`);
  for (const [v, { name, from, none }] of Object.entries(VOICES)) {
    const box = $('page').querySelector(`[data-of=${v}]`);
    commentsOn(v, book, chapter, list).then(rows => {
      box.innerHTML = `<h3>${name}</h3>` + (rows.map(([a, b, words, work]) => `<h4>${a === b ? `Verse ${a}` : `Verses ${a} to ${b}`}</h4>${slanted(words)}<p class="by">${esc(work || from)}</p>`).join('') || `<p>${none}</p>`);
    }, () => { box.innerHTML = `<h3>${name}</h3><p>This could not load. Check your connection and try again.</p>`; });
  }
}
$('page').addEventListener('click', e => {
  const b = e.target.closest('[data-voice]');
  if (!b) return;
  const v = b.dataset.voice, off = b.ariaPressed === 'true';
  b.ariaPressed = !off;
  reader.quiet = [...reader.quiet.filter(x => x !== v), ...off ? [v] : []];
  $('page').querySelector(`[data-of=${v}]`).hidden = off;
  keepReader();
});
$('bible').addEventListener('click', e => {
  const line = e.target.closest('.line'), b = e.target.closest('button');
  if (line) return pick(+line.dataset.verse);
  if (!b) return;
  if (b.id === 'plans') return plansPage();
  if (planTap(b)) return;
  if (b.id === 'listen' || b.id === 'tape-play') playTape();
  if (b.id === 'tape-voice') voicePage();
  if (b.id === 'read-mark') { seen.by = true; markRead(reader.book, reader.chapter, false); }
  if (b.dataset.turn) turnChapter(+b.dataset.turn);
  if (b.dataset.part) { part = +b.dataset.part; reader.top = 0; drawChapter(); }
  if (b.id === 'version') versionPage();
  if (b.id === 'once-more') { yv.write('yv-rest', null); drawChapter(); }
  if (b.id === 'account') yv.user && b.dataset.allow !== 'yes' ? accountPage() : signIn();
  if (b.dataset.version) setVersion(+b.dataset.version);
  if (b.id === 'where' && search.verses.length) chooseBook();
  if (b.id === 'look' || b.id === 'results-back') searchPage();
  if (b.id === 'letters') { reader.size = { 17: 19, 19: 22, 22: 26, 26: 17 }[reader.size] || 19; document.documentElement.style.setProperty('--read', reader.size + 'px'); keepReader(); }
});
$('chapter').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.line')) { e.preventDefault(); pick(+e.target.dataset.verse); } });
let scrolled;
$('bible').addEventListener('scroll', () => { clearTimeout(scrolled); scrolled = setTimeout(() => { if (!$('bible').hidden) { reader.top = $('bible').scrollTop; keepReader(); } }, 300); }, { passive: true });
let from = null;
$('bible').addEventListener('touchstart', e => { const t = e.touches[0]; from = e.touches.length > 1 || t.clientX < 20 || t.clientX > innerWidth - 20 ? null : [t.clientX, t.clientY]; }, { passive: true });
$('bible').addEventListener('touchend', e => {
  if (!from) return;
  const t = e.changedTouches[0], dx = t.clientX - from[0], dy = t.clientY - from[1];
  from = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) turnChapter(dx < 0 ? 1 : -1);
});

// ---------- swiping between sections, and pulling down to refresh ----------
const still = matchMedia('(prefers-reduced-motion: reduce)');
function slide(from, to, ms) { return still.matches ? null : feed.animate({ transform: [`translateX(${from})`, `translateX(${to})`] }, { duration: ms, easing: 'ease-out' }); }
// Goes to the section on the right (1) or left (-1) in the row at the top. False at either end.
// Said once to someone who has not swiped sideways yet, when nothing else is being asked.
function swipeKnown() { try { localStorage.setItem('manna-swiped', 'yes'); } catch {} }
function swipeHint() {
  if (!calm || roomy.matches || !matchMedia('(pointer:coarse)').matches) return;
  try { if (localStorage.getItem('manna-swiped')) return; } catch { return; }
  if (sheet.open || only || hunt || !$('bible').hidden || document.hidden || $('toast').className === 'on') return setTimeout(swipeHint, 5000);
  swipeKnown();
  toast('Swipe sideways for Shorts, Music and more', null, 5000);
}
setTimeout(swipeHint, 7000);
function turn(d) {
  const row = sectionsHere().map(([k]) => k), to = row[row.indexOf(only) + d];
  if (to === undefined) return false;
  swipeKnown();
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
    Promise.race([Promise.all([get('shorts', 'short'), get('videos'), get('free_music', 'music'), get('podcasts', 'podcast'), get('passages', 'author')]), new Promise(r => setTimeout(r, 4000, []))]),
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
const fed = new Set();  // what the feed can pick from; a shared or saved card can be in all without being here
function load(rows) { for (const r of rows) if (KINDS[r.kind] && !fed.has(r.id)) { fed.add(r.id); all.set(r.id, r); if (!(r.long < SHORTEST || r.long > LONGEST)) items.push(r); } }

function tabs() {
  const here = !$('bible').hidden ? 'bible' : only === 'short' ? 'shorts' : 'feed';
  for (const t of ['feed', 'shorts', 'bible']) $('tab-' + t).ariaCurrent = t === here ? 'page' : null;
  $('tabs').style.setProperty('--at', ['feed', 'shorts', 'bible'].indexOf(here));
}
const sectionsHere = () => [['', 'For you'], ...taste.sections().filter(k => !taste.hidden.includes(k) && items.some(i => i.kind === k)).map(k => [k, KINDS[k].name])];
// A screen too narrow for the row gets one button instead: the symbols of the sections, or the name of the open one. data-row in index.html says which.
const roomy = matchMedia('(min-width:700px)');
const SLIDERS = '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.500"/><circle cx="8" cy="17" r="2.500"/>';
const SYMBOLS = { '': '<path d="M12 3.500 14.300 9.700 20.500 12l-6.200 2.300L12 20.500l-2.300-6.200L3.500 12l6.200-2.300z"/>', short: '<rect x="6" y="3" width="12" height="18" rx="2.500"/><path d="m10.500 9 4 3-4 3z"/>',
  devotional: '<path d="M12 6.500C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500V20"/>', verse: '<path d="M9.500 7C6.500 8 5 10 5 13.500V17h5v-5H7M19 7c-3 1-4.500 3-4.500 6.500V17h5v-5h-3"/>',
  video: '<rect x="3" y="5.500" width="18" height="13" rx="2.500"/><path d="m10.500 9 4 3-4 3z"/>', music: '<circle cx="7" cy="17.500" r="2.800"/><circle cx="17" cy="15.500" r="2.800"/><path d="M9.800 17.500V6l10-2v11.500"/>',
  podcast: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>', author: '<path d="M4 20l1-4.500L16.500 4 20 7.500 8.500 19zM14 6.500l3.500 3.500"/>',
  prayer: '<path d="M12 2.500c2.500 2.700 3.200 4 3.200 5.300a3.200 3.200 0 0 1-6.400 0c0-1.300.7-2.600 3.200-5.300zM8.500 13.500h7V21h-7zM12 11v2.500"/>' };
function sectionList() { open(`<h1>Sections</h1>${pickList('kind', sectionsHere(), theme ? null : only)}`); }
$('page').addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) { sheet.close(); show(b.dataset.kind); } });
roomy.addEventListener('change', () => chips());
function chips() {
  tabs(); genres();
  $('types').hidden = !hunt;
  if (hunt) document.body.setAttribute('data-genres', '');  // room for the second row
  if (hunt) {
    const chip = (type, name) => `<button type="button" data-type="${type}" aria-pressed="${hunt.type === type}">${name}</button>`;
    $('kinds').innerHTML = `<button type="button" id="hunt-off" aria-label="Leave the search results">${esc(clip(hunt.q, 16))} ✕</button>`;
    $('types').innerHTML = chip('', 'All') + hunt.lists.map(t => chip(t.type, t.name)).join('');
    $('types').querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    if ($('menu').hidden) pagesMenu();
    return;
  }
  const row = sectionsHere();
  if (calm && !roomy.matches) {  // the open section stands by the name, with a way back
    const name = theme ? capital(theme) : only && (row.find(([k]) => k === only)?.[1] || KINDS[only].name);
    $('kinds').innerHTML = (name ? `<button type="button" data-kind="" aria-label="Leave ${esc(name)}">${esc(name)} ✕</button>` : '')
      // a dot for each section, as on a phone's home screen: there is more to the sides
      + `<span class="dots" aria-hidden="true">${row.map(([k]) => `<i${k === only ? ' class="on"' : ''}></i>`).join('')}</span>`;
    if ($('menu').hidden) pagesMenu();
    return;
  }
  const at = k => k === only && !theme;  // a picked category stands next to its section
  const here = theme ? capital(theme) : row.find(([k]) => k === only)?.[1] || KINDS[only].name, few = document.body.dataset.row;
  $('kinds').innerHTML = roomy.matches || !few ? row.map(([k, n]) => `<button type="button" data-kind="${k}" aria-pressed="${at(k)}">${n}</button>${theme && k === only ? `<button type="button" id="picked-theme" aria-haspopup="dialog" aria-pressed="true">${capital(theme)}</button>` : ''}`).join('')
    : few === 'one' ? `<button type="button" id="section" aria-haspopup="dialog" aria-label="${here}, choose a section">${here}${icon('<path d="m6 9.500 6 6 6-6"/>')}</button>`
    : `<div id="symbols">${(row.some(([k]) => k === only) ? row : [[only, here], ...row]).map(([k, n]) => k === only
      ? `<button type="button" id="symbol-here" aria-expanded="false" aria-controls="menu" aria-current="true" aria-label="${here}, choose a section"><b>${SYMBOLS[k] ? icon(SYMBOLS[k]) : ''}${theme || !SYMBOLS[k] ? `<span>${here}</span>` : ''}</b></button>`
      : `<button type="button" data-kind="${k}" aria-label="${n}" title="${n}">${icon(SYMBOLS[k])}</button>`).join('')}</div>`;
  fitSymbols();
  if ($('menu').hidden) pagesMenu();
}
// The name of a picked category gives way where there are too many symbols for a small phone, then the last symbols do.
function fitSymbols() {
  const all = $('symbols'); if (!all) return;
  const over = () => all.scrollWidth > all.clientWidth + 1;
  if (over()) all.classList.add('tight');
  for (const s of [...all.querySelectorAll('[data-kind]')].reverse()) { if (!over()) break; s.remove(); }
}
addEventListener('resize', () => { if ($('symbols')) chips(); });
document.fonts?.ready.then(() => { if ($('symbols')) chips(); });
// The list under the symbols, from a tap on the open one. The others lead straight to their section. It takes the place of the menu, so it closes the same way.
function symbolsMenu() {
  $('menu').innerHTML = sectionsHere().map(([k, n]) => `<button type="button" data-kind="${k}" ${k === only && !theme ? 'aria-current="true"' : ''}>${icon(SYMBOLS[k])}${n}</button>`).join('')
    + `<button type="button" id="arrange">${icon(SLIDERS)}Edit sections</button>`;
  menu(true); $('menu').classList.add('list'); opener().ariaExpanded = false; $('symbol-here').ariaExpanded = true;
  $('menu').querySelector('[aria-current], button').focus({ focusVisible: false });
}
function pagesMenu() {
  const sections = calm && !roomy.matches ? sectionsHere().map(([k, n]) => `<button type="button" data-kind="${k}" ${k === only && !theme ? 'aria-current="true"' : ''}>${icon(SYMBOLS[k])}${n}</button>`).join('') + '<hr>' : '';
  $('menu').innerHTML = sections + `<button type="button" id="arrange">${icon(SLIDERS)}Edit sections</button>`
    + '<button type="button" data-kind="gospel">The Gospel</button><button type="button" id="about">About</button><button type="button" id="settings">Settings</button><button type="button" id="support">Support Us</button><button type="button" id="resources">Resources</button>'
    + `<button type="button" id="mode" role="switch" aria-checked="${document.documentElement.dataset.mode === 'dark'}">Dark mode<i></i></button>`;
}
for (const id of ['kinds', 'types', 'menu']) $(id).addEventListener('click', e => {
  if (e.target.closest('a')) menu(false);
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'mode') { const dark = b.ariaChecked !== 'true'; b.ariaChecked = dark; return setMode(dark); }
  const listed = $('menu').classList.contains('list');
  menu(false);
  if (b.id === 'hunt-off') return show('');
  if (b.dataset.type !== undefined) return b.dataset.type === hunt.type ? toTop() : hunting(hunt, b.dataset.type);
  if (b.id === 'symbol-here') { if (!listed) symbolsMenu(); } else if (b.id === 'section') sectionList(); else if (b.id === 'picked-theme') themesPage(theme); else if (b.id === 'about') aboutPage(); else if (b.id === 'support') supportPage(); else if (b.id === 'settings') settingsPage(); else if (b.id === 'arrange') sectionsPage(); else if (b.id === 'resources') resourcesPage(); else show(b.dataset.kind);
});
// The menu: the pages. The sections stand in the top row. It opens from the name of the app, on a computer from a button of its own at the far right.
const wide = matchMedia('(min-width:860px) and (hover:hover)'), opener = () => $(wide.matches ? 'burger' : 'name');
function menu(open) {
  $('menu').hidden = $('shade').hidden = !open;
  $('top').classList.toggle('open', open);
  opener().ariaExpanded = open;
  if ($('menu').classList.contains('list')) { $('menu').classList.remove('list'); pagesMenu(); }
  if ($('symbol-here')) $('symbol-here').ariaExpanded = false;
}
function toggleMenu() {
  menu($('menu').hidden || $('menu').classList.contains('list'));
  if (!$('menu').hidden) $('menu').querySelector('[aria-current], button').focus({ focusVisible: false });
}
$('burger').onclick = toggleMenu;
$('name').onclick = () => wide.matches ? toTop() : toggleMenu();
function nameSays() {
  menu(false);
  if (wide.matches) $('name').removeAttribute('aria-expanded');
  $('name').ariaLabel = wide.matches ? 'Manna, to the top' : 'Manna, menu';
}
wide.addEventListener('change', nameSays); nameSays();
$('shade').onclick = () => menu(false);
$('top').addEventListener('keydown', e => {
  if ($('menu').hidden) return;
  const rows = [...$('menu').children], d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (e.key === 'Escape') { const from = $('menu').classList.contains('list') ? $('symbol-here') : opener(); menu(false); from.focus(); }
  if (d) { e.preventDefault(); rows[(rows.indexOf(document.activeElement) + d + rows.length) % rows.length].focus(); }
  if (d || e.key === 'Escape') e.stopPropagation();
});

// ---------- a guide to saving Manna to the home screen ----------
// It comes back three times a week in a browser until Manna is saved, and never shows in the saved app. An iPhone keeps
// the saved app and Safari apart, so Safari there cannot know that Manna is saved already.
const agent = navigator.userAgent, isIPad = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const inApp = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches;
const SHARE = icon('<path d="M12 15V3.500M8 7l4-4 4 4M7.500 10.500H5V21h14V10.500h-2.500"/>'), DOTS = icon('<path stroke-width="4" d="M5 12v.1M12 12v.1M19 12v.1"/>');
const note = (key, value) => { try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch {} };
let install = null;  // Chrome and Edge hand over their own install window
addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; if (!inApp) setTimeout(guide, 2500); });
addEventListener('appinstalled', () => { note('manna-saved', 'yes'); install = null; if (sheet.className === 'guide') sheet.close(); });
if (inApp) note('manna-saved', 'yes');

function guideSteps() {
  const add = [icon('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>'), 'Scroll down to <b>Add to Home Screen</b>. It may be under <b>View More</b>.'], done = ['', 'Tap <b>Add</b>.'];
  if (/iP(hone|od|ad)/.test(agent) || isIPad) {
    // Browsers inside other apps, such as Instagram, cannot save a page.
    if (/FBAN|FBAV|Instagram|Snapchat|TikTok|musical_ly|BytedanceWebview|Line\/|LinkedIn|Pinterest|GSA\//.test(agent) || !/Safari\//.test(agent)) return [[DOTS, 'Tap the menu here and open this page in <b>Safari</b>.'], ['', 'Safari will show you how to save Manna.']];
    const version = +(agent.match(/Version\/(\d+)/)?.[1] || 0), other = /CriOS|FxiOS|EdgiOS/.test(agent);
    if (other || isIPad || /iPad/.test(agent) || version < 26) return [[SHARE, `Tap <b>Share</b>${other || isIPad || /iPad/.test(agent) ? ' near the address' : ' at the bottom of the screen'}.`], add, done];
    return [[version > 26 ? icon('<path d="M4 7h16M4 12h16M4 17h16"/>') : DOTS, `Tap ${version > 26 ? 'the lines' : 'the dots'} next to the address. Skip this if you see <b>Share</b>.`], [SHARE, 'Tap <b>Share</b>.'], add, done];
  }
  if (install) return [];
  if (/Android/.test(agent)) return [[icon('<path stroke-width="4" d="M12 5v.1M12 12v.1M12 19v.1"/>'), 'Tap your browser’s menu.'], [icon('<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>'), 'Tap <b>Add to Home screen</b> or <b>Install app</b>.'], ['', 'Tap <b>Install</b> or <b>Add</b>.']];
  return null;
}
// Right away on a first visit, then on three days in any seven, with a day off in between.
function guideDue() {
  const days = (note('manna-guide') || '').split(' ').filter(Boolean), last = n => Array.from({ length: n }, (_, k) => Taste.day(new Date(), k));
  return !days.some(d => last(2).includes(d)) && days.filter(d => last(7).includes(d)).length < 3;
}
function guide() {
  if (PREVIEW || inApp || note('manna-saved') || !guideDue() || document.hidden) return;
  const steps = guideSteps();
  if (!steps) return;
  if ($('opening') || sheet.open || !$('menu').hidden || !$('bible').hidden || now < 1 && Date.now() - linked < 45e3 || fresh && looked < 10) return setTimeout(guide, 5000);  // not over something they are doing, a card someone sent them, or the first ten cards of someone new
  note('manna-guide', [...(note('manna-guide') || '').split(' ').filter(Boolean), Taste.day(new Date())].slice(-3).join(' '));
  open(`<img src="icons/icon-192.png" alt=""><h1>Save Manna to your ${/Android|iP(hone|od|ad)/.test(agent) || isIPad ? 'home screen' : 'computer'}</h1><p>It opens like an app, with one tap. It’s free.</p>`
    + (steps.length ? `<ol>${steps.map(([i, t]) => `<li><span>${t}</span>${i}</li>`).join('')}</ol>` : '<button type="button" class="more" id="install">Install</button>')
    + '<button type="button" class="later" id="later">Not now</button>');
  sheet.className = 'guide';
}
$('page').addEventListener('click', async e => {
  if (e.target.id === 'later') sheet.close();
  if (e.target.id === 'remind-yes') {
    const b = e.target;
    b.disabled = true; await switchReminder({ checked: true }); b.disabled = false;
    if (remind.on) { sheet.close(); toast(`You will get a verse every day at ${timeOf(remind.time)}.`); }
  }
  if (e.target.id !== 'install' || !install) return;
  const window = install; install = null;
  sheet.close();
  window.prompt();
  if ((await window.userChoice).outcome === 'accepted') note('manna-saved', 'yes');
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { setTimeout(guide, 2500); setTimeout(offerReminder, 2500); } });
// The saved app offers the daily reminder by itself, with everything filled in. A phone only allows notifications after a tap
// and its own question, so it cannot be on without one. Whoever says no is asked once more a week later.
function offerReminder() {
  if (!REMINDER || PREVIEW || !inApp || !canRemind() || remind.on || Notification.permission !== 'default' || document.hidden) return;
  const [times = 0, last = 0] = (note('manna-offered') || '').split(' ').map(Number);
  if (times > 1 || times && Date.now() - last < 7 * 864e5) return;
  if ($('opening') || sheet.open || !$('menu').hidden || !$('bible').hidden || now < 1 && Date.now() - linked < 45e3) return setTimeout(offerReminder, 5000);
  note('manna-offered', `${times + 1} ${Date.now()}`);
  open(`<img src="icons/icon-192.png" alt=""><h1>A verse every day</h1><p>Manna can send you one notification a day with a Bible verse. Your phone will ask you to allow it.</p>
    <label class="switch">Time <input type="time" id="remind-time" value="${remind.time}" required></label><p id="remind-note" role="status"></p>
    <button type="button" class="more" id="remind-yes">Turn on</button><button type="button" class="later" id="later">Not now</button>`);
  sheet.className = 'guide';
}
setTimeout(offerReminder, 2500);

// ---------- the New Year greeting ----------
// Shown once, in the first week of 2027. The notification with the same words is in sw.js.
async function toPlans() {
  history.replaceState(null, '', './');
  await openBible();
  await loadSearch();
  if (search.verses.length) plansPage();
}
function greet() {
  if (PREVIEW || new Date() >= new Date(2027, 0, 8) || new Date() < new Date(2027, 0, 1) || note('manna-greeted')) return;
  if ($('opening') || sheet.open || !$('menu').hidden || !$('bible').hidden || document.hidden) return setTimeout(greet, 3000);
  note('manna-greeted', '2027');
  open(`<img src="icons/icon-192.png" alt=""><h1>Happy New Year!</h1><p>Thank you for checking out Manna. New: Bible reading plans, such as the Bible in a year or John in 21 days.</p>
    <button type="button" class="more" id="to-plans">See the reading plans</button><button type="button" class="later" id="later">Not now</button>`);
  sheet.className = 'guide';
}
setTimeout(greet, 2000);
$('page').addEventListener('click', e => { if (e.target.id === 'to-plans') { sheet.close(); toPlans(); } });
addEventListener('hashchange', () => { if (location.hash === '#plans') toPlans(); });

// ---------- opening ----------
// The sunrise stays for this long after it has appeared, however long the page took to arrive. A tap ends it.
const SUNRISE = still.matches ? 1900 : 2700;
let visible = document.hidden ? Infinity : 0;  // Safari may load the page unseen while the address is being typed
document.addEventListener('visibilitychange', () => { if (visible === Infinity && !document.hidden) visible = performance.now(); });
function onScreen(box) {
  const sun = box.querySelector('.sun').getAnimations?.()[0];
  const from = sun ? sun.startTime ?? Infinity : performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
  return Math.max(0, performance.now() - Math.max(from, visible));
}
let sunUp = false;
function opened() {
  const box = $('opening');
  if (!box) return;
  const end = () => { if (sunUp) return; sunUp = true; leave(box); };
  box.addEventListener('click', end);
  if (hurry) return end();
  const wait = () => { const left = SUNRISE - onScreen(box); left > 0 ? setTimeout(wait, Math.max(left, 50)) : end(); };
  wait();
}
let hurry = false;  // tapped before the feed was there
$('opening')?.addEventListener('click', () => { hurry = true; });
function leave(box) {
  box.className = 'gone';
  setTimeout(() => box.remove(), 320);
}
const topicList = () => `<div class="topics" role="group" aria-label="Topics">${Object.entries(TOPICS).map(([k, t]) => `<button type="button" data-topic="${k}" aria-pressed="${taste.topics.includes(k)}">${t.name}</button>`).join('')}</div>`;
const pressed = box => [...box.querySelectorAll('[data-topic][aria-pressed=true]')].map(b => b.dataset.topic);
// Someone new sees the feed first. After about five cards comes the question what they would like more of, on a card without a video if there is one soon.
function askTopics() {
  if (note('manna-topics') !== 'due' || $('opening') || sheet.open || !$('menu').hidden || !$('bible').hidden || document.hidden) return;
  const c = cards[now];
  if (looked < 6 || c && isVideo(c.item) && looked < 9) return;
  note('manna-topics', 'asked'); taste.asked = true; taste.keep();
  open(`<h1>What would you like more of?</h1><p>Pick as many as you like. You can change them in Settings.</p>${topicList()}<button type="button" class="more" id="later">Keep scrolling</button>`);
  sheet.className = 'guide';
}
function topicsPage() { open(`<h1>Topics</h1><p>Choose what you would like more of. Your thumbs count more and more as you use them.</p>${topicList()}`); }
$('page').addEventListener('click', e => {
  if (e.target.id === 'topics-too') return topicsPage();
  const b = e.target.closest('[data-topic]');
  if (!b) return;
  b.ariaPressed = b.ariaPressed !== 'true';
  taste.choose(pressed($('page'))); rethink();
});

(async () => {
  const slow = [...new Set(dates.map(d => d.split('-')[0]))].map(m => get(`months/soul-${m}`, 'author').then(r => r.filter(i => dates.includes(i.date))));  // the feed can begin without them
  for (const rows of await Promise.all([get('gospel', 'gospel'), get('verses', 'verse'), get('bible_prayers', 'prayer'), get('author_prayers', 'prayer'), get('hymns', 'hymn'), get('proverbs', 'devotional'),
    get('library', 'author'), get('passages', 'author'), get('shorts', 'short'), get('videos'), get('free_music', 'music'), get('radio', 'music'), get('podcasts', 'podcast')])) { if (rows[0]?.kind === 'verse' && !verses.length) verses = rows.map(({ id, text }) => ({ id, text })); load(rows); }
  if (!items.length) { opened(); $('loading').textContent = 'The feed could not load. Check your connection and open the app again.'; return; }
  for (const i of items.filter(i => i.use)) items.splice(items.indexOf(i), 1);  // a pointer to a video, not a card
  for (const i of [...played.list.map(e => e.item), ...Object.values(taste.kept).map(lapse)]) if (!all.has(i.id) || i.abbr && i.text && taste.saved.includes(i.id)) all.set(i.id, i);  // a verse saved in another version keeps its words; what has left the feed still opens from Saved and History
  const first = await shared();
  const place = !first && location.hash !== '#bible' && lastPlace();
  $('loading').remove(); behind(); if (place) goBack(place); else { chips(); restart(first); } if (!first && !invited && fresh && !taste.asked) note('manna-topics', 'due'); opened(); setTimeout(stir, 12000); setTimeout(guide, 2500);
  if (location.hash === '#bible') { history.replaceState(null, '', './'); openBible(); }  // back from signing in
  if (location.hash === '#plans') toPlans();  // from the New Year notification
  if (inApp) protect();
  for (const rows of await Promise.all(slow)) load(rows); await loadBooks(); chips();
  if (only === 'devotional') { const id = place?.only === only && now < 1 ? place.id : cards[now]?.item.id; restart(); cards.find(c => c.item.id === id)?.el.scrollIntoView({ behavior: 'instant' }); }
  recover();
})();
if (!PREVIEW && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// Manna on a home screen also keeps the Bible, to be read offline. It is large, so it comes when the feed has long been there, and
// someone who only looks at the page does not get it until they open the Bible or search. sw.js keeps what is fetched.
if (inApp && !PREVIEW && 'caches' in window && !navigator.connection?.saveData) setTimeout(async () => {
  for (const f of ['data/bible.txt', 'data/headings.txt', 'data/stories.txt', 'data/help.json', 'data/versions.json', 'data/languages.json']) if (!await caches.match(f).catch(() => true)) await fetch(f).then(r => r.text()).catch(() => {});
}, 20000);
}
