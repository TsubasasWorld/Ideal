// Fitbit über Google Health: Schritte, Schlaf, Ruhepuls und Ausdauer. Nur lesen, Google → Handy, kein Server dazwischen.
// Der Zugriff von Google gilt etwa eine Stunde und liegt nur in sessionStorage, nie in S (also in keinem Backup).
// Gespeichert in S.fit: { cid, an, seit, last, neu, per, schlaf: { Tag: Minuten }, puls: { Tag: Schläge }, weg: [gelöschte Trainings] }
// Wird von index.html und von fitbit.html (Rückweg von Google, Anleitung) geladen. Beim Laden läuft nichts, was S braucht.
const FIT_API = 'https://health.googleapis.com/v4/users/me/dataTypes/'; const FIT_SC = 'https://www.googleapis.com/auth/googlehealth.';
const FIT_CID = '';   // Kennung der Google-Freigabe (kein Geheimnis). Leer: jeder trägt seine eigene ein
const FIT_TEILE = { schritte: ['activity_and_fitness', 'Schritte'], schlaf: ['sleep', 'Schlaf'], puls: ['health_metrics_and_measurements', 'Ruhepuls'], training: ['activity_and_fitness', 'Trainings'] };
// Nur Ausdauer. Krafttraining, Yoga und Ähnliches zählt Ideal selbst, Hausarbeit steckt in den Schritten
const FIT_ART = {
  gehen: ['Zügig gehen', 'WALKING POWER_WALKING RACE_WALKING NORDIC_WALKING TREADMILL_WALK INCLINE_WALK DOG_WALKING STROLLER_WALK'], wandern: ['Wandern', 'HIKING BACKPACKING MOUNTAINEERING SNOWSHOEING VIA_FERRATA'],
  rad: ['Rad', 'BIKING OUTDOOR_BIKE STATIONARY_BIKE MOUNTAIN_BIKE GRAVEL_BIKING ELECTRIC_BIKE TRACK_CYCLING BIKEPACKING CYCLOCROSS SPINNING SOULCYCLE HAND_CYCLING ASSAULT_BIKE'],
  laufen: ['Laufen', 'RUNNING TREADMILL TRACK_RUN TRAIL_RUN INCLINE_RUN STROLLER_RUN ULTRA_RUNNING SKYRUNNING CANICROSS'], schwimmen: ['Schwimmen', 'SWIMMING SWIMMING_POOL SWIMMING_OPEN_WATER AQUA_CYCLING WATER_AEROBICS WATER_JOGGING'],
  stiegen: ['Stiegen', 'STAIRCLIMBER'], rucksack: ['Rucksackmarsch', 'RUCKING WALK_WITH_WEIGHTS'], rudern: ['Rudern', 'ROWING ROWING_MACHINE KAYAKING CANOEING PADDLEBOARDING'], crosstrainer: ['Crosstrainer', 'ELLIPTICAL SKI_ERG'],
  langlaufen: ['Langlaufen', 'CROSS_COUNTRY_SKI ROLLER_SKIING BACKCOUNTRY_SKIING'], ski: ['Skifahren', 'SKIING DOWNHILL_SKI SNOWBOARDING SPLITBOARDING SNOW_SPORT'], eis: ['Eislaufen', 'ICE_SKATING SPEED_SKATING SKATING ROLLERBLADING ROLLER_SKATING'],
  tanzen: ['Tanzen', 'DANCING DANCE_CARDIO ZUMBA BALLROOM_DANCE HIP_HOP SALSA'], seil: ['Seilspringen', 'JUMPING_ROPE'], fussball: ['Fußball', 'SOCCER FUTSAL'], tennis: ['Tennis', 'TENNIS PADEL SQUASH BADMINTON TABLE_TENNIS PICKELBALL RACKET_SPORTS'],
  ballsport: ['Ballsport', 'BASKETBALL VOLLEYBALL VOLLEYBALL_BEACH HANDBALL HOCKEY RUGBY'], klettern: ['Klettern', 'CLIMBING INDOOR_CLIMBING ROCK_CLIMBING BOULDERING'], kampf: ['Kampfsport', 'BOXING KICKBOXING CARDIO_KICKBOXING MARTIAL_ARTS JUDO KARATE TAEKWONDO MUAY_THAI JIU_JITSU'],
  cardio: ['Ausdauertraining', 'AEROBIC_WORKOUT AEROBICS CARDIO_WORKOUT STEP_AEROBICS'], hiit: ['Intervalltraining', 'HIIT INTERVAL_WORKOUT TABATA_WORKOUT'] };
const fitArtOf = (typ) => Object.keys(FIT_ART).find((a) => FIT_ART[a][1].split(' ').includes(typ)) || null;
const fitTag = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fitVor = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
const fitCiv = (iv, end) => { const c = ((iv || {})[end ? 'civilEndTime' : 'civilStartTime'] || {}).date; if (c && c.year) return fitTag(new Date(c.year, c.month - 1, c.day, 12)); const t = (iv || {})[end ? 'endTime' : 'startTime']; return t ? fitTag(new Date(t)) : null; };
const fitSek = (s) => parseFloat(s) || 0;   // "1800s"
const fitUri = () => new URL('fitbit.html', location.href.split(/[?#]/)[0]).href;

function fitAuthUrl(cid, state, neu) {
  const sc = [...new Set(Object.values(FIT_TEILE).map(([s]) => `${FIT_SC}${s}.readonly`))].join(' ');
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: cid, redirect_uri: fitUri(), response_type: 'token', scope: sc, state, ...(neu ? { prompt: 'consent' } : {}) })}`;
}
// Antwort von Google lesen: { token, bis, ohne: [Teile ohne Erlaubnis], state } oder { fehler, state }
function fitRead(hash) {
  const q = new URLSearchParams(String(hash || '').replace(/^#/, '')); const state = q.get('state') || ''; if (!q.get('access_token')) return { fehler: q.get('error') || 'leer', state };
  const sc = (q.get('scope') || '').split(' '); return { token: q.get('access_token'), bis: Date.now() + Math.max(60, Number(q.get('expires_in')) || 3600) * 1000 - 60000, ohne: q.get('scope') ? Object.keys(FIT_TEILE).filter((k) => !sc.includes(`${FIT_SC}${FIT_TEILE[k][0]}.readonly`)) : [], state };
}
async function fitCall(token, path, body) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 20000);
  try {
    const r = await fetch(FIT_API + path, { method: body ? 'POST' : 'GET', cache: 'no-store', referrerPolicy: 'no-referrer', headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: c.signal });
    if (r.ok) return await r.json();
    const j = await r.json().catch(() => ({})); const e = j.error || {}; const why = JSON.stringify(e.details || '') + (e.message || '');
    throw Object.assign(new Error('fit'), { art: r.status === 401 ? 'abgelaufen' : /SERVICE_DISABLED|has not been used|is disabled/.test(why) ? 'aus' : /SCOPE|insufficient/i.test(why) ? 'erlaubnis' : r.status === 429 ? 'viel' : `${r.status}` });
  } catch (e) { throw e.art ? e : Object.assign(new Error('fit'), { art: 'netz' }); } finally { clearTimeout(t); }
}
async function fitAlle(token, typ, filter) {
  const out = []; let page = ''; let n = 0;
  do { const r = await fitCall(token, `${typ}/dataPoints:reconcile?${new URLSearchParams({ filter, ...(page ? { pageToken: page } : {}) })}`); out.push(...(r.dataPoints || [])); page = r.nextPageToken || ''; } while (page && ++n < 6);
  return out;
}
// Alles holen und auf das Nötige eindampfen: { schritte, schlaf, puls, training, fehler }
async function fitLoad(token, tage, ohne = []) {
  const ab = fitTag(fitVor(tage)); const civ = (d) => ({ date: { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() } }); const o = { v: 1, schritte: {}, schlaf: {}, puls: {}, training: [], fehler: {} };
  const job = {
    schritte: async () => { const r = await fitCall(token, 'steps/dataPoints:dailyRollUp', { range: { start: civ(fitVor(tage)), end: civ(fitVor(-1)) }, windowSizeDays: 1 }); for (const p of r.rollupDataPoints || []) { const k = fitCiv(p); const n = Number((p.steps || {}).countSum); if (k && n > 0) o.schritte[k] = n; } },
    schlaf: async () => { for (const p of await fitAlle(token, 'sleep', `sleep.interval.civil_end_time >= "${ab}"`)) { const s = p.sleep || {}; if ((s.metadata || {}).nap) continue; const k = fitCiv(s.interval, true); const m = Number((s.summary || {}).minutesAsleep) || (Date.parse((s.interval || {}).endTime) - Date.parse((s.interval || {}).startTime)) / 60000; if (k && m > 0) o.schlaf[k] = Math.round((o.schlaf[k] || 0) + m); } },
    puls: async () => { for (const p of await fitAlle(token, 'daily-resting-heart-rate', `daily_resting_heart_rate.date >= "${fitTag(fitVor(35))}"`)) { const h = p.dailyRestingHeartRate || {}; const d = h.date; const b = Number(h.beatsPerMinute); if (d && d.year && b > 0) o.puls[fitTag(new Date(d.year, d.month - 1, d.day, 12))] = b; } },
    training: async () => { for (const p of await fitAlle(token, 'exercise', `exercise.interval.civil_start_time >= "${ab}"`)) { const t = fitTrain(p); if (t) o.training.push(t); } },
  };
  await Promise.all(Object.keys(job).map((k) => (ohne.includes(k) ? Promise.reject(Object.assign(new Error('fit'), { art: 'erlaubnis' })) : job[k]()).catch((e) => { o.fehler[k] = e.art || 'daten'; })));
  return o;
}
// Ein Training von Google: Gehen zählt nur, soweit der Puls mitkommt (oder das Tempo flott ist), sonst steckt es in den Schritten
function fitTrain(p) {
  const e = p.exercise || {}; const art = fitArtOf(e.exerciseType); const date = fitCiv(e.interval); if (!art || !date) return null;
  const von = Date.parse(e.interval.startTime); const min = Math.round((fitSek(e.activeDuration) || (Date.parse(e.interval.endTime) - von) / 1000) / 60); const s = e.metricsSummary || {}; const z = s.heartRateZoneDurations;
  const hart = z ? (fitSek(z.vigorousTime) + fitSek(z.peakTime)) / 60 : 0; const mittel = z ? hart + fitSek(z.moderateTime) / 60 : 0;
  const n = art !== 'gehen' ? min : z ? Math.min(min, Math.round(mittel)) : s.averageSpeedMillimetersPerSecond >= 1400 ? min : 0;
  return n >= 10 && n <= 1440 ? { id: String(p.dataPointName || p.name || e.interval.startTime).split('/').pop().slice(0, 120), date, von, art, min: n, hart: hart >= min / 2 } : null;
}

// ---- Ab hier nur in der App (braucht S und die Helfer aus app.js)
const fitS = () => S.fit || {}; const fitCid = () => fitS().cid || FIT_CID; const fitOn = () => !!(fitCid() && fitS().an);
const fitZeit = (m) => `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ''}`;
let fitBusy = false; let fitText = '';
const fitToken = () => { try { const t = JSON.parse(sessionStorage.getItem('ideal-fit-token') || 'null'); return t && t.bis > Date.now() ? t : null; } catch (e) { return null; } };
const fitWegToken = () => { try { sessionStorage.removeItem('ideal-fit-token'); } catch (e) { /* egal */ } };
const fitTage = () => { const l = fitS().last; return l ? Math.max(3, Math.min(30, daysBetween(dayKey(new Date(l)), dayKey()) + 2)) : 7; };
// Ruhepuls: zwei Tage hintereinander mindestens 5 Schläge über dem eigenen Mittel. In der Schwangerschaft steigt er von selbst
function fitPuls() {
  const p = fitS().puls || {}; const l = Object.keys(p).filter((k) => k > addDays(dayKey(), -36) && k <= dayKey()).sort(); if (!l.length) return null;
  const alt = l.slice(0, -2).map((k) => p[k]).sort((a, b) => a - b); const basis = alt.length >= 10 ? alt[Math.floor(alt.length / 2)] : null; const [v, h] = l.slice(-2);
  return { tag: l[l.length - 1], now: p[l[l.length - 1]], basis, hoch: basis !== null && h >= addDays(dayKey(), -1) && daysBetween(v, h) === 1 && p[v] >= basis + 5 && p[h] >= basis + 5 };
}
const fitPulsHoch = () => { const p = fitOn() && !isPreg() ? fitPuls() : null; return !!p && p.hoch; };
const fitNeben = (x) => !!x.fit && x.art === 'gehen';   // automatisch erkanntes Gehen gibt Minuten, ersetzt aber kein Training
const fitGeher = () => (S.extra || []).some((x) => fitNeben(x) && x.date === dayKey());

// Geholtes übernehmen. Eigene Angaben zu Schlaf und eigene Einträge bleiben stehen
function fitMerge(d) {
  const f = S.fit = { schlaf: {}, puls: {}, weg: [], ...fitS() }; const heute = dayKey(); f.seit = f.seit || heute; const ok = (k) => /^\d{4}-\d\d-\d\d$/.test(k) && k <= heute; const zahl = (n, a, b) => typeof n === 'number' && n >= a && n <= b; const log = (k, id, v) => { S.habitLog[k] = { ...(S.habitLog[k] || {}), [id]: v }; };
  const st = S.habits.find((h) => h.id === 'steps'); const sl = S.habits.find((h) => h.id === 'sleep');
  for (const [k, n] of Object.entries(d.schritte || {})) if (st && ok(k) && zahl(n, 1, 200000)) { const alt = num(habitRaw(st, k)) || 0; if (!alt || k > f.seit || n > alt) log(k, 'steps', Math.round(n)); }   // vor der Fitbit gilt weiter, was schon da war
  for (const [k, m] of Object.entries(d.schlaf || {})) if (ok(k) && zahl(m, 30, 1200)) { f.schlaf[k] = Math.round(m); if (sl && sl.active && m >= 420 && habitRaw(sl, k) === undefined) log(k, 'sleep', true); }
  for (const [k, b] of Object.entries(d.puls || {})) if (ok(k) && zahl(b, 25, 150)) f.puls[k] = Math.round(b);
  const alt = addDays(heute, -120); for (const o of [f.schlaf, f.puls]) for (const k of Object.keys(o)) if (k < alt) delete o[k];
  const m = f.schlaf[heute]; const mo = (S.morning || {})[heute] || {}; if (m && (!mo.sleep || mo.fit)) { S.morning = S.morning || {}; S.morning[heute] = { ...mo, sleep: m >= 420 ? 3 : m >= 360 ? 2 : 1, fit: true }; }
  let neu = 0; S.extra = S.extra || []; const dabei = (d.training || []).filter((t) => t && FIT_ART[t.art] && ok(t.date) && zahl(t.min, 10, 1440)).sort((a, b) => a.von - b.von);
  for (const t of dabei) {
    const art = CARDIO.some(([v]) => v === t.art) ? t.art : 'anderes'; const ende = t.von + t.min * 60000; if (f.weg.includes(t.id)) continue;
    const da = S.extra.find((x) => x.fit === t.id); if (da) { if (da.min !== t.min) { da.min = t.min; da.sec = t.min * 60; } continue; }
    if (S.extra.some((x) => x.date === t.date && ((!x.fit && x.kind === 'cardio' && x.art === art) || (!x.fit && x.kind === 'kreativ' && (t.art === 'hiit' || t.art === 'cardio')) || (x.fit && x.von < ende && t.von < x.von + x.min * 60000)))) continue;   // schon von Hand eingetragen oder doppelt gemeldet
    S.extra.push({ id: uid(), date: t.date, kind: 'cardio', art, name: FIT_ART[t.art][0], min: t.min, sec: t.min * 60, talk: t.hart ? 'kaum' : 'kurz', fit: t.id, von: t.von }); neu++;
  }
  if (neu) S.extra.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { schritte: d.schritte && d.schritte[heute], schlaf: m, puls: f.puls[heute], neu };
}
const FIT_ERR = { netz: 'Keine Verbindung zu Google. Bist du online?', abgelaufen: 'Der Zugriff ist abgelaufen. Tipp nochmal auf „Holen“.', aus: 'Bei Google ist die „Google Health API“ für deine Freigabe noch nicht eingeschaltet (Schritt 2 der Anleitung).', viel: 'Google bremst gerade. Probier es in ein paar Minuten wieder.' };
function fitFertig(d) {
  const err = d.fehler || {}; const l = Object.keys(FIT_TEILE).filter((k) => err[k]); const arten = [...new Set(l.map((k) => err[k]))]; fitText = '';
  if (l.length) { const ohne = l.filter((k) => err[k] === 'erlaubnis').map((k) => FIT_TEILE[k][1]); const rest = arten.filter((a) => a !== 'erlaubnis');
    fitText = [ohne.length ? `Kein Zugriff auf ${coachList(ohne)}. Hol nochmal und setz bei Google alle Häkchen.` : '', ...rest.map((a) => FIT_ERR[a] || `Google hat ${coachList(l.filter((k) => err[k] === a).map((k) => FIT_TEILE[k][1]))} nicht geliefert (Fehler ${esc(String(a).slice(0, 12))}).`)].filter(Boolean).join(' '); }
  if (l.length === Object.keys(FIT_TEILE).length) { if (arten.includes('erlaubnis')) S.fit = { ...fitS(), neu: true }; save(); return false; }
  const r = fitMerge(d); S.fit.an = true; S.fit.last = Date.now(); S.fit.neu = l.some((k) => err[k] === 'erlaubnis'); save();
  const teile = [r.schritte ? `${fmt(r.schritte)} Schritte` : '', r.schlaf ? `${fitZeit(r.schlaf)} Schlaf` : '', r.puls ? `Ruhepuls ${fmt(r.puls)}` : '', r.neu ? `${r.neu} ${r.neu === 1 ? 'Training' : 'Trainings'}` : ''].filter(Boolean);
  if (!fitText) toast(teile.length ? `Geholt: ${teile.join(', ')}` : 'Geholt, für heute ist noch nichts da'); return true;
}
async function fitHolen(t) {
  if (fitBusy) return; fitBusy = true; toast('Fitbit wird geholt …'); let d;
  try { d = await fitLoad(t.token, fitTage(), t.ohne); } finally { fitBusy = false; }
  if (Object.values(d.fehler).includes('abgelaufen') || Object.values(d.fehler).includes('erlaubnis')) fitWegToken();
  fitFertig(d); render(); if (fitText) { if (!sheetDirty) openLive(fitSheet); else toast(fitText); } else if (!$('#sheet-backdrop').hidden && sheetLive) openLive(fitSheet);
}
function fitGo(per) {   // Zugriff noch gültig: gleich holen. Sonst zu Google und zurück
  const cid = fitCid(); if (!cid) return openLive(fitSheet); const t = fitToken(); if (t && !per) return fitHolen(t);
  const w = per || fitS().per || 'app'; const state = `${w === 'safari' ? 'k' : 'a'}.${[...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')}`; const url = fitAuthUrl(cid, state, fitS().neu);
  if (w === 'safari') { fitWarten = true; openLive(fitSheet); window.open(url, '_blank', 'noopener'); return; }
  try { localStorage.setItem('ideal-fit-state', JSON.stringify({ state, t: Date.now() })); } catch (e) { return toast('Der Speicher am Handy ist voll'); }
  save(); location.href = url;
}
let fitWarten = false;
function fitStart() {   // Rückweg von fitbit.html
  const h = location.hash; if (!/^#fitbit/.test(h)) return; history.replaceState(null, '', location.pathname + location.search);
  if (h === '#fitbit') { const t = fitToken(); if (t) return void fitHolen(t); }
  fitText = h === '#fitbit-nein' ? 'Du hast bei Google abgebrochen. Es wurde nichts geholt.' : 'Die Anmeldung bei Google hat nicht geklappt. Probier es nochmal oder nimm den Weg über Safari.'; openLive(fitSheet);
}
function fitSheet() {
  const f = fitS(); const on = fitOn(); const p = fitPuls(); const t = dayKey(); const z = (l, v, s) => `<li><span class="rowb"><span class="grow"><span class="rt">${l}</span>${s ? `<span class="rs">${s}</span>` : ''}</span><b class="num">${v}</b></span></li>`; const tr = (S.extra || []).filter((x) => x.fit && x.date >= weekStart());
  const hint = fitText ? `<div class="hint" role="alert">${fitText}</div>` : '';
  const einsetzen = `<h3 class="mob-h">Über Safari</h3><p class="small">Melde dich im Fenster an, das aufgeht, und tipp dort auf „Kopieren“. Dann komm hierher zurück.</p>`;
  if (fitWarten) return `<h2>Fitbit</h2>${hint}${einsetzen}<button class="primary main block" data-action="fit-ein">Einsetzen</button><button class="block" data-action="fit-safari">Fenster nochmal öffnen</button><button class="ghost block" data-action="fit-app">Doch ohne Safari</button>`;
  if (!on) return `<h2>Fitbit verbinden</h2>${hint}<p>Holt Schritte, Schlaf, Ruhepuls und Ausdauer aus deinem Google-Konto. Die Daten gehen direkt von Google auf dein Handy.</p>
    ${FIT_CID ? '' : `<label>Deine Kennung von Google<input data-bind="fit-cid" value="${esc(f.cid || '')}" placeholder="…apps.googleusercontent.com" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="small muted">Die legst du einmal an, am besten am PC. <a href="fitbit.html">Zur Anleitung</a></p>`}
    <button class="primary main block" data-action="fit-go">Mit Google verbinden</button><button class="ghost block" data-action="fit-safari">Klappt nicht? Über Safari anmelden</button>`;
  return `<h2>Fitbit</h2><p class="muted small">Zuletzt geholt ${dayKey(new Date(f.last)) === t ? 'heute' : `am ${fmtDay(dayKey(new Date(f.last)))}`} um ${new Date(f.last).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })}</p>${hint}
    <ul class="rows">${z('Schritte heute', stepsOf(t) ? fmt(stepsOf(t)) : 'noch keine')}${z('Schlaf', f.schlaf && f.schlaf[t] ? fitZeit(f.schlaf[t]) : 'noch nichts')}${z('Ruhepuls', p ? fmt(p.now) : 'noch nichts', p && p.basis && !isPreg() ? `Sonst meist ${fmt(p.basis)}${p.hoch ? ', seit zwei Tagen höher' : ''}` : '')}${z('Ausdauer diese Woche', `${fmt(tr.reduce((a, x) => a + x.min, 0))} Min.`)}</ul>
    <button class="primary main block" style="margin-top:14px" data-action="fit-go">Jetzt holen</button>
    <details ${keep('fit-info')}><summary>Was passiert damit?</summary><p class="small muted">Schritte passen deinen Verbrauch an. Schlaf füllt im Morgen-Check die erste Zeile aus, ab 7 Stunden steht dort „gut“. Ist der Ruhepuls zwei Tage mindestens 5 Schläge höher als sonst, macht der Coach das Training leichter. Dafür braucht er zuerst zwölf Tage. Ausdauer zählt für dein Wochenziel, Gehen nur dort, wo der Puls mitkommt oder das Tempo flott ist. Krafttraining trägst du weiter in Ideal ein.</p></details>
    <button class="ghost block" data-action="fit-weg">Trennen</button>`;
}
const FIT_ACTIONS = {
  'fit-open': () => { fitText = ''; fitWarten = false; openLive(fitSheet); },
  'fit-go': () => { if (!FIT_CID && !fitOn() && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(fitCid())) { fitText = 'Da fehlt noch deine Kennung. Sie endet auf „.apps.googleusercontent.com“.'; return openLive(fitSheet); } fitText = ''; fitGo(); },
  'fit-safari': () => { if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(fitCid())) return FIT_ACTIONS['fit-go'](); fitText = ''; fitGo('safari'); },
  'fit-app': () => { fitWarten = false; if (S.fit) delete S.fit.per; save(); openLive(fitSheet); },
  'fit-ein': async () => {
    let d = null; try { const x = await navigator.clipboard.readText(); d = /^IDEAL-FITBIT /.test(x) ? JSON.parse(x.slice(13)) : null; } catch (e) { return toast('Bitte nochmal tippen und „Einsetzen“ erlauben'); }
    if (!d || typeof d !== 'object') return toast('Da ist nichts von Fitbit kopiert'); const ok = fitFertig(d); if (ok) { S.fit.per = 'safari'; save(); fitWarten = false; navigator.clipboard.writeText('').catch(() => {}); } openLive(fitSheet); render();
  },
  'fit-weg': async () => {
    if (!confirm('Fitbit trennen? Was schon in Ideal steht, bleibt.')) return; const t = fitToken(); fitWegToken(); if (t) fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: t.token }) }).catch(() => {});
    delete S.fit.an; delete S.fit.cid; delete S.fit.per; S.fit.neu = true; save(); closeSheet(); render(); toast('Getrennt');
  },
};
