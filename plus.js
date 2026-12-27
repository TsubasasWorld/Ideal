// Dreißig Tage, Eine Übung zwischendurch, Übung für einen Muskel, Shake zusammenstellen. Eigene Inhalte, eigene Mengen. In der Schwangerschaft bleibt der Trainingsteil weg.

// ---------------------------------------------------------------- Dreißig Tage
// S.ch = { id, start, tests: { 1: Wert, 15: …, 30: … }, log: [Tage, an denen etwas geschafft wurde] }. Gezählt wird, was gemacht ist: Auslassen kostet nichts.
const CH = [
  { id: 'liegestuetz', art: 'wdh', name: 'Liegestütze', leicht: 'Zu schwer? Hände auf den Tisch oder an die Wand, dann aber alle 30 Tage gleich.' },
  { id: 'kniebeuge', art: 'wdh', name: 'Kniebeugen', leicht: 'Zu schwer? Vom Sessel aufstehen zählt genauso.' },
  { id: 'bruecke', art: 'wdh', name: 'Hüfte heben', leicht: 'Oben kurz halten, der Rücken bleibt lang.' },
  { id: 'plank', art: 'sek', name: 'Unterarmstütz', leicht: 'Zu schwer? Knie am Boden lassen.' },
  { id: 'wandsitz', art: 'sek', name: 'Wandsitz', leicht: 'Zu schwer? Weniger tief sitzen.' },
  { id: 'haengen', art: 'sek', g: 'klimm', name: 'Aushängen', leicht: 'Zu schwer? Füße leicht am Sessel abstützen.' },
  { id: 'beweglich', art: 'mob', name: 'Beweglich', leicht: '' },
];
const CH_TEST = [1, 15, 30];
const chOf = (id) => CH.find((c) => c.id === id);
const chLog = () => { const c = S.ch; if (!c) return []; return c.id === 'beweglich' ? [...new Set((S.mobility || []).filter((m) => m.kind !== 'vor' && m.date >= c.start).map((m) => m.date))].sort().slice(0, 30) : c.log; };
const chTag = () => Math.min(30, chLog().length + 1);
const chHeute = () => chLog().includes(dayKey());
const chEnde = () => !!S.ch && chLog().length >= 30;
const chWert = (c, v) => (c.art === 'sek' ? `${v} Sekunden` : `${v} Stück`);
// Tagesmenge aus dem letzten Test: voll 3 Runden, viele kurze 4 Runden, jeder dritte Tag leicht
function chMenge(c, tag, tests) {
  const t = CH_TEST.filter((x) => x < tag && tests[x]).pop(); const v = tests[t] || 1; const q = Math.min(1, (tag - t) / 14); const leicht = tag % 3 === 0; const kurz = tag % 3 === 1;
  const f = leicht ? 0.45 : kurz ? 0.5 + 0.12 * q : 0.6 + 0.18 * q; const n = c.art === 'sek' ? Math.max(5, Math.min(90, Math.round(v * f / 5) * 5)) : Math.max(1, Math.min(50, Math.round(v * f)));
  return { runden: leicht ? 2 : kurz ? 4 : 3, n, leicht };
}
const chText = (c, m) => `${m.runden} × ${m.n}${c.art === 'sek' ? ' Sekunden' : ''}`;
const chIstTest = () => !!S.ch && chOf(S.ch.id).art !== 'mob' && CH_TEST.includes(chTag());
function chSession() {   // läuft im Ablauf der kurzen Einheiten
  if (!S.ch) return null; const c = chOf(S.ch.id); if (!c || c.art === 'mob') return null; const m = chMenge(c, Math.max(2, chTag()), S.ch.tests); const base = { id: 'dreissig', name: `${c.name}, Tag ${chTag()}`, g: '', level: 1, min: 4, runden: m.runden, wozu: '' };
  return c.art === 'sek' ? { ...base, art: 'takt', an: m.n, aus: 45, t: [[c.id]] } : { ...base, art: 'runden', pause: 60, t: [[c.id, m.n]] };
}
function chHaken(test) {   // ein Tag ist geschafft
  const c = S.ch; if (!c || c.log.includes(dayKey()) || c.log.length >= 30) return ''; const tag = c.log.length + 1; if (test) c.tests[tag] = test; c.log.push(dayKey());
  if (tag === 30) { S.chAlt = [...(S.chAlt || []), { id: c.id, start: c.start, end: dayKey(), von: c.tests[1], bis: c.tests[30] }]; return 'Dreißig Tage geschafft.'; }
  return `Tag ${tag} ist geschafft.`;
}
function chNach(e) {   // nach einer kurzen Einheit oder Probe, Rückgabe: Satz fürs Schlussblatt
  if (!S.ch || chHeute()) return ''; if (e.sid === 'dreissig') return e.done >= e.total / 2 ? chHaken() : 'Das war weniger als die Hälfte, der Tag bleibt offen.';
  return e.sid === `probe-${S.ch.id}` && chIstTest() && e.sec >= 3 ? chHaken(e.sec) : '';
}
const chZwickt = (id) => { const p = zwOn(); return p && ZW[p.id].kr.split(' ').includes(id) ? ZW[p.id].name : ''; };
const chBalken = () => { const n = chLog().length; const mob = S.ch.id === 'beweglich'; return `<div class="ch-tage" role="img" aria-label="${n} von 30 Tagen geschafft">${Array.from({ length: 30 }, (_, i) => `<i class="${i < n ? 'on' : ''}${!mob && CH_TEST.includes(i + 1) ? ' t' : ''}"></i>`).join('')}</div>`; };
function chSub() {   // Zeile auf der Trainingsseite
  if (!S.ch) return 'Jeden Tag ein paar Minuten, eine Übung'; if (chEnde()) return 'Geschafft, schau dir dein Ergebnis an'; if (chHeute()) return `Heute geschafft, weiter mit Tag ${chTag()}`;
  const c = chOf(S.ch.id); return `Tag ${chTag()}: ${c.art === 'mob' ? 'ein beweglicher Ablauf' : chIstTest() ? 'Test' : chText(c, chMenge(c, chTag(), S.ch.tests))}`;
}
const chRow = () => trRow({ act: 'ch-open', label: S.ch ? `30 Tage ${chOf(S.ch.id).name}` : '30 Tage', sub: chSub() });
let chWahl = null; let chN = '';
function chSheet() {
  if (S.ch) return chLauf(); if (chWahl) return chVor(chOf(chWahl));
  return `<h2>30 Tage</h2><p class="small">Eine Übung, jeden Tag drei bis fünf Minuten. Am ersten Tag machst du einen Test, daraus rechnet Ideal deine Mengen. Lässt du einen Tag aus, geht es einfach am nächsten weiter.</p>
    <ul class="rows ab-rows">${CH.filter((c) => krHas(c.g)).map((c) => { const alt = (S.chAlt || []).filter((x) => x.id === c.id).pop(); return abRow(c.art === 'mob' ? mobFig('hueftbeuge', 'paar') : krFig(c.id, 'paar'), { act: 'ch-wahl', data: `data-id="${c.id}"`, label: c.name, sub: alt && alt.bis ? `Letztes Mal von ${alt.von} auf ${chWert(c, alt.bis)}` : c.art === 'mob' ? 'Jeden Tag ein kurzer Ablauf' : c.art === 'sek' ? 'Länger halten' : 'Mehr am Stück schaffen' }); }).join('')}</ul>`;
}
function chVor(c) {
  const z = chZwickt(c.id);
  return `<h2>30 Tage ${c.name}</h2>${c.art === 'mob' ? mobFig('hueftbeuge', 'AB') : krFig(c.id, 'AB')}<p>${c.art === 'mob' ? 'Jeder Ablauf aus der Beweglichkeit zählt, auch der mit fünf Minuten. Such dir jeden Tag aus, was gerade guttut.' : esc(KR.moves[c.id].text)}</p>
    ${c.art === 'mob' ? '' : `<p class="small">${c.leicht}</p><p class="small muted">Test am 1., 15. und 30. Tag, jeder dritte Tag ist leicht. Dein normales Training läuft daneben weiter.</p>`}
    ${z ? `<p><b>${z} zwickt gerade.</b> Such dir lieber etwas anderes aus.</p>` : '<button class="primary main block" data-action="ch-start">Heute anfangen</button>'}<button class="block" style="margin-top:8px" data-action="ch-back">Andere Übung</button>
    ${c.art === 'mob' ? '' : '<p class="muted small">Bei Herzkrankheit, unbehandeltem Bluthochdruck, frischer Verletzung oder Operation vorher ärztlich abklären. Bei stechendem Schmerz oder Schwindel aufhören.</p>'}`;
}
function chLauf() {
  const c = chOf(S.ch.id); const tag = chTag(); const mob = c.art === 'mob'; const T = S.ch.tests; const stop = (t) => `<button class="ghost block" style="margin-top:8px" data-action="ch-stop">${t}</button>`; const z = mob ? '' : chZwickt(c.id);
  if (chEnde()) return `<h2>Dreißig Tage geschafft</h2>${chBalken()}${mob ? '<p>An dreißig Tagen hast du dich bewegt. Das ist eine Gewohnheit.</p>' : `<p class="ch-g num"><b>${T[1]}</b> <span>auf</span> <b>${T[30]}</b></p><p>${chWert(c, T[30])} am Stück, ${T[30] > T[1] ? `angefangen hast du mit ${T[1]}.` : 'so viel wie am Anfang. An manchen Tagen geht weniger, mach den Test in ein paar Tagen noch einmal.'}</p>`}<button class="primary main block" data-action="ch-neu">Neue 30 Tage aussuchen</button>`;
  const kopf = `<h2>30 Tage ${c.name}</h2>${chBalken()}`; const m = mob || chIstTest() ? null : chMenge(c, tag, T);
  if (chHeute()) return `${kopf}<p><b>Für heute geschafft.</b> ${tag <= 30 ? `Als Nächstes kommt Tag ${tag}${m ? `: ${chText(c, m)}` : mob ? '' : ', da ist wieder Test'}.` : ''}</p>${!mob && T[15] ? `<p class="small">Am Anfang ${T[1]}, zur Halbzeit ${chWert(c, T[15])}.</p>` : ''}<button class="primary main block" data-action="close-sheet">Fertig</button>${stop('Aufhören')}`;
  if (mob) return `${kopf}<p><b>Tag ${tag}.</b> Such dir einen Ablauf aus, danach zählt der Tag von selbst.</p><button class="primary main block" data-action="mob-open" data-id="${coachMob(false, true).rt.id}">${esc(coachMob(false, true).rt.name)}</button><button class="block" style="margin-top:8px" data-action="ch-mob">Anderer Ablauf</button>${stop('Aufhören')}`;
  if (z) return `${kopf}<p><b>${z} zwickt gerade.</b> Tag ${tag} wartet, bis es wieder passt. Es geht nichts verloren.</p>${stop('Aufhören')}`;
  if (chIstTest()) {
    const vor = tag > 1 ? ` ${tag === 15 ? 'Am Anfang' : 'Zur Halbzeit'} waren es ${chWert(c, T[tag === 15 ? 1 : 15])}.` : '';
    return `${kopf}<h3 class="mob-h">Tag ${tag}: Test</h3>${krFig(c.id, 'AB')}${c.art === 'sek' ? `<p>Wie lange hältst du sauber?${vor} Hör auf, bevor die Haltung zerfällt.</p><button class="primary main block" data-action="ch-test">Uhr starten</button>`
      : `<p>Wie viele schaffst du sauber am Stück?${vor} Mach sie jetzt und trag die Zahl ein.</p><div class="ch-in"><input data-bind="ch-n" inputmode="numeric" value="${esc(chN)}" placeholder="Anzahl" aria-label="Anzahl"><button class="primary" data-action="ch-zahl">Eintragen</button></div>`}<p class="small">${c.leicht}</p>${stop('Aufhören')}`;
  }
  return `${kopf}<h3 class="mob-h">Tag ${tag}${m.leicht ? ', leichter Tag' : ''}</h3><p class="ch-g num"><b>${m.runden}</b> <span>mal</span> <b>${m.n}</b>${c.art === 'sek' ? ' <span>Sekunden</span>' : ''}</p>${krFig(c.id, 'AB')}<button class="primary main block" data-action="ch-go">Los</button><button class="block" style="margin-top:8px" data-action="ch-fertig">Schon gemacht</button><p class="small">${c.leicht}</p>${stop('Aufhören')}`;
}

// ---------------------------------------------------------------- Eine Übung zwischendurch
// [Quelle (k: Abwechslung, m: Beweglichkeit), Kennung, Menge, b: am Boden · l: laut · s: im Sitzen]
const EU = [['k', 'kniebeuge', '12 Stück', ''], ['k', 'sesselauf', '10 Stück', ''], ['k', 'wandstuetz', '12 Stück', ''], ['k', 'fersen', '15 Stück', ''], ['k', 'einbein', '30 Sekunden je Seite', ''], ['k', 'wandsitz', '30 Sekunden', ''], ['k', 'strecken', '8 Stück', ''], ['k', 'ausfallfrei', '6 je Seite', ''],
  ['k', 'hampelmann', '30 Sekunden', 'l'], ['k', 'laufen', '40 Sekunden', 'l'], ['k', 'hockdreh', '6 Stück', ''], ['k', 'liegestuetz', '8 Stück', 'b'], ['k', 'plank', '30 Sekunden', 'b'], ['k', 'bruecke', '12 Stück', 'b'], ['k', 'bergsteiger', '20 Stück', 'bl'], ['k', 'bauchrudern', '10 Stück', 'b'], ['k', 'baer', '20 Schritte', 'b'],
  ['m', 'armkreisen', '10 in jede Richtung', ''], ['m', 'wandengel', '8 Stück', ''], ['m', 'brust-tuer', '30 Sekunden je Seite', ''], ['m', 'hueftbeuger-stehen', '30 Sekunden je Seite', ''], ['m', 'knie-wand', '10 je Seite', ''], ['m', 'hueftbeuge', '10 Stück', ''], ['m', 'seitbeuge-stehen', '6 je Seite', ''], ['m', 'katze-kuh', '8 Stück', 'b'], ['m', 'offenes-buch', '6 je Seite', 'b'],
  ['m', 'kinn-zurueck', '8 Stück', 's'], ['m', 'nacken-neigen', '20 Sekunden je Seite', 's'], ['m', 'drehen-sitzen', '6 je Seite', 's'], ['m', 'becken-kippen', '10 Stück', 's'], ['m', 'finger-oeffnen', '10 Stück', 's'], ['m', 'unterarm-dehnen', '20 Sekunden je Seite', 's'], ['m', 'zehen-spreizen', '10 Stück', 's'], ['m', 'knie-strecken', '8 je Seite', 's'], ['m', 'vierer-sitzen', '30 Sekunden je Seite', 's']];
const EU_ZW = { nacken: 'nacken', schulter: 'schultern', ellbogen: 'schultern handgelenke', handgelenk: 'handgelenke', ruecken: 'bws beinrueckseite', huefte: 'huefte beinrueckseite', knie: 'huefte sprunggelenk', sprung: 'sprunggelenk' };
let euId = null;
const euO = () => ({ boden: false, laut: false, sitz: false, ...(S.eu || {}) });
function euPool() {
  const o = euO(); const p = zwOn(); const nein = p ? ZW[p.id].kr.split(' ') : []; const weg = p ? (EU_ZW[p.id] || '').split(' ') : [];
  return EU.filter(([q, id, , t]) => (o.sitz ? t.includes('s') : (o.boden || !t.includes('b')) && (o.laut || !t.includes('l'))) && (q === 'k' ? !nein.includes(id) : !weg.includes(MB.uebungen[id].bereich)));
}
function euZieh() { const l = euPool(); const m = l.length > 1 ? l.filter((x) => x[1] !== euId) : l; euId = (m[Math.floor(Math.random() * m.length)] || [])[1] || null; }
const euHeute = () => (S.euN && S.euN.d === dayKey() ? S.euN.n : 0);
function euSheet() {
  if (!euPool().some((x) => x[1] === euId)) euZieh(); const x = EU.find((y) => y[1] === euId); const o = euO(); const u = x[0] === 'k' ? KR.moves[x[1]] : MB.uebungen[x[1]]; const chip = (k, t) => `<button class="chip ${o[k] ? 'on' : ''}" aria-pressed="${o[k]}" data-action="eu-set" data-k="${k}">${t}</button>`;
  return `<h2>${esc(u.name)}</h2><p class="eu-m">${x[2]}</p>${x[0] === 'k' ? krFig(x[1], 'AB') : mobFig(x[1], 'AB')}<p>${esc(u.text)}</p>
    <button class="primary main block" data-action="eu-ok">Gemacht</button><button class="block" style="margin-top:8px" data-action="eu-neu">Andere Übung</button>
    <div class="chips" style="margin-top:16px">${chip('sitz', 'Im Sitzen')}${o.sitz ? '' : `${chip('boden', 'Auch am Boden')}${chip('laut', 'Darf laut sein')}`}</div>${euHeute() ? `<p class="small muted">Heute schon ${euHeute()} Mal.</p>` : ''}`;
}

// ---------------------------------------------------------------- Übung für einen Muskel
const MU_DEHN = { Brust: 'brust-tuer handtuch-kopf offenes-buch', Rücken: 'lat-sessel kind-seite katze-kuh', Schultern: 'schulter-quer armkreisen handtuch-ruecken', Bizeps: 'unterarm-drehen unterarm-dehnen brust-tuer', Trizeps: 'handtuch-ruecken lat-sessel', Quadrizeps: 'oberschenkel-vorne hueftbeuger hueftbeuger-wand', Beinbeuger: 'ferse-hoch hueftbeuge bein-handtuch', Gesäß: 'vierer-sitzen vierer-liegen sitz-9090', Waden: 'wade-gestreckt wade-gebeugt knie-wand', Bauch: 'seitbeuge-stehen katze-kuh sphinx' };
let muM = 'Brust'; let muOrt = null; let muN = 6;
const muPlace = () => muOrt || (coachPlace() === 'home' ? 'home' : 'gym');
function muListe(m, ort = muPlace(), min = 1) {   // Übungen, bei denen dieser Muskel die Hauptarbeit macht; was du schon kennst zuerst
  const need = {}; Object.values(TRAIN.slots).flat().forEach((o) => { need[o[0]] = o[1] || ''; }); const eq = ((S.trainCfg || {}).home || {}).equip || []; const p = zwOn(); const oft = {}; S.workouts.forEach((w) => w.exercises.forEach((e) => { const n = trainName(e.name); oft[n] = (oft[n] || 0) + 1; }));
  return Object.keys(TRAIN.cues).filter((n) => (musclesOf(n)[m] || 0) >= min && (ort === 'gym' ? !/fussfix|sling/.test(need[n] || '') : need[n] !== undefined && trainHas(eq, need[n])) && !(p && zwBad(ZW[p.id], n)))
    .map((n, i) => [n, (oft[n] || 0) * 1000 - i + (ort === 'gym' && need[n] !== undefined && (!need[n] || /band|kb/.test(need[n])) ? -500 : 0)]).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}
const muDehn = (m) => { const p = zwOn(); const weg = p ? (EU_ZW[p.id] || '').split(' ') : []; return MU_DEHN[m].split(' ').filter((id) => !weg.includes(MB.uebungen[id].bereich)); };
function muKoerper() {
  if (!BODY) { loadBody(); return ''; }
  return `<div class="bodymap mu-b">${['front', 'back'].map((s) => `<svg class="body" viewBox="${BODY[s].viewBox}" role="img" aria-label="Körper ${s === 'front' ? 'vorne' : 'hinten'}">${Object.entries(BODY[s].parts).map(([slug, ds]) => { const m = SLUG_MUSCLE[slug]; return ds.map((d) => `<path d="${d}" fill="${m === muM ? 'var(--accent)' : 'var(--line)'}"${m ? ` data-action="mu-tap" data-v="${m}"` : ''}/>`).join(''); }).join('')}</svg>`).join('')}</div>`;
}
function muSheet() {
  const l1 = muListe(muM); const l = l1.length ? l1 : muListe(muM, muPlace(), 0.5); const last = muscleLastDays()[muM]; const n = muscleWeek()[muM]; const ort = muPlace(); const d = muDehn(muM);
  return `<h2>${muM}</h2><p class="small muted">${last === undefined ? 'Noch nie trainiert' : last === 0 ? 'Zuletzt heute' : last === 1 ? 'Zuletzt gestern' : `Zuletzt vor ${last} Tagen`}${n ? `, ${fmt(n, n % 1 ? 1 : 0)} ${n === 1 ? 'Satz' : 'Sätze'} in 7 Tagen` : ''}</p>
    ${muKoerper()}<div class="chips scroll">${MUSCLES.map((m) => `<button class="chip ${m === muM ? 'on' : ''}" aria-pressed="${m === muM}" data-action="mu-tap" data-v="${m}">${m}</button>`).join('')}</div>
    <h3 class="mob-h">Kräftigen</h3><div class="chips">${[['gym', 'Im Studio'], ['home', 'Zuhause']].map(([v, t]) => `<button class="chip ${ort === v ? 'on' : ''}" aria-pressed="${ort === v}" data-action="mu-ort" data-v="${v}">${t}</button>`).join('')}</div>
    ${l.length ? l.slice(0, muN).map((x) => `<details class="tp-ex" ${keep(`mu-${x}`)}><summary><span class="grow">${esc(x)}</span></summary>${cueHtml(x)}<button class="sm tint" style="margin-top:10px" data-action="mu-add" data-n="${esc(x)}">${S.active ? 'Ins laufende Training' : 'Damit starten'}</button></details>`).join('') : `<p class="small muted">${zwOn() ? 'Solange es zwickt, passt hier nichts.' : 'Mit deinen Geräten daheim gibt es dafür nichts.'}</p>`}
    ${l.length > muN ? '<button class="block" data-action="mu-mehr">Mehr zeigen</button>' : ''}
    ${d.length ? `<h3 class="mob-h">Dehnen und lockern</h3>${d.map((id) => { const u = MB.uebungen[id]; return `<details class="tp-ex" ${keep(`mu-d-${id}`)}><summary><span class="grow">${esc(u.name)}</span></summary>${mobFig(id, 'AB')}<p class="small">${esc(u.text)}</p></details>`; }).join('')}` : ''}`;
}

// ---------------------------------------------------------------- Shake zusammenstellen
// [Lebensmittel, kleinste, größte Menge, Schritt, üblich, Name im Knopf]
const SH = [['Flüssig', [['Milch 0,5 %', 150, 400, 50, 250, 'Milch'], ['Sojadrink ungesüßt', 150, 400, 50, 250, 'Sojadrink'], ['Haferdrink', 150, 400, 50, 250, 'Haferdrink'], ['Wasser / Mineral', 100, 400, 50, 200, 'Wasser'], ['Kaffee schwarz', 50, 200, 50, 100, 'Kaffee']]],
  ['Eiweiß', [['Whey Protein', 15, 45, 15, 30, 'Whey'], ['Magertopfen / Magerquark', 50, 250, 50, 100, 'Magertopfen'], ['Skyr natur', 50, 300, 50, 150, 'Skyr'], ['Joghurt 0,1 %', 50, 250, 50, 150, 'Joghurt'], ['Tofu natur', 50, 200, 50, 100, 'Tofu']]],
  ['Obst und Gemüse', [['Banane', 60, 180, 60, 120, 'Banane'], ['Beeren (TK)', 50, 200, 50, 100, 'Beeren'], ['Erdbeeren', 50, 200, 50, 100, 'Erdbeeren'], ['Mango', 50, 200, 50, 100, 'Mango'], ['Spinat', 30, 60, 30, 30, 'Spinat'], ['Avocado', 35, 70, 35, 35, 'Avocado']]],
  ['Dazu', [['Haferflocken', 10, 60, 10, 30, 'Haferflocken'], ['Erdnussmus', 5, 30, 5, 15, 'Erdnussmus'], ['Leinsamen', 5, 15, 5, 10, 'Leinsamen'], ['Chiasamen', 5, 15, 5, 10, 'Chiasamen'], ['Honig', 5, 20, 5, 10, 'Honig'], ['Datteln (getrocknet)', 8, 32, 8, 16, 'Datteln']]]];
const SH_ALL = SH.flatMap((g) => g[1]); const shDef = (n) => SH_ALL.find((x) => x[0] === n);
const shOk = (x) => { const f = foodByName(x[0]); return !!f && foodOk(f, x[1]); };
let shHand = {};   // von Hand geänderte Mengen
function shWahl() {
  const c = S.shake || (S.shake = { kcal: 350, p: 30, z: null }); if (!c.z) c.z = ['Milch 0,5 %', 'Whey Protein', 'Banane'].filter((n) => shOk(shDef(n)));
  if (!c.z.length) c.z = SH_ALL.filter(shOk).filter((x) => /Sojadrink|Tofu|Beeren/.test(x[0])).map((x) => x[0]); return c;
}
function shRechne(names, K, P, hand = {}) {   // Mengen in Küchenschritten, die Kalorien und Eiweiß möglichst gut treffen
  const l = names.map(shDef).filter(Boolean).map((d) => { const n = foodByName(d[0]).n; const st = []; if (hand[d[0]] !== undefined) st.push(hand[d[0]]); else for (let g = d[1]; g <= d[2] + 0.01; g += d[3]) st.push(g); return { d, n, st }; });
  const sum = (g) => l.reduce((a, x, i) => ({ kcal: a.kcal + x.n.kcal * g[i] / 100, p: a.p + x.n.p * g[i] / 100, g: a.g + g[i] }), { kcal: 0, p: 0, g: 0 });
  const cost = (g) => { const s = sum(g); return ((s.kcal - K) / K) ** 2 * 6 + (Math.max(0, P - s.p) / P) ** 2 * 6 + (Math.max(0, s.p - P - 10) / P) ** 2 + (Math.max(0, s.g - 650) / 100) ** 2 + l.reduce((a, x, i) => a + ((g[i] - x.d[4]) / (x.d[2] - x.d[1])) ** 2, 0) * 0.02; };
  let best = null;
  for (const at of [4, 1, 2]) {
    let g = l.map((x) => x.st.reduce((a, v) => (Math.abs(v - x.d[at]) < Math.abs(a - x.d[at]) ? v : a), x.st[0])); let c = cost(g);
    for (let r = 0; r < 30; r++) {
      let bg = null; const probier = (h) => { const y = cost(h); if (y < c - 1e-9) { c = y; bg = h; } };
      l.forEach((x, i) => x.st.forEach((v) => { const h = [...g]; h[i] = v; probier(h); l.forEach((y, j) => { if (j > i) for (const s of [-1, 1]) { const k = y.st.indexOf(g[j]) + s; if (y.st[k] !== undefined) { const q = [...h]; q[j] = y.st[k]; probier(q); } } }); }));
      if (!bg) break; g = bg;
    }
    if (!best || c < best.c) best = { c, g };
  }
  const s = sum(best.g); return { rows: l.map((x, i) => ({ name: x.d[0], kurz: x.d[5], food: foodByName(x.d[0]), grams: best.g[i] })), kcal: s.kcal, p: s.p, g: s.g };
}
const shFluessig = (z) => z.some((n) => SH[0][1].some((x) => x[0] === n));
function shNamen() { const z = shWahl().z.filter((n) => shDef(n) && shOk(shDef(n))); return z.length && !shFluessig(z) ? ['Wasser / Mineral', ...z] : z; }
const shName = (r) => { const l = r.rows.filter((x) => !/Wasser|Milch|drink/.test(x.name)).slice(0, 2).map((x) => x.kurz); return l.length ? `Shake mit ${l.join(' und ')}` : 'Shake'; };
const shMl = (r) => (/Milch|drink|Wasser|Kaffee/.test(r.name) ? `${r.grams} ml` : r.name === 'Banane' ? `${{ 60: '½', 120: '1', 180: '1½' }[r.grams] || r.grams} Stück` : `${r.grams} g`);
function shSheet() {
  const c = shWahl(); const names = shNamen(); const r = names.length ? shRechne(names, c.kcal, c.p, shHand) : null; const chip = (on, a, d, t) => `<button class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-action="${a}" ${d}>${t}</button>`; const hand = Object.keys(shHand).length > 0;
  const hint = !r || hand ? '' : r.p < c.p * 0.9 ? 'Für mehr Eiweiß nimm Topfen, Skyr oder Whey dazu.' : r.kcal > c.kcal * 1.12 ? 'Kleiner geht es mit diesen Zutaten nicht.' : r.kcal < c.kcal * 0.88 ? 'Für mehr Kalorien nimm Haferflocken oder Nussmus dazu.' : ''; const veg = kueche() === 'vegan';
  return `<h2>Shake</h2><p class="small muted">Tipp an, was hinein soll. Die Mengen rechne ich aus.</p>
    ${SH.map(([n, l]) => { const ok = l.filter(shOk); return ok.length ? `<h3 class="mob-h">${n}</h3><div class="chips">${ok.map((x) => chip(c.z.includes(x[0]), 'sh-z', `data-v="${esc(x[0])}"`, x[5])).join('')}</div>` : ''; }).join('')}
    <h3 class="mob-h">Wie groß?</h3><div class="chips">${[[200, 'Klein, 200 kcal'], [350, 'Mittel, 350'], [500, 'Groß, 500'], [700, 'Riesig, 700']].map(([v, t]) => chip(c.kcal === v, 'sh-ziel', `data-k="kcal" data-v="${v}"`, t)).join('')}</div>
    <div class="chips">${[20, 30, 40].map((v) => chip(c.p === v, 'sh-ziel', `data-k="p" data-v="${v}"`, `${v} g Eiweiß`)).join('')}</div>
    ${r ? `<h3 class="mob-h">Dein Shake</h3><ul class="list sh-l">${r.rows.map((x) => { const d = shDef(x.name); return `<li><span class="grow">${esc(planClean(x.name).split(' / ')[0])}</span><button data-action="sh-pm" data-n="${esc(x.name)}" data-v="-1" ${x.grams <= d[1] ? 'disabled' : ''} aria-label="Weniger ${esc(x.kurz)}">−</button><b class="num">${shMl(x)}</b><button data-action="sh-pm" data-n="${esc(x.name)}" data-v="1" ${x.grams >= d[2] ? 'disabled' : ''} aria-label="Mehr ${esc(x.kurz)}">+</button></li>`; }).join('')}</ul>
      <p class="ch-g num"><b>${fmt(r.kcal)}</b> <span>kcal</span> <b>${fmt(r.p)}</b> <span>g Eiweiß</span></p>${hint ? `<p class="small">${veg ? hint.replace('Topfen, Skyr oder Whey', 'Tofu oder Sojadrink') : hint}</p>` : ''}
      <button class="primary main block" data-action="sh-ein">Eintragen</button><div class="btns" style="margin-top:8px"><button data-action="sh-merk">Für später merken</button>${hand ? '<button data-action="sh-auto">Neu ausrechnen</button>' : ''}</div>` : '<p class="small muted">Noch nichts ausgewählt.</p>'}`;
}
const shItems = (r) => r.rows.map(({ food: f, grams }) => ({ foodId: f.id, name: f.name, brand: f.brand, n: f.n, portion: f.portion, portionName: f.portionName, grams, treat: false, ...macrosFor(f.n, grams) }));

const PLUS_ACTIONS = {
  'ch-open': () => { if (isPreg()) return; chWahl = null; chN = ''; openLive(chSheet); }, 'ch-wahl': (el) => { chWahl = el.dataset.id; render(); $('#sheet').scrollTop = 0; }, 'ch-back': () => { chWahl = null; render(); },
  'ch-start': () => { if (!chOf(chWahl) || S.ch) return; S.ch = { id: chWahl, start: dayKey(), tests: {}, log: [] }; chN = ''; save(); render(); $('#sheet').scrollTop = 0; },
  'ch-go': () => { if (!S.ch || chHeute() || chIstTest()) return; krId = 'dreissig'; krGo(); }, 'ch-test': () => { if (!chIstTest() || chHeute()) return; krId = `probe-${S.ch.id}`; krGo(); },
  'ch-zahl': () => { const n = Math.round(num(chN)); if (!(n >= 1 && n <= 300)) return toast(n === 0 ? 'Probier die leichtere Form, eine genügt' : 'Wie viele waren es?'); if (!chIstTest() || chHeute()) return; const t = chHaken(n); chN = ''; save(); render(); toast(t); },
  'ch-fertig': () => { if (!S.ch || chHeute() || chIstTest()) return; const alt = JSON.stringify([S.ch, S.chAlt]); const t = chHaken(); save(); render(); toast(t, () => { [S.ch, S.chAlt] = JSON.parse(alt); }); },
  'ch-stop': () => { if (!confirm('Die 30 Tage beenden? Der Fortschritt ist dann weg.')) return; delete S.ch; chWahl = null; save(); render(); }, 'ch-neu': () => { delete S.ch; chWahl = null; save(); render(); }, 'ch-mob': () => { closeSheet(); go('training'); trPage = 'andere'; render(); },
  'eu-open': () => { if (isPreg()) return; euZieh(); openLive(euSheet); }, 'eu-neu': () => { euZieh(); render(); $('#sheet').scrollTop = 0; }, 'eu-set': (el) => { S.eu = { ...euO(), [el.dataset.k]: !euO()[el.dataset.k] }; save(); render(); },
  'eu-ok': () => { S.euN = { d: dayKey(), n: euHeute() + 1 }; save(); closeSheet(); render(); toast(S.euN.n === 1 ? 'Gemacht' : `Gemacht, heute schon ${S.euN.n} Mal`); },
  'mu-open': (el) => { if (isPreg()) return; muM = MUSCLES.includes(el.dataset.v) ? el.dataset.v : muM; muN = 6; openLive(muSheet); }, 'mu-tap': (el) => { muM = el.dataset.v; muN = 6; render(); }, 'mu-ort': (el) => { muOrt = el.dataset.v; muN = 6; render(); }, 'mu-mehr': () => { muN += 8; render(); },
  'mu-add': (el) => { const n = el.dataset.n; if (S.mobAct || S.krAct || S.soAct) return toast('Zuerst das laufende Training beenden'); const s = trainStd(n) || {}; if (!S.active) startWorkout('', null); if (!S.active) return; const l = S.active.exercises; if (l.some((e) => e.name === n)) return toast('Ist schon im Training'); l.push(newExercise(n, 3, s.reps || '8–12', s.rest || 90)); if (l.slice(0, -1).every(trFertig)) S.active.cur = l.length - 1; save(); closeSheet(); go('training'); toast(`${n} ist dabei`); },
  'sh-open': () => { shHand = {}; openLive(shSheet); }, 'sh-z': (el) => { const c = shWahl(); const v = el.dataset.v; if (!c.z.includes(v) && c.z.length >= 8) return toast('Acht Zutaten reichen'); c.z = c.z.includes(v) ? c.z.filter((x) => x !== v) : [...c.z, v]; shHand = {}; save(); render(); },
  'sh-ziel': (el) => { shWahl()[el.dataset.k] = Number(el.dataset.v); shHand = {}; save(); render(); }, 'sh-auto': () => { shHand = {}; render(); },
  'sh-pm': (el) => { const c = shWahl(); const r = shRechne(shNamen(), c.kcal, c.p, shHand); r.rows.forEach((x) => { shHand[x.name] = x.grams; }); const d = shDef(el.dataset.n); shHand[d[0]] = Math.max(d[1], Math.min(d[2], shHand[d[0]] + d[3] * Number(el.dataset.v))); render(); },
  'sh-ein': () => { const c = shWahl(); const r = shRechne(shNamen(), c.kcal, c.p, shHand); const k = dayKey(); const old = [...dayEntries(k)]; const meal = mealNow() === 'breakfast' ? 'breakfast' : 'snack'; shItems(r).forEach((x) => { if (x.kcal > 0) addEntry(k, { id: uid(), meal, ...x }); }); save(); closeSheet(); render(); toast(`${shName(r)} eingetragen · ${fmt(r.kcal)} kcal`, () => { S.diary[k] = old; }); },
  'sh-merk': () => { const c = shWahl(); const r = shRechne(shNamen(), c.kcal, c.p, shHand); const name = shName(r); const id = `m-${uid()}`; S.meals.push({ id, name, items: shItems(r).filter((x) => x.kcal > 0) }); save(); toast(`${name} steht bei deinen Mahlzeiten`, () => { S.meals = S.meals.filter((m) => m.id !== id); }); },
};

// ---------------------------------------------------------------- Kettlebell-Kurs: sechs Wochen, dreimal pro Woche. Erst langsam, dann Schwung, dann eine Kette ohne Absetzen
// S.kbk = { start }. Gezählt wird aus S.extra (sid 'kb-kurs').
const KK_KETTE = [['swing', 5], ['umsetzen', 5], ['druecken', 3], ['goblet', 5], ['rudern', 5]];
const KK = [
  { w: 'Langsam lernen', e: [[3, [['heben', 8], ['goblet', 6], ['rudern', 6, 'je Seite']]], [3, [['swingstopp', 5], ['druecken', 4, 'je Seite'], ['halo', 4, 'je Richtung']]], [3, [['heben', 6], ['umsetzen', 3, 'je Seite'], ['ueberzug', 6]]]] },
  { w: 'Eine Runde mehr', e: [[4, [['heben', 8], ['goblet', 8], ['rudern', 6, 'je Seite']]], [4, [['swingstopp', 6], ['druecken', 4, 'je Seite'], ['halo', 4, 'je Richtung']]], [4, [['umsetzen', 4, 'je Seite'], ['goblet', 6], ['ueberzug', 6]]]] },
  { w: 'Jetzt mit Schwung', e: [[4, [['swing', 10], ['goblet', 8], ['rudern', 8, 'je Seite']]], [4, [['umsetzen', 5, 'je Seite'], ['druecken', 4, 'je Seite'], ['ausfall', 5, 'je Seite']]], [4, KK_KETTE, 1]] },
  { w: 'Leichtere Woche', e: [[3, [['swing', 8], ['goblet', 6], ['rudern', 6, 'je Seite']]], [3, [['umsetzen', 4, 'je Seite'], ['druecken', 3, 'je Seite'], ['windmuehle', 2, 'je Seite']]], [2, KK_KETTE, 1]] },
  { w: 'Mehr Puste', e: [[10, [['swing', 10]], 0, 1], [4, [['umsetzen', 5, 'je Seite'], ['thruster', 4, 'je Seite'], ['rudern', 8, 'je Seite']]], [6, KK_KETTE, 1]] },
  { w: 'Alles zusammen', e: [[10, [['swing', 12]], 0, 1], [5, [['umsetzen', 5, 'je Seite'], ['druecken', 5, 'je Seite'], ['goblet', 8]]], [8, KK_KETTE, 1]] },
];
const kkDone = () => (S.kbk ? (S.extra || []).filter((x) => x.sid === 'kb-kurs' && x.date >= S.kbk.start && x.done >= x.total / 2).length : 0);
const kkEnde = () => !!S.kbk && kkDone() >= 18;
function kkSession(n = Math.min(17, kkDone())) {
  if (!S.kbk) return null; const w = Math.floor(n / 3); const [r, t0, seiten, minute] = KK[w].e[n % 3]; const p = zwOn(); const no = p ? ZW[p.id].kr.split(' ') : []; const t = t0.filter((x) => !no.includes(x[0]));
  const s = { id: 'kb-kurs', name: `Kettlebell, Woche ${w + 1}`, g: 'kb', level: 1, runden: r, wozu: `Einheit ${n + 1} von 18`, t }; if (!t.length) return { ...s, t: [['wechsel', 10, 'je Richtung']], art: 'runden', runden: 3, pause: 60, min: 6 };
  return minute ? { ...s, art: 'minute', min: r } : { ...s, art: 'runden', pause: seiten ? 45 : 75, min: Math.round(r * (seiten ? 1.8 : 1.3 + t.length * 0.9)), ...(seiten ? { seiten: 1 } : {}) };
}
const kkWochen = () => { const d = kkDone(); const w = Math.min(5, Math.floor(d / 3)); return `<div class="so-w" role="img" aria-label="Einheit ${Math.min(18, d + 1)} von 18">${KK.map((_, i) => `<span class="${i === w && d < 18 ? 'h' : ''}">${i + 1}<i><b style="width:${Math.round(Math.max(0, Math.min(1, (d - i * 3) / 3)) * 100)}%"></b></i></span>`).join('')}</div><p class="small muted">${KK[w].w}. Einheit ${Math.min(18, d + 1)} von 18, dreimal pro Woche mit einem Tag dazwischen.</p>`; };
const kkRow = () => rowBtn({ act: 'kk-open', label: 'Kettlebell-Kurs', sub: !S.kbk ? 'Sechs Wochen, von null bis zur Kette ohne Absetzen' : kkEnde() ? 'Geschafft' : `Woche ${Math.min(6, Math.floor(kkDone() / 3) + 1)} von 6, Einheit ${kkDone() + 1} von 18` });
const kkKg = () => { const f = (S.profile || {}).sex === 'f'; return `<ul class="list"><li><span class="grow">Swing und Kreuzheben</span><b class="num">${f ? '8 bis 12' : '12 bis 16'} kg</b></li><li><span class="grow">Drücken, Umsetzen, Kniebeuge</span><b class="num">${f ? '6 bis 8' : '8 bis 12'} kg</b></li></ul>`; };
function kkSheet() {
  if (kkEnde()) return `<h2>Kurs geschafft</h2>${kkWochen()}<p>Achtzehn Einheiten. Wenn die Kette durchgehend sauber war, nimm die nächste Kugel und fang noch einmal an.</p><button class="primary main block" data-action="kk-start">Noch eine Runde</button><button class="ghost block" style="margin-top:8px" data-action="kk-stop">Kurs beenden</button>`;
  return `<h2>Kettlebell-Kurs</h2><p>Dreimal pro Woche zehn bis zwanzig Minuten. Du lernst zuerst jede Bewegung langsam, dann kommt der Schwung, am Ende fünf Übungen am Stück, ohne die Kugel abzustellen.</p>
    <h3 class="mob-h">Welches Gewicht zum Einstieg?</h3>${kkKg()}<p class="small">Hast du nur eine Kugel, nimm die leichtere. Es passt, wenn die letzten zwei Wiederholungen fordern und trotzdem sauber sind. Wird der Swing zum Heben mit den Armen, ist sie zu leicht.</p>
    <button class="primary main block" data-action="kk-start">Kurs anfangen</button>
    <ul class="list" style="margin-top:14px">${KK.map((x, i) => `<li><span class="muted">Woche ${i + 1}</span><span class="grow">${x.w}</span></li>`).join('')}</ul>
    <p class="small muted">Zwei Meter Platz rundherum. Geht eine Wiederholung schief, die Kugel nach vorne unten weglenken und zurücktreten. Bei Herzkrankheit, unbehandeltem Bluthochdruck, frischer Verletzung oder Operation vorher ärztlich abklären.</p>`;
}
Object.assign(PLUS_ACTIONS, {
  'kk-open': () => { if (isPreg()) return; if (!S.kbk || kkEnde()) return openLive(kkSheet); krId = 'kb-kurs'; openLive(krPreview); },
  'kk-start': () => { const heute = (S.extra || []).some((x) => x.sid === 'kb-kurs' && x.date === dayKey()); S.kbk = { start: heute ? addDays(dayKey(), 1) : dayKey() }; save(); if (heute) { closeSheet(); render(); return toast('Morgen geht es mit Woche 1 los'); } krId = 'kb-kurs'; openLive(krPreview); },
  'kk-stop': () => { if (!confirm('Den Kettlebell-Kurs beenden? Deine Einheiten bleiben im Verlauf.')) return; delete S.kbk; save(); closeSheet(); render(); },
});
