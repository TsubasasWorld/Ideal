// Service Worker: App offline verfügbar machen.
// Bei Änderungen an der App VERSION erhöhen, damit das iPhone die neue Version lädt.
const VERSION = 'ideal-v69';
const KI = 'ideal-ki-3';   // Fotoerkennung (~115 MB): eigener Speicher, bleibt bei App-Updates; nur bei neuem Modell erhöhen
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'foods.js',
  'meals.js',
  'chains.js',
  'data/bls.json',
  'data/off_at.json',
  'data/off_de.json',
  'data/bodymap.json',
  'data/basic_bls.json',
  'ocr.js',
  'ki-worker.js',
  'ki-finden.js',
  'data/speisen.json',
  'widget.html',
  'health.html',
  'widget/motivation-widget.js',
  'quotes.json',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== KI).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Kopfzeilen, mit denen der Browser mehrere Prozessorkerne für die Fotoerkennung freigibt
function open2(res) {
  if (!res || !res.status || res.type === 'opaque' || res.type === 'opaqueredirect' || res.redirected) return res;
  const h = new Headers(res.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'cross-origin');
  return new Response([101, 204, 205, 304].includes(res.status) ? null : res.body, { status: res.status, statusText: res.statusText, headers: h });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Open Food Facts immer live abfragen (nicht cachen).
  if (url.hostname.endsWith('openfoodfacts.org')) return;

  // Bibliotheken vom CDN (Barcode, Texterkennung): nach dem ersten Laden aus dem Cache.
  if (url.hostname === 'unpkg.com' || url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(
      caches.open(VERSION).then(async (c) => {
        const hit = await c.match(req.url);
        if (hit) return open2(hit);
        const res = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
        if (res.ok) c.put(req.url, res.clone());
        return open2(res);
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Fotoerkennung: einmal laden, dann immer aus dem Speicher.
  if (/\/ki\/[^/]+\.(onnx|mjs|wasm)$/.test(url.pathname)) {
    e.respondWith(caches.open(KI).then(async (c) => {
      const hit = await c.match(req.url); if (hit) return open2(hit);
      const res = await fetch(req);
      if (res.ok) e.waitUntil(c.put(req.url, res.clone()).catch(() => {}));
      return open2(res);
    }));
    return;
  }

  // Eigene Dateien: zuerst Netz (damit Updates ankommen), sonst Cache.
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return open2(res);
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('index.html')).then(open2))
  );
});
