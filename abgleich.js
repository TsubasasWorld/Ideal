/* Ideal – Abgleich mit dem Dashboard (optional, standardmäßig aus). Nur in eine Richtung: Ideal schreibt, nichts kommt zurück.
   Ende-zu-Ende verschlüsselt: Aus dem Code entstehen Speicherort und AES-256-Schlüssel, der Server sieht nur verschlüsselten Text.
   Hochgeladen werden nur Gewicht und erledigte Trainings (Datum und Art, ohne eigene Namen), sonst nichts.
   Der Code liegt in einem eigenen Speicher, nicht in den App-Daten, und kommt daher in kein Backup. */
(function (root) {
  'use strict';
  // Der apiKey ist kein Geheimnis, Schutz kommt aus den Firestore-Regeln und der Verschlüsselung
  const CONFIG = { apiKey: 'AIzaSyCQwuVN4SC-PDfDJWYbhIeBpb6ybDkno3w', projectId: 'babybauch-9425c' };

  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 32 Zeichen, ohne 0/O und 1/I
  const SPEICHER = 'ideal_abgleich_v1';
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

  function neuerCode() {
    const r = crypto.getRandomValues(new Uint8Array(16)); let s = '';
    r.forEach((b) => { s += ABC[b % 32]; });   // 256 ist durch 32 teilbar: kein Bias
    return s;
  }
  const norm = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const schoen = (c) => norm(c).replace(/(.{4})(?=.)/g, '$1-');

  async function schluessel(code) {
    const n = norm(code), te = new TextEncoder();
    const id = hex(await crypto.subtle.digest('SHA-256', te.encode('ideal-id|' + n)));
    const base = await crypto.subtle.importKey('raw', te.encode(n), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: te.encode('ideal-abgleich-v1'), iterations: 200000, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { id, key };
  }
  async function verschluesseln(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
    return JSON.stringify({ v: 1, iv: b64(iv), ct: b64(new Uint8Array(ct)) });
  }
  async function entschluesseln(key, txt) {
    const o = JSON.parse(txt);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, key, unb64(o.ct))));
  }

  /* Das ganze Paket. Es wird Feld für Feld neu gebaut, damit nie etwas anderes aus den App-Daten mitrutscht. */
  const DATUM = /^\d{4}-\d{2}-\d{2}$/;
  const vorTagen = (jetzt, n) => { const d = new Date(jetzt); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function paket(S, jetzt) {
    const liste = (a) => (Array.isArray(a) ? a.filter((x) => x && DATUM.test(x.date)) : []);
    const abG = vorTagen(jetzt, 399), abT = vorTagen(jetzt, 59);
    const gewicht = liste(S.weights).filter((w) => w.date >= abG && Number.isFinite(Number(w.kg)) && Number(w.kg) > 0)
      .map((w) => [w.date, Number(w.kg)]).sort((a, b) => a[0].localeCompare(b[0]));
    const eintrag = (art) => (x) => [x.date, art];   // nie den Namen: der kann eigener Freitext sein
    const training = [
      ...liste(S.workouts).map(eintrag('Training')),
      ...liste(S.extra).filter((x) => x.kind !== 'probe').map((x) => eintrag(x.kind === 'cardio' ? 'Ausdauer' : 'Training')(x)),
      ...liste(S.mobility).filter((m) => m.kind !== 'vor').map(eintrag('Mobility')),
    ].filter((x) => x[0] >= abT).sort((a, b) => a[0].localeCompare(b[0]));
    return { v: 1, stand: jetzt, gewicht, training };
  }
  const leer = (jetzt) => ({ v: 1, stand: jetzt, gewicht: [], training: [] });

  function klartext(e) {
    const m = (e && e.message) || String(e);
    if (/load failed|failed to fetch|networkerror|network request failed|aborted|timed? ?out/i.test(m)) return 'Keine Verbindung zum Server';
    return m;
  }

  /* opts: daten() → App-Daten · melde(status). Optional für Tests: config, fetch, store {get,set}, warte, ohneEvents */
  function create(opts) {
    const cfg = opts.config || CONFIG;
    const f = opts.fetch || ((url, o) => root.fetch(url, Object.assign({ signal: root.AbortSignal && root.AbortSignal.timeout ? root.AbortSignal.timeout(20000) : undefined }, o)));
    const store = opts.store || {
      get: () => { try { return JSON.parse(root.localStorage.getItem(SPEICHER)) || {}; } catch (e) { return {}; } },
      set: (o) => root.localStorage.setItem(SPEICHER, JSON.stringify(o)),
    };
    let s = store.get(), tok = null, k = null, laeuft = null, nochmal = false, deb = null;
    let epoche = 0, beendet = false;   // epoche: wird beim Aus-/Einschalten erhöht, alte Runden verwerfen ihr Ergebnis
    let status = { art: s.code ? 'bereit' : 'aus', text: '' };
    const melde = (art, text) => { status = { art, text: text || '' }; if (opts.melde) opts.melde(status); };
    const aktiv = () => !!s.code && !beendet;
    const speichern = () => { try { store.set(s); } catch (e) { /* Speicher voll: beim nächsten Mal */ } };
    const docUrl = (kk) => `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/familien/${kk.id}`;

    async function token() {
      if (tok && tok.ablauf > Date.now() + 60000) return tok.id;
      if (s.refresh) {
        const r = await f(`https://securetoken.googleapis.com/v1/token?key=${cfg.apiKey}`, {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refresh),
        });
        if (r.ok) { const j = await r.json(); tok = { id: j.id_token, ablauf: Date.now() + Number(j.expires_in) * 1000 }; s.refresh = j.refresh_token; speichern(); return tok.id; }
        if (r.status >= 500) throw new Error('Firebase antwortet gerade nicht (' + r.status + ')');   // nicht gleich neuen Nutzer anlegen
      }
      const r = await f(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${cfg.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
      });
      if (!r.ok) throw new Error('Anmeldung bei Firebase fehlgeschlagen (' + r.status + ')');
      const j = await r.json(); tok = { id: j.idToken, ablauf: Date.now() + Number(j.expiresIn) * 1000 }; s.refresh = j.refreshToken; speichern();
      return tok.id;
    }
    // Es gibt nur diesen einen Schreiber: bei einem Konflikt neu lesen und drüberschreiben
    async function hochladen(kk, d) {
      for (let i = 0; i < 4; i++) {
        const auth = { Authorization: 'Bearer ' + await token() };
        const alt = await f(docUrl(kk), { headers: auth });
        if (alt.status === 403) throw new Error('Zugriff verweigert, Firebase-Regeln prüfen');
        if (!alt.ok && alt.status !== 404) throw new Error('Lesen fehlgeschlagen (' + alt.status + ')');
        const zeit = alt.ok ? (await alt.json()).updateTime : null;
        const pre = zeit ? 'currentDocument.updateTime=' + encodeURIComponent(zeit) : 'currentDocument.exists=false';
        const r = await f(docUrl(kk) + '?' + pre, {
          method: 'PATCH', headers: Object.assign({ 'Content-Type': 'application/json' }, auth),
          body: JSON.stringify({ fields: { d: { stringValue: d }, t: { integerValue: String(Date.now()) }, von: { stringValue: 'ideal' } } }),
        });
        if (r.ok) return;
        let st = ''; try { st = (await r.json()).error.status || ''; } catch (e) { /* ohne Text */ }
        if (r.status === 404 || r.status === 409 || r.status === 412 || /FAILED_PRECONDITION|ALREADY_EXISTS|ABORTED/.test(st)) continue;
        if (r.status === 403) throw new Error('Zugriff verweigert, Firebase-Regeln prüfen');
        throw new Error('Speichern fehlgeschlagen (' + r.status + (st ? ', ' + st : '') + ')');
      }
      throw new Error('Speichern fehlgeschlagen, gleich nochmal');
    }

    async function eineRunde() {
      const ep = epoche;
      try {
        const p = paket(opts.daten(), Date.now());
        const summe = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([p.gewicht, p.training]))));
        if (ep !== epoche) return;
        if (summe === s.summe) { if (status.art !== 'ok') melde('ok'); return; }   // nichts Neues: kein Netzaufruf
        melde('laeuft');
        if (!k) k = await schluessel(s.code);
        await hochladen(k, await verschluesseln(k.key, p));
        if (ep !== epoche) return;
        s.summe = summe; s.zuletzt = Date.now(); speichern(); melde('ok');
      } catch (e) {
        if (ep !== epoche) return;
        const offline = root.navigator && root.navigator.onLine === false;
        melde('fehler', offline ? 'Du bist offline, wird später nachgeholt' : klartext(e));
      }
    }
    // Läuft schon eine Runde: danach noch eine anhängen
    function runde() {
      if (deb) { clearTimeout(deb); deb = null; }
      if (!aktiv()) return Promise.resolve();
      if (laeuft) { nochmal = true; return laeuft; }
      laeuft = (async () => { do { nochmal = false; await eineRunde(); } while (nochmal && aktiv()); })().finally(() => { laeuft = null; });
      return laeuft;
    }
    // Nach jeder Änderung kurz warten, dann hochladen
    function geaendert() { if (!aktiv()) return; clearTimeout(deb); deb = setTimeout(() => { deb = null; runde(); }, opts.warte || 1500); }

    function einschalten() {
      if (beendet) throw new Error('Wird gerade ausgeschaltet, gleich nochmal');
      const neu = { code: neuerCode(), refresh: s.refresh };
      try { store.set(neu); } catch (e) { throw new Error('Speicher voll, Einschalten nicht möglich'); }
      epoche++; k = null; s = neu; melde('bereit');
      return runde();
    }
    function vergessen() { epoche++; k = null; s = { refresh: s.refresh }; speichern(); melde('aus'); }
    /* Erst den Stand am Server leeren (löschen verbieten die Regeln). Klappt das nicht, bleibt der Abgleich ein und der Fehler geht an den Aufrufer. */
    async function ausschalten() {
      if (!s.code || beendet) return;
      beendet = true; clearTimeout(deb); deb = null;
      try {
        if (laeuft) await laeuft;
        if (!k) k = await schluessel(s.code);
        await hochladen(k, await verschluesseln(k.key, leer(Date.now())));
        vergessen();
      } catch (e) {
        delete s.summe; speichern();   // Server-Stand ungewiss: beim nächsten Mal sicher neu hochladen
        melde('fehler', klartext(e)); throw new Error(klartext(e));
      } finally { beendet = false; }
    }

    if (!opts.ohneEvents && root.addEventListener) {
      root.addEventListener('online', () => runde());
      root.addEventListener('pagehide', () => { if (deb) runde(); });
      if (root.document) root.document.addEventListener('visibilitychange', () => {
        if (root.document.visibilityState === 'visible') runde();
        else if (deb) runde();   // App wird verlassen: Ausstehendes sofort hochladen
      });
    }
    return { aktiv, code: () => (s.code ? schoen(s.code) : null), status: () => status, zuletzt: () => s.zuletzt || null,
      runde, geaendert, einschalten, ausschalten, vergessen };
  }

  const api = { create, paket, neuerCode, norm, schoen, schluessel, verschluesseln, entschluesseln, CONFIG };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Abgleich = api;
})(typeof window !== 'undefined' ? window : globalThis);
