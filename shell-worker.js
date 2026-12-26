/* The API inserts the shell fingerprint and asset list when serving /sw.js. */
const cacheName = 'prognos-shell-' + SHELL_REVISION;
const files = SHELL_FILES;
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(files.map((path) => new Request(path, { cache: 'reload' })))),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('prognos-shell-') && name !== cacheName)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    !files.includes(url.pathname) ||
    url.search
  )
    return;
  event.respondWith(
    caches
      .open(cacheName)
      .then(async (cache) => (await cache.match(url.pathname)) || fetch(event.request)),
  );
});
