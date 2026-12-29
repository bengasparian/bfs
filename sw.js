// BFS service worker: lets the site install as an app and still open, with the last scores and data it saw, when the phone
// is offline, and makes return visits fast. Other sites (ESPN, the account service, news images) are never touched.
//   - files named after their contents (bfs-main.1a2b3c4d5e.js, art/...): kept and used straight from the phone
//   - the 3D library and the pages' objects: used from the phone at once, refreshed in the background
//   - everything else (the page, scores, data): the newest from the network first, the saved copy only when offline
const V = 'bfs-v2';
const FIXED = /\/(bfs(-[a-z]+)?\.[0-9a-f]{10}\.(js|css)|art\/[0-9a-f]{12}\.\w+)$/, STEADY = /\/(vendor|assets3d|icons)\//;
const save = (r, res) => { if (res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)).catch(() => {}); } return res; };
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(V).then(c => c.addAll(['./', './icons/bfs-192.png'])).catch(() => {}));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// a new version of a script or style file replaces the older one with the same name
async function tidy(url) {
  const stem = url.pathname.match(/\/(bfs(?:-[a-z]+)?)\.[0-9a-f]{10}\.(\w+)$/); if (!stem) return;
  const c = await caches.open(V), same = new RegExp(`/${stem[1]}\\.[0-9a-f]{10}\\.${stem[2]}$`), old = (await c.keys()).filter(k => same.test(new URL(k.url).pathname) && k.url !== url.href);
  await Promise.all(old.slice(0, -1).map(k => c.delete(k)));      // the one before stays, for a tab still open on it
}
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  if (FIXED.test(u.pathname)) { e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { save(r, res); if (res.ok) e.waitUntil(tidy(u)); return res; }))); return; }
  if (STEADY.test(u.pathname)) {
    e.respondWith(caches.match(r).then(m => { const net = fetch(r).then(res => save(r, res)); if (m) { e.waitUntil(net.catch(() => {})); return m; } return net; })); return; }
  e.respondWith(fetch(r).then(res => save(r, res)).catch(() => caches.match(r, {ignoreSearch: true}).then(m => m || (r.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
