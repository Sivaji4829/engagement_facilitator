const CACHE_NAME = 'engagement-dashboard-cache-v1';
const urlsToCache = [
  '/',
  './index.html',
  './forum-analysis.html',
  './student-insights.html',
  './static/styles.css',
  './static/app.js',
  './static/nav.js',
  './static/insights.js',
  './static/analysis.js',
];

// Install event: cache core application assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('Opened cache');
        return cache.addAll(urlsToCache);
      })
  );
});

// Fetch event: serve from cache first, with a network fallback
self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => {
        // Cache hit - return response
        if (response) {
          return response;
        }
        // Not in cache - fetch from network
        return fetch(event.request);
      })
  );
});