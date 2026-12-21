/* Rise service worker — cache-first, so the app opens with no signal. */
var CACHE = "rise-athlete-v16";
var CORE = ["./", "./index.html", "./manifest.webmanifest",
            "./alfred-sync.js?v=16", "./icon-180.png", "./icon-192.png", "./icon-512.png", "./icon-maskable.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () {
    return self.skipWaiting();
  }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  // Google sign-in and Calendar calls always go to the network, never the cache.
  var host = new URL(req.url).hostname;
  if (/(^|\.)(googleapis\.com|google\.com|gstatic\.com)$/.test(host)) return;

  // The page itself goes network-first, so a new version shows up the moment
  // it is published rather than one launch later. Falls back to cache offline.
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put("./index.html", copy); });
      return res;
    }).catch(function () {
      return caches.match("./index.html").then(function (hit) { return hit || caches.match("./"); });
    }));
    return;
  }

  // Everything else is cache-first: icons, fonts, anything fetched at runtime.
  e.respondWith(caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && (res.ok || res.type === "opaque")) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () { return caches.match("./index.html"); });
  }));
});
