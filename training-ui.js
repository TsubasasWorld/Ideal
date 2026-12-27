// Training: kurze Startseite (heute), drei Unterseiten und das laufende Training mit einer Übung nach der anderen.
let trPage = null;      // null (Startseite), 'andere', 'plaene' oder 'rueck'
let trAll = false;      // laufendes Training: Liste aller Übungen offen
let trPause = false;    // Pause groß anzeigen (die Uhr selbst läuft in timerEnd)
let trRest = 0;         // Länge der laufenden Pause in Sekunden, für den Balken
let trEdit = null;      // [Übung, Satz], der gerade ausgebessert wird
let trKg = false;       // Zusatzgewicht bei Körpergewicht eingeblendet
let trHistAll = false;
const trReset = () => { trAll = false; trPause = false; trEdit = null; trKg = false; };
const trName = (n) => String(n || '').replace(/ \((Studio|Zuhause)\)$/, '');
const trPlace = (n) => (String(n || '').match(/ \((Studio|Zuhause)\)$/) || [])[1] || '';
const trSaetze = (n) => `${n} ${n === 1 ? 'Satz' : 'Sätze'}`;
const trTop = () => window.scrollTo(0, 0);

// ---------------------------------------------------------------- Startseite
const trRow = (o) => rowBtn(o);
function trWeekStrip() {
  const l = coachWeek().map(([i, t, s]) => {
    const frei = !t || t === 'Frei' || t === 'Pause'; const war = (s === 'war' && t) || (s === 'heute' && coachNow().kind === 'fertig');
    return `<span class="${s === 'heute' ? 'h' : ''}">${COACH_WD[i]}<i class="${war ? 'd' : frei ? 'f' : 'p'}"></i></span>`;
  }).join('');
  return `<button class="tr-week" data-action="tr-week" aria-label="Deine Woche ansehen">${l}</button>`;
}
function trWeekSheet() {
  return `<h2>Deine Woche</h2><ul class="list coach-w">${coachWeek().map(([i, t, s]) => `<li class="${s}"><b>${COACH_WD[i]}</b><span class="grow">${esc(trName(t)) || '<span class="muted">–</span>'}</span>${s === 'heute' ? '<span class="muted small">heute</span>' : ''}</li>`).join('')}</ul>
    ${coachTooMuch() ? `<p class="small">Deine Pläne belasten jedes Mal fast den ganzen Körper. Dafür sind 3 bis 4 Trainings pro Woche genug. Für ${trainGoal()} passt ein aufgeteilter Plan besser.</p>` : ''}
    <p class="muted small">Der Plan rechnet jeden Tag neu. Verpasstes schiebt sich weiter, ohne dass sich etwas aufstaut. Wie oft du trainieren willst, stellst du im Profil ein.</p>`;
}
function trCoach() {
  const x = coachNow(); const still = S.profile.sex === 'f' && ((S.settings.supp || {}).phase === 'still'); const ort = x.ex ? trPlace(x.title) : '';
  const links = [x.ex ? '<button data-action="tr-today">Übungen ansehen</button>' : '', x.fix ? '' : '<button data-action="tr-adjust">Heute anpassen</button>'].filter(Boolean);
  return `<section id="coach"><h2 class="tr-t">${esc(trName(x.title))}</h2>${x.sub ? `<p class="muted tr-s">${ort ? `${ort} · ` : ''}${esc(x.sub)}</p>` : ''}
    <p class="tr-y">${esc(x.why)}</p>${still && x.kind !== 'frei' && x.kind !== 'fertig' ? '<p class="tr-y">Nach einer Geburt zuerst Hebamme oder Beckenboden-Physiotherapie fragen, was schon geht.</p>' : ''}
    ${x.go ? `<button class="primary main block" data-action="${x.go[0]}" ${x.go[1]}>${x.btn}</button>` : ''}
    ${x.cool ? '<button class="block" data-action="mob-open" data-id="abend-8">Noch ruhig dehnen, 8 Min.</button>' : ''}
    ${links.length ? `<div class="tr-links ${links.length === 1 ? 'one' : ''}">${links.join('')}</div>` : ''}
    ${zwOn() ? zwCard() : ''}${x.kind === 'fertig' ? coachFood() : ''}</section>`;
}
function trHero() {   // ohne Coach: der nächste Plan der Reihe nach
  const p = nextPlan();
  if (!p) return '<section><h2 class="tr-t">Zuerst dein Plan</h2><p class="tr-y">Sag, wo du trainierst und welche Geräte du hast.</p><button class="primary main block" data-action="tp-open">Plan zusammenstellen</button></section>';
  return `<section><h2 class="tr-t">${esc(trName(p.name))}</h2><p class="muted tr-s">${trPlace(p.name) ? `${trPlace(p.name)} · ` : ''}${p.exercises.length} ${p.exercises.length === 1 ? 'Übung' : 'Übungen'}</p>
    <p class="tr-y">${p.exercises.map((e) => esc(e.name)).join(', ') || 'Noch keine Übungen'}</p><button class="primary main block" data-action="start-workout" data-id="${p.id}">Training starten</button></section>`;
}
const trPlanRow = (p) => trRow({ act: 'tr-plan', data: `data-id="${p.id}"`, label: esc(trName(p.name)), sub: p.exercises.map((e) => esc(e.name)).join(', ') || 'Noch keine Übungen' });
function trMain() {
  const preg = isPreg(); const coach = coachShown(); const names = (preg ? S.plans.filter((p) => progOf(p) === 'own') : curPlans()).map((p) => esc(trName(p.name)));
  const last = [...S.workouts, ...(S.mobility || []).filter((m) => m.kind !== 'vor'), ...(S.extra || [])].sort((a, b) => a.date.localeCompare(b.date)).pop();
  return `<header class="top"><h1>Training</h1>${coach ? trWeekStrip() : preg ? '' : `<span class="small">${workoutsThisWeek()} von ${trainGoal()} diese Woche</span>`}</header>
    ${coach ? trCoach() : preg ? pregTrainCard() : trHero()}
    ${preg ? '' : deloadCard()}
    <ul class="rows tr-more">${preg ? '' : trRow({ act: 'tr-go', data: 'data-v="andere"', label: 'Andere Einheit', sub: 'Zweiter Plan, Beweglichkeit, kurze Einheiten' })}
      ${!preg && S.kbk ? kkRow() : ''}${!preg && S.ch ? chRow() : ''}
      ${krCardioRow()}
      ${trRow({ act: 'tr-go', data: 'data-v="plaene"', label: 'Meine Pläne', sub: names.slice(0, 3).join(', ') || 'Plan holen oder selber anlegen' })}
      ${trRow({ act: 'tr-go', data: 'data-v="rueck"', label: mod('muscles') ? 'Trainings und Muskeln' : 'Letzte Trainings', sub: last ? `Zuletzt ${last.date === dayKey() ? 'heute' : last.date === addDays(dayKey(), -1) ? 'gestern' : `am ${fmtDay(last.date)}`}` : 'Noch keine Trainings' })}
      ${preg ? mobPregRow() : ''}</ul>`;
}
function trAdjustSheet() {
  const x = coachNow(); const c = coachCfg(); const other = coachPlace() === 'gym' ? 'home' : 'gym'; const hasOther = progList().some(([id]) => id === other);
  const act = x.go && x.kind !== 'plan' && x.go[0] !== 'so-open' && !/soldat/.test(x.go[1]);
  const tog = (k, l, sub, on) => `<li><button class="rowb" data-action="coach-set" data-k="${k}" aria-pressed="${!!on}"><span class="grow"><span class="rt">${l}</span><span class="rs">${sub}</span></span><span class="circle ${on ? 'on' : ''}" aria-hidden="true"></span></button></li>`;
  return `<h2>Heute anpassen</h2><p class="muted small">${x.kind === 'plan' ? 'Du kannst auch ohne Plan etwas machen.' : `Der Coach rechnet gleich um. Jetzt: ${esc(trName(x.title))}${x.sub ? `, ${esc(x.sub)}` : ''}`}</p>
    <ul class="rows">${act ? tog('short', 'Weniger Zeit', x.kind === 'kraft' ? '4 Übungen, höchstens 2 Sätze' : 'Eine kürzere Einheit', c.short) + tog('tired', 'Bin müde', x.kind === 'kraft' ? 'Ein Satz weniger pro Übung' : 'Etwas Ruhigeres', c.tired) : ''}
      ${act && x.kind === 'kraft' && hasOther ? trRow({ act: 'coach-set', data: 'data-k="place"', label: other === 'home' ? 'Bin zuhause' : 'Bin im Studio', sub: other === 'home' ? 'Plan mit deinen Geräten daheim' : 'Plan fürs Studio' }) : ''}</ul>
    ${zwOn() || x.kind === 'plan' ? '' : zwCard()}
    <ul class="rows">${trRow({ act: 'coach-other', label: 'Was anderes', sub: 'Beweglichkeit, Ausdauer oder frei' })}</ul>
    <button class="primary main block" style="margin-top:16px" data-action="close-sheet">Übernehmen</button>`;
}
const trExList = (l) => `<ul class="list">${l.map((e) => `<li><span class="grow">${esc(e.name)}</span><span class="muted">${e.sets} × ${esc(e.reps || '–')}</span></li>`).join('') || '<li class="muted">Noch keine Übungen</li>'}</ul>`;
function trTodaySheet() {
  const x = coachNow(); if (!x.ex) return '<h2>Heute</h2><p>Heute steht kein Krafttraining am Plan.</p>';
  return `<h2>${esc(trName(x.title))}</h2><p class="muted small">${esc(x.sub)}</p>${trExList(x.ex)}<button class="primary main block" style="margin-top:16px" data-action="coach-kraft">Training starten</button>`;
}
function trPlanSheet(id) {
  const p = S.plans.find((x) => x.id === id); if (!p) return '<h2>Plan</h2><p>Diesen Plan gibt es nicht mehr.</p>';
  return `<h2>${esc(trName(p.name))}</h2>${trExList(p.exercises)}<button class="primary main block" style="margin-top:16px" data-action="start-workout" data-id="${p.id}">Starten</button><button class="block" style="margin-top:8px" data-action="edit-plan" data-id="${p.id}">Bearbeiten</button>`;
}

// ---------------------------------------------------------------- Unterseiten
const trHead = (t) => `<header class="top tr-sub"><button data-action="tr-go" data-v="">‹ Training</button><h1>${t}</h1></header>`;
const trSec = (t, rows) => `<section><h2 class="tr-h">${t}</h2><ul class="rows">${rows}</ul></section>`;
const TR_KURZ = [['ohne', 'Ohne Geräte'], ['kb', 'Kettlebell'], ['tragen', 'Farmers Walk'], ['zehn', 'Zehn Minuten'], ['heer', 'Militär'], ['proben', 'Kleine Proben']];
function trKurzSub(tab) {
  if (tab === 'kb') return 'Kurs für sechs Wochen, kurze Runden'; if (tab === 'zehn') return 'So viele Runden wie möglich'; if (tab === 'heer') return 'Navy SEALs, Soldatentest, Rucksackmarsch'; if (tab === 'tragen') return 'Schwer tragen, aufrecht gehen';
  const l = tab === 'proben' ? KR.proben.map((p) => KR.moves[p.id].name) : KR.sessions.filter((s) => (s.tab || s.g || 'ohne') === tab).map((s) => s.name); return esc(l.slice(0, 3).join(', '));
}
function trAndere() {
  const x = coachShown() ? coachNow() : null; const today = x && x.plan ? x.plan.id : x ? null : (nextPlan() || {}).id;
  return `${trHead('Andere Einheit')}
    ${trSec('Krafttraining', curPlans().filter((p) => p.id !== today).map(trPlanRow).join('') + trRow({ act: 'start-workout', data: 'data-id=""', label: 'Freies Training', sub: 'Übungen selber aussuchen' }) + trRow({ act: 'mu-open', label: 'Übung für einen Muskel', sub: 'Körper antippen, passende Übungen sehen' }))}
    ${trSec('Zwischendurch', trRow({ act: 'eu-open', label: 'Eine Übung', sub: 'Eine Minute, ohne Umziehen' }) + chRow())}
    ${mobCard()}
    ${trSec('Kurz und anders', TR_KURZ.map(([v, l]) => trRow({ act: 'kr-list', data: `data-v="${v}"`, label: l, sub: trKurzSub(v) })).join(''))}`;
}
function trPlaene() {
  const preg = isPreg(); const groups = progList(); const cur = curProg(); const own = cur === 'own'; const l = preg ? S.plans.filter((p) => progOf(p) === 'own') : curPlans();
  return `${trHead('Meine Pläne')}
    ${groups.length > 1 && !preg ? `<div class="chips" style="margin-top:20px">${groups.map(([id, n]) => `<button class="chip ${id === cur ? 'on' : ''}" data-action="prog" data-id="${id}">${n}</button>`).join('')}</div>` : ''}
    <ul class="rows" style="margin-top:12px">${l.map(trPlanRow).join('')}</ul>
    ${trSec('Ändern', `${preg ? '' : trRow({ act: 'tp-open', label: own ? 'Fertigen Plan holen' : 'Trainingsplan ändern', sub: own ? 'Fürs Studio oder für zuhause, passend zu deinen Geräten' : 'Ort, Geräte, Tage und Dauer' })}
      ${trRow({ act: 'edit-plan', data: 'data-id=""', label: 'Eigenen Plan anlegen' })}
      ${preg ? trRow({ act: 'start-workout', data: 'data-id=""', label: 'Freies Training', sub: 'Übungen selber aussuchen' }) : ''}
      ${!preg && holdPlan().length >= 3 ? trRow({ act: 'hold-week', label: 'Wenig Zeit diese Woche?', sub: holdWeek() ? `Kurze Einheit, diese Woche ${trainGoal() === 1 ? 'reicht eine' : 'reichen zwei'}` : 'Eine kurze Einheit hält Kraft und Muskeln' }) : ''}`)}
    <details class="tr-info"><summary>Wie oft und wie schwer?</summary><p class="small muted">Für Muskelerhalt im Defizit: <b>2–4× pro Woche schwer trainieren</b>, 1–3 Wiederholungen vor dem Muskelversagen aufhören und versuchen, Gewicht oder Wiederholungen zu halten oder zu steigern. Die App schlägt dir dafür bei jeder Übung das nächste Gewicht vor.</p></details>`;
}
function trHistRow(w) {
  if (w.kind && !w.moves) return trRow({ act: 'ex-show', data: `data-id="${w.id}"`, label: esc(w.name), sub: `${fmtDay(w.date)} · ${w.kind === 'probe' ? mobClock(w.sec) : Math.max(1, Math.round(w.sec / 60))} Min.` });
  if (w.moves) return trRow({ act: 'mob-show', data: `data-id="${w.id}"`, label: `Beweglichkeit: ${esc(w.name)}`, sub: `${fmtDay(w.date)} · ${Math.max(1, Math.round(w.sec / 60))} Min.` });
  return trRow({ act: 'show-workout', data: `data-id="${w.id}"`, label: esc(trName(w.name)), sub: `${fmtDay(w.date)} · ${fmtDuration(w.duration)} · ${trSaetze(w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0))} · ${fmt(w.volume)} kg` });
}
function trRueck() {
  const hist = [...S.workouts, ...(S.mobility || []).filter((m) => m.kind !== 'vor'), ...(S.extra || [])].map((w, i) => [w, i]).sort((a, b) => b[0].date.localeCompare(a[0].date) || b[1] - a[1]).map(([w]) => w);
  return `${trHead(mod('muscles') ? 'Trainings und Muskeln' : 'Letzte Trainings')}
    <section><h2 class="tr-h">Letzte Trainings</h2>${hist.length ? `<ul class="rows">${hist.slice(0, trHistAll ? undefined : 4).map(trHistRow).join('')}</ul>${hist.length > 4 ? `<button class="ghost tr-all" data-action="tr-hist">${trHistAll ? 'Weniger anzeigen' : `Alle ${hist.length} anzeigen`}</button>` : ''}` : '<p class="muted">Noch keine Trainings.</p>'}</section>
    ${mod('muscles') ? muscleCard() : ''}
    ${isPreg() ? '' : `<ul class="rows tr-more">${trRow({ act: 'tv-open', label: 'Technik-Check', sub: 'Satz filmen und in Zeitlupe anschauen' })}</ul>`}`;
}
function viewTraining() {
  if (trPage === 'andere' && !isPreg()) return trAndere();
  if (trPage === 'plaene') return trPlaene(); if (trPage === 'rueck') return trRueck();
  return trMain();
}

// ---------------------------------------------------------------- Laufendes Training: eine Übung nach der anderen
const trOffen = (ex) => ex.sets.findIndex((s) => !s.done);
const trFertig = (ex) => ex.sets.length > 0 && trOffen(ex) < 0;
function trCur() {   // aktuelle Übung, auch für Trainings, die vor der Umstellung begonnen haben
  const a = S.active; const l = a.exercises; if (!l.length) return -1;
  if (!(a.cur >= 0 && a.cur < l.length)) { const i = l.findIndex((e) => !trFertig(e)); a.cur = i < 0 ? l.length - 1 : i; }
  return a.cur;
}
function trChain(ei) {   // alle Übungen eines Supersatzes, sonst nur die eine
  const l = S.active.exercises; let a = ei; let b = ei; while (a > 0 && l[a - 1].ss) a--; while (l[b].ss && l[b + 1]) b++;
  return Array.from({ length: b - a + 1 }, (_, i) => a + i);
}
function trNext(ei) {   // nächste offene Übung, zuerst weiter hinten
  const l = S.active.exercises; const o = l.map((e, i) => i).filter((i) => !trFertig(l[i])); return o.find((i) => i > ei) ?? o[0] ?? -1;
}
function trAfter(ei) {   // nach einem erledigten Satz: wohin?
  const l = S.active.exercises; const c = trChain(ei); if (c.length === 1) return ei;
  const n = c.map((i) => [l[i].sets.filter((s) => s.done && !s.warm).length, i]).filter(([, i]) => !trFertig(l[i])).sort((x, y) => x[0] - y[0] || x[1] - y[1])[0];
  return n ? n[1] : ei;
}
const trKgTxt = (v) => String(v ?? '').replace('.', ',');
function trSetTxt(s, kind) {   // „60 kg × 8“, „45 s“ oder „8 Wdh.“
  const kg = kind.band || !num(s.kg) ? '' : `${trKgTxt(s.kg)} kg`; const r = esc(s.reps);
  return kind.timed ? `${r} s${kg ? ` +${kg}` : ''}` : kg ? `${kind.bw ? '+' : ''}${kg} × ${r}` : `${r} Wdh.`;
}
function trSetName(ex, si) {
  const s = ex.sets[si]; const art = (x) => (x.warm ? 'w' : x.drop ? 'd' : 'n'); const l = ex.sets.filter((x) => art(x) === art(s));
  return `${s.warm ? 'Aufwärmsatz' : s.drop ? 'Drop-Satz' : 'Satz'} ${l.indexOf(s) + 1}`;
}
const trSetCount = (ex, si) => { const s = ex.sets[si]; return ex.sets.filter((x) => !!x.warm === !!s.warm && !!x.drop === !!s.drop).length; };
function trDone(ex, ei, only) {   // erledigte Sätze als Zeilen, Tippen bessert aus
  const kind = exKind(ex.name, ex.target); const l = ex.sets.map((s, i) => [s, i]).filter(([s, i]) => s.done && (only === undefined || i === only));
  return l.length ? `<ul class="tr-done">${l.map(([s, i]) => `<li><button data-action="tr-edit" data-ex="${ei}" data-set="${i}" aria-label="${trSetName(ex, i)} ausbessern"><span>${trSetName(ex, i)}${s.pr ? ' · Rekord' : ''}</span><span>${trSetTxt(s, kind)} ✓</span></button></li>`).join('')}</ul>` : '';
}
function trHeadRun() {
  const a = S.active; const l = a.exercises; const cur = trCur();
  return `<header class="top tr-run"><div class="row between"><div class="grow"><h1>${esc(trName(a.name))}</h1><span class="small">${!trAll && cur >= 0 ? `Übung ${cur + 1} von ${l.length} · ` : ''}<span id="elapsed">${fmtDuration(Date.now() - a.start)}</span><span class="tr-hp" hidden>Pause <b class="tr-left num"></b></span></span></div>
    <button data-action="finish-workout">Beenden</button></div>
    ${l.length ? `<div class="tr-prog" aria-hidden="true">${l.map((e) => `<i><b style="width:${Math.round((e.sets.filter((s) => s.done).length / Math.max(1, e.sets.length)) * 100)}%"></b></i>`).join('')}</div>` : ''}</header>`;
}
function trStep(ei, si, f, label, val, w) {
  return `<div class="tr-num"><button data-action="tr-step" data-ex="${ei}" data-set="${si}" data-f="${f}" data-d="-1" aria-label="${label} weniger">−</button>
    <label><input class="num" inputmode="${f === 'kg' ? 'decimal' : 'numeric'}" value="${esc(trKgTxt(val))}" placeholder="–" style="width:${trCh(val)}" data-bind="set" data-ex="${ei}" data-set="${si}" data-field="${f}" aria-label="Satz ${si + 1}: ${label}"><span>${w}</span></label>
    <button data-action="tr-step" data-ex="${ei}" data-set="${si}" data-f="${f}" data-d="1" aria-label="${label} mehr">+</button></div>`;
}
const trCh = (v) => `calc(${Math.max(2, String(v ?? '').length)}ch + 12px)`;
function trHint(ex, ei) {   // Vorschlag, beim ersten Mal die Technik in einem Satz
  const kind = exKind(ex.name, ex.target); const last = lastPerformance(ex.name); const cue = trainCue(ex.name);
  return `${ex.sug ? `<p class="tr-hint">${esc(ex.sug.note)}</p>${ex.sug.next ? `<button class="sm block" data-action="ladder" data-ex="${ei}" data-name="${esc(ex.sug.next)}">Wechseln zu: ${esc(ex.sug.next)}</button>` : ''}` : cue && !last ? `<p class="tr-hint">${kraftFig(ex.name) ? 'Zum ersten Mal? Tipp auf die Figur, dann siehst du, wie es geht.' : esc(cue[0])}</p>` : ''}
    ${ex.stalled && !deloadActive() ? '<p class="tr-hint"><b>Seit 3 Einheiten kein Fortschritt.</b> Nach dem Training findest du dazu einen Hinweis auf der Startseite.</p>' : ''}`;
}
function trGoalLine(ex) {
  const kind = exKind(ex.name, ex.target); const last = lastPerformance(ex.name); const l = last && last.sets.filter((s) => s.done !== false && !s.warm);
  return [ex.target ? `Ziel ${esc(ex.target)}${/s\b|sek/i.test(ex.target) || kind.timed ? '' : ' Wdh.'}${kind.side ? ' pro Seite' : ''}` : '', l && l.length ? `Letztes Mal ${trSetTxt(l[0], kind)}` : ''].filter(Boolean).join(' · ');
}
function trNav(ei) {
  const n = S.active.exercises.length;
  return `<div class="tr-nav">${ei > 0 ? `<button data-action="tr-ex" data-ex="${ei - 1}">‹ Zurück</button>` : '<span></span>'}<button data-action="tr-list">Alle Übungen</button>${ei < n - 1 ? `<button data-action="tr-ex" data-ex="${ei + 1}">Weiter ›</button>` : '<span></span>'}</div>`;
}
const trTitle = (t, ei) => `<div class="tr-title"><h2>${esc(t)}</h2><button class="ghost" data-action="ex-tools" data-ex="${ei}">Mehr</button></div>`;
function trSatz(ei, si, edit) {
  const ex = S.active.exercises[ei]; const s = ex.sets[si]; const kind = exKind(ex.name, ex.target); const c = trChain(ei); const plus = kind.bw || kind.timed;
  const kg = kind.band ? '' : plus && !num(s.kg) && !trKg ? '<button class="ghost tr-plus" data-action="tr-kg">Zusatzgewicht dazu</button>' : trStep(ei, si, 'kg', 'Kilo', s.kg, kind.help && !kind.bw ? 'kg Hilfe' : plus ? '+kg' : 'kg');
  const fig = edit ? '' : mobFig(kraftFig(ex.name), figRuhig() ? 'B' : 'AB'); const kopf = `<p class="muted tr-goal">${trGoalLine(ex)}</p>
    ${c.length > 1 ? `<p class="tr-hint">Supersatz mit ${c.filter((i) => i !== ei).map((i) => esc(S.active.exercises[i].name)).join(' und ')}. Pause erst, wenn alle dran waren.</p>` : ''}
    ${edit ? '' : trHint(ex, ei)}`;
  return `${trTitle(ex.name, ei)}${fig ? `<div class="tr-kopf"><button class="tr-fig" data-action="tr-how" data-name="${esc(ex.name)}" aria-label="So geht’s: ${esc(ex.name)}">${fig}</button><div>${kopf}</div></div>` : kopf}${edit ? '' : trDone(ex, ei)}
    <h3 class="tr-h">${trSetName(ex, si)}${edit ? ' ausbessern' : ` von ${trSetCount(ex, si)}`}</h3>
    ${kind.timed ? '' : kg}${trStep(ei, si, 'reps', kind.timed ? 'Sekunden' : 'Wiederholungen', s.reps, kind.timed ? 'Sek.' : kind.side ? 'Wdh. je Seite' : 'Wdh.')}${kind.timed ? kg : ''}
    ${edit ? `<button class="primary main block" data-action="tr-edit-ok">Speichern</button><div class="tr-links one"><button data-action="toggle-set" data-ex="${ei}" data-set="${si}">Satz war noch nicht fertig</button></div>`
      : `<button class="primary main block" data-action="toggle-set" data-ex="${ei}" data-set="${si}">${s.warm ? 'Aufwärmsatz fertig' : 'Satz fertig'}</button>${trNav(ei)}${mobWarmRow(S.active)}`}`;
}
function trPauseView(ei) {
  const ex = S.active.exercises[ei]; const si = trOffen(ex); const s = ex.sets[si]; const kind = exKind(ex.name, ex.target); const [li, ls] = S.active.last || [];
  const lex = S.active.exercises[li]; const lok = lex && lex.sets[ls] && lex.sets[ls].done; const soll = { ...s, reps: s.reps || (repRange(ex.target) || ['–'])[0] };
  return `<div class="tr-pause">${trTitle('Pause', ei)}<p class="tr-uhr num tr-left" role="timer"></p><p class="muted tr-mitte">${esc(ex.name)}</p><div class="tr-bal"><i></i></div>
    ${lok ? trDone(lex, li, ls) : ''}<p class="tr-dann"><span>Dann ${trSetName(ex, si)} von ${trSetCount(ex, si)}</span><span>${trSetTxt(soll, kind)}</span></p>
    <button class="primary main block" data-action="timer-stop">Weiter mit ${trSetName(ex, si)}</button>
    <div class="tr-links drei"><button data-action="timer-add">15 s länger</button>${lok ? `<button data-action="tr-edit" data-ex="${li}" data-set="${ls}">Ausbessern</button>` : ''}<button data-action="tr-list">Alle Übungen</button></div></div>`;
}
function trFertigView(ei) {
  const l = S.active.exercises; const c = trChain(ei); const n = trNext(c[c.length - 1]); const nx = l[n];
  return `${trTitle(`${l[ei].name} fertig`, ei)}
    ${c.map((i) => `${c.length > 1 ? `<h3 class="tr-h">${esc(l[i].name)}</h3>` : ''}${trDone(l[i], i)}<h3 class="tr-h">Wie war’s?</h3><div class="tr-feel">${[['easy', 'Leicht'], ['good', 'Gut'], ['hard', 'Am Limit']].map(([v, t]) => `<button class="${l[i].feel === v ? 'on' : ''}" aria-pressed="${l[i].feel === v}" data-action="set-feel" data-ex="${i}" data-v="${v}">${t}</button>`).join('')}</div>`).join('')}
    ${nx ? `<p class="muted tr-goal">Als Nächstes</p><p class="tr-nx">${esc(nx.name)}</p><p class="muted">${nx.sets.length} × ${esc(nx.target || '–')}${nx.sug && num(nx.sug.kg) ? ` · ${trKgTxt(nx.sug.kg)} kg` : ''}</p><button class="primary main block" data-action="tr-ex" data-ex="${n}">Nächste Übung</button>`
      : '<p class="tr-nx">Alle Übungen geschafft</p><button class="primary main block" data-action="finish-workout">Training beenden</button>'}
    ${trNav(ei)}`;
}
function trListe() {
  const l = S.active.exercises; const cur = trCur();
  return `<div class="tr-title"><h2>Alle Übungen</h2>${l.length ? '<button class="ghost" data-action="tr-list">Schließen</button>' : ''}</div>
    ${l.length ? `<ul class="rows">${l.map((e, i) => { const d = e.sets.filter((s) => s.done).length; return trRow({ act: 'tr-ex', data: `data-ex="${i}"`, label: esc(e.name), sub: `${d ? `${d} von ${trSaetze(e.sets.length)}`.replace(/Satz$|Sätze$/, e.sets.length === 1 ? 'Satz' : 'Sätzen') : `${e.sets.length}${e.target ? ` × ${esc(e.target)}` : ` ${e.sets.length === 1 ? 'Satz' : 'Sätze'}`}`}${e.ss && l[i + 1] ? ' · Supersatz mit der nächsten' : ''}`, val: `<span class="muted rv">${trFertig(e) ? 'fertig' : i === cur ? 'jetzt' : ''}</span>` }); }).join('')}</ul>` : '<p class="tr-y">Such dir die erste Übung aus.</p>'}
    ${l.length ? '<div class="tr-links"><button data-action="add-ex">Übung dazu</button><button data-action="cancel-workout">Training verwerfen</button></div>'
      : '<button class="primary main block" data-action="add-ex">Übung aussuchen</button><div class="tr-links one"><button data-action="cancel-workout">Training verwerfen</button></div>'}`;
}
function viewActiveWorkout() {
  const l = S.active.exercises; const ei = trCur(); let body;
  if (ei < 0 || trAll) body = trListe();
  else if (trEdit && l[trEdit[0]] && l[trEdit[0]].sets[trEdit[1]] && l[trEdit[0]].sets[trEdit[1]].done) body = trSatz(trEdit[0], trEdit[1], true);
  else if (trFertig(l[ei]) || !l[ei].sets.length) body = trFertigView(ei);
  else if (trPause && timerEnd) body = trPauseView(ei);
  else body = trSatz(ei, trOffen(l[ei]));
  return `${trHeadRun()}<div class="tr-body">${body}</div>`;
}
const trOn = () => view === 'training' && !!S.active && !S.mobAct && !S.krAct;
function trTick() {   // Uhr in der Ansicht nachziehen, aufgerufen von tickTimer und nach jedem Zeichnen
  if (!trOn()) return; const left = timerEnd ? Math.max(0, Math.round((timerEnd - Date.now()) / 1000)) : 0; const t = `${Math.floor(left / 60)}:${pad(left % 60)}`; const gross = !!$('.tr-pause');
  document.querySelectorAll('.tr-left').forEach((e) => { if (e.textContent !== t) e.textContent = t; });
  const h = $('.tr-hp'); if (h) { h.hidden = !timerEnd || gross; $('#elapsed').hidden = !h.hidden; } const b = $('.tr-bal i'); if (b) b.style.width = `${trRest ? Math.min(100, Math.round((left / trRest) * 100)) : 0}%`;
}
function trSetPr(ex, si) {   // Rekord? (geschätztes Maximum über allen bisherigen Trainings)
  const s = ex.sets[si]; const kind = exKind(ex.name, ex.target); s.pr = false; if (!s.done || s.warm || kind.timed || kind.help || isPreg() || !(num(s.kg) > 0)) return false;
  const e = e1rm(num(s.kg), num(s.reps)); const best = Math.max(bestE1rmBefore(ex.name), ...ex.sets.filter((x, i) => i !== si && x.done && x.pr).map((x) => e1rm(num(x.kg), num(x.reps))));
  s.pr = best > 0 && e > best * 1.001; return s.pr;
}
function trSetVal(ei, si, f, v) {   // merkt sich das alte Gewicht, damit die nächsten Sätze mitgehen
  const s = S.active.exercises[ei].sets[si]; if (f === 'kg' && !s.done && s.k0 === undefined && !s.warm && !s.drop) s.k0 = String(s.kg); s[f] = v; save();
}
function trFollow(ex, si) {   // Gewicht geändert: offene Sätze mit dem alten Gewicht übernehmen es
  const s = ex.sets[si]; if (s.k0 === undefined) return; const old = s.k0; delete s.k0; if (old === '' || num(old) === num(s.kg)) return;
  ex.sets.forEach((x, i) => { if (i > si && !x.done && !x.warm && !x.drop && num(x.kg) === num(old)) x.kg = s.kg; });
}
const TR_ACTIONS = {
  'tr-go': (el) => { trPage = el.dataset.v || null; trHistAll = false; render(); trTop(); },
  'tr-week': () => openLive(trWeekSheet), 'tr-adjust': () => openLive(trAdjustSheet), 'tr-today': () => openLive(trTodaySheet),
  'tr-plan': (el) => { const { id } = el.dataset; openLive(() => trPlanSheet(id)); },
  'tr-hist': () => { trHistAll = !trHistAll; render(); },
  'tr-list': () => { trAll = !trAll; trEdit = null; render(); trTop(); },
  'tr-ex': (el) => { S.active.cur = Number(el.dataset.ex); trAll = false; trEdit = null; trPause = false; trKg = false; save(); render(); trTop(); },
  'tr-how': (el) => openSheet(`<h2>${esc(el.dataset.name)}</h2>${cueHtml(el.dataset.name)}<button class="block" style="margin-top:16px" data-action="close-sheet">Weiter im Training</button>`),
  'tr-kg': () => { trKg = true; render(); },
  'tr-edit': (el) => { trEdit = [Number(el.dataset.ex), Number(el.dataset.set)]; render(); trTop(); },
  'tr-edit-ok': () => {
    const [ei, si] = trEdit; const ex = S.active.exercises[ei]; const s = ex.sets[si]; if (!(num(s.reps) > 0)) return toast('Trag eine Zahl ein, die größer als 0 ist');
    trSetPr(ex, si); trEdit = null; save(); render(); trTop();
  },
  'tr-step': (el) => {
    const { ex: ei, set: si, f } = el.dataset; const up = el.dataset.d === '1'; const ex = S.active.exercises[ei]; const s = ex.sets[si]; let v = num(s[f]);
    if (f === 'reps') { const st = exKind(ex.name, ex.target).timed ? 5 : 1; v = String(s.reps).trim() === '' ? (repRange(ex.target) || [st])[0] : Math.max(1, v + (up ? st : -st)); }
    else if (String(s.kg).trim() === '') v = up ? kgUp(ex.name, isBar(ex.name) ? 17.5 : 0) || 0 : 0;
    else v = up ? kgUp(ex.name, v) ?? v : kgDown(ex.name, v);
    trSetVal(ei, si, f, v); const i = el.parentElement.querySelector('input'); i.value = trKgTxt(v); i.style.width = trCh(v);
  },
};
