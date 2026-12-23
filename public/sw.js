const CACHE_NAME = 'vitalcare-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/welcome.mp4',
];

const CACHE_STRATEGIES = {
  static: 'cache-first',
  api: 'network-first',
  images: 'stale-while-revalidate',
};

async function installSW() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(STATIC_ASSETS);
  await self.skipWaiting();
}

async function activateSW() {
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((key) => key !== CACHE_NAME)
      .map((key) => caches.delete(key))
  );
  await self.clients.claim();
}

function isAPIRequest(url: string) {
  return url.includes('/api/') || url.includes('/auth/');
}

function isImageRequest(request: Request) {
  return request.destination === 'image' || /\.(png|jpg|jpeg|svg|webp|avif|ico)$/i.test(request.url);
}

async function handleRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);

  if (request.method !== 'GET') {
    return fetch(request);
  }

  if (isAPIRequest(request.url)) {
    return networkFirst(request);
  }

  if (isImageRequest(request)) {
    return staleWhileRevalidate(request);
  }

  return cacheFirst(request);
}

async function cacheFirst(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  if (cached) {
    const fetchPromise = fetch(request)
      .then((response) => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      })
      .catch(() => cached);
    return cached;
  }

  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    return new Response('Offline', { status: 503 });
  }
}

async function networkFirst(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE_NAME);

  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response(JSON.stringify({ error: 'Offline' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

async function staleWhileRevalidate(request: Request): Promise<Response> {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  const fetchPromise = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);

  return cached || fetchPromise;
}

self.addEventListener('install', (event) => {
  event.waitUntil(installSW());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(activateSW());
});

self.addEventListener('fetch', (event) => {
  event.respondWith(handleRequest(event.request));
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting();
  }
});

declare const self: ServiceWorkerGlobalScope;