// Abwechslung (kreativ.js) und Ausdauer eintragen. Wird vor app.js geladen, läuft erst danach.
// Gespeichert in S.extra: { id, date, kind: 'kreativ' | 'cardio', name, sec, … }. Zählt nicht als Krafttraining und bringt keine kcal-Gutschrift.
const KR = window.KREATIV || { moves: {}, sessions: [], proben: [] };
const KR_SUITS = [['Karo', 'M12 2l8 10-8 10L4 12z'], ['Herz', 'M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13z'], ['Pik', 'M12 2c7 6 10 9 10 13a5 5 0 0 1-9 3l2 4H9l2-4a5 5 0 0 1-9-3c0-4 3-7 10-13z'], ['Treff', 'M12 2a5 5 0 0 1 4 8 5 5 0 1 1-3 8l2 4H9l2-4a5 5 0 1 1-3-8 5 5 0 0 1 4-8z']];
const krSuit = (i) => `<svg class="suit" viewBox="0 0 24 24" aria-hidden="true"><path d="${KR_SUITS[i][1]}"/></svg>`;
const krFind = (id) => (id === 'soldat' ? soSession() : null) || KR.sessions.find((x) => x.id === id) || (KR.proben.some((p) => `probe-${p.id}` === id) ? { id, art: 'probe', name: KR.moves[id.slice(6)].name, t: [[id.slice(6)]] } : null);
const krMove = (id) => { const m = KR.moves[id]; return m.mob ? { ...m, fig: (MB.uebungen[m.mob] || {}).fig } : m; };
const krFig = (id, mode) => mobFig(krMove(id), mode);
const krAmount = ([id, n, how, mal], k) => `${n || k ? `${n || k * (mal || 1)}${how && !/^(je|gesamt)/.test(how) ? ` ${how}` : '×'} ` : ''}${KR.moves[id].name}${how && /^(je|gesamt)/.test(how) ? ` ${how}` : ''}`;
// Zehn Minuten: halbe oder volle Runden, jede Größe hat ihren eigenen Rekord. Mehr Runden zählt, bei „alles geschafft“ die kürzere Zeit
const krSize = (id) => (S.krSize || {})[id] || 'halb';
const krLaps = (s, i, half) => s.t.map((t) => [t[0], Math.ceil((s.stufen ? s.stufen[Math.min(i, s.stufen.length - 1)] : t[1]) / (half ? 2 : 1)), t[2]]);
const krZehn = (id, size) => (S.extra || []).filter((x) => x.sid === id && x.laps && x.size === size).reduce((b, x) => (!b || x.laps.length > b.laps.length || (x.laps.length === b.laps.length && x.all && x.sec < b.sec) ? x : b), null);
const krZahl = (n) => `${n} ${n === 1 ? 'Runde' : 'Runden'}`;
const krRounds = (s) => (s.leiter ? s.leiter.length : s.runden);
const extras = (from, to = dayKey()) => (S.extra || []).filter((x) => x.date >= from && x.date <= to);

// ---- Ausdauer: Ziel wächst nur mit dem, was du wirklich machst. 60 Min. am Anfang, zwei geschaffte Wochen: +15, höchstens 150
const CARDIO = [['gehen', 'Zügig gehen'], ['rad', 'Rad'], ['laufen', 'Laufen'], ['schwimmen', 'Schwimmen'], ['stiegen', 'Stiegen'], ['rucksack', 'Rucksackmarsch'], ['anderes', 'Anderes']];
const TALK = [['saetze', 'Ganze Sätze'], ['kurz', 'Kurze Sätze'], ['kaum', 'Kaum']];
const cardioMin = (x) => (x.kind === 'cardio' ? x.min * (x.talk === 'kaum' ? 2 : 1) : Math.round(x.sec / 60));
const cardioWeek = (ws) => extras(ws, addDays(ws, 6)).filter((x) => x.kind !== 'probe').reduce((a, x) => a + cardioMin(x), 0);
function cardioGoal() {
  const c = (S.extra || []).filter((x) => x.kind === 'cardio').map((x) => x.date).sort(); let g = 60; let n = 0; if (!c.length) return g;
  for (let w = weekStart(c[0]); w < weekStart(); w = addDays(w, 7)) { if (cardioWeek(w) >= g) { if (++n >= 2 && g < 150) { g += 15; n = 0; } } else n = 0; }
  return g;
}
let caD = null;
function cardioSheet() {
  const chips = (k, l) => `<div class="chips">${l.map(([v, t]) => `<button class="chip ${caD[k] === v ? 'on' : ''}" data-action="ca-set" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
  const last = extras(addDays(dayKey(), -13)).filter((x) => x.kind === 'cardio').reverse();
  return `<h2>Ausdauer eintragen</h2>${chips('art', CARDIO)}
    ${caD.art === 'rucksack' ? `<p class="small">Flott gehen mit Gewicht am Rücken. Fang mit höchstens ${Math.round(currentWeight() * 0.05)} bis ${Math.round(currentWeight() * 0.1)} kg an, eng am Rücken, und werde zuerst länger, dann schwerer.${isPreg() ? ' In der Schwangerschaft bitte ohne Gewicht.' : ''}</p>` : ''}
    <h3 class="mob-h">Wie lang?</h3>${chips('min', [10, 20, 30, 45, 60].map((n) => [n, `${n} Min.`]))}<input data-bind="ca-min" inputmode="numeric" value="${caD.min || ''}" placeholder="Minuten" aria-label="Minuten">
    <h3 class="mob-h">Konntest du dabei reden?</h3>${chips('talk', TALK)}
    <h3 class="mob-h">Wann?</h3>${chips('day', [[0, 'Heute'], [1, 'Gestern'], [2, 'Vorgestern']])}
    <button class="primary main block" style="margin-top:18px" data-action="ca-save">Eintragen</button>
    <p class="muted small" style="margin-top:10px">Spaziergänge stecken schon in den Schritten. Kalorien rechnet Ideal dafür nicht extra gut, sonst zählen sie doppelt.${isPreg() ? '' : ' Am selben Tag wie Krafttraining: zuerst Kraft, dann Ausdauer.'}</p>
    ${last.length ? `<h3 class="mob-h">Letzte zwei Wochen</h3><ul class="list">${last.map((x) => `<li><div class="grow"><div class="title">${esc(x.name)}</div><div class="sub">${fmtDay(x.date)} · ${x.min} Min.</div></div><button class="ghost" data-action="ex-del" data-id="${x.id}" aria-label="${esc(x.name)} vom ${fmtDay(x.date)} löschen">✕</button></li>`).join('')}</ul>` : ''}`;
}

// ---- Zeilen im Training
function krRows() {
  const preg = isPreg(); const m = cardioWeek(weekStart()); const any = (S.extra || []).some((x) => x.kind === 'cardio'); const g = cardioGoal();
  return `<ul class="rows" style="margin:20px 0">${preg ? '' : rowBtn({ act: 'kr-list', label: 'Abwechslung', sub: 'Zehn Minuten, Kettlebell, Militär, Kartenspiel, Tiergang' })}${rowBtn({ act: 'ca-open', label: 'Ausdauer eintragen', sub: preg ? (m ? `Diese Woche ${m} Min.` : 'Gehen, Rad, Schwimmen') : any || m ? `Diese Woche ${m} von ${g} Min.${m >= g ? ', geschafft' : ''}` : 'Gehen, Rad, Laufen, Stiegen' })}</ul>`;
}

// ---- Auswahl und Vorschau
let krTab = null; let krId = null; let krDeck = 13;
const krHas = (g) => !g || ((((S.trainCfg || {}).home || {}).equip) || []).includes(g);
function krListSheet() {
  const tab = krTab || (krHas('kb') ? 'kb' : 'ohne'); const l = KR.sessions.filter((s) => (s.tab || s.g || 'ohne') === tab);
  return `<h2>Abwechslung</h2><p class="muted small">Kurze Einheiten für Tage, an denen der normale Plan nicht freut. Sie ersetzen das Krafttraining nicht ganz, zählen aber als Bewegung.</p>
    <div class="chips">${[['zehn', 'Zehn Minuten'], ['kb', 'Kettlebell'], ['heer', 'Militär'], ['ohne', 'Ohne Geräte'], ['proben', 'Kleine Proben']].map(([v, t]) => `<button class="chip ${tab === v ? 'on' : ''}" data-action="kr-tab" data-v="${v}">${t}</button>`).join('')}</div>
    <ul class="rows">${tab === 'proben' ? KR.proben.map((p) => { const b = krBest(p.id); return rowBtn({ act: 'kr-open', data: `data-id="probe-${p.id}"`, label: KR.moves[p.id].name, sub: b ? `Bisher ${mobClock(b)} Min.` : esc(p.wozu) }); }).join('')
      : l.map((s) => rowBtn({ act: 'kr-open', data: `data-id="${s.id}"`, label: esc(tab === 'zehn' ? { 'zehn-frei': 'Ohne Geräte', 'zehn-ab': 'Absteigend', 'zehn-swing': 'Mit Kugel', 'zehn-reissen': 'Reißen mit Kugel', 'zehn-scheibe': 'Mit Hantelscheibe' }[s.id] : s.name), sub: esc(s.wozu), val: tab === 'zehn' ? (krZehn(s.id, krSize(s.id)) ? `<span class="rv num">${krZahl(krZehn(s.id, krSize(s.id)).laps.length)}</span>` : '') : `<span class="muted rv">${s.min} Min.</span>` })).join('')}</ul>
    ${tab === 'zehn' ? '<p class="muted small">So viele Runden wie möglich, beim nächsten Mal schlägst du dich selbst. Das ist anstrengend: einmal, höchstens zweimal pro Woche reicht.</p>' : ''}${tab === 'heer' ? `<ul class="rows">${soRow()}${rowBtn({ act: 'ca-open', data: 'data-art="rucksack"', label: 'Rucksackmarsch eintragen', sub: 'Flott gehen mit leichtem Gewicht am Rücken' })}</ul><p class="muted small">Kraft, Ausdauer und Beweglichkeit in einem, ohne Geräte. Alles in deinem Tempo, hier schreit niemand.</p>` : ''}${tab === 'kb' ? '<p class="muted small">Zum Lernen lieber zu leicht als zu schwer: eine Kugel, die du achtmal sauber über den Kopf drücken kannst.</p>' : ''}`;
}
const krBest = (id) => Math.max(0, ...(S.extra || []).filter((x) => x.kind === 'probe' && x.sid === `probe-${id}`).map((x) => x.sec));
const KR_HOW = {
  runden: (s) => `${krRounds(s)} Runden, dazwischen ${s.pause} Sekunden Pause. Mach die Runde in deinem Tempo und tipp danach auf „Runde fertig“.`,
  minute: (s) => `${s.runden} Minuten. Mit jeder vollen Minute geht es neu los, was von der Minute übrig bleibt, ist Pause.`,
  takt: (s) => `${s.zeiten ? s.t.map((t, i) => `${s.zeiten[i] / 60} Min. ${KR.moves[t[0]].name}`).join(', ') : `${s.runden === 1 ? 'Eine Runde' : `${s.runden} Runden`}: ${s.an} Sekunden bewegen, ${s.aus} Sekunden Pause`}. Die App sagt den Wechsel an.`,
  dauer: (s) => `Eine Uhr über ${s.sek / 60} Minuten. Geh im Kreis durch die Übungen und tipp auf „${s.zaehl}“, wenn du Pause brauchst.`,
  zehn: (s) => `Zehn Minuten, so viele Runden wie möglich. Nach jeder Runde tippst du auf „Runde fertig“.${s.stufen ? ' Jede Runde werden es weniger, bis nichts mehr übrig ist.' : ''} Pausen machst du, wann du sie brauchst. Die Uhr läuft weiter.`,
  karten: () => 'Zieh eine Karte: Die Farbe ist die Übung, die Zahl sind die Wiederholungen. Bube, Dame und König zählen 10, das Ass 11.',
  probe: () => 'Die Uhr läuft, bis du auf „Stopp“ tippst. Aufhören, bevor die Haltung zerfällt.',
};
function krPreview() {
  const s = krFind(krId); if (!s) return ''; const kb = s.g === 'kb'; const p = s.art === 'probe' && KR.proben.find((x) => `probe-${x.id}` === s.id);
  const z = s.art === 'zehn'; const half = krSize(s.id) === 'halb'; const best = z && krZehn(s.id, krSize(s.id)); const t0 = z ? krLaps(s, 0, half) : s.t;
  return `<h2>${esc(s.name)}</h2><p class="small">${KR_HOW[s.art](s)}</p>
    ${z ? `<div class="chips">${[['halb', 'Halbe Runden'], ['voll', 'Volle Runden']].map(([v, t]) => `<button class="chip ${krSize(s.id) === v ? 'on' : ''}" data-action="kr-size" data-v="${v}">${t}</button>`).join('')}</div><p class="small">${best ? `<b>Dein Rekord: ${krZahl(best.laps.length)}${best.all ? ` in ${mobClock(best.sec)}` : ''}</b>, ${fmtDay(best.date)}` : half ? 'Zum Einstieg halbe Runden. Wenn du durchgehend sauber bleibst, nimm die vollen.' : 'Noch kein Rekord mit vollen Runden.'}</p>` : ''}
    ${s.art === 'karten' ? `<div class="chips">${[[13, 'Viertel Stapel'], [26, 'Halber'], [52, 'Ganzer Stapel']].map(([n, t]) => `<button class="chip ${krDeck === n ? 'on' : ''}" data-action="kr-deck" data-v="${n}">${t}</button>`).join('')}</div>` : ''}
    <button class="primary main block" data-action="kr-go">Los</button>
    ${t0.map((t, i) => `<div class="kr-move"><b>${s.art === 'karten' ? `${krSuit(i)} ${KR_SUITS[i][0]}: ` : ''}${esc(s.art === 'karten' || s.leiter ? KR.moves[t[0]].name + (t[3] > 1 ? `, ${t[3]} pro Stufe` : '') + (t[2] ? ` ${t[2]}` : '') : krAmount(t))}${s.stufen ? ' am Anfang' : ''}</b>${krFig(t[0], 'paar')}<p class="small">${esc((p && p.text) || KR.moves[t[0]].text)}</p></div>`).join('')}
    <p class="muted small">${kb || s.g === 'scheibe' ? 'Freie Fläche rundherum, nichts Zerbrechliches in Flugrichtung. Aufhören, sobald die Bewegung unsauber wird. ' : ''}${z ? 'Saubere Wiederholungen zählen mehr als viele. ' : ''}Bei Herzkrankheit, unbehandeltem Bluthochdruck, frischer Verletzung oder Operation vorher ärztlich abklären. Bei stechendem Schmerz oder Schwindel aufhören.</p>`;
}

// ---- Ablauf. S.krAct = { id, i, phase: 'ready' | 'work' | 'rest', end (Uhr läuft) | left (angehalten) | open (ohne Uhr), used, since, cnt, deck }
let krTick = null; let krBeepAt = null;
const krOn = () => !!(S.krAct && S.krAct.since);
const krUsed = (a) => (a.used || 0) + (a.since ? (Date.now() - a.since) / 1000 : 0);
const krShuffle = (n) => { const d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d.slice(0, n); };
const krCard = (c) => { const v = c % 13; return { suit: Math.floor(c / 13), v: v === 0 ? 'A' : v < 10 ? String(v + 1) : 'BDK'[v - 10], n: v === 0 ? 11 : Math.min(10, v + 1) }; };
const krSteps = (s, a) => (s.art === 'takt' ? s.runden * s.t.length : s.art === 'karten' ? a.deck.length : s.art === 'dauer' || s.art === 'zehn' || s.art === 'probe' ? 1 : krRounds(s));
function krGo() {
  const s = krFind(krId); if (!s || isPreg() || S.active || S.mobAct) { if (S.active || S.mobAct) toast('Zuerst das laufende Training beenden'); return; }
  unlockAudio(); S.krAct = { id: s.id, i: 0, used: 0, since: Date.now(), cnt: 0, ...(s.art === 'karten' ? { deck: krShuffle(krDeck) } : {}), ...(s.art === 'zehn' ? { laps: [], size: krSize(s.id) } : {}) };
  closeSheet(); view = 'training'; if (s.art === 'karten' || s.art === 'runden') krPhase('work'); else krPhase('ready'); window.scrollTo(0, 0);
}
function krPhase(ph) {
  const a = S.krAct; const s = krFind(a.id); a.phase = ph; delete a.left; delete a.end; krBeepAt = null;
  const sec = ph === 'ready' ? 5 : ph === 'rest' ? (s.art === 'takt' ? s.aus : s.pause) : s.art === 'minute' ? 60 : s.art === 'takt' ? (s.zeiten ? s.zeiten[a.i % s.t.length] : s.an) : s.art === 'dauer' || s.art === 'zehn' ? s.sek : 0;
  if (sec) a.end = Date.now() + sec * 1000; else a.t0 = krUsed(a);
  mobTone(ph === 'work' ? [660] : [440]); save(); render(); krLoop();
}
function krLoop() { clearInterval(krTick); krTick = setInterval(krTickFn, 200); }
function krTickFn() {
  const a = S.krAct; if (!a || !a.since) return clearInterval(krTick);
  if (!a.end) return krPaint(Math.floor(krUsed(a) - (a.t0 || 0)));
  const left = Math.ceil((a.end - Date.now()) / 1000); if (left <= 0) return krStep();
  if (left <= 3 && krBeepAt !== left) { krBeepAt = left; mobTone([330]); }
  krPaint(left);
}
function krStep() {   // eine Phase ist vorbei
  const a = S.krAct; const s = krFind(a.id); if (a.phase === 'ready') return krPhase('work');
  if (a.phase === 'rest') { a.i++; return krPhase('work'); }
  a.done = a.i + 1; if (a.i + 1 >= krSteps(s, a)) return krEnd();
  if (s.art === 'runden' || s.art === 'takt') return krPhase('rest'); a.i++; krPhase('work');
}
function krLap() {   // Runde fertig; ein doppelter Tipper innerhalb von 3 Sekunden zählt nicht
  const a = S.krAct; if (!a || !a.since || a.phase !== 'work' || !a.laps) return; const s = krFind(a.id); const t = Math.round(s.sek - (a.end - Date.now()) / 1000);
  if (t >= s.sek) return krStep(); if (t - (a.laps[a.laps.length - 1] || 0) < 3) return;
  a.laps.push(t); if (s.stufen && a.laps.length >= s.stufen.length) { a.done = 1; a.all = true; return krEnd(); }
  mobTone([660]); save(); render();
}
function krPause() { const a = S.krAct; if (!a || !a.since) return; a.used = krUsed(a); delete a.since; if (a.end) { a.left = Math.max(1, Math.ceil((a.end - Date.now()) / 1000)); delete a.end; } clearInterval(krTick); save(); if (view === 'training') render(); }
function krResume() { const a = S.krAct; if (!a || a.since) return; unlockAudio(); a.since = Date.now(); if (a.left) { a.end = Date.now() + a.left * 1000; delete a.left; } save(); render(); krLoop(); }
function krPaint(n) { const e = $('#kr-n'); if (e) { e.textContent = mobClock(Math.max(0, n)); $('.mobi').classList.toggle('last', !!S.krAct.end && n <= 3); } }
function viewKr() {
  const a = S.krAct; const s = krFind(a.id); if (!s) { S.krAct = null; return views.training(); }
  const n = krSteps(s, a); const run = !!a.since; const shown = a.end ? Math.max(1, Math.ceil((a.end - Date.now()) / 1000)) : a.left || Math.floor(krUsed(a) - (a.t0 || 0));
  const word = s.art === 'karten' ? 'Karte' : s.art === 'minute' ? 'Minute' : s.art === 'takt' ? 'Übung' : 'Runde'; const idx = a.phase === 'rest' ? a.i + 1 : a.i; const ladder = s.leiter && s.leiter[Math.min(idx, s.leiter.length - 1)];
  const now = s.art === 'takt' ? [s.t[idx % s.t.length]] : s.wechsel ? [s.t[idx % s.t.length]] : s.t; const rest = a.phase !== 'work';
  let mid;
  if (s.art === 'karten') {
    const c = krCard(a.deck[a.i]); const t = s.t[c.suit];
    mid = `<div class="karte" role="img" aria-label="${KR_SUITS[c.suit][0]} ${c.v}"><b>${c.v}</b>${krSuit(c.suit)}<b>${c.v}</b></div><h1>${c.n}× ${esc(KR.moves[t[0]].name)}</h1><p class="mobi-text">${t[2] ? `${esc(t[2][0].toUpperCase() + t[2].slice(1))}. ` : ''}${esc(KR.moves[t[0]].text)}</p><b class="muted num" id="kr-n">${mobClock(shown)}</b>`;
  } else if (s.art === 'zehn') {
    const b = krZehn(s.id, a.size); const el = s.sek - shown; const c = a.laps.length; const da = b ? b.laps.filter((x) => x <= el).length : 0;
    const l = rest ? 'Bereitmachen' : !b ? (c ? `${krZahl(c)} geschafft` : '') : c > b.laps.length ? 'Neuer Rekord, weiter so' : c > da ? `Rekord ${b.laps.length}. Du bist voraus` : c < da ? `Rekord ${b.laps.length}. Damals warst du schon bei ${da}` : `Rekord ${b.laps.length}. Gleichauf`;
    mid = `<p class="mobi-line">${l}</p><b class="num mobi-n" id="kr-n">${mobClock(shown)}</b><ol class="kr-list">${krLaps(s, c, a.size === 'halb').map((t) => `<li>${esc(krAmount(t))}</li>`).join('')}</ol>${c && run ? '<button class="ghost" data-action="kr-unlap">Letzte Runde zurücknehmen</button>' : ''}`;
  } else if (now.length === 1) {
    mid = `${krFig(now[0][0], rest ? 'A' : 'AB')}<h1>${s.art === 'takt' || s.art === 'probe' ? esc(KR.moves[now[0][0]].name) : esc(krAmount(now[0]))}</h1><p class="mobi-line">${rest ? (a.phase === 'ready' ? 'Bereitmachen' : 'Pause, gleich geht es weiter') : s.art === 'minute' ? 'Danach Pause bis zur nächsten Minute' : ''}</p><b class="num mobi-n" id="kr-n">${mobClock(shown)}</b><p class="mobi-text">${esc((s.art === 'probe' && (KR.proben.find((x) => `probe-${x.id}` === s.id) || {}).text) || KR.moves[now[0][0]].text)}</p>`;
  } else {
    mid = `<p class="mobi-line">${rest ? (a.phase === 'ready' ? 'Bereitmachen' : `Pause, dann Runde ${idx + 1}`) : ladder ? `Stufe ${ladder}` : ''}</p><b class="num mobi-n" id="kr-n">${mobClock(shown)}</b><ol class="kr-list">${now.map((t) => `<li>${esc(krAmount(t, ladder))}</li>`).join('')}</ol>${s.id === 'kb-213' ? `<p class="mobi-line">${a.i % 2 ? 'Linke' : 'Rechte'} Seite</p>` : ''}`;
  }
  const main = !run ? ['kr-resume', 'Weiter'] : a.phase === 'work' && s.art === 'runden' ? ['kr-next', 'Runde fertig'] : a.phase === 'work' && s.art === 'zehn' ? ['kr-lap', 'Runde fertig'] : a.phase === 'work' && s.art === 'karten' ? ['kr-next', a.i + 1 < n ? 'Nächste Karte' : 'Fertig'] : a.phase === 'work' && s.art === 'probe' ? ['kr-next', 'Stopp'] : a.phase === 'work' && s.art === 'dauer' ? ['kr-count', `${s.zaehl}: ${a.cnt}`] : a.phase === 'work' ? ['kr-pause', 'Pause'] : ['kr-next', 'Gleich los'];
  return `<div class="mobi" data-t="${a.phase}"><div class="mobi-top"><button class="ghost" data-action="kr-stop">Aufhören</button><span class="num">${a.laps ? `Runde ${a.laps.length + 1}` : n > 1 ? `${word} ${Math.min(n, idx + 1)} von ${n}` : esc(s.name)}</span><button class="ghost" data-action="mob-mute" aria-pressed="${!mobCfg().mute}">${mobCfg().mute ? 'Ton aus' : 'Ton an'}</button></div>
    ${n > 1 && n <= 13 ? `<div class="mobi-bar" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < idx ? 'on' : i === idx ? 'now' : ''}"></i>`).join('')}</div>` : ''}
    <div class="mobi-mid">${mid}</div>
    <div class="mobi-btns two">${main[0] === 'kr-pause' || !run ? '' : '<button data-action="kr-pause">Pause</button>'}<button class="primary main" data-action="${main[0]}">${main[1]}</button></div></div>`;
}
function krEnd() {
  const a = S.krAct; const s = krFind(a.id); clearInterval(krTick); const sec = Math.round(s.art === 'probe' ? krUsed(a) - (a.t0 || 0) : krUsed(a)); S.krAct = null;
  if ((s.art === 'probe' && a.phase !== 'work') || (s.art !== 'probe' && !a.done && sec < 60)) { save(); render(); return toast('Beendet, nichts gespeichert'); }
  const old = (S.extra || []).filter((x) => x.sid === s.id); const zb = a.laps && krZehn(s.id, a.size); const n = krSteps(s, a);
  const e = { id: uid(), date: dayKey(), kind: s.art === 'probe' ? 'probe' : 'kreativ', sid: s.id, name: s.name, sec, ...(n > 1 ? { done: a.done || 0, total: n } : {}), ...(s.art === 'dauer' && a.done ? { cnt: a.cnt } : {}), ...(a.laps ? { laps: a.laps, size: a.size, ...(a.all ? { all: true } : {}) } : {}) };
  S.extra = [...(S.extra || []), e]; save(); render(); mobTone([660, 660, 880]); const min = Math.max(1, Math.round(sec / 60));
  let line = e.total ? `${e.done} von ${e.total} ${s.art === 'karten' ? 'Karten' : s.art === 'minute' ? 'Minuten' : s.art === 'takt' ? 'Übungen' : 'Runden'} geschafft.` : '';
  if (s.art === 'probe') { const b = Math.max(0, ...old.map((x) => x.sec)); line = b ? (sec > b ? `Bisher waren es ${mobClock(b)}. Neuer Bestwert.` : `Dein Bestwert bleibt ${mobClock(b)}.`) : 'Dein erster Wert. In ein paar Wochen noch einmal probieren.'; }
  if (e.cnt !== undefined) { const b = old.filter((x) => x.cnt !== undefined).map((x) => x.cnt); line = `${e.cnt === 0 ? 'Nie abgestellt' : `${e.cnt} Mal abgestellt`}.${b.length ? ` Bisher bestens: ${Math.min(...b)}.` : ''}`; }
  if (a.laps) {
    const c = a.laps.length; const o = zb ? zb.laps.length : 0; const mal = `${a.size === 'halb' ? 'Halbe' : 'Volle'} Runden${a.all ? `, alle geschafft in ${mobClock(sec)} Min.` : ''}. `;
    line = mal + (!c ? 'Die erste Runde ist die schwerste. Beim nächsten Mal langsamer starten.' : !zb || !o ? 'Dein erster Wert. In ein, zwei Wochen willst du ihn schlagen.' : krZehn(s.id, a.size) === e ? `Neuer Rekord, bisher waren es ${zb.all && c === o ? `${mobClock(zb.sec)} Min.` : o}.` : c === o ? 'Genau dein Rekord. Eine Runde fehlt für den neuen.' : `Dein Rekord bleibt ${krZahl(o)}.`) + (a.size === 'halb' && (a.all || c >= 10) ? ' Das nächste Mal probier die vollen Runden.' : '');
  }
  openSheet(`<h2>${a.laps ? krZahl(a.laps.length) : s.art === 'probe' ? mobClock(sec) : `${min} ${min === 1 ? 'Minute' : 'Minuten'}`}</h2><p>${esc(s.name)}. ${line}</p><button class="primary main block" data-action="close-sheet">Fertig</button>`);
}
const KR_ACTIONS = {
  'kr-list': () => { if (!isPreg()) openLive(krListSheet); }, 'kr-tab': (el) => { krTab = el.dataset.v; render(); }, 'kr-open': (el) => { krId = el.dataset.id; openLive(krPreview); },
  'kr-deck': (el) => { krDeck = Number(el.dataset.v); render(); }, 'kr-go': () => krGo(), 'kr-pause': () => krPause(), 'kr-lap': () => { unlockAudio(); krLap(); }, 'kr-unlap': () => { if (S.krAct && S.krAct.laps) { S.krAct.laps.pop(); save(); render(); } }, 'kr-size': (el) => { S.krSize = { ...(S.krSize || {}), [krId]: el.dataset.v }; save(); render(); }, 'kr-resume': () => krResume(),
  'kr-next': () => { if (S.krAct) { unlockAudio(); krStep(); } }, 'kr-count': () => { if (S.krAct) { S.krAct.cnt++; save(); render(); } },
  'kr-stop': () => { const run = krOn(); krPause(); if (confirm('Hier aufhören? Was du geschafft hast, wird gespeichert.')) krEnd(); else if (run) krResume(); },
  'ca-open': (el) => { caD = { art: 'gehen', min: 30, talk: 'saetze', day: 0, ...(S.extra || []).filter((x) => x.kind === 'cardio').slice(-1).map((x) => ({ art: x.art, min: x.min, talk: x.talk }))[0], ...(el && el.dataset.art ? { art: el.dataset.art } : {}), ...(el && el.dataset.min ? { min: Number(el.dataset.min) } : {}) }; openLive(cardioSheet); },
  'ca-set': (el) => { const { k, v } = el.dataset; caD[k] = k === 'min' || k === 'day' ? Number(v) : v; render(); },
  'ca-save': () => { const m = Math.round(num(caD.min)); if (!(m > 0 && m <= 600)) return toast('Wie viele Minuten waren es?');
    const e = { id: uid(), date: addDays(dayKey(), -caD.day), kind: 'cardio', art: caD.art, name: CARDIO.find(([v]) => v === caD.art)[1], min: m, sec: m * 60, talk: caD.talk }; S.extra = [...(S.extra || []), e]; save(); closeSheet(); render(); toast('Eingetragen', () => { S.extra = S.extra.filter((x) => x.id !== e.id); }); },
  'ex-del': (el) => { const old = S.extra || []; S.extra = old.filter((x) => x.id !== el.dataset.id); save(); if (!sheetLive) closeSheet(); render(); toast('Gelöscht', () => { S.extra = old; }); },
  'ex-show': (el) => { const e = (S.extra || []).find((x) => x.id === el.dataset.id); if (!e) return; openSheet(`<h2>${esc(e.name)}</h2><p class="muted small">${fmtDay(e.date)} · ${e.kind === 'probe' ? `${mobClock(e.sec)} Min.` : `${Math.max(1, Math.round(e.sec / 60))} Min.`}${e.total ? ` · ${e.done} von ${e.total}` : ''}${e.cnt !== undefined ? ` · ${e.cnt} Mal abgestellt` : ''}${e.laps ? ` · ${krZahl(e.laps.length)}, ${e.size === 'halb' ? 'halbe' : 'volle'} Größe` : ''}</p><button class="danger block" data-action="ex-del" data-id="${e.id}">Löschen</button>`); },
};
