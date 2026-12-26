// The app opens from the copy saved on the device and never waits for the network. When any of these files change, V changes (node tools/version.mjs), the whole set is fetched again in the background, and the next opening uses it.
const V = 'v-2795cd2a24', PICS = 'photos-1', SHELL = ['./', 'index.html', 'style.css', 'deep.css', 'engine.js', 'matchclock.js', 'say.js', 'tide-data.js', 'news.js', 'days.js', 'plays.js', 'deep.js', 'song.js', 'show.js', 'app.js', 'manifest.webmanifest', 'img/deep.webp', 'icon-180.png', 'icon-192.png', 'fonts/archivo.woff2', 'fonts/inter.woff2', 'data/games.json', 'data/history.json', 'data/schedule-2027.json', 'data/tide-in-nfl.json', 'audio/opening.mp3'];
// These can be edited on their own, so they are also checked every time the app opens. An edit shows up the time after.
const LOOSE = ['config.js', 'photos/letter.bin', 'photos/trip.bin', 'photos/key.json'];
const PHOTOS = ['tunnel', 'night', 'lights', 'desk', 'us', 'fence', 'field', 'stands', 'laugh', 'locker', 'walkout', 'board', 'gate', 'topiary', 'quad', 'elephant', 'arms', 'gameday', 'heisman', 'lobby', 'lockerus', 'endzone', 'saban'];
// Asked for with the version in the address, so a server along the way can't hand over last time's copy of one file.
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => Promise.all([...SHELL, ...LOOSE].map(async u => { const r = await fetch(`${u}?v=${V}`, { cache: 'no-cache' }); if (!r.ok) throw new Error(u); await c.put(u, r); }))).then(() => caches.open(PICS)).then(c => Promise.allSettled(PHOTOS.map(async n => { const u = `photos/${n}.bin`; if (!await c.match(u)) await c.add(u); })))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== PICS).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/sw.js')) return;
  const loose = LOOSE.some(x => u.pathname.endsWith('/' + x)), pic = !loose && u.pathname.endsWith('.bin');
  const live = () => fetch(e.request, { cache: 'no-cache' }).then(async r => { if (r.status === 200) await (await caches.open(pic ? PICS : V)).put(e.request, r.clone()); return r; });
  const kept = caches.open(pic ? PICS : V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || caches.match(e.request, { ignoreSearch: true }));
  if (loose) e.waitUntil(kept.then(r => r && live().catch(() => {})));
  e.respondWith(kept.then(r => r || live()));
});
