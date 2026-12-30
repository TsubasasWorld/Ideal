// Service Worker: App offline verfügbar machen.
// Bei Änderungen an der App VERSION erhöhen, damit das iPhone die neue Version lädt.
const VERSION = 'ideal-v95';
const KI = 'ideal-ki-3';   // Fotoerkennung (~115 MB): eigener Speicher, bleibt bei App-Updates; nur bei neuem Modell erhöhen
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'fonts/barlow-latin-400.woff2',
  'fonts/barlow-latin-500.woff2',
  'fonts/barlow-latin-600.woff2',
  'fonts/barlow-condensed-latin-600.woff2',
  'fonts/barlow-condensed-latin-700.woff2',
  'app.js',
  'melder.js',
  'abgleich.js',
  'foods.js',
  'meals.js',
  'training.js',
  'training2.js',
  'mobility.js',
  'kreativ.js',
  'kreativ-ui.js', 'kraft-fig.js', 'stil.js', 'kueche.js', 'zwickt.js', 'coach.js', 'training-ui.js',
  'plus.js', 'fitbit.js', 'fitbit.html',
  'mobility-ui.js',
  'chains.js',
  'data/bls.json',
  'data/off_at.json',
  'data/off_de.json',
  'data/bodymap.json',
  'data/basic_bls.json',
  'ocr.js',
  'ki-worker.js',
  'ki-finden.js',
  'ki-menge.js',
  'data/menge.bin',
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
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Fotoerkennung: einmal laden, dann immer aus dem Speicher.
  if (/\/ki\/[^/]+\.(onnx|mjs|wasm)$/.test(url.pathname)) {
    e.respondWith(caches.open(KI).then(async (c) => {
      if (url.pathname.endsWith('/rumpf1.onnx')) e.waitUntil(c.delete(new URL('ki/rumpf.onnx', self.registration.scope).href));   // altes Modell aus einem Stück
      const hit = await c.match(req.url); if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) e.waitUntil(c.put(req.url, res.clone()).catch(() => {}));
      return res;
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
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('index.html')))
  );
});

// Erinnerung vom Boten (melder.js). Immer etwas anzeigen, sonst nimmt das iPhone die Anmeldung weg.
self.addEventListener('push', (e) => {
  let x = {}; try { x = e.data.json() || {}; } catch (f) { /* ohne Text */ }
  e.waitUntil(self.registration.showNotification(String(x.titel || 'Ideal'), { body: String(x.text || 'Schau kurz in die App.'), icon: 'icons/icon-192.png', tag: 'erinnerung', renotify: true }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => { const c = cs.find((w) => w.url.startsWith(self.registration.scope)); return c ? c.focus() : self.clients.openWindow('./'); }));
});
