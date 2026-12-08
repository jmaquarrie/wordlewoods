/* Generated asset list is substituted at build time. */
const SHELL = 'woods-shell-__BUILD_ID__'
const AUDIO = 'woods-audio'
const ASSETS = __SHELL_ASSETS__

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('woods-shell-') && key !== SHELL)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/files/woods_clips/')) {
    if (request.headers.has('range')) {
      // A cached full response can satisfy browser audio byte-range reads.
      event.respondWith((async () => {
        const cache = await caches.open(AUDIO)
        const full = await cache.match(url.href)
        const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range'))
        if (!full || !range) return fetch(request)
        const bytes = await full.arrayBuffer()
        const start = Number(range[1])
        const end = range[2] ? Math.min(bytes.byteLength - 1, Number(range[2])) : bytes.byteLength - 1
        if (start > end) return new Response(null,{status:416,headers:{'Content-Range':`bytes */${bytes.byteLength}`}})
        return new Response(bytes.slice(start,end+1),{status:206,headers:{
          'Content-Range':`bytes ${start}-${end}/${bytes.byteLength}`,
          'Content-Length':String(end-start+1),'Accept-Ranges':'bytes','Content-Type':full.headers.get('Content-Type'),
        }})
      })())
      return
    }
    event.respondWith(caches.open(AUDIO).then(async cache => {
      const saved = await cache.match(request)
      if (saved) return saved
      const response = await fetch(request)
      if (response.ok && response.status === 200) await cache.put(request,response.clone())
      return response
    }))
  } else if (request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(caches.open(SHELL).then(cache => cache.match('/')).then(saved => saved || fetch(request)))
  } else if (ASSETS.includes(url.pathname)) {
    event.respondWith(caches.open(SHELL).then(cache => cache.match(url.pathname)).then(saved => saved || fetch(request)))
  }
})
