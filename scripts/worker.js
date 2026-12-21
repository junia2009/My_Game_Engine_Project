const root = self.registration.scope
const prefix = 'stark-studio:' + root + ':'
const version = prefix + '__REVISION__'
const urls = new Set(__FILES__.map((file) => new URL(file, root).href))

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version)
      await cache.addAll(
        [...urls].map(
          (url) => new Request(url, { cache: 'reload', redirect: 'error' }),
        ),
      )
    })(),
  )
})

// Let existing sessions finish editing before activating a new build.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith(prefix) && name !== version)
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  if (request.mode === 'navigate') url.search = ''
  const key = url.href === root ? new URL('index.html', root).href : url.href
  if (!urls.has(key)) return
  event.respondWith(
    caches
      .match(key, { cacheName: version })
      .then((hit) => hit || fetch(request)),
  )
})
