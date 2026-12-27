// Opens Hanger without a signal. Pages come from the network first, so a new version is never held back;
// the copy is only used when the network doesn't answer. Files with a hash in their name never change.
const FIRST = /*FIRST*/ [];
const FILES = /*FILES*/ [];
const CACHE = 'hanger';
const at = (f) => new URL(f, self.registration.scope).href;
const HOME = () => at('./');

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      await c.add(new Request(HOME(), { cache: 'reload' }));
      await Promise.all(FIRST.map(async (f) => (await c.match(at(f))) || c.add(at(f))));
    }),
  );
});

// Runs once no page of the last version is open: only then are its files safe to drop.
self.addEventListener('activate', (e) => {
  const keep = new Set([...FILES, ...FIRST, './'].map(at));
  e.waitUntil(
    caches
      .open(CACHE)
      .then(async (c) => Promise.all((await c.keys()).filter((r) => !keep.has(r.url)).map((r) => c.delete(r))))
      .then(() => self.clients.claim()),
  );
});

async function page(request) {
  const c = await caches.open(CACHE);
  const fresh = fetch(request).then(async (res) => {
    if (res.ok) await c.put(HOME(), res.clone());
    return res;
  });
  const saved = await c.match(HOME());
  if (!saved) return fresh;
  // One bar of signal is worse than none: after a few seconds, open the copy.
  const slow = new Promise((done) => setTimeout(() => done(saved), 4000));
  return Promise.race([fresh.catch(() => saved), slow]);
}

async function file(request) {
  const c = await caches.open(CACHE);
  const saved = await c.match(request.url);
  if (saved) return saved;
  const res = await fetch(request);
  if (res.status === 200) c.put(request.url, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const path = request.url.slice(self.registration.scope.length).split(/[?#]/)[0];
  if (request.mode === 'navigate') {
    if (path === '' || path === 'index.html') e.respondWith(page(request));
  } else if (path.startsWith('assets/') || FIRST.includes(path)) e.respondWith(file(request));
});
