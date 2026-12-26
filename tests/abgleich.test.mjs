// Abgleich mit dem Dashboard (abgleich.js): Firebase ist nachgebaut, die Verschlüsselung echt
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, openApp, closeAll, baseState, ago, today } from './helpers.mjs';

const A = createRequire(import.meta.url)('../abgleich.js');
let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); srv.server.close(); });

// Nachgebautes Firebase (Anmeldung + ein Dokument je Code)
function server() {
  const b = { docs: {}, aufrufe: [], schreiben: 0, kaputt: false, konflikt: 0, zeit: 0 };
  const antwort = (status, j) => ({ ok: status < 300, status, json: async () => j });
  b.fetch = async (url, o = {}) => {
    b.aufrufe.push(`${o.method || 'GET'} ${url}`);
    if (b.kaputt) throw new TypeError('Failed to fetch');
    if (/accounts:signUp/.test(url)) return antwort(200, { idToken: 'tok', refreshToken: 'ref', expiresIn: '3600' });
    if (/securetoken/.test(url)) return antwort(200, { id_token: 'tok', refresh_token: 'ref', expires_in: '3600' });
    const u = new URL(url), id = u.pathname.split('/').pop(), doc = b.docs[id];
    if (o.method !== 'PATCH') return doc ? antwort(200, doc) : antwort(404, {});
    const vorher = u.searchParams.get('currentDocument.updateTime');
    if (b.konflikt > 0 || (vorher ? !doc || doc.updateTime !== vorher : !!doc)) { b.konflikt--; return antwort(400, { error: { status: 'FAILED_PRECONDITION' } }); }
    b.docs[id] = { fields: JSON.parse(o.body).fields, updateTime: 't' + ++b.zeit }; b.schreiben++;
    return antwort(200, b.docs[id]);
  };
  return b;
}
const speicher = () => { let v = {}; return { get: () => JSON.parse(JSON.stringify(v)), set: (o) => { v = JSON.parse(JSON.stringify(o)); } }; };
const daten = () => ({
  weights: [{ date: ago(500), kg: 99 }, { date: ago(1), kg: 92.4 }, { date: today(), kg: 92 }],
  workouts: [{ id: 'w', date: today(), name: 'Ganzkörper A', volume: 1, exercises: [{ name: 'Kniebeuge', sets: [] }] }, { date: ago(90), name: 'Alt', exercises: [] }],
  extra: [{ date: today(), kind: 'cardio', name: 'Gehen' }, { date: today(), kind: 'probe', name: 'Test' }],
  mobility: [{ date: today(), name: 'Hüfte' }, { date: today(), name: 'Aufwärmen', kind: 'vor' }],
  diary: { [today()]: [{ name: 'Geheim' }] }, profile: { weight: 92 }, cycle: ['privat'],
});
const lesen = async (b, code) => {
  const k = await A.schluessel(code); const doc = b.docs[k.id];
  assert.ok(doc, 'Dokument unter der ID aus dem Code');
  return A.entschluesseln(k.key, doc.fields.d.stringValue);
};

test('Abgleich: Paket enthält nur Gewicht und erledigte Trainings', () => {
  const p = A.paket(daten(), Date.now());
  assert.deepEqual(Object.keys(p).sort(), ['gewicht', 'stand', 'training', 'v']);
  assert.deepEqual(p.gewicht, [[ago(1), 92.4], [today(), 92]]);
  assert.deepEqual(p.training, [[today(), 'Training'], [today(), 'Ausdauer'], [today(), 'Mobility']]);
  assert.doesNotMatch(JSON.stringify(p), /Geheim|Kniebeuge|privat/);
});

test('Abgleich: verschlüsselt hochladen, mit dem Code wieder lesbar, mit fremdem Code nicht', async () => {
  const b = server(); const S = daten();
  const a = A.create({ daten: () => S, fetch: b.fetch, store: speicher(), ohneEvents: true });
  await a.einschalten();
  assert.equal(a.status().art, 'ok');
  assert.match(a.code(), /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/);
  const [id, doc] = Object.entries(b.docs)[0];
  assert.match(id, /^[0-9a-f]{64}$/);
  assert.deepEqual(Object.keys(doc.fields).sort(), ['d', 't', 'von']);
  assert.doesNotMatch(doc.fields.d.stringValue, /Ganz|92\.4/);
  assert.deepEqual((await lesen(b, a.code())).gewicht, [[ago(1), 92.4], [today(), 92]]);
  const fremd = await A.schluessel(A.neuerCode());
  await assert.rejects(A.entschluesseln(fremd.key, doc.fields.d.stringValue));
});

test('Abgleich: aus heißt kein Netzaufruf; unveränderte Daten laden nicht neu; Konflikt wird überschrieben', async () => {
  const b = server(); const S = daten(); const st = speicher();
  const a = A.create({ daten: () => S, fetch: b.fetch, store: st, ohneEvents: true, warte: 5 });
  a.geaendert(); await a.runde(); await a.ausschalten();
  assert.equal(b.aufrufe.length, 0);
  await a.einschalten();
  const n = b.aufrufe.length;
  S.diary = {}; await a.runde();
  assert.equal(b.aufrufe.length, n, 'nichts Neues, nichts geladen');
  // neu geöffnet, immer noch unverändert
  const a2 = A.create({ daten: () => S, fetch: b.fetch, store: st, ohneEvents: true });
  await a2.runde(); assert.equal(b.aufrufe.length, n);
  b.konflikt = 1; S.weights.push({ date: today(), kg: 91.5 }); await a2.runde();
  assert.equal(a2.status().art, 'ok'); assert.equal(b.schreiben, 2);
  assert.equal((await lesen(b, a2.code())).gewicht.length, 3);
});

test('Abgleich: Ausschalten leert den Stand am Server, ein Fehler dabei wird gemeldet', async () => {
  const b = server(); const S = daten();
  const a = A.create({ daten: () => S, fetch: b.fetch, store: speicher(), ohneEvents: true });
  await a.einschalten(); const code = a.code();
  b.kaputt = true;
  await assert.rejects(a.ausschalten(), /Keine Verbindung/);
  assert.equal(a.code(), code, 'bleibt eingeschaltet');
  b.kaputt = false; await a.ausschalten();
  assert.equal(a.code(), null);
  const p = await lesen(b, code);
  assert.deepEqual([p.gewicht, p.training], [[], []]);
});

// ---------------------------------------------------------------- in der App
async function app(b, state) {
  const p = await openApp(srv.url, state);
  p.netz = 0;
  await p.context().route(/googleapis\.com/, async (route) => {
    const r = route.request(); p.netz++;
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    try {
      const a = await b.fetch(r.url(), { method: r.method(), body: r.postData() });
      await route.fulfill({ status: a.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(await a.json()) });
    } catch (e) { await route.abort(); }
  });
  // Seiten-Route von openApp blockt alles Äußere; die spätere Kontext-Route käme sonst nicht zum Zug
  await p.unroute(/^https?:\/\/(?!127\.0\.0\.1)/);
  return p;
}
const profil = async (p) => { await p.click('#nav [data-nav=settings]'); await p.click('[data-action=pf][data-id=daten]'); };

test('Abgleich in der App: aus = kein Netzaufruf, einschalten, Code nicht im Backup, ausschalten', async () => {
  const b = server();
  const p = await app(b, baseState());
  await p.evaluate(() => { S.weights.push({ date: dayKey(), kg: 91 }); save(); });
  await p.waitForTimeout(1800);
  assert.equal(p.netz, 0);
  assert.equal(await p.evaluate(() => localStorage.getItem('ideal_abgleich_v1')), null);

  await profil(p);
  await p.click('[data-action=abgleich-an]');
  await p.waitForFunction(() => abgleich.status().art === 'ok');
  const code = await p.textContent('#abgleich-box b');
  assert.doesNotMatch(await p.textContent('#sheet'), /liegen nur auf diesem/);
  assert.match(await p.textContent('#abgleich-box'), /Zuletzt hochgeladen heute/);
  assert.equal((await lesen(b, code)).gewicht.at(-1)[1], 91);

  await p.click('[data-action=abgleich-kopieren]');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), code);

  const backup = await p.evaluate(async () => { let t; navigator.canShare = () => true; navigator.share = async ({ files }) => { t = await files[0].text(); }; await actions.export(); return t; });
  assert.ok(!backup.includes(code) && !backup.includes(code.replace(/-/g, '')) && !/abgleich/i.test(backup));

  await p.evaluate(() => { S.weights.push({ date: dayKey(), kg: 90.5 }); save(); });
  await p.waitForTimeout(2500);
  assert.equal((await lesen(b, code)).gewicht.at(-1)[1], 90.5);

  await p.click('[data-action=abgleich-aus]');
  await p.waitForSelector('[data-action=abgleich-an]');
  assert.deepEqual((await lesen(b, code)).gewicht, []);
  assert.deepEqual(p.errors, []);
});

test('Abgleich in der App: Serverfehler stört die App nicht, Meldung im Klartext, später nachgeholt', async () => {
  const b = server(); b.kaputt = true;
  const p = await app(b, baseState());
  await profil(p);
  await p.click('[data-action=abgleich-an]');
  await p.waitForFunction(() => abgleich.status().art === 'fehler');
  assert.match(await p.textContent('#abgleich-box'), /Fehler: Keine Verbindung zum Server/);
  await p.evaluate(() => { S.weights.push({ date: dayKey(), kg: 90 }); save(); });
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('ideal-v1')).weights.at(-1).kg), 90);
  b.kaputt = false;
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForFunction(() => abgleich.status().art === 'ok');
  assert.equal((await lesen(b, await p.textContent('#abgleich-box b'))).gewicht.at(-1)[1], 90);
  assert.deepEqual(p.errors, []);
});

// Ohne abgleich.js (z. B. alter Zwischenspeicher) läuft alles wie gewohnt
test('Abgleich: fehlt die Datei, funktioniert die App trotzdem', async () => {
  const p = await openApp(srv.url, baseState());
  await p.addInitScript(() => Object.defineProperty(window, 'Abgleich', { get: () => undefined, set: () => {} }));
  await p.reload(); await p.waitForSelector('#main h1');
  await profil(p);
  assert.equal(await p.$('#abgleich-box'), null);
  assert.deepEqual(p.errors, []);
});

test('Abgleich: voller Speicher schaltet nicht scheinbar ein, während des Ausschaltens geht Einschalten nicht', async () => {
  const voll = A.create({ ohneEvents: true, daten: () => ({}), fetch: () => { throw new Error('kein Netz erlaubt'); }, store: { get: () => ({}), set: () => { throw new Error('voll'); } } });
  assert.throws(() => voll.einschalten(), /Speicher voll/); assert.equal(voll.aktiv(), false); assert.equal(voll.code(), null);
  const weg = A.create({ ohneEvents: true, daten: () => ({}), fetch: async () => { throw new Error('Load failed'); }, store: { get: () => ({ code: 'ABCDEFGHJKLMNPQR' }), set: () => {} } });
  const p = weg.ausschalten(); assert.throws(() => weg.einschalten(), /ausgeschaltet/); await assert.rejects(p);
  assert.equal(weg.code(), 'ABCD-EFGH-JKLM-NPQR');
});
