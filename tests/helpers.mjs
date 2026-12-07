// Gemeinsame Helfer für die App-Tests: kleiner Webserver + iPhone-Browser mit Testdaten.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
// über require laden, damit auch eine global installierte Playwright-Version gefunden wird (NODE_PATH)
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain' };

export function startServer() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(ROOT, url === '/' ? 'index.html' : url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

let browser;
export async function launch() { browser = browser || await chromium.launch(); return browser; }
export async function closeAll() { if (browser) await browser.close(); browser = null; }

// Neue Seite (iPhone 13), alle Zugriffe nach außen blockiert (Open Food Facts wird bei Bedarf simuliert).
export async function openApp(baseUrl, state, { offHits = null } = {}) {
  const b = await launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
    if (offHits && /openfoodfacts/.test(route.request().url())) return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ hits: offHits }) });
    return route.abort();
  });
  await page.goto(baseUrl);
  if (state) {
    await page.evaluate((s) => localStorage.setItem('ideal-v1', JSON.stringify(s)), state);
    await page.reload();
  }
  await page.waitForSelector('#main h1');
  return page;
}

const dk = (d) => d.toISOString().slice(0, 10);
export const ago = (n) => dk(new Date(Date.now() - n * 864e5));
export const today = () => ago(0);

// Grundprofil wie im echten Einsatz
export function baseState(extra = {}) {
  return {
    profile: { sex: 'm', age: 32, height: 180, weight: 92, goalWeight: 80, activity: 1.45, rate: 0.5, trainDays: 3 },
    weights: [{ date: today(), kg: 92 }], suppsV2: true, ...extra,
  };
}
