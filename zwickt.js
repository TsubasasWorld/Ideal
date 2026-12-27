// Mir zwickt was, Soldatentest mit 6-Wochen-Plan, Technik-Check. Keine Diagnose, keine Behandlung: nur Ausweichen und langsam zurück.

// ---------------------------------------------------------------- Mir zwickt was
// S.pain = { id, since, phase: 1 ausweichen | 2 halbes Gewicht | 3 drei Viertel, at (Phase seit), asked, same, worse, stop }
// nein: Übungen, die die Stelle stark belasten. ok: Ausnahmen davon. kr: Bewegungen aus der Abwechslung, die wegfallen.
const ZW = {
  nacken: { name: 'Nacken', satz: 'dem Nacken', nein: /schulterdrücken|schulterpresse|seitheben|beinheben|pike|klimmz|aufstehen|windmühle|über kopf|overhead|farmer|tragen|umsetzen|drücken \(kb\)|halo|crunch/i, kr: 'klimmzug beinschlag farmer kofferr kofferl reissen ueberkopf halo druecken thruster windmuehle aufstehen aufsitzen umsetzen bruecke durchdrehen swing swingstopp ueberzug' },
  schulter: { name: 'Schulter', satz: 'der Schulter', nein: /dips|schulterdrücken|schulterpresse|pike|klimmz|latz|seitheben|bankdrücken|brustdrücken|brustpresse|butterfly|liegestütz|overhead|über kopf|umsetzen|drücken \(kb\)|windmühle|aufstehen|halo|swing|pullover|ab wheel|copenhagen|seitliche plank|nach unten halten|hängend|klimmzugstange/i, ok: /wandliegestütz|^liegestütz erhöht|bankdrücken am boden/i, kr: 'klimmzug hampelmann reissen ueberkopf burpee swing halo umsetzen druecken thruster windmuehle aufstehen liegestuetz bergsteiger baer krebs biest durchdrehen strecken federn haengen ausfalldreh swingstopp ueberzug' },
  ellbogen: { name: 'Ellbogen', satz: 'dem Ellbogen', nein: /bizeps|hammercurl|sz-curl|kabelcurl|trizeps|french|dips|klimmz|untergriff|enge liegestütz|farmer|tragen|handtuch|umsetzen|klimmzugstange|hängend/i, kr: 'klimmzug farmer kofferr kofferl reissen ueberkopf burpee rudern umsetzen druecken thruster tragen haengen liegestuetz krebs baer swing swingstopp ueberzug' },
  handgelenk: { name: 'Handgelenk', satz: 'dem Handgelenk', nein: /liegestütz|frontkniebeuge|umsetzen|aufstehen|bird dog|pike|ab wheel|halo|bankdrücken \(lh\)|^bankdrücken$|curls \(lh\)|sz-curl|handtuch|dips|farmer|tragen|swing/i, kr: 'klimmzug farmer kofferr kofferl reissen ueberkopf burpee liegestuetz bergsteiger baer krebs biest durchdrehen halo umsetzen aufstehen thruster ausfalldreh frosch ruderer swing haengen swingstopp ueberzug' },
  ruecken: { name: 'Unterer Rücken', satz: 'dem Rücken', nein: /kreuzheben|vorgebeugt|swing|^kniebeuge( \(lh\)| in der smith.*)?$|frontkniebeuge|kniebeuge und|hackenschmidt|beinpresse|rückenstrecken|rückenheben|good morning|umsetzen|beinheben|ab wheel|windmühle|aufstehen|farmer|tragen|rucksack|schulterdrücken \(lh\)|crunch|hängend|t-bar|military/i, kr: 'beinschlag farmer kofferr kofferl reissen ueberkopf burpee heben swing umsetzen windmuehle aufsitzen rueckenheben hockdreh standmuehle ruderer tragen wechsel thruster strecken aufstehen frosch beindreh swingstopp' },
  huefte: { name: 'Hüfte', satz: 'der Hüfte', nein: /ausfall|squat|kniebeuge|hackenschmidt|beinpresse|adduktor|copenhagen|step-up|kreuzheben|swing|beinheben|good morning|umsetzen|aufstehen|seitgehen|hip thrust/i, ok: /^kniebeuge auf den stuhl/i, kr: 'beinschlag hampelmann reissen ueberkopf burpee aufsitzen heben swing goblet thruster ausfall ausfallfrei ausfallvor ausfalldreh frosch hocke hockdreh beindreh laufen federn bergsteiger kniebeuge durchdrehen umsetzen aufstehen swingstopp' },
  knie: { name: 'Knie', satz: 'dem Knie', nein: /kniebeuge|squat|ausfall|hackenschmidt|beinpresse|beinstrecker|step-up|nordic|copenhagen|umsetzen|aufstehen/i, ok: /^kniebeuge auf den stuhl/i, kr: 'hampelmann reissen ueberkopf burpee goblet thruster ausfall ausfallfrei ausfallvor ausfalldreh kniebeuge frosch hocke hockdreh federn laufen wandsitz sesselauf baer biest bergsteiger krebs aufstehen strecken ruderer umsetzen durchdrehen' },
  sprung: { name: 'Sprunggelenk', satz: 'dem Sprunggelenk', nein: /waden|ausfall|step-up|einbeinige?s? (kniebeuge|stehen|rumän)|einbeinig stehen|split squat|zehen heben|seitgehen|farmer|tragen|nordic/i, kr: 'hampelmann farmer kofferr kofferl burpee ueberkopf federn laufen fersen einbein frosch hocke ausfall ausfallfrei ausfallvor ausfalldreh bergsteiger baer hockdreh strecken' },
};
const zwOn = () => (S.pain && ZW[S.pain.id] ? S.pain : null);
const zwBad = (z, name) => z.nein.test(name) && !(z.ok && z.ok.test(name));
const zwKr = (s) => { const p = zwOn(); if (!p) return true; const no = ZW[p.id].kr.split(' '); return s.t.every((t) => !no.includes(t[0])); };
const ZW_GYM = ['lh', 'rack', 'bank', 'kh', 'kabel', 'maschine', 'smith', 'klimm'];
// Ersatz: gleicher Hauptmuskel, schont die Stelle, Geräte vorhanden, höchstens eine Stufe über der eigenen
function zwSwap(name, z, home, taken) {
  const n = trainName(name); const main = Object.entries(musclesOf(n)).filter(([, v]) => v === 1).map(([m]) => m); const c = (S.trainCfg || {})[home ? 'home' : 'gym'] || {};
  const eq = home ? c.equip || [] : ZW_GYM; const all = Object.entries(TRAIN.slots).filter(([k]) => k !== 'kugel' && k !== 'gleichgewicht' && k !== 'schienbein').flatMap(([k, l]) => l.map((o) => [k, ...o]));
  const slot = (all.find((o) => o[1] === n) || [])[0]; const sw = TRAIN.swaps[n] || [];
  const l = all.filter((o) => o[1] !== n && !taken.has(o[1]) && !zwBad(z, o[1]) && o[3] <= (c.level || 1) + 1 && trainHas(eq, o[2]) && o[6] !== 'gap' && main.some((m) => musclesOf(o[1])[m] === 1));
  const rang = (o) => (sw.includes(o[1]) ? 0 : 4) + (o[0] === slot ? 0 : 2) + (o[2] ? 0 : 1) + (/lh/.test(o[2]) ? 1 : 0);
  const best = l.sort((a, b) => rang(a) - rang(b))[0]; return best ? best[1] : null;
}
// Übungsliste anpassen: { list, out: [[alt, neu | null]] }
function zwPlan(list, home) {
  const p = zwOn(); if (!p) return { list, out: [] }; const z = ZW[p.id]; const taken = new Set(list.map((e) => trainName(e.name))); const out = []; const res = [];
  for (const e of list) {
    if (!zwBad(z, trainName(e.name))) { res.push({ ...e }); continue; }
    if (p.phase > 1) { res.push({ ...e, sets: Math.max(1, e.sets - 1), ease: p.phase === 2 ? 0.5 : 0.75 }); out.push([e.name, e.name]); continue; }
    const n = zwSwap(e.name, z, home, taken); out.push([e.name, n]); if (!n) continue;
    taken.add(n); const std = trainStd(n); res.push({ ...e, name: n, ...(std ? { reps: std.reps, rest: std.rest } : {}) });
  }
  if (res.length && res[res.length - 1].ss) delete res[res.length - 1].ss; return { list: res, out };
}
// Aus dem Plan eine Übung im laufenden Training, beim Zurückkommen mit weniger Gewicht
function zwExercise(e, sets) {
  const x = newExercise(e.name, sets, e.reps, e.rest); if (!e.ease) return x;
  const k = exKind(e.name, e.reps); const less = !k.help && !k.timed; x.ease = true;
  x.sets = x.sets.map((s) => ({ ...s, ...(less && num(s.kg) > 0 ? { kg: kgLess(e.name, num(s.kg), e.ease) } : (k.bw || k.timed || k.band) && num(s.reps) > 0 ? { reps: Math.max(1, Math.round(num(s.reps) * e.ease)) } : {}) }));
  const s = x.sets[0] || {}; x.sug = { kg: s.kg || 0, reps: s.reps || (repRange(e.reps) || [''])[0], note: e.ease === 0.5 ? 'Langsam zurück: etwa die Hälfte von sonst' : 'Fast zurück: etwa drei Viertel von sonst' };
  if (!s.reps && !s.kg) x.sug = null; return x;
}
const ZW_PH = ['', 'Belastende Übungen sind ausgetauscht', 'Die Übungen sind zurück, mit halbem Gewicht', 'Drei Viertel vom gewohnten Gewicht'];
const zwAsk = () => { const p = zwOn(); return p && !p.stop && p.since < dayKey() && p.asked !== dayKey(); };
function zwCard() {   // Teil der Coach-Karte
  const p = zwOn(); if (!p) return `<ul class="rows">${rowBtn({ act: 'zw-open', label: 'Mir zwickt was', sub: 'Der Coach weicht aus und führt dich langsam zurück' })}</ul>`;
  const z = ZW[p.id]; if (!zwAsk()) return `<ul class="rows">${rowBtn({ act: 'zw-show', label: `${z.name} zwickt`, sub: p.stop ? 'Zuerst abklären lassen' : ZW_PH[p.phase] })}</ul>`;
  return `<div class="zw-ask"><p><b>Wie geht’s ${z.satz} heute?</b></p><div class="chips">${[['gut', 'Besser'], ['gleich', 'Gleich'], ['schlecht', 'Schlechter']].map(([v, l]) => `<button class="chip" data-action="zw-say" data-v="${v}">${l}</button>`).join('')}</div></div>`;
}
let zwPick = null;
const ZW_ROT = ['Starker Schmerz nach Sturz oder Unfall, oder es hat geknackst', 'Stark geschwollen, heiß oder gerötet', 'Taubheit, Kribbeln oder weniger Kraft', 'Du kannst nicht auftreten oder das Gelenk kaum bewegen', 'Fieber dazu, oder der Schmerz weckt dich in der Nacht'];
function zwSheet() {
  if (!zwPick) return `<h2>Mir zwickt was</h2><p class="small muted">Wo?</p><ul class="rows">${Object.entries(ZW).map(([id, z]) => rowBtn({ act: 'zw-pick', data: `data-v="${id}"`, label: z.name })).join('')}</ul>`;
  return `<h2>${ZW[zwPick].name}</h2><p>Trifft etwas davon zu?</p><ul class="zw-rot">${ZW_ROT.map((t) => `<li>${t}</li>`).join('')}</ul>
    <button class="primary main block" data-action="zw-start">Nein, es zwickt nur</button><button class="block" data-action="zw-stop">Ja, etwas davon</button><p class="small muted">Bei Brustschmerz, plötzlicher Lähmung oder wenn du Harn oder Stuhl nicht halten kannst: sofort 144.</p>`;
}
function zwShow() {
  const p = zwOn(); if (!p) return '<h2>Alles gut</h2>'; const z = ZW[p.id]; const pl = coachPlans().filter((x) => x.id !== 'soldat'); const seen = {}; pl.forEach((x) => zwPlan(x.exercises, x.prog === 'home').out.forEach(([a, b]) => { seen[a] = b; }));
  return `<h2>${z.name} zwickt</h2>${p.stop ? '<p>Lass das bitte anschauen, bevor du die Stelle wieder belastest. Bis dahin schlägt der Coach kein Training vor.</p>' : `<p>${ZW_PH[p.phase]}.</p>${Object.keys(seen).length ? `<ul class="list">${Object.entries(seen).map(([a, b]) => `<li><div class="grow"><div class="title">${esc(a)}</div><div class="sub">${p.phase > 1 ? `etwa ${p.phase === 2 ? 'die Hälfte' : 'drei Viertel'} von sonst, ein Satz weniger` : b ? `stattdessen ${esc(b)}` : 'fällt vorerst weg'}</div></div></li>`).join('')}</ul>` : ''}
    <p class="small">Leichtes Ziehen beim Training ist in Ordnung, solange es am nächsten Tag nicht schlechter ist. Bei stechendem Schmerz die Übung weglassen.</p>${zwLong(p) ? '<p class="small"><b>Das dauert schon länger.</b> Eine Physiotherapie oder ärztliche Abklärung bringt dich jetzt weiter als Abwarten.</p>' : ''}`}
    <button class="block" data-action="zw-end">Wieder gut, normal trainieren</button><button class="ghost block" data-action="zw-new">Andere Stelle</button>`;
}
const zwLong = (p) => daysBetween(p.since, dayKey()) >= 21 || (p.worse || 0) >= 2 || (p.phase === 1 && daysBetween(p.at, dayKey()) >= 14);

// ---------------------------------------------------------------- Soldatentest und 6-Wochen-Plan
// S.tests = [{ date, art: 'boden' | 'wand', liege, knie, stuetz, gehen }], S.soldat = { start, mode: 'statt' | 'dazu', base }
const SO = [['liege', 'Liegestütze', 'So viele saubere wie möglich, höchstens zwei Minuten. Pause nur oben im Stütz.', 120, 'Wiederholungen'], ['knie', 'Kniebeugen', 'So viele wie möglich in einer Minute. Oberschenkel etwa waagrecht, Fersen am Boden.', 60, 'Wiederholungen'],
  ['stuetz', 'Unterarmstütz', 'Halten, bis die Hüfte durchhängt.', 0, 'Sekunden'], ['gehen', '2 km flott gehen', 'Freiwillig, geht auch an einem anderen Tag. Flach, ohne zu laufen. Auf der Laufbahn sind das fünf Runden.', 0, 'Minuten']];
const SO_MAX = { liege: 300, knie: 200, stuetz: 1800, gehen: 90 }; const SO_PAUSE = 180;
const soFig = (k, art) => ({ liege: art === 'wand' ? 'wandstuetz' : 'liegestuetz', knie: 'kniebeuge', stuetz: 'plank' })[k];
// Woche: Runden und Anteil vom Testwert. Woche 4 ist leichter, die letzte auch, damit du frisch in den Test gehst.
const SO_W = [[4, 0.5], [5, 0.5], [4, 0.6], [3, 0.5], [5, 0.65], [3, 0.55]];
let soArt = null; let soTick = null; let soBeep = null;
const soLast = () => (S.tests || []).slice(-1)[0] || null;
const soPer = () => (S.soldat && S.soldat.mode === 'statt' ? 3 : 2);
const soDone = () => (S.soldat ? (S.extra || []).filter((x) => x.sid === 'soldat' && x.date >= S.soldat.start && x.done >= x.total / 2).length : 0);
const soWeek = () => Math.min(6, Math.floor(soDone() / soPer()) + 1);
const soEnd = () => !!S.soldat && soDone() >= soPer() * 6;
function soMengen(b, w) {   // Runden und Übungen einer Woche aus den Testwerten
  const [r, f] = SO_W[w - 1]; const n = (v, min, max) => Math.max(min, Math.min(max, Math.round(v * f)));
  return [r, [[b.art === 'wand' ? 'wandstuetz' : 'liegestuetz', n(b.liege, 2, 40)], ['kniebeuge', n(b.knie, 4, 40)], ['bauchrudern', w < 4 ? 10 : 12], ['plank', Math.round(n(b.stuetz, 10, 90) / 5) * 5, 'Sekunden'], ['ausfalldreh', 3, 'je Seite']]];
}
function soSession() {
  if (!S.soldat) return null; const w = soWeek(); const [r, t] = soMengen(S.soldat.base, w);
  const p = zwOn(); const no = p ? ZW[p.id].kr.split(' ') : []; const l = t.filter((x) => !no.includes(x[0]));
  return { id: 'soldat', name: `Soldatenplan, Woche ${w}`, g: 'heer', level: 1, art: 'runden', runden: r, pause: 60, min: Math.round(r * 3.5), wozu: `Einheit ${Math.min(soDone() + 1, soPer() * 6)} von ${soPer() * 6}, Mengen aus deinem Test`, t: l.length ? l : [['bauchrudern', 10]] };
}
const soWochen = () => { const d = soDone(); const p = soPer(); return `<div class="so-w" role="img" aria-label="Einheit ${Math.min(d + 1, p * 6)} von ${p * 6}">${SO_W.map((_, i) => `<span class="${i + 1 === soWeek() && !soEnd() ? 'h' : ''}">${i + 1}<i><b style="width:${Math.round(Math.max(0, Math.min(1, (d - i * p) / p)) * 100)}%"></b></i></span>`).join('')}</div><p class="small muted">Einheit ${Math.min(d + 1, p * 6)} von ${p * 6}, die Mengen kommen aus deinem Test.</p>`; };
const soZahl = (k, v) => `${fmt(v, v % 1 ? 1 : 0)}${k === 'stuetz' ? ' s' : k === 'gehen' ? ' Min.' : ''}`;
function soSheet() {   // Überblick vor dem Start
  const old = soLast(); const nach = old && !old.gehen && daysBetween(old.date, dayKey()) <= 14;
  return `<h2>Soldatentest</h2><p>Vier Übungen, eine nach der anderen, etwa 15 Minuten. Du misst dich nur mit dir selbst.</p>
    <button class="primary main block" data-action="so-go">Test beginnen</button>
    ${nach ? '<button class="block" data-action="so-go" data-nur="1">Nur die 2 km nachtragen</button>' : ''}
    <ul class="rows ab-rows">${SO.map(([k, n, , sec]) => `<li class="ab-r"><div class="rowb">${soFig(k) ? krFig(soFig(k, soArt), 'paar') : '<span class="ab-km num">2 km</span>'}<span class="grow"><span class="rt">${n}</span><span class="rs">${old && old[k] ? `Zuletzt ${soZahl(k, old[k])}` : k === 'gehen' ? 'Freiwillig, zum Schluss' : sec ? `${sec === 120 ? 'Zwei Minuten' : 'Eine Minute'} Zeit` : 'So lange du kannst'}</span></span></div></li>`).join('')}</ul>
    <h3 class="tr-h">Liegestütze</h3><div class="chips">${[['boden', 'Am Boden'], ['wand', 'An der Wand']].map(([v, l]) => `<button class="chip ${soArt === v ? 'on' : ''}" data-action="so-art" data-v="${v}">${l}</button>`).join('')}</div>
    <p class="small muted">Vorher ein paar Minuten aufwärmen. Nicht bei Herzkrankheit, unbehandeltem Bluthochdruck, frischer Verletzung oder Infekt. Bei Brustschmerz oder Schwindel sofort aufhören.</p>`;
}
// ---- Ablauf. S.soAct = { date, art, i: Übung, ph: 'info' | 'bereit' | 'lauf' | 'wert' | 'pause', t: Beginn der Phase, v: Werte, nur: nur 2 km }
const soOn = () => !!(S.soAct && S.soAct.ph !== 'info' && S.soAct.ph !== 'wert');
const soSec = () => { const a = S.soAct; return a.ph === 'bereit' ? 5 : a.ph === 'pause' ? SO_PAUSE : SO[a.i][3]; };
const soNow = () => { const s = Math.max(0, Math.floor((Date.now() - S.soAct.t) / 1000)); return soSec() ? Math.max(0, soSec() - s) : s; };
function soPh(ph, i) {
  const a = S.soAct; if (!a) return; a.ph = ph; if (i !== undefined) a.i = i; a.t = Date.now(); soBeep = null;
  if (ph === 'bereit' || ph === 'lauf') mobTone(ph === 'lauf' ? [660] : [440]); if (ph === 'bereit') sprich(`Bereitmachen. ${SO[a.i][1]}.`); else if (ph === 'lauf') sprich('Los.'); save(); render(); window.scrollTo(0, 0); soLoop();
}
function soLoop() { clearInterval(soTick); if (soOn()) soTick = setInterval(soTickFn, 200); }
function soTickFn() {
  if (!soOn()) return clearInterval(soTick); const n = soNow(); const a = S.soAct;
  if (soSec() && n <= 0) { if (a.ph === 'bereit') return soPh('lauf'); mobTone([660, 660, 880]); sprich(a.ph === 'pause' ? 'Die Pause ist vorbei.' : 'Stopp, die Zeit ist um.'); return soPh(a.ph === 'pause' ? 'info' : 'wert'); }
  if (soSec() && n <= 3 && soBeep !== n) { soBeep = n; mobTone([330]); }
  const e = $('#so-n'); if (e) { e.textContent = a.ph === 'bereit' ? n : mobClock(n); $('.mobi').classList.toggle('last', !!soSec() && n <= 3); } const b = $('.tr-bal i'); if (b) b.style.width = `${Math.round((n / SO_PAUSE) * 100)}%`;
}
function soStopp() {   // Uhr angehalten: gemessene Zeit übernehmen
  const a = S.soAct; const [k, , , sec] = SO[a.i]; const s = Math.max(1, Math.floor((Date.now() - a.t) / 1000)); if (!sec) a.v[k] = k === 'gehen' ? r1(s / 60) : s; soPh('wert');
}
function soWeiter() {   // Wert prüfen und zur nächsten Übung
  const a = S.soAct; const k = SO[a.i][0]; const x = num(a.v[k]) || 0; const v = k === 'gehen' ? r1(x) : Math.round(x);
  if (!(v > 0)) return toast(k === 'gehen' ? 'Wie viele Minuten waren es?' : 'Trag eine Zahl ein, mindestens 1'); if (v > SO_MAX[k]) return toast('Schau die Zahl noch einmal an');
  a.v[k] = v; return a.i + 1 < SO.length ? soPh('pause', a.i + 1) : soFertig();
}
function soFertig() {
  const a = S.soAct; clearInterval(soTick); S.soAct = null;
  if (a.nur) { const t = soLast(); if (t && num(a.v.gehen)) t.gehen = a.v.gehen; } else { const v = {}; for (const [k] of SO) v[k] = num(a.v[k]) || 0; S.tests = [...(S.tests || []).filter((x) => x.date !== a.date), { date: a.date, art: a.art, ...v }]; }
  save(); render(); mobTone([660, 660, 880]); openLive(soResult);
}
function viewSo() {
  const a = S.soAct; const [k, n, text, sec, einh] = SO[a.i]; const old = soLast(); const alt = old && old[k] && (k !== 'liege' || old.art === a.art) ? old[k] : 0; const fig = soFig(k, a.art); const f = (m) => (fig ? abFig(krFig(fig, m)) : '<span class="ab-luft"></span>');
  const uhr = (v) => `<b class="num mobi-n" id="so-n">${v}</b>`; const zuletzt = alt ? `Zuletzt ${soZahl(k, alt)}` : ''; let mid; let main; let l = ''; let r = '';
  if (a.ph === 'pause') {
    mid = `<h2 class="ab-t">Pause</h2><p class="ab-x">Dann ${n}. ${k === 'gehen' ? 'Zieh dich dafür an, oder mach es an einem anderen Tag.' : 'Schüttel dich aus und trink einen Schluck.'}</p>${f('A')}${uhr(mobClock(soNow()))}<div class="tr-bal"><i style="width:${Math.round((soNow() / SO_PAUSE) * 100)}%"></i></div>`; main = ['so-ph', 'Gleich weiter', 'info'];
  } else if (a.ph === 'wert') {
    mid = `<h2 class="ab-t">${n}</h2><p class="ab-x">${sec ? 'Wie viele saubere waren es?' : k === 'gehen' ? 'Wie lange hast du gebraucht?' : 'Passt die Zeit?'}${zuletzt ? ` ${zuletzt}.` : ''}</p>${f('A')}
      <div class="tr-num"><button data-action="so-step" data-d="-1" aria-label="weniger">−</button><label><input class="num" data-bind="so" data-k="${k}" inputmode="${k === 'gehen' ? 'decimal' : 'numeric'}" value="${esc(trKgTxt(a.v[k]))}" placeholder="–" style="width:${trCh(a.v[k])}" aria-label="${n}, ${einh}"><span>${sec ? 'Mal' : k === 'gehen' ? 'Min.' : 'Sek.'}</span></label><button data-action="so-step" data-d="1" aria-label="mehr">+</button></div>`;
    main = ['so-weiter', a.i + 1 < SO.length ? 'Weiter' : 'Ergebnis ansehen']; l = '<button data-action="so-ph" data-v="info">Noch einmal</button>';
  } else {
    const lauf = a.ph === 'lauf'; const bereit = a.ph === 'bereit';
    mid = `<h2 class="ab-t">${n}${k === 'liege' && a.art === 'wand' ? ' an der Wand' : ''}</h2><p class="ab-x">${text}</p>${f(lauf && sec ? 'AB' : 'A')}<p class="ab-l">${bereit ? 'Bereitmachen' : zuletzt || (lauf ? (sec ? 'Zähl laut mit' : 'Los') : 'Leg das Handy so hin, dass du es siehst')}</p>${uhr(bereit ? soNow() : lauf ? mobClock(soNow()) : mobClock(sec))}`;
    main = lauf ? ['so-stopp', 'Fertig'] : bereit ? ['so-ph', 'Doch noch nicht', 'info'] : ['so-ph', 'Uhr starten', k === 'gehen' ? 'lauf' : 'bereit'];
    if (a.ph === 'info') { l = '<button data-action="so-ph" data-v="wert">Zahl eintragen</button>'; r = k === 'gehen' && !a.nur ? '<button data-action="so-fertig">Heute nicht</button>' : ''; }
  }
  return `<div class="mobi" data-t="${a.ph === 'lauf' ? 'work' : 'rest'}">${abHead('Soldatentest', a.nur ? '2 km nachtragen' : `Übung ${a.i + 1} von ${SO.length}`, a.nur ? [] : SO.map((_, i) => (i < a.i ? 1 : i === a.i && a.ph === 'wert' ? 0.8 : i === a.i && a.ph === 'lauf' ? 0.4 : 0)), 'so-stop')}<div class="ab-mid">${mid}</div>
    <div class="mobi-btns"><button class="${a.ph === 'bereit' ? '' : 'primary '}main block" data-action="${main[0]}" data-v="${main[2] || ''}">${main[1]}</button>${abNav(l, r)}</div></div>`;
}
function soResult() {
  const l = S.tests || []; const t = l[l.length - 1]; if (!t) return '<h2>Soldatentest</h2>'; const o = l.length > 1 ? l[l.length - 2] : null; const plans = S.plans.some((p) => p.exercises.length); const running = S.soldat && !soEnd(); const [r, m] = soMengen(t, 1);
  return `<h2>Dein Ergebnis</h2><ul class="so-e">${SO.filter(([k]) => t[k]).map(([k, n]) => { const same = o && o[k] && (k !== 'liege' || o.art === t.art); const d = same ? r1(t[k] - o[k]) : 0; return `<li><span>${n}${k === 'liege' && t.art === 'wand' ? ' an der Wand' : ''}${same ? `<span class="muted small so-v">${d === 0 ? `gleich wie ${fmtDay(o.date)}` : `${d > 0 ? '+' : '−'}${fmt(Math.abs(d), d % 1 ? 1 : 0)} seit ${fmtDay(o.date)}`}</span>` : ''}</span><b class="num">${soZahl(k, t[k])}</b></li>`; }).join('')}</ul>
    ${running ? `<h3 class="tr-h">Dein Plan läuft</h3>${soWochen()}<p class="small">Mit einem neuen Start rechnet der Plan ab Woche 1 mit den Werten von heute.</p>` : `<h3 class="tr-h">6 Wochen, dann noch einmal</h3><p>Zum Start ${r} Runden: ${m.map((x) => esc(krAmount(x))).join(', ')}. Dann wird es mehr, Woche 4 ist leichter.</p>`}
    <button class="${running ? '' : 'primary '}main block" data-action="so-start" data-v="${plans ? 'dazu' : 'statt'}">${plans ? 'Zum Krafttraining dazu, 2 Mal pro Woche' : 'Plan starten, 3 Mal pro Woche'}</button>
    ${plans ? '<button class="block" data-action="so-start" data-v="statt">Statt Krafttraining, 3 Mal pro Woche</button>' : ''}<button class="ghost block" data-action="close-sheet">${running ? 'Plan so lassen' : 'Nur der Test'}</button>`;
}
function soRow() {
  const t = soLast(); return rowBtn({ act: 'so-open', label: 'Soldatentest', sub: S.soldat && !soEnd() ? `Plan läuft: Woche ${soWeek()} von 6` : t ? `Zuletzt am ${fmtDay(t.date)}` : 'Vier Übungen, danach ein Plan für 6 Wochen' }) + (S.soldat ? rowBtn({ act: 'so-del', label: 'Soldatenplan beenden' }) : '');
}

// ---------------------------------------------------------------- Technik-Check: eigenes Video in Zeitlupe, nur am Handy
let tvUrl = null; let tvName = ''; let tvRate = 0.5; let tvLine = null;
const TV_SEITE = [[/seitheben|bizeps|curl|face|butterfly|schulterdrücken|schulterpresse/i, 'Von vorne, Handy auf Brusthöhe'], [/klimmz|latz/i, 'Von hinten, Handy auf Brusthöhe'], [/./, 'Genau von der Seite, Handy auf Hüfthöhe']];
const tvFree = () => { if (tvUrl) URL.revokeObjectURL(tvUrl); tvUrl = null; tvLine = null; };
function tvPoints(name) { const c = trainCue(name); if (!c) return []; return [...c[0].split(/(?<=[.!?])\s+/), `Nicht so: ${c[1]}`].filter((x) => x.trim()); }
function tvSheet() {
  const pts = tvPoints(tvName); const side = TV_SEITE.find(([re]) => re.test(tvName))[1];
  return `<h2>Technik-Check</h2>${tvUrl ? '' : `<label>Übung</label><select data-bind="tv-name">${[...new Set([tvName, ...exNameOptions().filter((n) => trainCue(n))])].filter(Boolean).map((n) => `<option ${n === tvName ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><p class="small">${side}. Der ganze Körper im Bild, fünf Wiederholungen reichen.</p>`}
    <div id="tv-box">${tvUrl ? '' : '<label class="tv-pick">Video aufnehmen oder auswählen<input type="file" accept="video/*" data-bind="tv-file"></label>'}</div>
    ${tvUrl ? `<div class="chips">${[0.25, 0.5, 1].map((r) => `<button class="chip ${tvRate === r ? 'on' : ''}" data-action="tv-rate" data-v="${r}">${r === 1 ? 'Normal' : `${fmt(r * 100)} %`}</button>`).join('')}</div>
      <div class="tv-b"><button data-action="tv-step" data-v="-1" aria-label="Ein Bild zurück">‹ Bild</button><button data-action="tv-play">Abspielen</button><button data-action="tv-step" data-v="1" aria-label="Ein Bild vor">Bild ›</button></div>
      <button class="ghost block" data-action="tv-line">${tvLine === null ? 'Hilfslinie einblenden' : 'Hilfslinie ausblenden'}</button>` : ''}
    ${pts.length ? `<h3 class="mob-h">Darauf schauen</h3><ul class="zw-rot">${pts.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${tvUrl ? '<button class="block" data-action="tv-new">Anderes Video</button>' : ''}<p class="small muted">Du beurteilst selbst, die App wertet nichts aus. Das Video wird nicht gespeichert und nicht verschickt.</p>`;
}
const tvOpen = () => { openSheet(tvSheet()); tvMount(); };
function tvMount() {   // Video bleibt außerhalb von render(), sonst würde es dauernd neu laden
  const b = $('#tv-box'); if (!b || !tvUrl) return; b.innerHTML = '<video playsinline muted loop preload="auto"></video><i hidden></i><input type="range" min="0" max="1000" value="0" aria-label="Stelle im Video">';
  const v = b.querySelector('video'); const r = b.querySelector('input'); const i = b.querySelector('i'); v.src = tvUrl; v.playbackRate = tvRate; v.defaultPlaybackRate = tvRate;
  v.onloadedmetadata = () => { v.playbackRate = tvRate; if (!v.currentTime) v.currentTime = 0.01; }; v.ontimeupdate = () => { if (v.duration && document.activeElement !== r) r.value = Math.round(v.currentTime / v.duration * 1000); };
  v.onplay = v.onpause = () => { const x = $('[data-action=tv-play]'); if (x) x.textContent = v.paused ? 'Abspielen' : 'Pause'; };
  v.onerror = () => { if (!tvUrl) return; tvFree(); tvOpen(); toast('Dieses Video kann das Handy nicht abspielen'); };
  r.oninput = () => { v.pause(); if (v.duration) v.currentTime = r.value / 1000 * v.duration; };
  const put = (x) => { i.hidden = x === null; if (x !== null) i.style.left = `${x}%`; }; put(tvLine);
  v.onpointerdown = v.onpointermove = (e) => { if (tvLine === null || (e.type === 'pointermove' && !e.buttons)) return; const q = v.getBoundingClientRect(); tvLine = Math.max(1, Math.min(99, (e.clientX - q.left) / q.width * 100)); put(tvLine); }; v.style.touchAction = tvLine === null ? '' : 'pan-y';
}
const tvVid = () => $('#tv-box video');
const tvRe = () => { const v = tvVid(); const t = v ? v.currentTime : 0; const y = $('#sheet').scrollTop; tvOpen(); const n = tvVid(); if (n) n.addEventListener('loadedmetadata', () => { n.currentTime = t; }, { once: true }); $('#sheet').scrollTop = y; };

function zwChange(el) {   // Eingaben aus dieser Datei, true = erledigt
  const b = el.dataset.bind;
  if (b === 'so') { if (S.soAct) { S.soAct.v[el.dataset.k] = el.value; el.style.width = trCh(el.value); save(); } return true; }
  if (b === 'tv-name') { tvName = el.value; tvOpen(); return true; }
  if (b === 'tv-file') { const f = el.files && el.files[0]; if (!f) return true; tvFree(); tvUrl = URL.createObjectURL(f); tvOpen(); return true; }
  return false;
}
const ZW_ACTIONS = {
  'zw-open': () => { zwPick = null; openLive(zwSheet); }, 'zw-new': () => { zwPick = null; openLive(zwSheet); }, 'zw-pick': (el) => { zwPick = el.dataset.v; render(); $('#sheet').scrollTop = 0; }, 'zw-show': () => openLive(zwShow),
  'zw-start': () => { const t = dayKey(); S.pain = { id: zwPick, since: t, phase: 1, at: t }; save(); render(); openLive(zwShow); },
  'zw-stop': () => { const t = dayKey(); S.pain = { id: zwPick, since: t, phase: 1, at: t, stop: true }; save(); render(); openLive(zwShow); },
  'zw-end': () => { const old = S.pain; S.pain = null; save(); closeSheet(); render(); toast('Ab jetzt wieder normal', () => { S.pain = old; }); },
  'zw-say': (el) => {
    const p = zwOn(); if (!p) return; const old = { ...p }; const t = dayKey(); const v = el.dataset.v; p.asked = t; let msg = 'Gemerkt, wir bleiben dabei';
    if (v === 'gut' && daysBetween(p.at, t) >= 2) { if (p.phase >= 3) { S.pain = null; msg = 'Wieder normal, schön'; } else { p.phase++; p.at = t; msg = ZW_PH[p.phase]; } }
    else if (v === 'gut') msg = 'Gut. Noch ein, zwei Tage, dann geht es weiter';
    else if (v === 'schlecht') { p.worse = (p.worse || 0) + 1; if (p.phase > 1) p.at = t; p.phase = 1; msg = 'Einen Schritt zurück, wir weichen wieder aus'; }
    save(); render(); toast(msg, () => { S.pain = old; }); if (S.pain && v !== 'gut' && zwLong(S.pain)) openLive(zwShow);
  },
  'so-open': () => { if (isPreg()) return; const t = soLast(); soArt = t ? t.art : 'boden'; openLive(soSheet); }, 'so-art': (el) => { soArt = el.dataset.v; render(); },
  'so-go': (el) => { if (isPreg()) return; if (S.active || S.mobAct || S.krAct) return toast('Zuerst das laufende Training beenden'); unlockAudio(); const nur = !!el.dataset.nur; S.soAct = { date: dayKey(), art: soArt || 'boden', v: {}, ...(nur ? { nur } : {}) }; closeSheet(); view = 'training'; soPh('info', nur ? 3 : 0); },
  'so-ph': (el) => { unlockAudio(); soPh(el.dataset.v); }, 'so-stopp': () => soStopp(), 'so-weiter': () => { unlockAudio(); soWeiter(); }, 'so-fertig': () => soFertig(),
  'so-step': (el) => { const a = S.soAct; const k = SO[a.i][0]; const d = Number(el.dataset.d); const old = soLast(); const v = num(a.v[k]) > 0 ? num(a.v[k]) + d * (k === 'gehen' ? 0.1 : 1) : (old && old[k]) || { liege: 10, knie: 20, stuetz: 30, gehen: 20 }[k];
    a.v[k] = k === 'gehen' ? r1(Math.max(0.1, v)) : Math.max(1, Math.round(v)); save(); const i = $('.tr-num input'); i.value = trKgTxt(a.v[k]); i.style.width = trCh(a.v[k]); },
  'so-stop': () => { if (!confirm(S.soAct.nur ? 'Hier aufhören?' : 'Test abbrechen? Die Werte von heute werden nicht gespeichert.')) return; clearInterval(soTick); S.soAct = null; save(); render(); },
  'so-start': (el) => { const b = soLast(); if (!b) return; S.soldat = { start: dayKey(), mode: el.dataset.v, base: { art: b.art, liege: b.liege, knie: b.knie, stuetz: b.stuetz } }; save(); closeSheet(); go('training'); toast('Der Coach baut den Plan ab jetzt ein'); },
  'so-del': () => { const old = S.soldat; S.soldat = null; save(); render(); toast('Plan beendet, dein Test bleibt', () => { S.soldat = old; }); },
  'tv-open': (el) => { tvFree(); tvName = trainName(el.dataset.name || ''); if (!tvName || !trainCue(tvName)) tvName = el.dataset.name ? el.dataset.name : (coachPlans().flatMap((p) => p.exercises).map((e) => trainName(e.name)).find((n) => trainCue(n)) || 'Kniebeuge'); tvOpen(); },
  'tv-rate': (el) => { tvRate = Number(el.dataset.v); const v = tvVid(); if (v) v.playbackRate = v.defaultPlaybackRate = tvRate; document.querySelectorAll('[data-action=tv-rate]').forEach((b) => b.classList.toggle('on', b === el)); },
  'tv-play': () => { const v = tvVid(); if (!v) return; if (v.paused) { v.playbackRate = tvRate; v.play().catch(() => {}); } else v.pause(); },
  'tv-step': (el) => { const v = tvVid(); if (!v) return; v.pause(); v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + Number(el.dataset.v) / 30)); },
  'tv-line': () => { tvLine = tvLine === null ? 50 : null; tvRe(); }, 'tv-new': () => { tvFree(); tvOpen(); },
};
