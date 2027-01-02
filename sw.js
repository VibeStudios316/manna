// Keeps the app and its text readable offline. The network comes first, so updates show up on the next visit.
const CACHE = 'manna-207';
const FILES = ['./', 'style.css', 'move.js', 'scenes.js', 'taste.js', 'search.js', 'youversion.js', 'link.js', 'plans.js', 'app.js', 'tag.js', 'manifest.webmanifest', 'icons/icon-192.png', 'fonts/figtree.woff2', 'fonts/young-serif.woff2',
  ...['gospel', 'verses', 'bible_prayers', 'author_prayers', 'hymns', 'library', 'passages', 'shorts', 'videos', 'free_music', 'radio', 'podcasts', 'proverbs'].map(f => `data/${f}.json`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
// The rest is kept once it has been opened, such as the Bible, and an update takes it along from the version before.
self.addEventListener('activate', e => e.waitUntil((async () => {
  const now = await caches.open(CACHE);
  for (const k of await caches.keys()) if (k !== CACHE) {
    const old = await caches.open(k);
    for (const r of await old.keys()) if (/\/data\//.test(r.url) && !await now.match(r)) await now.put(r, await old.match(r)).catch(() => {});
    await caches.delete(k);
  }
  await self.clients.claim();
})()));

// Manna moved from vibestudios316.github.io/manna to scrollmanna.com. The old address then answers every request by
// pointing to the new one, and a browser keeps likes and saved items for each address apart. So where Manna was saved to a
// home screen at the old address, it stays there, and its files come from the new one.
const HOME = 'https://scrollmanna.com/', OLD = 'https://vibestudios316.github.io';
let moved = false;
async function load(request, keep) {
  if (location.origin !== OLD) return fetch(request, keep);
  const u = new URL(request.url);
  if (u.origin !== OLD) return fetch(request, keep);
  if (!moved) {
    const r = await fetch(u.href, { ...keep, redirect: 'manual' });
    if (r.type !== 'opaqueredirect') return r;
    moved = true;
  }
  const r = await fetch(HOME + u.pathname.slice(new URL(registration.scope).pathname.length), keep);
  if (!r.ok) throw r;
  return new Response(r.body, { status: r.status, headers: r.headers });  // as if it had come from here
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), font = u.hostname.startsWith('fonts.'), signin = u.pathname.endsWith('/signin.html');
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !font) || u.pathname.includes('/music/')) return;  // songs are too big to keep
  if (signin) { if (location.origin === OLD) e.respondWith(load(e.request, { cache: 'no-cache' })); return; }  // never kept
  // The browser may hold a file for ten minutes. Ask whether it changed, so the page and its code are always the same version.
  e.respondWith(load(e.request, font ? {} : { cache: 'no-cache' }).then(r => {
    // One copy of each file, whatever version its address names, so that offline the page and its code belong together.
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(font ? e.request : u.origin + u.pathname, copy))); }
    if (r.status >= 500) throw r;
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: !font }).then(r => r || Response.error())));
});

// The daily reminder. The notification itself carries no words, so the verse of the day is picked here: the same one for everybody.
self.addEventListener('push', e => e.waitUntil((async () => {
  let title = 'Your verse for today', options = { body: 'Open Manna to read it.', data: '' };
  try {
    const r = await fetch('data/verses.json').catch(() => null) || await caches.match('data/verses.json'), short = (await r.json()).filter(v => v.text.length < 180);
    const d = new Date(), day = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5), v = short[day * 389 % short.length];
    options = { body: v.text, data: v.id }; title = v.ref;
  } catch {}
  // Once on 1 January 2027, the greeting stands in for the verse.
  const now = new Date(), c = await caches.open(CACHE);
  if (now.getFullYear() === 2027 && now.getMonth() === 0 && now.getDate() === 1 && !await c.match('data/greeted-2027')) {
    await c.put('data/greeted-2027', new Response('yes'));
    title = 'Happy New Year from Manna'; options = { body: 'Thank you for checking out Manna. New: Bible reading plans. Tap to choose one.', data: 'plans' };
  }
  await self.registration.showNotification(title, { ...options, icon: 'icons/icon-192.png', tag: 'daily' });
})()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.data, to = new URL(id === 'plans' ? './#plans' : id ? `./#read=${id}` : './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async ws => {
    const w = ws.find(w => w.url.startsWith(self.registration.scope));
    if (!w) return self.clients.openWindow(to);
    await w.focus(); await w.navigate(to).catch(() => self.clients.openWindow(to));
  }));
});
