// Coach: legt fest, was heute dran ist, und plant die restliche Woche. Feste Regeln am Handy, kein Dienst im Netz.
// Reihenfolge: Pause und Erholung, dann Krafttraining laut Wochenziel, dann Beweglichkeit, Abwechslung und Ausdauer, sonst frei.
const COACH_WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const coachSlack = () => lowDays() >= 3 || fitPulsHoch();   // Morgen-Check oder Ruhepuls
const coachCount = () => { const d = coachDone(); return d.kraft.length + d.extra.length + d.mob.length; };
const coachCfg = () => { const c = S.coach && S.coach.date === dayKey() ? S.coach : { date: dayKey() }; return c.kind && c.n !== coachCount() ? { date: c.date, place: c.place } : c; };   // gilt nur für heute, eine Auswahl nur bis sie erledigt ist
const coachPlace = () => { const c = coachCfg(); return c.place && progList().some(([id]) => id === c.place) ? c.place : curProg(); };
const soStatt = () => !!S.soldat && S.soldat.mode === 'statt' && !soEnd();   // Soldatenplan ersetzt das Krafttraining
const coachPlans = () => (soStatt() ? [{ id: 'soldat', name: 'Soldatenplan', exercises: [] }] : S.plans.filter((p) => progOf(p) === coachPlace() && p.exercises.length));
const coachMain = (p) => [...new Set(p.exercises.flatMap((e) => Object.entries(musclesOf(e.name)).filter(([, v]) => v === 1).map(([m]) => m)))];
const coachMin = (ex) => Math.max(10, Math.round(ex.reduce((a, e) => a + e.sets * (45 + (e.rest || 90)), 0) / 300) * 5);
// Pläne der Reihe nach, der nächste zuerst
function coachOrder() {
  const l = coachPlans(); const last = [...S.workouts].reverse().find((w) => l.some((p) => p.id === w.planId)); const i = last ? l.findIndex((p) => p.id === last.planId) + 1 : 0;
  return l.map((_, n) => l[(i + n) % l.length]);
}
function coachState() {
  const t = dayKey(); const ws = weekStart(); const dates = [...new Set(S.workouts.map((w) => w.date))]; const fun = extras(ws, addDays(ws, 6)).filter((x) => x.kind !== 'cardio' && x.kind !== 'probe');
  const act = (k) => dates.includes(k) || (S.extra || []).some((x) => x.date === k && x.kind !== 'probe' && !fitNeben(x)); let streak = 0; while (streak < 14 && act(addDays(t, -1 - streak))) streak++;
  const prev = dates.filter((d) => d < t).sort().pop(); const ld = {};   // letztes Training je Muskel, ohne heute
  for (const w of S.workouts) if (w.date < t) for (const e of w.exercises) if (e.sets.some((s) => s.done && !s.warm)) for (const [m, v] of Object.entries(musclesOf(e.name))) if (v === 1 && (!ld[m] || w.date > ld[m])) ld[m] = w.date;
  let row = 0; while (row < 7 && dates.includes(addDays(t, -1 - row))) row++;
  if (soStatt()) { const so = (S.extra || []).filter((x) => x.sid === 'soldat').map((x) => x.date); let r = 0; while (r < 7 && so.includes(addDays(t, -1 - r))) r++; return { date: t, remain: 3 - so.filter((d) => d >= ws).length, last: so.filter((d) => d < t).sort().pop() || null, ld: {}, row: r, streak, mob: mobSessions(ws).filter((m) => m.kind !== 'vor').length, cardio: cardioWeek(ws), cgoal: cardioGoal(), fun: 1, funs: 1, order: coachPlans() }; }
  return { date: t, funs: S.soldat && !soEnd() ? 2 : 1, remain: trainGoal() - workoutsThisWeek(), last: prev || null, ld, row, streak, mob: mobSessions(ws).filter((m) => m.kind !== 'vor').length, cardio: cardioWeek(ws), cgoal: cardioGoal(), fun: fun.length, order: coachOrder() };
}
// Eine Entscheidung für einen Tag; dieselbe Regel für heute und für die Vorschau der Woche
function coachStep(st) {
  const left = daysBetween(st.date, addDays(weekStart(st.date), 6)) + 1; const gap = st.last ? daysBetween(st.last, st.date) : 99;
  const fresh = (p) => { const m = coachMain(p); return m.length ? m.filter((x) => st.ld[x] && daysBetween(st.ld[x], st.date) <= 1).length / m.length : gap <= 1 ? 1 : 0; };   // Anteil der Muskeln, die gestern dran waren
  const plan = st.order.find((p) => fresh(p) < 0.5) || null;
  if (st.streak >= 6) return { kind: 'frei', why: 'streak' };
  if (st.remain > 0 && plan && (gap >= 2 || (st.remain >= left && st.row < 3) || (st.remain > left / 2 && st.row < 2))) return { kind: 'kraft', plan, gap };
  if (gap <= 1 && st.mob < 3) return { kind: 'mob', gap };
  if (st.fun < st.funs) return { kind: 'spass', gap };
  if (st.cardio < st.cgoal) return { kind: 'ausdauer', gap };
  if (st.mob < 3) return { kind: 'mob', gap };
  return { kind: 'frei', why: 'fertig' };
}
function coachAfter(st, d) {   // Zustand am nächsten Tag
  const n = { ...st, date: addDays(st.date, 1), ld: { ...st.ld }, order: [...st.order] }; const on = d.kind === 'kraft' || d.kind === 'spass' || d.kind === 'ausdauer';
  n.streak = on ? st.streak + 1 : 0; n.row = d.kind === 'kraft' ? st.row + 1 : 0;
  if (d.kind === 'kraft') { n.remain--; n.last = st.date; coachMain(d.plan).forEach((m) => { n.ld[m] = st.date; }); const i = n.order.indexOf(d.plan); n.order = [...n.order.slice(i + 1), ...n.order.slice(0, i + 1)]; }
  if (d.kind === 'kraft' && d.plan.id === 'soldat') n.order = st.order;
  if (d.kind === 'mob') n.mob++; if (d.kind === 'spass') { n.fun++; n.cardio += 12; } if (d.kind === 'ausdauer') n.cardio += 30;
  return n;
}
const coachDone = (k = dayKey()) => ({ kraft: S.workouts.filter((w) => w.date === k), extra: (S.extra || []).filter((x) => x.date === k && x.kind !== 'probe' && !fitNeben(x)), mob: (S.mobility || []).filter((m) => m.date === k && m.kind !== 'vor') });
// Passende kurze Einheit: Geräte und Erfahrung zählen, zuletzt Gemachtes kommt später wieder
function coachFun(short) {
  const c = S.trainCfg || {}; const lvl = Math.max(1, (c[coachPlace()] || {}).level || 1); const kb = krHas('kb');
  let l = KR.sessions.filter((s) => s.level <= lvl && (s.g !== 'kb' || kb) && (s.g !== 'scheibe' || coachPlace() === 'gym') && (s.g !== 'tragen' || kb || krHas('kh') || coachPlace() === 'gym') && !(short && s.art === 'zehn') && zwKr(s)); if (!l.length) return null; if (short) { const m = Math.min(...l.map((s) => s.min)); l = l.filter((s) => s.min <= Math.max(8, m)); }
  const last = (s) => (S.extra || []).map((x) => (x.sid === s.id ? x.date : '')).sort().pop() || ''; const rang = (s) => (s.g === 'kb' ? 0 : s.g === 'heer' ? 1 : 2);
  return l.sort((a, b) => last(a).localeCompare(last(b)) || rang(a) - rang(b))[0];
}
// Welcher Ablauf passt: nach den Muskeln vom letzten Training, zuletzt Gemachtes kommt später wieder
const MOB_MEIDEN = { huefte: 'ziel-knie dehnen-gewicht ziel-haltung hueftkreise-5 ziel-huefte ziel-huefte-stark stark-12', knie: 'ziel-knie dehnen-gewicht hueftkreise-5 ziel-huefte ziel-huefte-stark stark-12', ruecken: 'dehnen-gewicht ziel-haltung ziel-ruecken ziel-huefte-stark stark-12', schulter: 'ziel-haltung ziel-schultern-bws stark-12', nacken: 'ziel-haltung ziel-schultern-bws',
  handgelenk: 'hueftkreise-5 stark-12', ellbogen: 'ziel-huefte-stark stark-12', sprung: 'ziel-knie dehnen-gewicht stark-12' };
function coachMob(soft, short) {   // { rt, why }
  const c = mobCfg(); if (c.prog && !soft && !short) return { rt: mobRoutine(`prog:${c.prog.id}`) }; if (soft && !short) return { rt: mobRoutine('abend-8') };
  if (!short && (S.profile || {}).age >= 65) return { rt: mobRoutine('ruhig-sessel') };
  const no = (MOB_MEIDEN[(zwOn() || {}).id] || '').split(' '); const l = (S.mobility || []).filter((m) => m.kind !== 'vor'); const last = (id) => l.filter((m) => m.rt === id).map((m) => m.date).sort().pop() || '';
  const pick = (ids) => ids.filter((id) => !no.includes(id) && !(/stark|gewicht|knie/.test(id) && l.length < 3)).sort((a, b) => last(a).localeCompare(last(b)))[0];   // Kraft in der Endposition erst nach ein paar ruhigen Einheiten
  if (short) return { rt: mobRoutine((S.profile || {}).age >= 65 ? 'taeglich-5' : pick(['taeglich-5', 'hueftkreise-5'])) };
  const on = (k) => S.workouts.filter((w) => w.date === k); const heute = on(dayKey()); const m = new Set((heute.length ? heute : on(addDays(dayKey(), -1))).flatMap((w) => coachMain({ exercises: w.exercises.filter((e) => e.sets.some((s) => s.done && !s.warm)) })));
  const unten = ['Quadrizeps', 'Beinbeuger', 'Gesäß'].some((x) => m.has(x)); const oben = ['Brust', 'Rücken', 'Schultern'].some((x) => m.has(x)); const wann = heute.length ? 'Heute' : 'Gestern';
  if (unten && !oben) { const id = pick(['hueftkreise-5', 'ziel-schultern-bws', 'ziel-ruecken']); if (id) return { rt: mobRoutine(id), why: `${wann} waren die Beine dran, deshalb ${heute.length ? 'jetzt' : 'heute'} nur locker bewegen.` }; }
  if (oben && !unten) { const id = pick(['ziel-huefte-stark', 'ziel-huefte', 'hueftkreise-5']); if (id) return { rt: mobRoutine(id), why: `${wann} war der Oberkörper dran, deshalb kommt ${heute.length ? 'jetzt' : 'heute'} die Hüfte.` }; }
  return { rt: mobRoutine(pick(unten ? ['hueftkreise-5', 'ganz-10', 'ziel-schultern-bws', 'ziel-ruecken'] : ['stark-12', 'ziel-huefte-stark', 'ganz-10', 'ziel-huefte', 'ziel-schultern-bws', 'ziel-ruecken', 'ziel-haltung', 'ziel-knie', 'dehnen-gewicht'])) };
}
const coachList = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}` : l[0] || '');
// Was heute auf der Karte steht: { kind, title, sub, why, go: [Aktion, data], btn }
function coachNow() {
  const c = coachCfg(); const st = coachState(); const done = coachDone(); const p = pauseOn(dayKey()); const goal = trainGoal(); const n = workoutsThisWeek();
  if (p && p.type === 'sick') return { kind: 'frei', title: 'Heute Pause', why: 'Du bist krank eingetragen. Werd zuerst gesund, die Kraft kommt schnell zurück.', fix: true };
  if (zwOn() && S.pain.stop) return { kind: 'frei', title: 'Heute Pause', why: 'Lass zuerst abklären, was los ist. Danach führe ich dich langsam zurück.', fix: true };
  if (p && !c.kind) return { kind: 'frei', title: 'Urlaub', why: 'Genieß die Zeit. Wenn du trotzdem Lust hast, findest du unter „Was anderes“ etwas ohne Geräte.' };
  if (done.kraft.length && !c.kind) return { kind: 'fertig', title: 'Für heute fertig', why: `${done.kraft[done.kraft.length - 1].name} ist erledigt. ${n >= goal ? 'Damit hast du alle Trainings dieser Woche geschafft.' : `Das war Training ${n} von ${goal} diese Woche.`}`, cool: !done.mob.length };
  if (done.extra.length && !c.kind) return { kind: 'fertig', title: 'Für heute fertig', why: `${done.extra[done.extra.length - 1].name} ist erledigt. Mehr braucht es heute nicht.`, cool: !done.mob.length };
  if (S.soldat && soEnd() && !c.kind && soLast() && soLast().date <= S.soldat.start && S.soldat.start > addDays(dayKey(), -120)) return { kind: 'test', title: 'Soldatentest', sub: 'Sechs Wochen sind geschafft', why: 'Zeit für den zweiten Test. Dann siehst du, was sich getan hat.', go: ['so-open', ''], btn: 'Zum Test' };
  if (!coachPlans().length && (!c.kind || c.kind === 'kraft')) return { kind: 'plan', title: 'Zuerst dein Plan', why: 'Sag mir, wo du trainierst und welche Geräte du hast. Dann teile ich dir die Woche ein.', go: ['tp-open', ''], btn: 'Plan zusammenstellen' };
  const step = coachStep(st); let kind = c.kind || step.kind;
  const spass = kind === 'spass' ? (S.soldat && !soEnd() ? soSession() : coachFun(c.short || !!c.tired || coachSlack())) : null; if (kind === 'spass' && !spass) kind = 'ausdauer'; const gap = st.last ? daysBetween(st.last, dayKey()) : null; const slack = coachSlack(); const tired = !!c.tired || slack;
  if (kind !== 'kraft' && done.mob.length && !c.kind) return { kind: 'fertig', title: 'Für heute fertig', why: 'Beweglichkeit ist erledigt. Mehr braucht es heute nicht.' };
  const own = c.kind && c.kind !== step.kind ? 'Deine Wahl. ' : '';
  if (kind === 'kraft' && soStatt()) { const s = soSession(); return { kind, plan: st.order[0], title: s.name, sub: `Militär · etwa ${s.min} Min. · ${s.runden} Runden`, why: `${own}${s.wozu}. ${st.remain < 3 ? `Diese Woche ${3 - st.remain} von 3 erledigt.` : 'Die erste Einheit dieser Woche.'}`, go: ['kr-open', 'data-id="soldat"'], btn: "Los geht's" }; }
  if (kind === 'kraft') {
    const plan = (step.kind === 'kraft' && step.plan) || st.order[0]; const back = gap !== null && gap >= 10; const light = tired || back;
    const zw = zwPlan(plan.exercises, plan.prog === 'home'); const ex = coachCut(zw.list, light, c.short); if (!ex.length) return { kind: 'frei', title: 'Heute frei', why: 'In diesem Plan belastet gerade alles die Stelle, die zwickt. Unter „Was anderes“ findest du Schonenderes.' }; const m = coachMain(plan).filter((x) => !['Waden', 'Bauch'].includes(x)); const rest = m.map((x) => (st.ld[x] ? daysBetween(st.ld[x], dayKey()) : null)).filter((x) => x !== null); const since = rest.length ? Math.min(...rest) : null;
    const why = back ? `Du hattest ${gap} Tage Pause. Heute ein Satz weniger pro Übung, dann bist du schnell wieder drin.`
      : slack && lowDays() < 3 ? 'Dein Ruhepuls ist seit zwei Tagen höher als sonst. Heute ein Satz weniger pro Übung. Fühlst du dich krank, lass es ganz aus.'
      : slack ? 'Dein Morgen-Check zeigt seit Tagen wenig Erholung. Heute ein Satz weniger pro Übung und nicht bis ans Limit.'
        : c.tired ? 'Du bist müde, also heute ein Satz weniger pro Übung. Merkst du beim Aufwärmen, dass nichts geht, hör ohne schlechtes Gewissen auf.'
          : gap === null ? 'Dein erstes Training. Fang leicht an, das richtige Gewicht findest du beim Tun.'
            : `${since >= 2 && since < 15 ? `${m.length > 4 ? 'Der ganze Körper hat' : `${coachList(m)} ${m.length > 1 ? 'haben' : 'hat'}`} sich ${since} Tage erholt. ` : since === 1 ? 'Diese Muskeln waren gestern dran, nimm es heute ruhiger. ' : ''}Das ist Training ${n + 1}${n < goal ? ` von ${goal}` : ''} diese Woche.`;
    const pain = zw.out.length ? ` ${ZW[S.pain.id].name}: ${S.pain.phase > 1 ? `${zw.out.length === 1 ? 'eine Übung' : `${zw.out.length} Übungen`} mit weniger Gewicht` : `${zw.out.length === 1 ? 'eine Übung ist' : `${zw.out.length} Übungen sind`} angepasst`}.` : '';
    return { kind, plan, light, ex, title: plan.name, sub: `${coachMin(ex)} Min. · ${ex.length} ${ex.length === 1 ? 'Übung' : 'Übungen'}${deloadActive() ? ' · Entlastungswoche' : ''}`, why: own + why + pain, go: ['coach-kraft', ''], btn: 'Training starten' };
  }
  if (kind === 'mob') { const { rt, why } = coachMob(tired, c.short); return { kind, title: 'Beweglichkeit', sub: `${rt.name} · ${mobMin(mobList(rt))} Min.`, why: own + (why || (gap === 1 ? 'Gestern war Krafttraining. Die Muskeln bauen heute auf, die Gelenke dürfen sich bewegen.' : `Diese Woche ${st.mob} von 3 Einheiten für die Beweglichkeit.`)), go: ['mob-open', `data-id="${rt.id}"`], btn: "Los geht's" }; }
  if (kind === 'spass') { const s = spass; return { kind, title: s.name, sub: `${s.g === 'kb' ? 'Kettlebell' : s.g === 'heer' ? 'Militär' : 'Ohne Geräte'} · ${s.min} Min.`, why: `${own}${s.wozu}.${s.id === 'soldat' ? '' : ' Einmal pro Woche darf es etwas anderes sein.'}`, go: ['kr-open', `data-id="${s.id}"`], btn: "Los geht's" }; }
  if (kind === 'ausdauer' && !c.kind && fitGeher()) return { kind: 'fertig', title: 'Für heute fertig', why: 'Du warst heute schon flott unterwegs, das zählt als Ausdauer.' };
  if (kind === 'ausdauer') { const beine = zwOn() && ['knie', 'huefte', 'sprung'].includes(S.pain.id); const last = beine ? { art: 'rad', name: 'locker Radfahren' } : (S.extra || []).filter((x) => x.kind === 'cardio' && x.art !== 'rucksack' && !(x.fit && x.art === 'anderes')).pop(); const art = last ? last.art : 'gehen'; const min = c.short || tired ? 10 : Math.max(10, Math.min(45, Math.ceil(Math.max(20, Math.min(30, st.cgoal - st.cardio)) / 5) * 5));
    return { kind, title: `${min} Minuten ${art === 'gehen' ? 'flott gehen' : esc(last.name)}`, sub: 'Du sollst dabei noch reden können', why: `${own}Diese Woche hast du ${st.cardio} von ${st.cgoal} Minuten Ausdauer.`, go: ['ca-open', `data-art="${esc(art)}" data-min="${min}"`], btn: 'Erledigt, eintragen' }; }
  return { kind: 'frei', title: 'Heute frei', why: c.kind === 'frei' ? 'Passt. Morgen teile ich die Woche neu ein.' : step.why === 'streak' ? 'Du warst sechs Tage am Stück aktiv. Ein freier Tag bringt dir jetzt mehr als noch eine Einheit.' : st.remain > 0 ? 'Deine Muskeln brauchen den Tag. Was diese Woche nicht mehr geht, holst du nicht nach.' : 'Diese Woche ist alles geschafft. Ein Spaziergang schadet nie.' };
}
// Kürzer oder leichter: weniger Sätze, bei wenig Zeit nur die ersten vier Übungen
function coachCut(ex, light, short) {
  const l = (short ? ex.slice(0, 4) : ex).map((e) => ({ ...e, sets: Math.max(1, Math.min(short ? 2 : 99, light ? e.sets - 1 : e.sets)) }));
  if (l.length && l[l.length - 1].ss) delete l[l.length - 1].ss; return l;
}
function coachWeek() {
  const ws = weekStart(); const t = dayKey(); const out = []; const now = coachNow(); let st = null;
  const names = { mob: 'Beweglichkeit', spass: 'Abwechslung', ausdauer: 'Ausdauer', frei: 'Frei' };
  for (let i = 0; i < 7; i++) { const k = addDays(ws, i);
    if (k < t) { const d = coachDone(k); out.push([i, [...d.kraft, ...d.extra].map((x) => x.name).join(', ') || (d.mob.length ? 'Beweglichkeit' : ''), 'war']); continue; }
    if (k === t) { out.push([i, now.kind === 'fertig' ? 'Erledigt' : now.kind === 'test' ? 'Soldatentest' : now.kind === 'frei' || now.kind === 'mob' || now.kind === 'ausdauer' ? names[now.kind] : now.title, 'heute']);
      st = coachState(); const d = coachDone(); const did = d.kraft.length ? { kind: 'heute' } : { kind: now.kind, plan: now.plan }; const row = st.row; const streak = st.streak; st = coachAfter(st, did); if (d.extra.length) st.streak = streak + 1;
      if (d.kraft.length) { st.last = t; st.row = row + 1; st.streak = streak + 1; for (const w of d.kraft) { const pl = S.plans.find((x) => x.id === w.planId); if (pl) coachMain(pl).forEach((m) => { st.ld[m] = t; }); } } continue; }
    if (pauseOn(k)) { out.push([i, 'Pause', '']); st = coachAfter(st, { kind: 'frei' }); continue; }
    const d = coachPlans().length ? coachStep(st) : { kind: 'frei' }; out.push([i, d.kind === 'kraft' ? d.plan.name : names[d.kind], '']); st = coachAfter(st, d); }
  return out;
}
// Zu viele Trainings für Ganzkörperpläne: ehrlich sagen statt stillschweigend weniger planen
const coachTooMuch = () => { const l = coachPlans().map(coachMain); return trainGoal() >= 5 && l.length > 0 && l.every((a, i) => l.every((b, j) => i === j || a.filter((m) => b.includes(m)).length >= a.length / 2)); };
const coachShown = () => !!S.profile && mod('coach') && !isPreg();
function coachFood() {   // Beim Essen: was heute noch gut passt
  const T = targets(); const d = dayTotals(dayKey()); const kLeft = Math.round(T.kcal - d.kcal); const pLeft = Math.round(T.protein - d.p); if (kLeft < 150 || pLeft < 15) return '';
  const type = nextMealType(); const m = mealRecs(kLeft, pLeft, type, null, 0).list[0]; if (!m) return '';
  return `<ul class="rows">${rowBtn({ act: 'coach-food', data: `data-t="${type}"`, label: `Zum Essen: ${esc(gdName(m.tpl))}`, sub: `${fmt(m.p)} g Eiweiß, heute fehlen noch ${fmt(pLeft)} g` })}</ul>`;
}
function coachTodayCard() {   // kurz auf „Heute“
  const x = coachNow();
  return `<div class="card"><div class="row between"><h2>Training</h2><span class="muted small">${workoutsThisWeek()} / ${trainGoal()} diese Woche</span></div>
    <p><b>${esc(x.title)}</b>${x.sub ? `<span class="muted small"> · ${esc(x.sub)}</span>` : ''}</p><p class="small">${esc(x.why)}</p>
    ${x.go ? `<button class="block" data-action="${x.go[0]}" ${x.go[1]}>${x.btn}</button>` : ''}</div>`;
}
function coachOtherSheet() {
  const now = coachNow().kind; const l = [['kraft', 'Krafttraining', 'Der nächste Plan aus deiner Reihe'], ['spass', 'Abwechslung', 'Kettlebell, Militär oder ohne Geräte'], ['ausdauer', 'Ausdauer', 'Gehen, Rad, Laufen'], ['mob', 'Beweglichkeit', 'Ruhig und geführt'], ['frei', 'Heute frei', 'Die Woche wird neu eingeteilt']];
  return `<h2>Was anderes</h2><p class="small muted">Such dir aus, worauf du Lust hast. Ab morgen plant der Coach wieder selbst.</p><ul class="rows">${l.filter(([id]) => id !== now && (id !== 'kraft' || coachPlans().length)).map(([id, t, s]) => rowBtn({ act: 'coach-pick', data: `data-v="${id}"`, label: t, sub: s })).join('')}</ul>
    ${coachCfg().kind ? '<button class="block" data-action="coach-pick" data-v="">Wieder den Vorschlag nehmen</button>' : ''}`;
}
const COACH_ACTIONS = {
  'coach-set': (el) => { const c = { ...coachCfg() }; const k = el.dataset.k; if (k === 'place') c.place = coachPlace() === 'gym' ? 'home' : 'gym'; else c[k] = !c[k]; S.coach = c; save(); render(); },
  'coach-other': () => openLive(coachOtherSheet),
  'coach-pick': (el) => { trPage = null; const c = { ...coachCfg() }; if (el.dataset.v) { c.kind = el.dataset.v; c.n = coachCount(); } else delete c.kind; S.coach = c; save(); closeSheet(); render(); },
  'coach-kraft': () => { const x = coachNow(); if (x.kind === 'kraft') { closeSheet(); startWorkout(x.plan.id, { light: x.light, short: !!coachCfg().short }); } },
  'coach-food': (el) => { foodDate = dayKey(); mrType = el.dataset.t; mrStyle = null; mrSeed = 0; openLive(suggestSheet); },
};

// ---------------------------------------------------------------- Eine Box, viele Geschmäcker
// Kalt gerührte Saucen zu Vorgekochtem. Gezeigt werden drei: zuerst, was du noch nicht oder am längsten nicht hattest.
const SAUCEN = [
  ['steirisch', 'Steirisch', [['Magertopfen / Magerquark', 60], ['Kürbiskernöl', 5], ['Kürbiskerne', 5]], 'Topfen mit einem Schluck Wasser und Salz glatt rühren, Kernöl und Kerne darüber.'],
  ['erdnuss', 'Erdnuss', [['Erdnussmus', 15], ['Sojasauce', 15], ['Honig', 5]], 'Mit 2 Löffeln heißem Wasser glatt rühren, nach Lust Chili dazu.'],
  ['balkan', 'Balkan', [['Ajvar', 50], ['Sauerrahm 15 %', 25]], 'Verrühren, Knoblauch dazu.'],
  ['griechisch', 'Griechisch', [['Joghurt 0,1 %', 80], ['Gurke', 50], ['Olivenöl', 5]], 'Gurke reiben und ausdrücken, mit Joghurt, Knoblauch, Salz und Öl verrühren.'],
  ['honigsenf', 'Honig-Senf', [['Joghurt 0,1 %', 50], ['Senf', 15], ['Honig', 5]], 'Alles verrühren, ein Spritzer Zitrone.'],
  ['italienisch', 'Italienisch', [['Passierte Tomaten', 80], ['Parmesan', 10], ['Olivenöl', 5]], 'Mit Oregano und Salz verrühren und mit der Box aufwärmen, Parmesan zum Schluss.'],
  ['orient', 'Orientalisch', [['Hummus', 40], ['Joghurt 0,1 %', 40]], 'Mit Zitronensaft und Kreuzkümmel verrühren.'],
  ['asia', 'Asiatisch', [['Sojasauce', 15], ['Frühlingszwiebel', 20], ['Rapsöl', 5], ['Honig', 5]], 'Zwiebel fein schneiden, alles verrühren, Ingwer oder Chili nach Geschmack.'],
];
const SAUCE_NO = /curry|gulasch|suppe|eintopf|chili|bolognese|sauce|rahm|lasagne|szegediner|porridge|haferflocken|müsli|pudding|palatschinken|topfen(?!dip)|joghurt/i;
const saucenRows = (s) => s[2].map(([n, g]) => ({ food: foodByName(n), g })).filter((x) => x.food).map((x) => ({ ...x, m: macrosFor(x.food.n, x.g) }));
function saucenFor(b) {
  if (SAUCE_NO.test(b.name)) return []; const no = planPrefs().dislike || []; const st = dietStyle(); const seen = S.saucen || {};
  return SAUCEN.filter((s) => s[2].every(([n]) => !no.includes(n) && kuecheOk(n)) && (!stilLow(st) || saucenRows(s).reduce((a, r) => a + r.m.c, 0) <= (st === 'keto' ? 4 : 12))).sort((a, b2) => (seen[a[0]] || '').localeCompare(seen[b2[0]] || '')).slice(0, 3);
}
const sauceOpen = (b) => !!(b && b.last && b.last.k === dayKey() && !b.last.sauce && saucenFor(b).length);
function openSaucen(b) {
  if (!sauceOpen(b)) return false;
  openSheet(`<h2>Wie heute?</h2><p class="small muted">${esc(b.name)} ist eingetragen. Eine schnelle Sauce dazu, dann schmeckt jede Box anders.</p>
    <ul class="rows">${saucenFor(b).map((s) => { const r = saucenRows(s); const sum = (k) => r.reduce((a, x) => a + x.m[k], 0); return rowBtn({ act: 'sauce', data: `data-id="${b.id}" data-v="${s[0]}"`, label: s[1], sub: `${s[2].map(([n, g]) => `${esc(planClean(n).split(' / ')[0].replace(/ [\d,]+ %$/, ''))} ${g} g`).join(', ')}. ${s[3]}`, val: `<b class="num">+${fmt(sum('kcal'))} kcal</b>` }); }).join('')}</ul><button class="block" data-action="sauce-no">Ohne Sauce</button>`);
  return true;
}
COACH_ACTIONS.sauce = (el) => {
  const b = (S.boxes || []).find((x) => x.id === el.dataset.id); const s = SAUCEN.find((x) => x[0] === el.dataset.v); if (!b || !s || !sauceOpen(b)) return;
  const { k, ids } = b.last; const base = dayEntries(k).find((e) => ids.includes(e.id)); const meal = base ? base.meal : mealNow(); const old = (S.saucen || {})[s[0]];
  const add = saucenRows(s).map((r) => { const f = r.food; const e = { id: uid(), foodId: f.id, name: f.name, brand: f.brand, n: f.n, portion: f.portion, portionName: f.portionName, grams: r.g, meal, ...r.m }; addEntry(k, e); return e; });
  b.last.sauce = add.map((e) => e.id); S.saucen = { ...(S.saucen || {}), [s[0]]: k }; S.saucenNo = 0; save(); closeSheet(); render();
  toast(`${s[1]} dazu, ${fmt(add.reduce((a, e) => a + e.kcal, 0))} kcal`, () => { S.diary[k] = dayEntries(k).filter((e) => !add.includes(e)); if (b.last) delete b.last.sauce; if (old) S.saucen[s[0]] = old; else delete S.saucen[s[0]]; });
};
COACH_ACTIONS['sauce-open'] = (el) => openSaucen((S.boxes || []).find((x) => x.id === el.dataset.id));
COACH_ACTIONS['sauce-no'] = () => { S.saucenNo = (S.saucenNo || 0) + 1; save(); closeSheet(); };   // dreimal „Ohne“: fragt nicht mehr von selbst, bleibt aber in der Box
