/* Erinnerungen als Benachrichtigung, auch wenn die App zu ist (Web Push). Gleiche Datei in Ideal und Arbeitszeit.
   Die App rechnet die nächsten Erinnerungen selbst aus, verschlüsselt sie am Handy (RFC 8291) und legt sie beim Boten ab
   (Cloudflare Worker, Quelltext im Repo Babybauch unter bote/worker.js). Der sieht nur Uhrzeiten und Zeichensalat.
   Nach jeder Änderung ersetzt ein neuer Plan den alten: Erledigtes wird nicht mehr erinnert. */
(function (root) {
  'use strict';
  const BOTE = 'https://kleiner-bote.pages.dev';   // Adresse des Boten
  const te = new TextEncoder(), S = () => root.crypto.subtle;
  const roh = (u8) => { let s = ''; u8.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s); };
  const b64u = (x) => roh(new Uint8Array(x)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const un = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const kette = (...xs) => { const o = new Uint8Array(xs.reduce((n, x) => n + x.length, 0)); let i = 0; xs.forEach((x) => { o.set(x, i); i += x.length; }); return o; };
  const EC = (name) => ({ name, namedCurve: 'P-256' });
  async function hkdf(salz, ikm, info, n) {
    const k = await S().importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await S().deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salz, info }, k, n * 8));
  }
  async function verschluesseln(text, p, a) {
    const ua = un(p), eigen = await S().generateKey(EC('ECDH'), true, ['deriveBits']), pub = new Uint8Array(await S().exportKey('raw', eigen.publicKey));
    const geheim = new Uint8Array(await S().deriveBits({ name: 'ECDH', public: await S().importKey('raw', ua, EC('ECDH'), false, []) }, eigen.privateKey, 256));
    const ikm = await hkdf(un(a), geheim, kette(te.encode('WebPush: info\0'), ua, pub), 32), salz = root.crypto.getRandomValues(new Uint8Array(16));
    const key = await S().importKey('raw', await hkdf(salz, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
    const ct = new Uint8Array(await S().encrypt({ name: 'AES-GCM', iv: await hkdf(salz, ikm, te.encode('Content-Encoding: nonce\0'), 12) }, key, kette(te.encode(text), new Uint8Array([2]))));
    return kette(salz, new Uint8Array([0, 0, 16, 0, pub.length]), pub, ct);
  }
  /* merker: Name im localStorage · termine(): [{ t: Zeitpunkt in ms, titel, text }] */
  function create({ merker, termine, bote }) {
    const ziel = bote || BOTE; let g = null, uhr = null, laeuft = Promise.resolve();
    try { g = JSON.parse(root.localStorage.getItem(merker)); } catch (e) { /* noch nichts */ }
    const merken = () => { if (g) root.localStorage.setItem(merker, JSON.stringify(g)); else root.localStorage.removeItem(merker); };
    const kann = () => !!(root.navigator.serviceWorker && root.PushManager && root.Notification);
    const an = () => !!g && kann() && root.Notification.permission === 'granted';
    const anBoten = async (o) => { const r = await root.fetch(ziel + '/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); if (!r.ok) throw new Error('Der Erinnerungsdienst antwortet nicht (' + r.status + ')'); };
    async function anmelden() {
      const pm = (await root.navigator.serviceWorker.ready).pushManager; let s = await pm.getSubscription();
      if (!g) {
        if (s) await s.unsubscribe(); s = null;
        const k = await S().generateKey(EC('ECDSA'), true, ['sign', 'verify']);
        g = { id: Array.from(root.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''), o: b64u(await S().exportKey('raw', k.publicKey)), d: (await S().exportKey('jwk', k.privateKey)).d };
      }
      return s || pm.subscribe({ userVisibleOnly: true, applicationServerKey: un(g.o) });
    }
    async function runde(pflicht) {
      if (!pflicht && !an()) return;
      const s = await anmelden(), liste = termine().filter((x) => x.t > Date.now()).sort((a, b) => a.t - b.t).slice(0, 80);
      const stand = JSON.stringify([s.endpoint, liste]); if (stand === g.stand) return;   // nichts Neues
      const p = b64u(s.getKey('p256dh')), a = b64u(s.getKey('auth'));
      await anBoten({ id: g.id, ziel: s.endpoint, o: g.o, d: g.d, liste: await Promise.all(liste.map(async (x) => ({ t: x.t, daten: roh(await verschluesseln(JSON.stringify({ titel: x.titel, text: x.text }), p, a)) }))) });
      if (g) { g.stand = stand; merken(); }
    }
    const reihe = (f) => { const p = laeuft.then(f); laeuft = p.catch(() => {}); return p; };   // immer nur eine Runde, die letzte gewinnt
    async function einschalten() {
      if (await root.Notification.requestPermission() !== 'granted') throw new Error('Benachrichtigungen sind für diese App nicht erlaubt');
      const neu = !g; try { await reihe(() => runde(true)); merken(); } catch (e) { if (neu) { g = null; merken(); } throw e; }
    }
    async function ausschalten() {
      clearTimeout(uhr); if (!g) return; const alt = g; g = null; merken();
      await reihe(async () => {
        try { await anBoten({ id: alt.id, liste: [] }); } catch (e) { /* ohne Anmeldung kommt ohnehin nichts mehr an */ }
        try { const s = await (await root.navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) await s.unsubscribe(); } catch (e) { /* schon weg */ }
      });
    }
    // Nach jeder Änderung aufrufen; fasst schnelle Änderungen zusammen
    const geaendert = (warten = 800) => { if (!ziel || !an()) return; clearTimeout(uhr); uhr = setTimeout(() => { uhr = null; reihe(() => runde()).catch(() => {}); }, warten); };
    if (ziel) {
      root.addEventListener('online', () => geaendert());
      root.document.addEventListener('visibilitychange', () => geaendert(root.document.hidden ? 0 : 800));
      geaendert(1500);
    }
    return { eingerichtet: () => !!ziel, kann, an, einschalten, ausschalten, geaendert };
  }
  root.Melder = { create };
})(window);
