/* বয়স হিসাব — ইন্টারনেট ছাড়াও খোলে ও হিসাব করে */
const PREFIX = 'age-calc|' + self.registration.scope + '|';
const CACHE = PREFIX + '1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'anek-bangla-bengali.woff2', 'anek-bangla-latin.woff2'];
const ROOT = new URL('./', self.registration.scope).pathname;

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE)
  .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
  .then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

const fromCache = async key => (await caches.open(CACHE)).match(key, { ignoreSearch: true });
async function keep(key, res) {
  if (res.ok) await (await caches.open(CACHE)).put(key, res.clone()).catch(() => {});
  return res;
}
const cacheFirst = async req => (await fromCache(req)) || keep(req, await fetch(req));
/* নতুন ফাইল আগে; নেট ধীর বা বন্ধ হলে সেভ করা ফাইল */
async function networkFirst(e, key) {
  const net = fetch(e.request).then(r => keep(key, r));
  e.waitUntil(net.catch(() => {}));
  const slow = new Promise(r => setTimeout(r, 3000)).then(() => fromCache(key)).then(c => c || net);
  try {
    const res = await Promise.race([net, slow]);
    return res.ok ? res : (await fromCache(key)) || res;
  } catch {
    return (await fromCache(key)) || Response.error();
  }
}
/* অ্যাডের তালিকা বদলালে পুরোনো অ্যাডের ছবি মুছে ফেলা */
async function prune(res) {
  const d = await res.json();
  const used = new Set((d.banners || []).map(b => new URL(b.src, self.registration.scope).href));
  const c = await caches.open(CACHE);
  for (const req of await c.keys()) if (req.url.startsWith(self.registration.scope + 'ads/') && !used.has(req.url)) await c.delete(req);
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(ROOT)) return;
  const path = url.pathname.slice(ROOT.length);
  if (path === 'ads.json') {
    /* সবসময় নেট থেকে — ব্যর্থ হলে অ্যাপ বুঝতে পারে ইন্টারনেট নেই */
    const net = fetch(req);
    e.respondWith(net.then(r => r.clone()));
    e.waitUntil(net.then(r => r.ok ? prune(r.clone()) : null).catch(() => {}));
  } else if (/^ads\/[\w-]+\.(webp|jpe?g|png)$/i.test(path) || path.endsWith('.woff2')) {
    e.respondWith(cacheFirst(req));
  } else if (path === '' || SHELL.includes(path)) {
    e.respondWith(networkFirst(e, new URL(path || './', self.registration.scope).href));
  }
  /* অ্যাডমিন প্যানেলসহ বাকি ফাইল ক্যাশ হয় না */
});
