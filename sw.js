// Keeps the app and its text readable offline. The network comes first, so updates show up on the next visit.
const CACHE = 'manna-61';
const FILES = ['./', 'style.css', 'scenes.js', 'taste.js', 'search.js', 'youversion.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png',
  'data/bible.txt', ...['gospel', 'verses', 'bible_prayers', 'author_prayers', 'hymns', 'library', 'passages', 'old_soul', 'shorts', 'videos', 'free_music', 'radio', 'podcasts', 'older_podcasts', 'devotionals', 'proverbs', 'languages', 'versions'].map(f => `data/${f}.json`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), font = u.hostname.startsWith('fonts.');
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !font) || u.pathname.endsWith('/signin.html')) return;
  // The browser may hold a file for ten minutes. Ask whether it changed, so the page and its code are always the same version.
  e.respondWith(fetch(e.request, font ? {} : { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
