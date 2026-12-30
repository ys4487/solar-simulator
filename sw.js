/* =========================================================================
   sw.js — Service Worker v30 (עצמאות מלאה ומצב אופליין 100% מקומי + אריחי כוכבים)
   • שומר מראש את כל קבצי המערכת המקומיים + תיקיית libs/ וגופנים (Pre-Cache)
   • Cache-First לטקסטורות מקומיות, נופים ונתוני קטלוגים
   • Network-First עם נפילה למטמון לנתוני TLE (לוויינים), DEM (הרים) ומזג אוויר
   ========================================================================= */

const CORE_CACHE = "solar-sim-core-v30";
const RUNTIME_CACHE = "solar-sim-runtime-v30";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./guide.html",
  "./styles.css",
  "./manifest.json",
  "./icon.png",
  "./splash.jpg",
  "./fonts/fonts.css",
  "./libs/tailwindcss.js",
  "./libs/d3.min.js",
  "./libs/topojson.min.js",
  "./libs/tz.js",
  "./libs/astronomy.browser.min.js",
  "./libs/satellite.min.js",
  "./libs/hebcal-core.min.js",
  "./libs/three.min.js",
  "./libs/OrbitControls.js",
  "./astro.js",
  "./offline-cities.js",
  "./moons-ephem.js",
  "./dso-textures.js",
  "./meteors-data.js",
  "./space-core.js",
  "./earth-globe.js",
  "./sky-stars.js",
  "./star-tiles.js",
  "./gaia-stars.js",
  "./interstellar-3d.js",
  "./sky-deepsky.js",
  "./planet-moons.js",
  "./minor-bodies.js",
  "./spacecraft-3d.js",
  "./horizon-mode.js",
  "./astro-panel.js",
  "./sky-search.js",
  "./stellarium-tools.js",
  "./horizon-landscapes.js",
  "./satellites-engine.js",
  "./sky-advanced.js",
  "./azimuth-d3.js",
  "./hebrew-ui.js",
  "./eclipses-engine.js",
  "./phenomena-finder.js",
  "./chazal-sky.js",
  "./crescent-map-3d.js",
  "./rambam-kh.js",
  "./zmanim-export.js",
  "./app-ui.js"
];

const STATIC_CDN_HOSTS = [
  "cdn.jsdelivr.net",
  "cdnjs.cloudflare.com",
  "cdn.tailwindcss.com",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "raw.githubusercontent.com"
];

const DYNAMIC_API_HOSTS = [
  "api.open-meteo.com",
  "geocoding-api.open-meteo.com",
  "celestrak.org",
  "celestrak.com",
  "api.wheretheiss.at"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CORE_CACHE).then((cache) =>
      Promise.allSettled(
        CORE_ASSETS.map((url) =>
          fetch(url, { cache: "no-cache" })
            .then((res) => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      )
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CORE_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // 1. קבצי המערכת המקומיים (כולל libs/, textures/, fonts/ ו-landscapes/): Stale-While-Revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const netFetch = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              const targetCache = url.pathname.includes("/textures/") || url.pathname.includes("/landscapes/") || url.pathname.includes("/stars/")
                ? RUNTIME_CACHE
                : CORE_CACHE;
              caches.open(targetCache).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => cached || caches.match("./index.html"));
        return cached || netFetch;
      })
    );
    return;
  }

  // 2. קטלוגי שמיים ומפות (d3-celestial, world-atlas, DSO) ו-CDN גיבוי: Cache-First + שמירה במטמון ריצה
  if (STATIC_CDN_HOSTS.some((h) => url.hostname.endsWith(h))) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && (res.ok || res.type === "opaque")) {
            const copy = res.clone();
            caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // 3. APIs דינמיים (Open-Meteo DEM / מזג אוויר, CelesTrak ו-WhereTheISS ללוויינים): Network-First עם נפילה למטמון!
  if (DYNAMIC_API_HOSTS.some((h) => url.hostname.endsWith(h))) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
