/* ============================================================
   GPS ON REAL TIME — sw.js seguro para Firebase Auth/Firestore
   ============================================================ */
const CACHE_NAME = 'gpson-rt-v4-20261231';

// Solo guardamos archivos locales básicos de la PWA
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// Dominios que NUNCA deben ser interceptados por el Service Worker
const BYPASS_HOSTS = [
  'firebaseapp.com',
  'googleapis.com',
  'gstatic.com',
  'google.com',
  'recaptcha.net',
  'firebaseio.com',
  'cloudfunctions.net'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // add individual tolerante a errores (por si falta algún icono)
      return Promise.allSettled(
        STATIC_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' }))
        )
      );
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : null))
      )
    ).then(() => self.clients.claim())
  );
});

function shouldBypass(request) {
  const url = new URL(request.url);

  // 1. POST/PUT/DELETE de Auth y Firestore pasan directo a la red
  if (request.method !== 'GET') return true;

  // 2. Rutas internas de Firebase Auth / Hosting
  if (url.pathname.startsWith('/__/') || url.pathname.includes('/__/auth')) return true;

  // 3. Dominios de Firebase / Google / reCAPTCHA
  if (BYPASS_HOSTS.some((host) => url.hostname.includes(host))) return true;

  // 4. Cualquier origen externo (CDNs, APIs) pasa directo a la red
  if (url.origin !== self.location.origin) return true;

  return false;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Si es de Firebase/API/POST, NO interceptar: dejar que el navegador lo haga directo
  if (shouldBypass(req)) return;

  const url = new URL(req.url);

  // Navegación / HTML: Network-First (siempre intenta red primero)
  // Si está offline, recién ahí devuelve index.html de caché
  if (req.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Estáticos locales (manifest, iconos)
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data && event.data.type === 'CLEAR_CACHES') {
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))));
  }
});
