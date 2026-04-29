// ENchant Service Worker v1.0
const CACHE_NAME = 'enchant-v1';
const OFFLINE_ASSETS = [
  '/enchant/',
  '/enchant/index.html',
  '/enchant/css/app.css',
  '/enchant/js/app.js',
  '/enchant/js/storage.js',
  '/enchant/js/groq.js',
  '/enchant/js/gemini.js',
  '/enchant/js/speech.js',
  '/enchant/js/avatar.js',
  '/enchant/js/gamification.js',
  '/enchant/pages/setup.html',
  '/enchant/pages/home.html',
  '/enchant/pages/conversation.html',
  '/enchant/pages/lessons.html',
  '/enchant/pages/pronunciation.html',
  '/enchant/pages/phrasebook.html',
  '/enchant/pages/progress.html',
  '/enchant/data/phrases_te_en.json',
  '/enchant/manifest.json'
];

// Install: cache all core assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(OFFLINE_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

// Activate: clean old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch: cache-first for assets, network-first for API calls
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // API calls — always network, no caching (security)
  if (url.hostname.includes('groq.com') || url.hostname.includes('googleapis.com') || url.hostname.includes('generativelanguage')) {
    event.respondWith(fetch(event.request));
    return;
  }

  // App assets — cache first, fallback to network
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => {
        // Offline fallback
        if (event.request.destination === 'document') {
          return caches.match('/enchant/index.html');
        }
      });
    })
  );
});

// Background sync for progress data
self.addEventListener('sync', event => {
  if (event.tag === 'sync-progress') {
    // Future: sync to optional cloud backup
  }
});
