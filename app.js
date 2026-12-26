'use strict';
/* Ideal – persönlicher Ernährungs- und Trainingstracker (PWA)
   Alle Daten liegen lokal im Browser-Speicher (localStorage) des iPhones. */

// ---------------------------------------------------------------- Helfer
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r0 = (n) => Math.round(n || 0);
const r1 = (n) => Math.round((n || 0) * 10) / 10;
const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const fmt = (n, d = 0) => (n ?? 0).toLocaleString('de-AT', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/(\d)\s(?=\d)/g, '$1.');   // überall 1.234 statt gemischt „1 234“ / „1.234“
// Aufgeklappte Bereiche bleiben nach dem Neuzeichnen offen
const openDetails = new Set();
const keep = (id) => `data-keep="${id}" ${openDetails.has(id) ? 'open' : ''}`;
var dataVer = 0;   // steigt bei jedem Speichern → Zwischenspeicher (z. B. Gewichtstrend) werden neu berechnet
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const keyToDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = keyToDate(k); d.setDate(d.getDate() + n); return dayKey(d); };
// Tagesnummer (UTC, ohne Sommerzeit-Sprünge) zwischengespeichert – wird in Serien/Trends tausendfach gebraucht
const DAYNUM = new Map();
const dayNum = (k) => { let n = DAYNUM.get(k); if (n === undefined) { const [y, m, d] = k.split('-').map(Number); n = Date.UTC(y, m - 1, d) / 864e5; if (DAYNUM.size > 20000) DAYNUM.clear(); DAYNUM.set(k, n); } return n; };
const daysBetween = (a, b) => dayNum(b) - dayNum(a);
function fmtDay(k) {
  const t = dayKey();
  if (k === t) return 'Heute';
  if (k === addDays(t, -1)) return 'Gestern';
  if (k === addDays(t, 1)) return 'Morgen';
  return FMT_LONG.format(keyToDate(k));
}
// Intl-Formatter einmal anlegen – toLocaleDateString baut ihn bei jedem Aufruf neu (langsam in Listen)
const FMT_LONG = new Intl.DateTimeFormat('de-AT', { weekday: 'short', day: 'numeric', month: 'short' });
const FMT_SHORT = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'numeric' });
const fmtShort = (k) => FMT_SHORT.format(keyToDate(k));
function weekStart(k = dayKey()) { const d = keyToDate(k); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return dayKey(d); }

// ---------------------------------------------------------------- Daten
const STORE_KEY = 'ideal-v1';
const APP_VERSION = '2026-12-26.15';
const MEALS = [['breakfast', 'Frühstück'], ['lunch', 'Mittagessen'], ['dinner', 'Abendessen'], ['snack', 'Snacks']];
const ACTIVITY = [
  [1.3, 'Wenig (unter 5.000 Schritte)'],
  [1.45, 'Leicht aktiv (5.000–8.000 Schritte)'],
  [1.6, 'Aktiv (8.000–12.000 Schritte)'],
  [1.75, 'Sehr aktiv (über 12.000 Schritte)'],
];
const RATES = [
  [0, 'Gewicht halten'],
  [0.5, '0,5 % / Woche – empfohlen'],
  [0.75, '0,75 % / Woche – moderat'],
  [1.0, '1 % / Woche – nur bei viel Übergewicht'],
];

// Eingebaute Lebensmittel stehen in foods.js
const BASIC_FOODS = window.BASIC_FOODS || [];

function defaultPlans() {
  const ex = (name, sets, reps) => ({ name, sets, reps });
  return [
    { id: 'p-a', name: 'Ganzkörper A (Studio)', exercises: [
      ex('Kniebeuge', 3, '6–8'), ex('Bankdrücken', 3, '6–8'), ex('Rudern am Kabel', 3, '8–10'),
      ex('Schulterdrücken (KH)', 2, '8–10'), ex('Beinbeuger', 2, '10–12'), ex('Plank', 2, '45 s'),
    ] },
    { id: 'p-b', name: 'Ganzkörper B (Studio)', exercises: [
      ex('Rumänisches Kreuzheben', 3, '6–8'), ex('Latziehen', 3, '8–10'), ex('Schrägbankdrücken (KH)', 3, '8–10'),
      ex('Beinpresse', 3, '10–12'), ex('Seitheben', 2, '12–15'), ex('Bizepscurls', 2, '10–12'),
    ] },
  ];
}

// Gewohnheiten. type: check = abhaken, count = Zähler (+1), number = Zahl eingeben, auto = wird automatisch erkannt
const HABIT_CATS = ['Supplemente', 'Ernährung', 'Lebensstil', 'Automatisch'];
const HABIT_PRESETS = [
  { id: 'carnitin', name: 'L-Carnitin', dose: '2.250 mg', type: 'check', cat: 'Supplemente', active: true },
  { id: 'q10', name: 'Coenzym Q10', dose: '200 mg · 1 Kapsel', type: 'check', cat: 'Supplemente', active: true },
  { id: 'folat', name: 'Folsäure (bioaktiv)', dose: '400 µg · 1 Tablette', type: 'check', cat: 'Supplemente', active: true },
  { id: 'selen', name: 'Selen', dose: '200 µg · 1 Tablette', type: 'check', cat: 'Supplemente', active: true },
  { id: 'd3k2', name: 'Vitamin D3 + K2', dose: '5.000 IE + 200 µg · 1 Tablette', type: 'check', cat: 'Supplemente', active: true },
  { id: 'vitb', name: 'Vitamin B', dose: '', type: 'check', cat: 'Supplemente', active: true },
  { id: 'creatine', name: 'Kreatin', dose: '3–5 g', type: 'check', cat: 'Supplemente', active: false },
  { id: 'vitd', name: 'Vitamin D3', type: 'check', cat: 'Supplemente', active: false },
  { id: 'omega3', name: 'Omega-3', type: 'check', cat: 'Supplemente', active: false },
  { id: 'magnesium', name: 'Magnesium', type: 'check', cat: 'Supplemente', active: false },
  { id: 'zinc', name: 'Zink', type: 'check', cat: 'Supplemente', active: false },
  { id: 'multi', name: 'Multivitamin', type: 'check', cat: 'Supplemente', active: false },
  { id: 'b12', name: 'Vitamin B12', type: 'check', cat: 'Supplemente', active: false },
  { id: 'iodine', name: 'Jod', type: 'check', cat: 'Supplemente', active: false },
  { id: 'iron', name: 'Eisen', type: 'check', cat: 'Supplemente', active: false },
  { id: 'calcium', name: 'Kalzium', type: 'check', cat: 'Supplemente', active: false },
  { id: 'shake', name: 'Proteinshake', type: 'check', cat: 'Supplemente', active: false },
  { id: 'nosweets', name: 'Kein Naschen', type: 'check', cat: 'Ernährung', active: true },
  { id: 'noalcohol', name: 'Kein Alkohol', type: 'check', cat: 'Ernährung', active: true },
  { id: 'veggies', name: '3× Gemüse / Obst', type: 'check', cat: 'Ernährung', active: true },
  { id: 'water', name: 'Wasser', type: 'count', goal: 8, unit: 'Gläser', cat: 'Ernährung', active: true },
  { id: 'nosugardrink', name: 'Keine süßen Getränke', type: 'check', cat: 'Ernährung', active: false },
  { id: 'nofastfood', name: 'Kein Fast Food', type: 'check', cat: 'Ernährung', active: false },
  { id: 'nolatesnack', name: 'Nichts nach 20 Uhr', type: 'check', cat: 'Ernährung', active: false },
  { id: 'steps', name: 'Schritte', type: 'number', goal: 8000, unit: 'Schritte', cat: 'Lebensstil', active: true },
  { id: 'sleep', name: '7+ h Schlaf', type: 'check', cat: 'Lebensstil', active: true },
  { id: 'stretch', name: 'Mobility / Dehnen', type: 'check', cat: 'Lebensstil', active: false },
  { id: 'noheat', name: 'Keine Hitze (Sauna, Laptop am Schoß)', type: 'check', cat: 'Lebensstil', active: false },
  { id: 'nosmoke', name: 'Rauchfrei', type: 'check', cat: 'Lebensstil', active: false },
  { id: 'lowstress', name: 'Stress im Griff', type: 'check', cat: 'Lebensstil', active: false },
  { id: 'noscreen', name: 'Kein Handy vorm Schlafen', type: 'check', cat: 'Lebensstil', active: false },
  { id: 'nocaffeine', name: 'Kein Koffein nach 14 Uhr', type: 'check', cat: 'Lebensstil', active: false },
  { id: 'protein', name: 'Eiweißziel', type: 'auto', auto: 'protein', cat: 'Automatisch', active: true },
  { id: 'kcal', name: 'Im Kalorienziel', type: 'auto', auto: 'kcal', cat: 'Automatisch', active: true },
  { id: 'weighed', name: 'Gewogen', type: 'auto', auto: 'weight', cat: 'Automatisch', active: true },
  { id: 'logged', name: 'Essen eingetragen', type: 'auto', auto: 'logged', cat: 'Automatisch', active: false },
];

const defaultState = () => ({
  habits: HABIT_PRESETS.map((h) => ({ ...h })), habitLog: {},
  version: 1, profile: null, settings: { restSec: 90 },
  foods: {}, recent: [], diary: {}, weights: [], plans: defaultPlans(), workouts: [], active: null,
  meals: [], measures: [], checkins: [], deloadUntil: null, mobility: [], extra: [],
});

let S = load();
let melder = null;   // Benachrichtigungen (melder.js), wird am Ende gestartet
let abgleich = null;   // Abgleich mit dem Dashboard (abgleich.js), wird am Ende gestartet
// Neue Gewohnheits-Vorlagen bei bestehenden Daten ergänzen (inaktiv)
HABIT_PRESETS.forEach((p) => { if (!S.habits.some((h) => h.id === p.id)) S.habits.push({ ...p, active: false }); });
// Einmalig: persönliche Supplement-Liste übernehmen (Verlauf der alten bleibt erhalten)
{ const st = S.habits.find((h) => h.id === 'steps'); if (st && !S.stepsOn) { st.active = true; S.stepsOn = true; } }
if (S.profile && S.profile.kw) { S.kwOld = S.profile.kw; delete S.profile.kw; }   // Kinderwunsch-Bereich gibt es nicht mehr, Daten bleiben gespeichert (kwOld, semen)
if (!S.quoteV1) { S.settings.mods = { ...(S.settings.mods || {}), quote: true }; S.quoteV1 = true; }   // Spruch des Tages ist standardmäßig aus (true = ausgeblendet)
if (!S.snackV1) { const h = S.habits.find((x) => x.id === 'nosweets'); if (h && snackBudget() > 0) h.name = 'Im Nasch-Budget'; S.snackV1 = true; }
if (!S.suppsV2) {
  const mine = ['carnitin', 'q10', 'folat', 'selen', 'd3k2', 'vitb'];
  S.habits.forEach((h) => {
    if (h.cat !== 'Supplemente') return;
    if (mine.includes(h.id)) { h.active = true; const p = HABIT_PRESETS.find((x) => x.id === h.id); if (!h.dose && p) h.dose = p.dose; }
    else if (['creatine', 'vitd', 'omega3'].includes(h.id)) h.active = false;
  });
  S.suppsV2 = true; save();
}
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return Object.assign(defaultState(), JSON.parse(raw));
  } catch (e) { /* ignorieren */ }
  return freshState();
}
// Neu installiert: keine persönliche Supplement-Liste vorgeben – die Auswahl hilft beim Start
function freshState() {
  const fresh = defaultState(); fresh.suppsV2 = true; fresh.planNeu = true;
  fresh.habits.forEach((h) => { if (h.cat === 'Supplemente') h.active = false; });
  return fresh;
}
var saveFail;   // var: save() läuft schon beim Laden
function save() {
  dataVer++;
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); saveFail = false; }
  catch (e) { saveFail = true; }
  saveBar();
  if (melder) melder.geaendert();
  try { if (abgleich) abgleich.geaendert(); } catch (e) { /* darf das Speichern nie stören */ }
}

// Speicher voll: bleibt stehen, bis wieder gespeichert werden kann. Sonst gehen Einträge unbemerkt verloren
function saveBar() {
  let b = document.getElementById('save-bar');
  if (!saveFail) { if (b) b.remove(); return; }
  if (b) return;
  b = document.createElement('div'); b.id = 'save-bar'; b.setAttribute('role', 'alert');
  b.innerHTML = '<span><b>Speicher voll.</b> Neue Einträge gehen beim Schließen verloren.</span><button type="button" class="sm" data-action="export">Backup sichern</button>';
  document.body.prepend(b);
}

let QUOTES = [{ t: 'Fortschritt, nicht Perfektion.' }];
fetch('quotes.json').then((r) => r.json()).then((q) => { if (Array.isArray(q) && q.length) { QUOTES = q; nextQuote(); if (view === 'today') render(); } }).catch(() => {});

// ---------------------------------------------------------------- Ziele berechnen
function currentWeight() {
  const t = weightTrend();
  if (t.length) return t[t.length - 1].trend;
  return S.profile ? S.profile.weight : 0;
}

function targets(p = S.profile, kg = currentWeight(), day = dayKey()) {
  // Grundumsatz nach Mifflin-St Jeor
  const bmr = 10 * kg + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161);
  const formulaTdee = bmr * p.activity;
  const tdee = formulaTdee * (p.tdeeFactor || 1); // Faktor aus dem Wochen-Check-in
  const h = p.height / 100; const bmi = kg / (h * h);
  const hold = noDeficit(p) || !p.rate;
  const weeklyKg = hold ? 0 : kg * p.rate / 100;
  let deficit = weeklyKg * 7700 / 7; // ~7.700 kcal pro kg Körperfett
  if (bmi < 18.5) deficit = 0; else if (bmi < 20) deficit = Math.min(deficit, 300);   // schon schlank: nur sanft oder gar nicht
  if (!p.rate && !noDeficit(p)) deficit -= p.holdAdj || 0;   // Halten: kleine Korrektur, wenn das Gewicht aus dem Rahmen läuft
  const floor = p.sex === 'm' ? 1500 : 1200;
  let kcal = Math.max(floor, Math.round((tdee - deficit) / 10) * 10);
  if (p.kcalOverride) kcal = noDeficit(p) ? Math.max(p.kcalOverride, kcal) : p.kcalOverride;
  const brk = day === null ? null : dietBreakOn(day);   // day = null: reines Grundziel ohne Diät-Pause und Wochenkonto
  if (brk) kcal = Math.max(floor, Math.round(tdee / 10) * 10);   // Diät-Pause: Erhaltung, Eiweiß bleibt
  else if (day !== null) kcal = Math.max(floor, kcal + weekShift(day));             // Wochenkonto: Extra-Tag, dafür andere Tage etwas weniger
  // Bei starkem Übergewicht Eiweiß an einem Referenzgewicht (BMI 27) bemessen
  const ref = bmi > 30 ? 27 * h * h : kg;
  const { protein, fat, carbs } = stilMakros(dietStyle(p), kcal, ref, p.proteinOverride);   // 2 g/kg Eiweiß: Muskelerhalt im Defizit
  return { bmr, tdee, formulaTdee, kcal, protein, fat, carbs, bmi, deficit: tdee - kcal, weeklyKg, ref, brk: !!brk };
}

// Schwangerschaft und Stillzeit: nie ein Defizit
function noDeficit(p = S.profile) { return !!p && p.sex === 'f' && ['preg', 'still'].includes(((S.settings || {}).supp || {}).phase); }
const inDeficit = () => !!S.profile && S.profile.rate > 0 && !noDeficit();
// Seit wann liegt der Trend durchgehend am Zielgewicht oder darunter?
function goalSince() {
  const p = S.profile; if (!p || !p.goalWeight) return null;
  const tr = weightTrend(); let since = null; let n = 0;
  for (let i = tr.length - 1; i >= 0 && tr[i].trend <= p.goalWeight + 0.05; i--) { since = tr[i].date; n++; }
  return since ? { since, n, days: daysBetween(since, dayKey()) } : null;
}
function startHold(kg) { Object.assign(S.profile, { rate: 0, holdKg: r1(kg), holdSince: dayKey(), holdAdj: 0, kcalOverride: null }); }
// Nach jeder Wiegung und beim Start: Ziel seit drei Wochen erreicht und keine Antwort → nicht weiter abnehmen; Korrektur beim Halten wieder beenden
function checkGoal() {
  const p = S.profile; if (!p || noDeficit()) return;
  const g = goalSince(); const kg = currentWeight();
  if (p.rate > 0 && g && g.n >= 3 && g.days >= 21) { startHold(p.goalWeight); save(); setTimeout(() => toast('Ziel erreicht: Ideal hält jetzt dein Gewicht'), 500); }
  else if (!p.rate && p.holdAdj && p.holdKg && (p.holdAdj < 0 ? kg <= p.holdKg : kg >= p.holdKg)) { p.holdAdj = 0; save(); }
}
// Halten: liegt der Trend eine Woche lang außerhalb des Rahmens? (Schwankungen durch Wasser zählen nicht)
function holdDrift() {
  const p = S.profile; if (!p || p.rate || !p.holdKg || p.holdAdj || noDeficit() || daysBetween(p.holdSince || dayKey(), dayKey()) < 14) return null;
  if (dietBreakOn(dayKey()) || pauseOn(dayKey()) || (p.holdSkip && daysBetween(p.holdSkip, dayKey()) < 7)) return null;
  const w = weightTrend().filter((x) => x.date >= addDays(dayKey(), -7)); if (w.length < 3) return null;
  const band = Math.max(1, p.holdKg * 0.015); const h = p.height / 100;
  if (w.every((x) => x.trend > p.holdKg + band) && p.holdKg / (h * h) >= 20) return { up: true, by: w[w.length - 1].trend - p.holdKg, adj: -300 };
  if (w.every((x) => x.trend < p.holdKg - band)) return { up: false, by: p.holdKg - w[w.length - 1].trend, adj: 150 };
  return null;
}
function goalCard() {
  const p = S.profile; if (!p || noDeficit()) return '';
  const g = p.rate > 0 ? goalSince() : null;
  if (g && g.n >= 3 && g.days >= 7) return `<div class="card checkin"><h2>${fmt(p.goalWeight, p.goalWeight % 1 ? 1 : 0)} kg geschafft</h2>
    <p class="small">Ab jetzt halten? Dann isst du so viel, wie du verbrauchst: etwa <b>${fmt(targets({ ...p, rate: 0, holdAdj: 0, kcalOverride: null }, currentWeight(), null).kcal)} kcal</b> am Tag. In den ersten zwei Wochen sind 1–2 kg mehr normal, das ist Wasser.</p>
    <div class="btns"><button class="primary" data-action="hold-start">Halten</button><button data-action="pf" data-id="person">Neues Ziel</button></div></div>`;
  const d = holdDrift(); if (!d) return '';
  return `<div class="card checkin"><h2>${fmt(d.by, 1)} kg ${d.up ? 'mehr' : 'weniger'}</h2><p class="small">Du liegst seit einer Woche ${d.up ? 'über' : 'unter'} den ${fmt(p.holdKg, 1)} kg, die du halten willst. ${d.up ? '300 kcal weniger am Tag, bis es wieder passt?' : '150 kcal mehr am Tag, bis es wieder passt?'}</p>
    <div class="btns"><button class="primary" data-action="hold-adj" data-v="${d.adj}">${d.up ? '300 kcal weniger' : '150 kcal mehr'}</button><button data-action="hold-ok">Passt so</button></div></div>`;
}

var wtCache = null;
function weightTrend() {
  const c = wtCache;
  if (c && c.S === S && c.arr === S.weights && c.len === S.weights.length && c.v === dataVer) return c.r;
  const r = weightTrendCalc(); wtCache = { S, arr: S.weights, len: S.weights.length, v: dataVer, r }; return r;
}
function weightTrendCalc() {
  // Geglätteter Trend (exponentieller Mittelwert), damit Tagesschwankungen nicht stören
  const w = [...S.weights].sort((a, b) => a.date.localeCompare(b.date));
  let trend = null; let prev = null;
  return w.map((e) => {
    if (trend === null) trend = e.kg;
    else { const gap = Math.max(1, daysBetween(prev, e.date)); const a = 1 - Math.pow(0.9, gap); trend += a * (e.kg - trend); }
    prev = e.date;
    return { date: e.date, kg: e.kg, trend };
  });
}

function weeklyChange() {
  const t = weightTrend();
  if (t.length < 2) return null;
  const last = t[t.length - 1];
  const span = daysBetween(t[0].date, last.date);
  if (span < 7) return null;
  const from = [...t].reverse().find((e) => daysBetween(e.date, last.date) >= 14) || t[0];
  const days = daysBetween(from.date, last.date);
  return { perWeek: (last.trend - from.trend) / days * 7, days };
}

// Echten Verbrauch aus Essen + Gewichtstrend schätzen (wie ein Ernährungscoach)
// Verbrauch ≈ Ø gegessen − (Trendänderung in kg × 7.700 kcal) / Tage
function energyEstimate(days = 21) {
  if (!S.profile) return null;
  const end = addDays(dayKey(), -1);            // heute ist noch nicht fertig
  let start = addDays(end, -(days - 1));
  // Diät-Pause, Urlaub und Kranksein verschieben Wasser im Körper: erst ab dem 8. Tag danach zählen
  if (dietBreakOn(dayKey()) || pauseOn(dayKey())) return { ready: false, blocked: true, complete: 0, weighIns: 0, need: 10 };
  [...(S.dietBreaks || []), ...(S.pauses || [])].forEach((b) => { if (b.to < dayKey() && addDays(b.to, 8) > start) start = addDays(b.to, 8); });
  if (S.estFrom && S.estFrom > start) start = S.estFrom;
  days = daysBetween(start, end) + 1;
  const intakes = [];
  for (let i = 0; i < days; i++) {
    const k = addDays(start, i); const t = dayTotals(k);
    if (dayEntries(k).length && !plannedOf(k).length && fullDay(k)) intakes.push(t.kcal);   // nur vollständig erfasste, bestätigte Tage
  }
  // Gewichtsveränderung per Ausgleichsgerade durch alle Wiegungen im Zeitraum (robust, ohne Trend-Verzögerung)
  const ws = S.weights.filter((w) => w.date >= start && w.date <= dayKey());
  const info = { ready: false, complete: intakes.length, weighIns: ws.length, need: 10 };
  if (intakes.length < 10 || ws.length < 6) return info;
  const xs = ws.map((w) => daysBetween(start, w.date)); const ys = ws.map((w) => w.kg);
  const span = Math.max(...xs) - Math.min(...xs);
  if (span < 13) return info;
  const mx = xs.reduce((x, y) => x + y, 0) / xs.length; const my = ys.reduce((x, y) => x + y, 0) / ys.length;
  let sxy = 0; let sxx = 0;
  xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) * (x - mx); });
  const slope = sxy / sxx; // kg pro Tag
  const avgIn = intakes.reduce((x, y) => x + y, 0) / intakes.length;
  const dTrend = slope * span;
  const raw = avgIn - slope * 7700;
  const formula = targets({ ...S.profile, tdeeFactor: 1 }).formulaTdee;
  // Wie sicher ist die Schätzung? Je mehr das Gewicht schwankt, desto kleiner der Schritt; höchstens 150 kcal auf einmal
  const sse = xs.reduce((q, x, i) => q + (ys[i] - my - slope * (x - mx)) ** 2, 0);
  const sd = Math.max(0.35, Math.sqrt(sse / (xs.length - 2))); const se = sd / Math.sqrt(sxx) * 7700;
  const clip = (v) => Math.min(formula * 1.25, Math.max(formula * 0.75, v)); const est = clip(raw);
  const cur = formula * (S.profile.tdeeFactor || 1); const w = 150 ** 2 / (150 ** 2 + se ** 2);
  const next = clip(cur + Math.max(-150, Math.min(150, (est - cur) * w)));
  const factor = next / formula;
  const newT = targets({ ...S.profile, tdeeFactor: factor, kcalOverride: null }, currentWeight(), null);
  return { ready: true, avgIn, dTrend, span, perWeek: slope * 7, est, next, se, formula, factor, newKcal: newT.kcal, complete: intakes.length, weighIns: ws.length };
}
// Tagesverbrauch: Verbrauch aus Formel/Check-in, angepasst an die tatsächlichen Schritte
const STEP_BASE = { 1.3: 4000, 1.45: 6500, 1.6: 10000, 1.75: 13000 };
function stepsOf(k) { const h = S.habits.find((x) => x.id === 'steps'); return h ? num(habitRaw(h, k)) : 0; }
function dayExpenditure(k) {
  const T = targets(); const steps = stepsOf(k);
  let e = T.tdee;
  if (steps > 0) e += (steps - (STEP_BASE[S.profile.activity] || 6500)) * currentWeight() * 0.0005; // ~0,045 kcal/Schritt bei 90 kg
  return { kcal: Math.round(e / 10) * 10, steps };
}
// Etappenziele: großes Ziel in kleine Schritte (Standard 2 kg) teilen
function milestones() {
  const p = S.profile; if (!p || !p.goalWeight || !inDeficit()) return null;
  const step = p.stepKg || 2;
  const sorted = [...S.weights].sort((x, y) => x.date.localeCompare(y.date));
  const start = sorted.length ? sorted[0].kg : p.weight;
  if (start <= p.goalWeight) return null;
  const cur = currentWeight();
  const list = []; for (let w = Math.floor((start - 0.001) / step) * step; w > p.goalWeight; w -= step) list.push(r1(w));
  list.push(p.goalWeight);
  const reached = list.filter((w) => cur <= w);
  const next = list.find((w) => cur > w);
  return { list, reached, next, left: next ? cur - next : 0, step };
}
function checkMilestone() {
  const m = milestones(); if (!m || !m.reached.length) return;
  S.msDone = S.msDone || [];
  const fresh = m.reached.filter((w) => !S.msDone.includes(w));
  if (!fresh.length) return;
  S.msDone.push(...fresh); save();
  setTimeout(() => toast(`Etappe geschafft: unter ${fmt(Math.min(...fresh), 1)} kg!`), 400);
}
function goalForecast() {
  const p = S.profile; if (!p || !p.goalWeight || !inDeficit()) return null;
  const cur = currentWeight(); const left = cur - p.goalWeight;
  const sorted = [...S.weights].sort((x, y) => x.date.localeCompare(y.date));
  const start = sorted.length ? sorted[0].kg : p.weight;
  const pct = start > p.goalWeight ? Math.min(1, Math.max(0, (start - cur) / (start - p.goalWeight))) : 0;
  if (left <= 0.1) return { done: true, pct: 1 };
  const wc = weeklyChange(); const actual = wc && wc.days >= 13 && wc.perWeek < -0.05;
  const rate = actual ? -wc.perWeek : (cur * p.rate) / 100;
  const date = new Date(); date.setDate(date.getDate() + Math.round((left / rate) * 7));
  return { left, date, pct, actual, goal: p.goalWeight };
}

// "Was soll ich essen?" – regelbasiert aus deinen Lebensmitteln + Tipps je Ort
const PLACE_TIPS = {
  home: null,
  mcd: { label: "McDonald's", tip: 'Wasser oder Zero-Getränk dazu, Saucen sparsam. Statt Menü: Karottensticks, Salat oder kleine Pommes.', items: [] },
  gasthaus: { label: 'Gasthaus', tip: 'Sauce extra, Gemüse/Salat statt Pommes, Suppe vorweg macht satt.', items: [
    ['Klare Rindsuppe mit Frittaten', 150, 8], ['Tafelspitz mit Erdäpfeln & Cremespinat', 650, 45], ['½ Grillhendl ohne Haut + Salat', 480, 55],
    ['Gegrillter Fisch mit Gemüse', 450, 40], ['Steirischer Backhendlsalat', 650, 35], ['Gulasch mit 1 Semmel', 700, 38], ['Putensteak mit Reis & Gemüse', 550, 50]] },
  baeckerei: { label: 'Bäckerei', tip: 'Belegtes mit Schinken/Käse statt Süßem – macht länger satt.', items: [
    ['Vollkornweckerl mit Schinken & Käse', 380, 22], ['Kornspitz mit Putenschinken', 330, 20], ['Joghurt-Becher mit Früchten', 200, 8],
    ['Laugenstange', 270, 8], ['Topfengolatsche', 320, 9], ['Eiweckerl', 350, 16]] },
  supermarkt: { label: 'Billa/Spar/Tankstelle', tip: 'Im Kühlregal nach Eiweiß greifen: Skyr, Hüttenkäse, Aufschnitt.', items: [
    ['Skyr oder Protein-Pudding', 150, 18], ['Hüttenkäse + Gemüse-Sticks', 220, 24], ['Hühnerbrust-Aufschnitt + 2 Scheiben Vollkornbrot', 320, 30],
    ['Thunfisch-Salat to go', 350, 25], ['Proteinriegel', 200, 20], ['Protein-Milchdrink', 180, 25], ['Banane + Proteinpudding', 250, 21]] },
  pizzeria: { label: 'Pizzeria', tip: 'Dünner Boden, ohne extra Käse – halbe Pizza + Salat, Rest einpacken.', items: [
    ['Insalata mista mit Thunfisch', 400, 30], ['Beef Carpaccio / Bresaola', 280, 30], ['½ Pizza Prosciutto + Salat', 550, 28],
    ['Pasta mit Meeresfrüchten', 650, 32], ['Pizza Prosciutto (ganz)', 950, 45]] },
  hotel: { label: 'Hotel-Frühstück', tip: 'Erst Eiweiß auf den Teller (Eier, Schinken, Joghurt), dann der Rest.', items: [
    ['Rührei (3 Eier) + Schinken + 1 Vollkornbrot', 480, 38], ['Joghurt + Beeren + Haferflocken', 350, 20], ['Käse- & Schinkenplatte mit Gemüse', 400, 35],
    ['2 gekochte Eier + 1 Semmel', 340, 17], ['Obstteller + Hüttenkäse', 250, 18]] },
};
let suggestPlan = [];
function suggestHome(kLeft, pLeft) {
  const out = [];
  for (const m of S.meals) { const t = mealTotals(m); if (!m.items.every((i) => kuecheOk(i.name)) || (stilLow(dietStyle()) && t.c > (dietStyle() === 'keto' ? 12 : 45))) continue; if (t.kcal <= kLeft + 50) out.push({ type: 'meal', meal: m, name: m.name, kcal: t.kcal, p: t.p, score: t.p / Math.max(t.kcal, 1) * 100 + 0.6 }); }
  const recent = new Set(S.recent);
  const cands = allFoods().filter((f) => (recent.has(f.id) || f.id.startsWith('b:')) && f.n.kcal > 15 && f.n.p >= 5);
  for (const f of cands) {
    const maxG = (kLeft / f.n.kcal) * 100;
    let g;
    if (f.portion) { const n = Math.min(2, Math.floor(maxG / f.portion)); if (n < 1) continue; g = n * f.portion; }
    else { g = Math.min(300, Math.floor(maxG / 10) * 10); if (g < 60) continue; }
    if (!foodOk(f, g)) continue;
    const m = macrosFor(f.n, g);
    out.push({ type: 'food', food: f, grams: g, name: f.name, kcal: m.kcal, p: m.p, score: (m.p / Math.max(m.kcal, 1)) * 100 + (recent.has(f.id) ? 1.2 : 0) + Math.min(m.p, pLeft) / 40 + (f.portion ? 0.6 : 0) - (/\broh\b|eiklar/i.test(f.name) ? 1.5 : 0) });
  }
  out.sort((x, y) => y.score - x.score);
  const seen = new Set(); return out.filter((x) => { const key = x.name.split(/[ (]/)[0]; if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, 5);
}
// ---- Mahlzeiten-Empfehlung: Vorlagen aus meals.js, skaliert auf deine restlichen kcal
const MEAL_SHARE = { breakfast: 0.25, lunch: 0.35, dinner: 0.3, snack: 0.1 };
const MR_STYLES = [['mine', 'Meine'], ['fav', 'Für dich'], ['all', 'Alle'], ['quick', 'Schnell'], ['warm', 'Warm'], ['prep', 'Meal-Prep'], ['veggie', 'Vegetarisch'], ['med', 'Mediterran'], ['lc', 'Wenig Kohlenhydrate'], ['at', 'Österreichisch'], ['sweet', 'Süß']];
let mrType = null; let mrStyle = null; let mrSeed = 0; let mrList = []; let mrShow = 1;   // Dashboard: erst 1 Vorschlag
let suggestPlace = 'home';
function mealSlotTarget(type, kLeft) {
  const T = targets(); const share = T.kcal * MEAL_SHARE[type];
  const h = new Date().getHours();
  // Nur wenn es wirklich die letzte Mahlzeit ist (abends), darf sie den Tagesrest nutzen – gedeckelt
  const lastOfDay = (type === 'dinner' && h >= 16) || (type === 'snack' && h >= 20);
  const t = lastOfDay ? kLeft - (type === 'dinner' ? T.kcal * 0.05 : 0) : Math.min(share, kLeft);
  return Math.max(150, Math.min(t, share * 1.4, kLeft));
}
// Eigene Mahlzeiten: Kombinationen, die du mindestens 3× im letzten Jahr gegessen hast
let ownMealsCache = null;
function ownMeals() {
  const sig = Object.keys(S.diary).length + ':' + dayKey();
  if (ownMealsCache && ownMealsCache.sig === sig) return ownMealsCache.list;
  const today = dayKey(); const from = addDays(today, -365); const groups = {};
  for (const k of Object.keys(S.diary)) {
    if (k < from || k >= today) continue;
    const byMeal = {};
    for (const e of dayEntries(k)) if (!e.planned && e.n && e.grams > 0 && e.n.kcal > 0) (byMeal[e.meal] || (byMeal[e.meal] = [])).push(e);
    for (const [meal, es] of Object.entries(byMeal)) {
      const names = [...new Set(es.map((e) => e.name))].sort();
      if (names.length > 6 || (names.length < 2 && meal !== 'snack')) continue;
      const key = names.join(' + ');
      const g = groups[key] || (groups[key] = { names, n: 0, last: '', meals: {}, grams: {}, food: {} });
      g.n++; if (k > g.last) g.last = k; g.meals[meal] = (g.meals[meal] || 0) + 1;
      for (const e of es) {
        (g.grams[e.name] || (g.grams[e.name] = [])).push(e.grams);
        g.food[e.name] = g.food[e.name] || getFood(e.foodId) || { id: e.foodId || 'e:' + e.name, name: e.name, brand: e.brand, n: e.n, portion: e.portion, portionName: e.portionName, pp: e.pp };
      }
    }
  }
  const median = (a) => { const x = [...a].sort((p, q) => p - q); return x[Math.floor(x.length / 2)]; };
  const list = Object.values(groups).filter((g) => g.n >= 3).sort((a, b) => b.n - a.n).slice(0, 60).map((g) => {
    const items = g.names.map((nm) => [g.food[nm], median(g.grams[nm])]);
    const total = g.n;
    return { own: true, name: g.names.map((x) => x.replace(/\s*\(.*?\)/g, '')).join(' + '), types: Object.keys(g.meals).filter((m) => g.meals[m] >= Math.max(1, total * 0.2)),
      styles: ['mine'], min: 0, items, n: g.n, last: g.last, tip: `${g.n}× gegessen, zuletzt ${fmtDay(g.last)}` };
  });
  ownMealsCache = { sig, list };
  return list;
}
function isYazioPortion(f) { return !!f && f.brand === 'aus Yazio' && f.portion === 100 && !f.gpp; }
// Lebensmittel „pro Stück“ (Fast Food, Yazio-Portionen): Werte gelten für 100 Einheiten = 1 Stück/Portion
function isPortionFood(f) { return !!f && (!!f.pp || isYazioPortion(f)); }
const unitOf = (f) => (f && f.pp ? 'Stk.' : 'Port.');
function amountText(food, grams) { return isPortionFood(food) ? `${fmt(grams / 100, grams % 100 ? 1 : 0)} ${unitOf(food)}` : `${fmt(grams)} g`; }
function buildMeal(tpl, target) {
  const items = tpl.own ? tpl.items.map(([food, g]) => ({ food, g })).filter((x) => x.food && x.food.n)
    : tpl.items.map(([name, g]) => ({ food: foodByName(name), g })).filter((x) => x.food);
  const kcal0 = items.reduce((x, i) => x + (i.food.n.kcal * i.g) / 100, 0) || 1;
  const fct = tpl.fixed ? 1 : tpl.own ? Math.min(1.25, Math.max(0.75, target / kcal0)) : Math.min(1.5, Math.max(0.6, target / kcal0));   // fixed: feste Portion aus dem Essensplan   // eigene Mahlzeiten nur sanft anpassen
  const rows = items.map(({ food, g }) => {
    let grams = g * fct;
    if (isPortionFood(food)) grams = Math.max(food.pp ? 100 : 25, Math.round(grams / (food.pp ? 100 : 25)) * (food.pp ? 100 : 25));   // Portionen in Vierteln, Stück ganz
    else if (tpl.own) grams = Math.max(5, Math.round(grams / 5) * 5);
    else if (food.portion && g % food.portion === 0) grams = Math.max(1, Math.round(grams / food.portion)) * food.portion;   // ganze Eier, Bananen …
    else grams = Math.max(5, Math.round(grams / 5) * 5);
    return { food, grams, m: macrosFor(food.n, grams) };
  });
  const tot = rows.reduce((t, r) => ({ kcal: t.kcal + r.m.kcal, p: t.p + r.m.p }), { kcal: 0, p: 0 });
  return { tpl, rows, ...tot };
}
// einfacher, wiederholbarer Zufall pro Durchlauf („Andere Vorschläge“)
function jitter(s) { const x = Math.sin(s * 9301 + 49297) * 233280; return x - Math.floor(x); }
function mealRecs(kLeft, pLeft, type, wish, seed) {
  const target = mealSlotTarget(type, kLeft);
  const recent = new Set(S.recent);
  const own = ownMeals().filter((t) => t.types.includes(type) && tplOk(t, target));
  const style = wish || (own.length ? 'mine' : 'all');
  const noOwn = style === 'mine' && !own.length;
  const tpls = style === 'mine' && own.length ? own
    : [...(style === 'all' ? own : []), ...allTpls().filter((t) => t.types.includes(type) && (style === 'all' || (noOwn && stilAktiv()) || t.styles.includes(noOwn ? 'fav' : style) || (t.diet || []).includes(style)) && tplOk(t, target))];
  const scored = tpls.filter((t) => ratingOf(tplKey(t)) !== -1).map((t, i) => {
    const m = buildMeal(t, target);
    const fits = m.kcal <= kLeft + 60;
    const known = m.rows.filter((r) => recent.has(r.food.id)).length;
    const score = t.own   // eigene: vor allem wie oft & wie kürzlich, Eiweiß als Zweites
      ? Math.log2(t.n) * 4 + (m.p / Math.max(m.kcal, 1)) * 40 + (daysBetween(t.last, dayKey()) < 60 ? 2 : 0) + (fits ? 0 : -5) + jitter(seed * 31 + i) * 4
      : (m.p / Math.max(m.kcal, 1)) * 100 + known * 0.4 + (fits ? 0 : -5) + Math.min(m.p, pLeft) / 50 + jitter(seed * 31 + i) * 1.6;
    return { ...m, score: score + rateBonus(tplKey(t)) + (t.fixed ? 50 : 0) + (dietStyle() === 'med' && (t.diet || []).includes('med') ? 5 : 0), fits };   // Gerichte aus dem Essensplan zuerst
  }).sort((x, y) => y.score - x.score);
  return { list: scored, target, style, noOwn };
}
function mealRecHtml(kLeft, pLeft) {
  const type = mrType || mealNow();
  const { list, target, style, noOwn } = mealRecs(kLeft, pLeft, type, mrStyle, mrSeed);
  mrList = list.slice(0, mrShow);
  const typeLabel = { breakfast: 'Frühstück', lunch: 'Mittag', dinner: 'Abend', snack: 'Snack' };
  return `<div class="chips scroll mr-types">${Object.entries(typeLabel).map(([id, l]) => `<button class="chip ${type === id ? 'on' : ''}" data-action="mr-type" data-v="${id}">${l}</button>`).join('')}</div>
    <div class="chips scroll mr-styles">${MR_STYLES.map(([id, l]) => `<button class="chip ${style === id ? 'on' : ''}" data-action="mr-style" data-v="${id}">${l}</button>`).join('')}</div>
    ${noOwn ? `<p class="small muted" style="margin:8px 0 0">Fürs ${typeLabel[type]} hast du noch keine Mahlzeit, die du öfter gleich isst – hier Ideen nach deinem Geschmack.</p>` : ''}
    <p class="small" style="margin:10px 0 6px">Für dein <b>${typeLabel[type]}</b>: ca. <b>${fmt(target)} kcal</b>${pLeft > 5 ? ` · heute noch <b>${fmt(pLeft)} g Eiweiß</b> offen` : ''}</p>
    ${mrList.length ? mrList.map((m, i) => `<div class="mr-card">
      <div class="row between"><b>${m.tpl.own ? '★ ' : ''}${rateBadge(tplKey(m.tpl))}${esc(gdName(m.tpl))}</b>${m.tpl.own ? '' : `<span class="muted small">${m.tpl.min} Min</span>`}</div>
      <div class="small muted" style="margin:2px 0 6px">${fmt(m.kcal)} kcal · <b class="good">${fmt(m.p)} g Eiweiß</b>${m.fits ? '' : ' · <span class="warn">etwas über deinem Rest</span>'}</div>
      <ul class="mr-items">${m.rows.map((r) => `<li><span>${esc(r.food.name.replace(/ \((roh oder gekocht|roh|gekocht)\)/, ''))}</span><span class="num muted">${amountText(r.food, r.grams)}</span></li>`).join('')}</ul>
      ${m.tpl.steps && m.tpl.steps.length ? `<ol class="small muted" style="margin:4px 0 0;padding-left:20px">${m.tpl.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
      ${m.tpl.tip ? `<p class="small muted" style="margin:4px 0 0">${esc(m.tpl.tip)}</p>` : ''}
      <div class="btns" style="margin-top:8px"><button class="sm primary" data-action="mr-add" data-i="${i}">Eintragen</button>
        <button class="sm" data-action="mr-plan" data-i="${i}">Für morgen</button></div>
    </div>`).join('') + `<div class="btns"><button class="sm" data-action="mr-more">Anderer Vorschlag</button>${mrShow < 3 ? '<button class="sm ghost" data-action="mr-show">Mehr zeigen</button>' : ''}</div>`
      : '<div class="empty small">Für diese Kombination gibt es noch keine Vorlage – probier einen anderen Stil.</div>'}`;
}
function addMealRec(m, k, mealType) {
  if (!m) return;
  m.rows.forEach((r) => {
    addEntry(k, { id: uid(), foodId: r.food.id, name: r.food.name, brand: r.food.brand, n: r.food.n, portion: r.food.portion, portionName: r.food.portionName, ...(r.food.pp ? { pp: true } : {}),
      grams: r.grams, meal: mealType, treat: isTreatFood(r.food), tpl: tplKey(m.tpl), ...r.m });
    rememberFood(r.food);
  });
  save();
}

// ---------------------------------------------------------------- Reiter „Gerichte“
// Gerichte direkt eintragen: feste Gramm aus der Vorlage (nie auf Kalorienziel skaliert), optional x Portionen.
let gdMeal = null; let gdPort = 1; let gdQ = ''; let gdAll = false; let gdStil = false;   // gdStil: auch, was nicht zum Essstil passt
 let gdDay = 0; const gdMore = {};
const GD_TYPES = [['breakfast', 'Frühstück'], ['lunch', 'Mittag'], ['dinner', 'Abend'], ['snack', 'Snack']];
function gdRows(t, port) {
  const items = t.own ? t.items.map(([food, g]) => ({ food, g })).filter((x) => x.food && x.food.n)
    : t.items.map(([name, g]) => ({ food: foodByName(name), g })).filter((x) => x.food);
  const rows = items.map(({ food, g }) => { const grams = Math.max(1, Math.round(g * port * 10) / 10); return { food, grams, m: macrosFor(food.n, grams) }; });
  return { rows, kcal: rows.reduce((x, r) => x + r.m.kcal, 0), p: rows.reduce((x, r) => x + r.m.p, 0) };
}
// Kompakte Zeile: Antippen klappt Zutaten und Tipp auf
function gdCard(t) {
  const m = gdRows(t, gdPort); const key = esc(tplKey(t));
  return `<li class="gd-row"><div class="row between"><button class="gd-name grow" data-action="gd-toggle" aria-expanded="false"><b>${rateBadge(tplKey(t))}${esc(gdName(t))}</b>
      <span class="small muted">${fmt(m.kcal)} kcal · <span class="good">${fmt(m.p)} g E</span>${t.own || !t.min ? '' : ` · ${t.min} Min`}</span></button>
      <button class="add-round" data-action="gd-add" data-k="${key}" aria-label="${esc(t.name)} eintragen">＋</button></div>
    <div class="gd-more" hidden><ul class="mr-items">${m.rows.map((r) => `<li><span>${esc(r.food.name.replace(/ \((roh oder gekocht|roh|gekocht)\)/, ''))}</span><span class="num muted">${amountText(r.food, r.grams)}</span></li>`).join('')}</ul>
      ${t.tip ? `<p class="small muted" style="margin:4px 0 0">${esc(t.tip)}</p>` : ''}
      <button class="sm" style="margin-top:8px" data-action="box-new" data-k="${key}">Als Boxen einlagern</button></div></li>`;
}
function gdListHtml() {
  const q = gdQ.trim().toLowerCase(); const meal = gdMeal || mealNow(); const T = allTpls();
  const fits = (t) => (!q && !gdStil && !tplOk(t) ? false : q ? t.name.toLowerCase().includes(q) : gdAll || t.types.includes(meal));   // Suche geht über alle Mahlzeiten
  const sec = (id, title, list, max) => { const l = list.filter(fits); if (!l.length) return ''; const n = gdMore[id] || q ? l.length : max;
    return `<div class="card"><h2>${title}</h2><ul class="gd-list">${l.slice(0, n).map(gdCard).join('')}</ul>${l.length > n ? `<button class="ghost sm" data-action="gd-more" data-v="${id}">${l.length - n === 1 ? "1 weiteres" : `${l.length - n} weitere`} anzeigen</button>` : ''}</div>`; };
  return sec('plan', 'Mein Essensplan', T.filter((t) => t.fixed), 10) + sec('own', 'Meine Mahlzeiten', ownMeals(), 5) + sec('all', 'Rezepte', T.filter((t) => !t.fixed), 10)
    || '<div class="card"><div class="empty small">Nichts gefunden – anderer Suchbegriff?</div></div>';
}
function gdInsert(t, meal, port, k) {
  const m = gdRows(t, port); if (!m.rows.length) return null;
  m.rows.forEach((r) => {
    addEntry(k, { id: uid(), foodId: r.food.id, name: r.food.name, brand: r.food.brand, n: r.food.n, portion: r.food.portion, portionName: r.food.portionName, ...(r.food.pp ? { pp: true } : {}),
      grams: r.grams, meal, treat: isTreatFood(r.food), tpl: tplKey(t), ...r.m });
    rememberFood(r.food);
  });
  return m;
}
const gdDayText = () => (gdDay === 0 ? 'heute' : gdDay === 1 ? 'morgen' : gdDay === -1 ? 'gestern' : fmtDay(addDays(dayKey(), gdDay)));
function gdAdd(key) {
  const t = findTpl(key); if (!t) return;
  const m = gdInsert(t, gdMeal || mealNow(), gdPort, addDays(dayKey(), gdDay)); if (!m) return;
  save(); toast(`${t.name} ${gdDay > 0 ? `für ${gdDayText()} geplant` : gdDay < 0 ? `für ${gdDayText()} eingetragen` : 'eingetragen'} · ${fmt(m.kcal)} kcal`);
}
// Gerichte im „Essen eintragen“-Dialog: feste Gramm, 1 Portion, Mahlzeit = die geöffnete
const gdName = (t) => (t.fixed ? t.name.replace(/^Plan( [A-Z])?: /, '') : t.name);
function gdSheetRows(list, title) {
  if (!list.length) return '';
  return `<p class="muted small" style="margin:12px 0 0">${title}</p><ul class="list">${list.map((t) => {
    const m = gdRows(t, 1);
    return `<li><div class="grow"><div class="title">${t.own ? '★ ' : ''}${esc(gdName(t))}</div>
      <div class="sub">1 Portion · ${fmt(m.kcal)} kcal · ${fmt(m.p)} g E</div></div>
      <button type="button" class="add-round" data-action="gd-add-sheet" data-k="${esc(tplKey(t))}" aria-label="${esc(gdName(t))} eintragen">＋</button></li>`;
  }).join('')}</ul>`;
}
// Ohne Suchtext: nur Gerichte, die zur geöffneten Mahlzeit passen (eigene häufige + Essensplan)
function gdSheetMeal(meal) {
  const fits = (t) => t.types.includes(meal) && ratingOf(tplKey(t)) !== -1 && tplOk(t);
  const list = [...ownMeals().filter(fits).slice(0, 2), ...(window.MEAL_TEMPLATES || []).filter((t) => t.fixed && fits(t))].slice(0, 4);
  return `<div class="gd-sheet">${gdSheetRows(list, `Gerichte · ${SLOT_LABEL[meal] || 'passend'}`)}
    <div class="btns" style="margin:6px 0 10px"><button type="button" class="sm" data-action="gd-open-tab">Alle Gerichte</button></div></div>`;
}
function gdSheetMatches(q) {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return '';
  const list = [...ownMeals(), ...allTpls()].filter((t) => { const n = t.name.toLowerCase(); return words.every((w) => n.includes(w)); }).slice(0, 3);
  return gdSheetRows(list, 'Gerichte dazu');
}
const gdMid = (q) => (q.trim() ? gdSheetMatches(q) : gdSheetMeal(addMeal));
function gdAddSheet(key) {
  const t = findTpl(key); if (!t) return;
  const m = gdInsert(t, addMeal, 1, foodDate); if (!m) return;
  entryAdded({ name: t.name, grams: 0, kcal: m.kcal, p: m.p, treat: m.rows.some((r) => isTreatFood(r.food)) }, foodDate);
}

function suggestHtml(place) {
  const T = targets(); const d = dayTotals(foodDate);
  const kLeft = Math.round(T.kcal - d.kcal); const pLeft = Math.max(0, Math.round(T.protein - d.p));
  if (kLeft < 80) return `<div class="hint">Für heute bist du am Ziel. Wenn der Hunger kommt: Gurke, Paradeiser, Suppe ohne Einlage, Tee oder ein großes Glas Wasser – fast 0 kcal.</div>`;
  const head = `<p class="small" style="margin:10px 0 4px">Noch <b>${fmt(kLeft)} kcal</b> frei${pLeft > 5 ? ` · <b>${fmt(pLeft)} g Eiweiß</b> offen – such dir was Eiweißreiches aus` : ''}:</p>`;
  if (place === 'home') return mealRecHtml(kLeft, pLeft);
  if (place === 'single') {
    suggestPlan = suggestHome(kLeft, pLeft);
    if (!suggestPlan.length) return head + '<div class="empty small">Trage ein paar Lebensmittel ein oder speichere Mahlzeiten – dann kommen hier passende Vorschläge.</div>';
  } else {
    const pl = PLACE_TIPS[place];
    const best = place === 'mcd' ? chainPicks(kLeft) : place === 'gasthaus' ? gasthausPicks(kLeft) : null;
    if (best) {
      suggestPlan = best;
      return head + `<div class="hint" style="margin-top:0">${pl.tip}</div>` + (best.length ? suggestList() : '<div class="empty small">Für die restlichen kcal passt hier leider nichts Sättigendes – lieber eine Suppe oder ein Salat.</div>');
    }
    const fit = pl.items.filter(([, kcal]) => kcal <= kLeft + 120).sort((x, y) => y[2] / y[1] - x[2] / x[1]);
    suggestPlan = (fit.length ? fit : [pl.items.slice().sort((x, y) => x[1] - y[1])[0]]).slice(0, 4).map(([name, kcal, p]) => ({ type: 'tip', name, kcal, p }));
    return head + `<div class="hint" style="margin-top:0">${pl.tip}</div>` + suggestList();
  }
  return head + suggestList();
}
// Beste Wahl unterwegs: echte Produkte/Gerichte, die in die restlichen kcal passen – viel Eiweiß pro kcal zuerst
const MCD_NO = /latte|cappuccino|chocolate|kakao|shake|mcflurry|sundae|muffin|cookie|café|caffè|tee\b|espresso|dip|sauce|dressing|frapp|smoothie|croissant|donut|kuchen|torte|eis\b|sharing|müsli|herzen/i;
function chainPicks(kLeft) {
  const all = allFoods().filter((f) => f.brand === "McDonald's" && f.pp);
  const by = (n) => all.find((f) => f.name === n);
  const mains = all.filter((f) => f.n.p >= 12 && !MCD_NO.test(f.name));
  const sides = [by('Karottensticks'), by('Griechischer Salat'), by('Pommes (klein)')].filter(Boolean);
  const best = {};
  for (const m of mains) {
    const opts = [[[m, 1]], ...sides.map((x) => [[m, 1], [x, 1]]), ...(m.n.kcal <= 350 && /burger|mcchicken|mcfish|filet/i.test(m.name) ? [[[m, 2]]] : [])];
    for (const items of opts) {
      const kcal = items.reduce((a, [f, n]) => a + f.n.kcal * n, 0); const p = items.reduce((a, [f, n]) => a + f.n.p * n, 0);
      if (kcal > Math.min(kLeft + 80, 950) || kcal < 250) continue;            // eine Mahlzeit, kein Tagesbedarf
      const score = (p / kcal) * 100 + Math.min(1, kcal / Math.min(Math.max(kLeft, 1), 800)) * 2.5 + (items.length > 1 && items[1][0].n.kcal < 200 ? 0.3 : 0);
      const key = m.name.replace(/ \(.*\)$/, '').replace(/ \d+ Stk\.$/, '');
      if (!best[key] || best[key].score < score) best[key] = { type: 'combo', items, kcal, p, score, name: (items[0][1] > 1 ? items[0][1] + '× ' : '') + m.name, extra: items.slice(1).map(([f]) => '+ ' + f.name).join(' ') };
    }
  }
  return Object.values(best).sort((a, b) => b.score - a.score).slice(0, 5);
}
function gasthausPicks(kLeft) {
  const dishes = allFoods().filter((f) => f.id.startsWith('b:') && /^1 Portion \(\d+ g\)$/.test(f.portionName || '') && f.portion >= 200);
  const out = [];
  for (const f of dishes) {
    for (const [fac, label] of [[1, ''], [0.5, ' (halbe Portion)']]) {
      const grams = Math.round(f.portion * fac); const kcal = (f.n.kcal * grams) / 100; const p = (f.n.p * grams) / 100;
      if (kcal > Math.min(kLeft + 120, 1000) || kcal < 200) continue;
      out.push({ type: 'food', food: f, grams, kcal, p, label, score: (p / kcal) * 100 + Math.min(1, kcal / Math.min(Math.max(kLeft, 1), 800)) * 2.5 - (fac < 1 ? 0.8 : 0) });
      break;
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5).map((x) => ({ ...x, name: x.food.name + x.label }));
}
function suggestList() {
  return `<ul class="list">${suggestPlan.map((s, i) => `<li><div class="grow"><div class="title">${esc(s.name)}</div>
    <div class="sub">${s.extra ? `${esc(s.extra)} · ` : ''}${s.type === 'food' ? `${amountText(s.food, s.grams)} · ` : s.type === 'tip' ? 'ca. ' : ''}${fmt(s.kcal)} kcal · ${fmt(s.p)} g Eiweiß</div></div>
    <button class="sm" data-action="suggest-add" data-i="${i}">+ Eintragen</button></li>`).join('')}</ul>`;
}

// Morgen-Check: Schlaf, Energie, Muskelkater, Stress (1 = schlecht … 3 = gut)
const MORNING = [['sleep', 'Schlaf', ['schlecht', 'okay', 'gut']], ['energy', 'Energie', ['müde', 'normal', 'frisch']],
  ['sore', 'Muskelkater', ['stark', 'etwas', 'keiner']], ['stress', 'Stress', ['hoch', 'mittel', 'entspannt']]];
function pauseBanner() {
  const p = pauseOn(dayKey()); if (!p) return '';
  return `<div class="card checkin"><div class="row between"><h2>${p.type === 'sick' ? 'Krank' : 'Urlaub'}</h2><span class="muted small">bis ${fmtDay(p.to)}</span></div>
    <p class="small">Deine Serien laufen in dieser Zeit nicht ab. ${p.type === 'sick' ? 'Gute Besserung – Erholung geht vor, Training pausiert.' : 'Genieß die Zeit – Eiweiß und ein paar Schritte helfen, den Stand zu halten.'}</p>
    <button class="sm" data-action="pause-end">Pause beenden</button></div>`;
}
function morningOf(k) { return (S.morning || {})[k] || null; }
function readiness(k = dayKey()) {
  const m = morningOf(k); if (!m || MORNING.some(([id]) => !m[id])) return null;
  const avg = MORNING.reduce((x, [id]) => x + m[id], 0) / MORNING.length;
  const score = Math.round(((avg - 1) / 2) * 100);
  return { score, level: score >= 67 ? 'high' : score >= 40 ? 'mid' : 'low' };
}
const lowDays = () => Array.from({ length: 5 }, (_, i) => readiness(addDays(dayKey(), -i))).filter((r) => r && r.level === 'low').length;   // ein schlechter Tag kostet kaum Kraft
function morningCard() {
  if (pauseOn(dayKey())) return '';
  const m = morningOf(dayKey()) || {}; const r = readiness();
  const msg = !r ? '' : r.level === 'high' ? 'Gut erholt – heute darf’s ein starkes Training sein.'
    : r.level === 'mid' ? 'Normaler Tag – Training wie geplant.' : lowDays() >= 3 ? 'Seit Tagen wenig Erholung. Heute 1 Satz weniger pro Übung, nicht bis ans Limit, und früh schlafen.' : 'Wenig Erholung. Ein einzelner schlechter Tag kostet kaum Kraft: Trainier nach Plan, der erste Satz zeigt dir, was heute geht.';
  return `<div class="card">
    <div class="row between"><h2>Morgen-Check</h2>${r ? `<b class="num ${r.level === 'high' ? 'good' : r.level === 'low' ? 'warn' : ''}">${r.score} %</b>` : '<span class="muted small">4 Tipps</span>'}</div>
    ${MORNING.map(([id, label, opts]) => `<div class="mc-row"><span>${label}</span><div class="seg mc">${opts.map((o, i) =>
      `<button class="${m[id] === i + 1 ? 'on' : ''}" data-action="morning" data-id="${id}" data-v="${i + 1}">${o}</button>`).join('')}</div></div>`).join('')}
    ${msg ? `<div class="hint">${msg}</div>` : ''}
  </div>`;
}

function checkinDue() {
  if (!S.profile) return false;
  const last = S.checkins[S.checkins.length - 1];
  return !last || daysBetween(last.date, dayKey()) >= 7;
}
function checkinCard() {
  if (!checkinDue() || noDeficit()) return '';
  const e = energyEstimate();
  if (!e || !e.ready) return '';
  const half = halfDays(); if (half.length) return halfCard(half);
  const T = targets(S.profile, currentWeight(), null); const diff = e.newKcal - T.kcal;   // Grundziel vergleichen, nicht das von heute
  const same = Math.abs(diff) < 50;
  return `<div class="card checkin">
    <div class="row between"><h2>Wochen-Check-in</h2><span class="muted small">letzte ${e.span} Tage</span></div>
    <div class="stats">${stat(fmt(e.avgIn), 'Ø gegessen')}${stat(`${e.perWeek > 0 ? '+' : ''}${fmt(e.perWeek, 2)}`, 'kg / Woche')}${stat(fmt(e.est), 'echter Verbrauch')}</div>
    <p class="small" style="margin:10px 0 0">Dein Verbrauch liegt ${Math.abs(e.est / e.formula - 1) < 0.03 ? 'genau bei' : e.est > e.formula ? `<b>${fmt((e.est / e.formula - 1) * 100)} % über</b>` : `<b>${fmt((1 - e.est / e.formula) * 100)} % unter</b>`} der Formel (${fmt(e.formula)} kcal).
      ${same ? `Dein Ziel von <b>${fmt(T.kcal)} kcal</b> passt – weiter so!` : `${S.profile.rate ? `Für dein Tempo von ${fmt(S.profile.rate, 2)} %/Woche` : 'Zum Halten'} wäre das neue Ziel <b>${fmt(e.newKcal)} kcal</b> (bisher ${fmt(T.kcal)}, ${diff > 0 ? '+' : ''}${fmt(diff)}).${Math.abs(e.est - e.next) > 60 ? ' Ideal nähert sich in kleinen Schritten, weil das Gewicht schwankt.' : ''}`}
      ${S.profile.kcalOverride ? '<br><span class="warn">Du hast ein manuelles kcal-Ziel – „Übernehmen“ ersetzt es.</span>' : ''}</p>
    <div class="btns" style="margin-top:12px">${same ? '<button class="primary" data-action="checkin-accept">Passt</button>'
      : '<button class="primary" data-action="checkin-accept">Übernehmen</button><button data-action="checkin-skip">Ziel behalten</button>'}</div>
  </div>`;
}
function energyStatus() {
  const e = energyEstimate();
  const p = S.profile;
  const factorTxt = p.tdeeFactor && Math.abs(p.tdeeFactor - 1) > 0.005 ? `Angepasst aus deinen Daten: <b>×${fmt(p.tdeeFactor, 2)}</b> gegenüber der Formel.` : 'Noch die Formel – nach genug Daten passt die App deinen Verbrauch an.';
  const prog = e && !e.ready ? `<div class="bar"><div class="lbl"><span>Vollständig erfasste Tage (letzte 3 Wochen)</span><span class="num">${e.complete} / 10</span></div>
      <div class="track"><div class="fill" style="width:${Math.min(100, (e.complete / 10) * 100)}%;background:var(--accent)"></div></div></div>
      <p class="muted small">${S.estFrom > dayKey() ? `Nach der Umstellung verschiebt sich Wasser im Körper. Ideal zählt erst ab ${fmtDay(S.estFrom)} wieder.` : `Dazu mindestens 6 Wiegungen über 2 Wochen (bisher ${e.weighIns}). Ein Tag zählt ab 800 eingetragenen kcal.`}</p>` : '';
  const hist = S.checkins.slice(-6).reverse().map((c) => `<li><div class="grow">${fmtDay(c.date)}</div><span class="small muted">${c.accepted ? '✓ übernommen' : 'behalten'}</span><b class="num">${fmt(c.kcal)} kcal</b></li>`).join('');
  return `<p class="small">${factorTxt}</p>${prog}${hist ? `<ul class="list">${hist}</ul>` : ''}`;
}

// ---------------------------------------------------------------- Mikronährstoffe
// Referenzwerte für Erwachsene, f = Frauen, preg = Schwangerschaft (D-A-CH) und Grenzen für die Dauereinnahme (wie bei den Supplementen nach Studienlage)
const MICROS = [
  { k: 'zn', label: 'Zink', unit: 'mg', goal: 14, f: 8, preg: 10, ul: 40, d: 1, why: 'Immunsystem, Haut, Hormone' },
  { k: 'se', label: 'Selen', unit: 'µg', goal: 70, f: 60, preg: 60, ul: 255, d: 0, why: 'Schilddrüse, Zellschutz (im BLS nicht enthalten – nur Supplement)' },
  { k: 'fol', label: 'Folat', unit: 'µg', goal: 300, preg: 550, ul: null, d: 0, why: 'Blutbildung, Zellteilung' },
  { k: 'vd', label: 'Vitamin D', unit: 'µg', goal: 20, ul: 100, d: 1, why: 'Knochen, Muskeln, Immunsystem (1 µg = 40 IE)' },
  { k: 'b12', label: 'Vitamin B12', unit: 'µg', goal: 4, preg: 4.5, ul: null, d: 1, why: 'Blutbildung, Nerven' },
  { k: 'n3', label: 'Omega-3', unit: 'g', goal: 1.5, ul: null, d: 1, why: 'Herz, Gehirn, Augen' },
  { k: 'vc', label: 'Vitamin C', unit: 'mg', goal: 110, f: 95, preg: 105, ul: null, d: 0, why: 'Antioxidans' },
  { k: 've', label: 'Vitamin E', unit: 'mg', goal: 14, f: 12, preg: 13, ul: 300, d: 1, why: 'Antioxidans' },
  { k: 'mg', label: 'Magnesium', unit: 'mg', goal: 350, f: 300, preg: 300, ul: null, d: 0, why: 'Muskeln, Schlaf' },
  { k: 'fib', label: 'Ballaststoffe', unit: 'g', goal: 30, ul: null, d: 0, why: 'Sättigung beim Abnehmen' },
];
// Beitrag deiner Supplemente, zählt nur an Tagen, an denen abgehakt: eingetragene Dosis, sonst Standardwert laut Etikett
const SUPP_NUTRIENTS = { d3k2: { vd: 125 }, selen: { se: 200 }, folat: { fol: 400 }, vitd: { vd: 25 }, omega3: { n3: 1 }, zinc: { zn: 10 } };
const SUPP_MICRO = { d3k2: ['vd', 'µg'], vitd: ['vd', 'µg'], selen: ['se', 'µg'], folat: ['fol', 'µg'], zinc: ['zn', 'mg'], b12: ['b12', 'µg'], magnesium: ['mg', 'mg'] };
function suppNutrients(h) {
  const key = suppKey(h); const m = SUPP_MICRO[key]; const v = m && parseDose(h.dose, key, m[1]);
  return v ? { [m[0]]: v } : SUPP_NUTRIENTS[h.id] || null;
}
function microTotals(k) {
  const food = {}; const supp = {}; let kcalWith = 0; let kcalAll = 0;
  for (const e of dayEntries(k)) {
    kcalAll += e.kcal;
    const m = e.n && e.n.m; if (!m || !e.grams) continue;
    kcalWith += e.kcal;
    for (const key in m) food[key] = (food[key] || 0) + (m[key] || 0) * e.grams / 100;
  }
  for (const h of activeSupps()) {
    const add = habitDone(h, k) && suppNutrients(h); if (!add) continue;
    for (const key in add) supp[key] = (supp[key] || 0) + add[key];
  }
  return { food, supp, coverage: kcalAll ? kcalWith / kcalAll : 0 };
}
const microGoal = (m) => (isPreg() && m.preg) || (S.profile && S.profile.sex === 'f' && m.f) || m.goal;
function microCard(k) {
  if (!dayEntries(k).length && !activeSupps().some((h) => habitDone(h, k))) return '';
  const t = microTotals(k); const reached = MICROS.filter((m) => (t.food[m.k] || 0) + (t.supp[m.k] || 0) >= microGoal(m)).length; let tooMuch = 0;
  const rows = MICROS.map((m) => {
    const f = t.food[m.k] || 0; const s = t.supp[m.k] || 0; const tot = f + s;
    const pf = Math.min(100, (f / microGoal(m)) * 100); const ps = Math.min(100 - pf, (s / microGoal(m)) * 100);
    // passt die Dosis laut Blutwert, eigener Grenze oder Rhythmus, hier nicht noch einmal warnen
    const fine = activeSupps().some((h) => (SUPP_MICRO[suppKey(h)] || [])[0] === m.k && (doseCheck(h) || {}).level === 'ok');
    const over = m.ul && tot > m.ul && !fine; if (over) tooMuch++;
    return `<div class="bar micro"><div class="lbl"><span>${m.label}</span><span class="num ${over ? 'warn' : tot >= microGoal(m) ? 'good' : ''}">${fmt(tot, m.d)} / ${fmt(microGoal(m), m.d)} ${m.unit}${over ? ' · zu viel' : ''}</span></div>
      <div class="track"><div class="fill" style="width:${pf}%;background:var(--accent);float:left"></div><div class="fill" style="width:${ps}%;background:var(--mid);float:left;border-radius:0 99px 99px 0"></div></div>
      ${over ? `<div class="small warn">Mehr als ${fmt(m.ul)} ${m.unit} pro Tag ist auf Dauer nicht sinnvoll – Dosis oder Rhythmus beim Supplement anpassen.</div>` : ''}</div>`;
  }).join('');
  return `<div class="card">
    <div class="row between"><h2>Mikronährstoffe</h2><span class="small ${tooMuch ? 'warn' : 'muted'}">${tooMuch ? `${tooMuch}× zu viel · ` : ''}${reached} / ${MICROS.length} erreicht</span></div>
    <details class="fold" ${keep('micro')}><summary>Alle Werte</summary>
    <p class="small muted" style="margin:6px 0 0"><span class="dot" style="margin-left:0;background:var(--accent)"></span>Essen <span class="dot" style="background:var(--mid)"></span>Supplemente</p>
    ${rows}
    <p class="muted small" style="margin-top:8px">Werte aus dem BLS für ${fmt(t.coverage * 100)} % deiner kcal heute. Markenprodukte, Etiketten und Schnelleinträge haben keine Mikrodaten.</p>
    <details><summary>Wofür ist das wichtig?</summary><ul class="small muted" style="padding-left:18px;margin:8px 0 0">${MICROS.map((m) => `<li><b>${m.label}:</b> ${m.why}</li>`).join('')}</ul></details></details>
  </div>`;
}

// ---------------------------------------------------------------- Essen
function dayEntries(k) { return S.diary[k] || []; }
function dayTotals(k) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  const past = k < dayKey();
  for (const e of dayEntries(k)) { if (past && e.planned) continue; t.kcal += e.kcal; t.p += e.p; t.c += e.c; t.f += e.f; }
  return t;
}
// Bundeslebensmittelschlüssel (BLS 4.0, Max Rubner-Institut, CC BY 4.0) – wird bei Bedarf geladen
let BLS = null; let blsLoading = null;
function loadBls() {
  if (BLS || blsLoading) return blsLoading;
  blsLoading = Promise.all([fetch('data/bls.json').then((r) => r.json()), fetch('data/basic_bls.json').then((r) => r.json()).catch(() => ({}))]).then(([d, map]) => {
    const micro = (r) => (r.length > 6 ? { fib: r[6], zn: r[7], fol: r[8], vd: r[9], b12: r[10], n3: r[11], mg: r[12], vc: r[13], ve: r[14] } : null);
    const byCode = {};
    BLS = d.f.map((r) => { const m = micro(r); const f = { id: 'bls:' + r[0], name: r[1], brand: 'BLS', n: { kcal: r[2], p: r[3], c: r[4], f: r[5], ...(m ? { m } : {}) } }; byCode[r[0]] = f; return f; });
    // Eingebaute Grundnahrungsmittel bekommen die Mikronährstoffe ihres BLS-Gegenstücks
    allFoods();
    allFoods.basics.forEach((b) => { const ref = byCode[map[b.name]]; if (ref && ref.n.m) b.n = { ...b.n, m: ref.n.m }; });
    allFoods.cache = null;
    const q = $('#food-q'); const r = $('#food-results');
    if (q && r && q.value.trim()) r.innerHTML = foodList(localMatches(q.value), 'Gespeichert', gdMid(q.value));
  }).catch(() => { blsLoading = null; });
  loadOffAt();
  return blsLoading;
}
// Produkte aus Open Food Facts (ODbL), offline: [code, name, marke, kcal, E, KH, F, portion, packung]
// off_at.json = in Österreich verkauft, off_de.json = meistgescannte Produkte aus Deutschland (dm, Lidl, Hofer, Spar …)
let OFFAT = null; let OFFAT_BY_CODE = null; let offAtLoading = null;
function loadOffAt() {
  if (OFFAT || offAtLoading) return offAtLoading;
  const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  offAtLoading = Promise.all([get('data/off_at.json'), get('data/off_de.json')]).then(([at, de]) => {
    if (!at && !de) { offAtLoading = null; return; }
    OFFAT_BY_CODE = {}; OFFAT = [];
    [[at, true], [de, false]].forEach(([d, isAt]) => (d ? d.f : []).forEach(([code, name, brand, kcal, p, c, f, portion, pack]) => {
      if (OFFAT_BY_CODE[code]) return;
      const x = { id: 'off' + code, code, name, brand: brand || 'Open Food Facts', n: { kcal, p, c, f }, portion: portion || null, portionName: portion ? '1 Portion' : null, pack: pack || null, at: isAt };
      OFFAT_BY_CODE[code] = x; OFFAT.push(x);
    }));
    const q = $('#food-q'); const r = $('#food-results');
    if (q && r && q.value.trim()) r.innerHTML = foodList(localMatches(q.value), 'Gespeichert', gdMid(q.value));
  });
  return offAtLoading;
}
function allFoods() {
  if (!allFoods.basics) {
    allFoods.basics = BASIC_FOODS.map(([name, kcal, p, c, f, portion, portionName, pack]) => ({
      id: 'b:' + name, name, brand: 'Richtwert', n: { kcal, p, c, f }, portion, portionName, pack, alias: (window.FOOD_ALIAS || {})[name],
    })).concat((window.CHAIN_FOODS || []).map(([name, brand, kcal, p, c, f, alias]) => ({
      id: 'c:' + brand + ':' + name, name, brand, n: { kcal, p, c, f }, portion: 100, portionName: '1 Stück', pp: true, alias,
    })));
  }
  const own = Object.values(S.foods);
  const offAt = OFFAT ? OFFAT.filter((f) => !S.foods[f.id]) : [];
  return [...own, ...allFoods.basics, ...offAt, ...(BLS || [])];
}
// Nachschlagen über Index statt jedes Mal ~52.000 Lebensmittel durchzugehen (Index je geladener Datenbank, einmal gebaut)
const foodIdx = new WeakMap();
function idxOf(list, key) {
  if (!list) return null;
  let o = foodIdx.get(list); if (!o) foodIdx.set(list, o = {});
  if (!o[key]) { const m = o[key] = new Map(); for (const f of list) if (!m.has(f[key])) m.set(f[key], f); }
  return o[key];
}
function lookupFood(key, v) {
  if (!allFoods.basics) allFoods();
  for (const l of [allFoods.basics, OFFAT, BLS]) { const f = l && idxOf(l, key).get(v); if (f) return f; }
  return undefined;
}
function getFood(id) { return id && (S.foods[id] || lookupFood('id', id)); }
function foodByName(name) {
  if (!allFoods.basics) allFoods();
  const b = idxOf(allFoods.basics, 'name').get(name); if (b && b.id === 'b:' + name) return b;
  return Object.values(S.foods).find((f) => f.name === name) || lookupFood('name', name);
}
function rememberFood(food) {
  if (!food.id.startsWith('b:')) S.foods[food.id] = food;
  S.recent = [food.id, ...S.recent.filter((x) => x !== food.id)].slice(0, 40);
}
function macrosFor(n, g) { const k = g / 100; return { kcal: n.kcal * k, p: n.p * k, c: n.c * k, f: n.f * k }; }

// Open Food Facts
const OFF_FIELDS = 'code,product_name,product_name_de,brands,nutriments,serving_quantity,serving_size,countries_tags,product_quantity,product_quantity_unit';
function offBrand(b) {
  const raw = Array.isArray(b) ? b[0] : String(b || '').split(',')[0];
  const s = String(raw || '').replace(/^[a-z]{2}:/, '').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}
function mapOff(p, allowIncomplete = false) {
  if (!p || !p.code) return null;
  const n = p.nutriments || {};
  let kcal = n['energy-kcal_100g'];
  if (kcal == null && n.energy_100g != null) kcal = n.energy_100g / 4.184;
  const name = (p.product_name_de || p.product_name || p.product_name_en || '').trim();
  if (!name) return null;
  if (kcal == null && !allowIncomplete) return null;
  const portion = num(p.serving_quantity) || null;
  return {
    id: 'off' + p.code, code: p.code, name, brand: offBrand(p.brands) || 'Open Food Facts',
    n: { kcal: num(kcal), p: num(n.proteins_100g), c: num(n.carbohydrates_100g), f: num(n.fat_100g) },
    portion, portionName: portion ? (p.serving_size || '1 Portion') : null,
    at: (p.countries_tags || []).includes('en:austria'),
    incomplete: kcal == null,
    pack: (!p.product_quantity_unit || /^(g|ml)$/i.test(p.product_quantity_unit)) && num(p.product_quantity) > 0 && num(p.product_quantity) <= 5000 ? num(p.product_quantity) : null,
  };
}
// Einfache Übersetzungen, weil viele Produkte in Open Food Facts nur englisch benannt sind
const OFF_EN = { beeren: 'berry', beere: 'berry', wilde: 'wild', erdbeer: 'strawberry', erdbeere: 'strawberry', himbeer: 'raspberry',
  goldbären: 'goldbears', gummibärchen: 'gummy', fruchtgummi: 'gummy', schokolade: 'chocolate', milch: 'milk', saft: 'juice',
  apfel: 'apple', orange: 'orange', zitrone: 'lemon', erdnuss: 'peanut', haselnuss: 'hazelnut', vanille: 'vanilla', käse: 'cheese' };
async function offSearch(q) {
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const sal = async (query) => {
    const res = await fetchTimeout(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=60&fields=${OFF_FIELDS}`, 10000);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const d = await res.json();
    return (d.hits || []).map((p) => mapOff(p, true)).filter(Boolean);
  };
  let list = []; let ok = false;
  try { list = await sal(q); ok = true; } catch (e) { /* weiter */ }
  if (list.length < 8 && words.length > 1) {
    const alts = new Set(words); words.forEach((w) => { if (OFF_EN[w]) alts.add(OFF_EN[w]); });
    try { list = list.concat(await sal([...alts].join(' OR '))); } catch (e) { /* weiter */ }
  }
  if (!list.length) {
    // letzte Möglichkeit: alte Suche (oft überlastet)
    try {
      const res = await fetchTimeout(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=30&fields=${OFF_FIELDS}`, 8000);
      if (res.ok) ok = true; if (res.ok) list = ((await res.json()).products || []).map((p) => mapOff(p, true)).filter(Boolean);
    } catch (e) { /* nichts */ }
  }
  if (!list.length && !ok) throw new Error('offline');
  // Sortieren: wie viele Suchwörter (oder ihre Übersetzung) in Name/Marke vorkommen, dann vollständige Werte, dann Österreich
  const score = (f) => {
    const hay = (f.name + ' ' + f.brand).toLowerCase();
    const hits = words.filter((w) => hay.includes(w) || (OFF_EN[w] && hay.includes(OFF_EN[w]))).length;
    return hits * 10 + (f.incomplete ? 0 : 3) + (f.at ? 1 : 0);
  };
  const seen = new Set();
  return list.filter((f) => !seen.has(f.id) && seen.add(f.id)).sort((x, y) => score(y) - score(x)).slice(0, 40);
}
async function offBarcode(code) {
  const res = await fetchTimeout(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`, 12000);
  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;
  data.product.code = data.product.code || code;
  return mapOff(data.product);
}
function fetchTimeout(url, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  return fetch(url, { signal: ctl.signal }).finally(() => clearTimeout(t));
}

// ---------------------------------------------------------------- Training
function lastPerformance(name) {
  for (let i = S.workouts.length - 1; i >= 0; i--) {
    const ex = S.workouts[i].exercises.find((e) => e.name === name);
    if (ex) { const sets = ex.sets.filter((s) => s.done && !s.warm); if (sets.length) return { date: S.workouts[i].date, sets }; }
  }
  return null;
}
const e1rm = (kg, reps) => (reps > 0 && kg > 0 ? kg * (1 + Math.min(reps, 12) / 30) : 0); // Epley
function exerciseNames() {
  const set = new Set();
  S.plans.forEach((p) => p.exercises.forEach((e) => set.add(e.name)));
  S.workouts.forEach((w) => w.exercises.forEach((e) => set.add(e.name)));
  return [...set].sort((a, b) => a.localeCompare(b, 'de'));
}
const exNameOptions = () => [...new Set([...exerciseNames(), ...Object.keys(TRAIN.cues)])].sort((a, b) => a.localeCompare(b, 'de'));
// Pläne in Gruppen: Studio, Zuhause (aus dem Plan-Assistenten) und eigene. Vorgeschlagen wird nur aus der gewählten Gruppe.
const PROGS = [['gym', 'Studio'], ['home', 'Zuhause'], ['own', 'Eigene Pläne']];
const progOf = (p) => p.prog || 'own';
const progList = () => PROGS.filter(([id]) => S.plans.some((p) => progOf(p) === id));
function curProg() { const l = progList(); return l.some(([id]) => id === S.prog) ? S.prog : (l[0] || ['own'])[0]; }
const curPlans = () => S.plans.filter((p) => progOf(p) === curProg());
function nextPlan() {
  const list = curPlans(); if (!list.length) return null;
  const last = [...S.workouts].reverse().find((w) => w.planId && list.some((p) => p.id === w.planId));   // der Reihe nach, auch bei drei oder vier Plänen
  return last ? list[(list.findIndex((p) => p.id === last.planId) + 1) % list.length] : list[0];
}
const isPreg = () => !!S.profile && S.profile.sex === 'f' && ((S.settings.supp || {}).phase === 'preg');
function workoutsThisWeek() { const ws = weekStart(); return S.workouts.filter((w) => w.date >= ws).length; }
function startWorkout(planId, how) {   // how: { light, short } vom Coach
  const plan = S.plans.find((p) => p.id === planId);
  if (plan && plan.prog && isPreg()) return toast('Diese Pläne sind nicht für die Schwangerschaft gemacht');
  const r = readiness();
  const light = how ? how.light : r && r.level === 'low' && lowDays() >= 3 && confirm('Dein Morgen-Check zeigt seit Tagen wenig Erholung. Heute 1 Satz weniger pro Übung?');
  const cfg = plan && plan.prog && (S.trainCfg || {})[plan.prog];
  const ease = !!(cfg && cfg.level === 1 && !deloadActive() && daysBetween(cfg.since, dayKey()) < 14);   // Einstieg: zwei Wochen lang ein Satz weniger
  S.active = { id: uid(), planId: plan ? plan.id : null, prog: plan ? progOf(plan) : null, name: plan ? plan.name : 'Freies Training', start: Date.now(), exercises: [] };
  const zw = zwPlan(plan ? plan.exercises : [], !!plan && plan.prog === 'home'); const dropped = zw.out.filter(([, b]) => !b).map(([x]) => x);
  S.active.exercises = (how ? coachCut(zw.list, false, how.short) : zw.list).map((e) => ({ ...zwExercise(e, light || ease ? Math.max(1, e.sets - 1) : e.sets), ...(e.ss ? { ss: true } : {}) }));
  save(); view = 'training'; render(); window.scrollTo(0, 0);
  if (zw.out.length) toast(`${ZW[S.pain.id].name}: ${S.pain.phase > 1 ? 'betroffene Übungen mit weniger Gewicht' : dropped.length === zw.out.length ? 'belastende Übungen fallen weg' : 'belastende Übungen getauscht'}`);
  else if (S.active.exercises.length && how && how.short) toast('Kurzfassung: die wichtigsten Übungen, höchstens zwei Sätze'); else if (ease && !light) toast('Zum Einstieg: ein Satz weniger pro Übung');
}
// Wiederholungsbereich aus dem Plan lesen: "6–8" → [6, 8], "10" → [10, 10]
function repRange(t) {
  const m = String(t || '').match(/(\d+)\s*[–-]\s*(\d+)/); if (m) return [+m[1], +m[2]];
  const s = String(t || '').match(/^\s*(\d+)\s*$/); return s ? [+s[1], +s[1]] : null;
}
// Einheiten in der Entlastungswoche zählen nicht als Maßstab (sonst sinkt das Gewicht immer weiter)
function sessionsOf(name) {
  const all = S.workouts.map((w) => { const ex = w.exercises.find((e) => e.name === name); return { date: w.date, deload: w.deload || !!(ex && ex.ease), hold: w.hold, ex }; })
    .filter((h) => h.ex && h.ex.sets.some((s) => s.done && !s.warm && num(s.reps) > 0));
  const normal = all.filter((h) => !h.deload); return normal.length ? normal : all;
}
function weightStep(name, kg) { return /seitheben|curl|fliegend|face ?pull|trizeps|bizeps|wade|kurzhantel|\(kh\)/i.test(name) || kg < 20 ? 1 : 2.5; }
// Zuhause nur Gewichte vorschlagen, die es dort gibt
function kgList(name) {
  if (!S.active || S.active.prog !== 'home') return null;
  const c = (S.trainCfg || {}).home || {}; const l = /\(KB\)/.test(name) ? c.kbKg : /\(KH\)/.test(name) ? c.khKg : null;
  return l && l.length ? l : null;
}
const kgUp = (name, kg) => { const l = kgList(name); return l ? l.find((x) => x > kg) || null : r1(kg + weightStep(name, kg)); };
const kgDown = (name, kg) => { const l = kgList(name); return l ? [...l].reverse().find((x) => x < kg) || kg : r1(Math.max(0, kg - weightStep(name, kg))); };
function kgLess(name, kg, f = 0.9) {
  const l = kgList(name); if (l) return [...l].reverse().find((x) => x <= kg * f) || l[0];
  return kg < 20 ? Math.round(kg * f * 2) / 2 : Math.round((kg * f) / 2.5) * 2.5;
}
const bestE1rm = (ex) => (exKind(ex.name).help ? 0 : Math.max(0, ...ex.sets.filter((s) => s.done).map((s) => e1rm(num(s.kg), num(s.reps)))));
const workSets = (ex) => ex.sets.filter((s) => !s.warm && !s.drop);
// Leistung einer Einheit [bester Satz, Durchschnitt]: mit Gewicht über das geschätzte Maximum, sonst über die Wiederholungen
function perfOf(ex) {
  const v = workSets(ex).filter((s) => s.done && num(s.reps) > 0).map((s) => (num(s.kg) > 0 ? num(s.kg) * (1 + num(s.reps) / 30) : num(s.reps)));
  return v.length ? [Math.max(...v), v.reduce((x, y) => x + y, 0) / v.length] : [0, 0];
}
// Beim Abnehmen ist gehaltene Kraft ein Erfolg. Verglichen werden die ersten und die letzten zwei Einheiten der letzten sechs Wochen.
const cutting = () => { const w = weeklyChange(); return !!w && inDeficit() && w.perWeek <= -0.0025 * currentWeight(); };
function strengthOf(name) {
  const k = exKind(name); if (k.help || k.band) return null;
  const h = sessionsOf(name).filter((x) => !x.hold && !x.deload && x.date >= addDays(dayKey(), -42)); if (h.length < 5) return null;
  const v = h.map((x) => perfOf(x.ex)[0]); return (v[v.length - 1] + v[v.length - 2]) / (v[0] + v[1]) - 1;
}
function strengthTrend() {
  if (isPreg()) return null;
  const l = exerciseNames().map((n) => [n, strengthOf(n)]).filter((x) => x[1] !== null && isFinite(x[1])); if (l.length < 3) return null;
  const v = l.map((x) => x[1]).sort((a, b) => a - b); const med = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  return { med, falls: l.filter((x) => x[1] <= -0.05).map((x) => x[0]) };
}
// Warum sinkt die Kraft? Genau eine Ursache, die wahrscheinlichste zuerst
function strengthCause() {
  const wc = weeklyChange(); if (wc && wc.perWeek < -0.01 * currentWeight()) return ['Du nimmst gerade über 1 % deines Gewichts pro Woche ab. 150 bis 200 kcal mehr am Tag schützen die Kraft.', ''];
  const T = targets(); const p = []; for (let i = 1; i <= 14; i++) { const t = dayTotals(addDays(dayKey(), -i)); if (t.kcal > T.kcal * 0.5) p.push(t.p); }
  if (p.length >= 5 && p.reduce((a, b) => a + b, 0) / p.length < 1.6 * T.ref) return [`Dein Eiweiß lag zuletzt im Schnitt bei ${Math.round(p.reduce((a, b) => a + b, 0) / p.length)} g. Mit ${T.protein} g bleibt eher Muskel als Fett.`, ''];
  const feel = S.workouts.slice(-3).flatMap((w) => w.exercises).filter((e) => e.feel);
  if (feel.length && feel.filter((e) => e.feel === 'hard').length >= feel.length / 2) return ['Du warst bei vielen Übungen am Limit. Eine leichtere Woche hilft jetzt mehr als noch mehr Einsatz.', 'deload'];
  return ['Schau zuerst auf Schlaf und Stress und halte das Gewicht auf der Stange ein, zwei Einheiten gleich.', ''];
}
// Volle Woche: eine kurze Einheit mit gleichem Gewicht hält Kraft und Muskeln, ab 60 besser zwei
const holdWeek = () => (S.holdWeeks || []).includes(weekStart());
const trainGoal = () => { const n = (S.profile || {}).trainDays || 3; return holdWeek() ? Math.min(n, (S.profile || {}).age >= 60 ? 2 : 1) : n; };
function holdPlan() {
  const m = [['Quadrizeps'], ['Beinbeuger', 'Gesäß'], ['Brust', 'Schultern'], ['Rücken']]; const ex = curPlans().flatMap((p) => p.exercises); const out = [];
  for (const g of m) { const l = ex.filter((e) => !out.includes(e) && !exKind(e.name, e.reps).timed && g.some((x) => musclesOf(e.name)[x] === 1)); const e = l.find((x) => lastPerformance(x.name)) || l[0]; if (e) out.push(e); }
  return out;
}
function isStalled(name, target = '') {
  const kind = exKind(name, target); if (kind.timed || kind.band || kind.help || isPreg()) return false;
  const h = sessionsOf(name).filter((x) => !x.hold && (!S.lastDeload || x.date > S.lastDeload)).slice(-4); if (h.length < 4) return false;
  if (cutting() && perfOf(h[3].ex)[0] >= perfOf(h[0].ex)[0] * 0.97) return false;   // im Defizit gehalten: kein Stillstand
  if (h.some((x, i) => i && daysBetween(h[i - 1].date, x.date) > 14)) return false;   // nach einer Pause erst wieder hineinfinden
  const range = repRange(target); const last = workSets(h[3].ex).filter((s) => s.done && num(s.reps) > 0);
  if (kind.bw && range && last.length && last.every((s) => !num(s.kg) && num(s.reps) >= range[1])) return false;   // oben angekommen: nächste Stufe statt Entlastung
  const [best, avg] = perfOf(h[0].ex);
  return h.slice(1).every((x) => { const [b, m] = perfOf(x.ex); return b <= best * 1.005 && m <= avg * 1.005; });
}
// Doppelte Progression: erst Wiederholungen bis zum oberen Ende, dann mehr Gewicht oder die nächste Stufe
function suggestNext(name, target) {
  const h = sessionsOf(name); if (!h.length) return null;
  const last = h[h.length - 1].ex; const planned = workSets(last);
  const sets = planned.filter((s) => s.done && num(s.reps) > 0); if (!sets.length) return null;
  const kg = Math.max(...sets.map((s) => num(s.kg)));
  const kind = exKind(name, target); const feel = last.feel; const hard = feel === 'hard'; const range = repRange(target);
  const top = sets.filter((s) => num(s.kg) === kg); const minReps = Math.min(...top.map((s) => num(s.reps)));
  if (isPreg()) return { kg, reps: minReps, note: 'Wie letztes Mal, ohne Steigerung' };
  const gap = daysBetween(h[h.length - 1].date, dayKey());
  if (gap > 14 && !(h.length > 1 && daysBetween(h[h.length - 2].date, h[h.length - 1].date) > 14)) {
    const weeks = `${Math.floor(gap / 7)} Wochen Pause`;
    if (kg > 0 && !kind.help) return { kg: kgLess(name, kg), reps: range && !kind.timed ? range[0] : minReps, note: `${weeks}: etwas leichter einsteigen` };
    return { kg, reps: Math.max(1, Math.round(minReps * 0.8)), note: `${weeks}: locker wieder einsteigen` };
  }
  if (sets.length < planned.length) return { kg, reps: range ? Math.max(range[0], Math.min(range[1], minReps)) : minReps, note: `Letztes Mal ${sets.length} von ${planned.length} Sätzen – erst alle schaffen` };
  const equip = S.active && S.active.prog === 'home' ? ((S.trainCfg || {}).home || {}).equip : null;
  if (kind.timed) {
    const hi = range ? range[1] : 90; if (hard) return { kg, reps: minReps, note: 'Gleiche Zeit nochmal sauber halten' };
    if (minReps < hi) return { kg, reps: Math.min(hi, minReps + 5), note: `+${Math.min(hi, minReps + 5) - minReps} Sekunden halten` };
    const next = kg ? null : trainLadder(name, 1, equip); return { kg, reps: minReps, next, note: next ? 'Zeit für die nächste Stufe' : 'Reicht völlig: jetzt mehr Spannung statt mehr Zeit' };
  }
  if ((kind.bw || kind.band || kind.help) && kg === 0) {
    if (!range) return { kg: 0, reps: minReps + (hard ? 0 : 1), note: hard ? 'Gleiche Wiederholungen nochmal' : '+1 Wiederholung' };
    const [lo, hi] = range; const prev = h.length > 1 ? workSets(h[h.length - 2].ex).filter((s) => s.done) : [];
    if (minReps >= hi && !hard) {
      if (kind.band) return { kg: 0, reps: lo, up: true, note: 'Stärkeres Band nehmen oder kürzer greifen' };
      const twice = feel === 'easy' || (prev.length && prev.every((s) => num(s.reps) >= hi) && h[h.length - 2].ex.feel !== 'hard');
      if (!twice) return { kg: 0, reps: hi, note: `Nochmal ${hi} Wdh. in allen Sätzen, dann wird es schwerer` };
      const next = trainLadder(name, 1, equip);
      return { kg: 0, reps: hi, next, note: next ? 'Zeit für die nächste Stufe' : kind.help ? 'Weniger Hilfe nehmen' : 'Langsamer absenken oder Zusatzgewicht nehmen' };
    }
    const easier = minReps < lo && prev.length && prev.every((s) => !num(s.kg)) && Math.min(...prev.map((s) => num(s.reps))) < lo ? trainLadder(name, -1, equip) : null;
    const reps = minReps < lo ? lo : Math.min(hi, minReps + (hard ? 0 : 1));
    return { kg: 0, reps, next: easier, note: easier ? 'Noch zu schwer: eine Stufe leichter macht jetzt mehr aus' : minReps < lo ? `Ziel: ${lo} Wdh. in allen Sätzen` : reps > minReps ? '+1 Wiederholung' : 'Gleiche Wiederholungen nochmal' };
  }
  if (!range) return { kg, reps: minReps + (hard ? 0 : 1), note: hard ? 'Gleich wie letztes Mal – sauber wiederholen' : 'Gleiches Gewicht, eine Wiederholung mehr' };
  const [lo, hi] = range;
  if (minReps >= hi && !hard || feel === 'easy' && minReps >= hi - 1) {
    if (kind.help) { const less = Math.max(0, kg - 5); return { kg: less, reps: lo, up: true, note: less ? `Weniger Unterstützung: ${fmt(less, less % 1 ? 1 : 0)} kg` : 'Jetzt ohne Unterstützung versuchen' }; }
    const up = kgUp(name, kg);
    if (!up) return { kg, reps: minReps + 1, note: 'Dein schwerstes Gewicht: mehr Wiederholungen oder 3 Sekunden absenken' };
    if (kgList(name) && kg && up / kg > 1.15 && minReps < hi + 5) return { kg, reps: minReps + 1, note: `${fmt(up, up % 1 ? 1 : 0)} kg ist ein großer Sprung – vorher bis ${hi + 5} Wdh.` };
    return { kg: up, reps: lo, up: true, note: `${feel === 'easy' ? 'War leicht' : `Alle Sätze ${hi}+ Wdh.`} → +${fmt(up - kg, (up - kg) % 1 ? 1 : 0)} kg` };
  }
  if (minReps < lo) return { kg, reps: lo, note: `Gewicht halten, Ziel: ${lo} Wdh. in allen Sätzen` };
  const next = Math.min(hi, minReps + (hard ? 0 : 1));
  return { kg, reps: next, note: next > minReps ? `Gewicht halten, ${next} Wdh. anpeilen` : 'Gleich wie letztes Mal – sauber wiederholen' };
}
const deloadActive = () => S.deloadUntil && S.deloadUntil >= dayKey();
// Übungsarten: auf Zeit (Plank), mit Körpergewicht, pro Seite
const TIMED_RE = /plank|unterarmstütz|seitstütz|dead ?hang|aushängen|halten|wall sit|farmer|carry/i;
const BW_RE = /liegestütz|push.?up|klimmz|dips|pike|plank|stütz|beinheben|crunch|sit.?up|burpee|nordic|glute bridge|ab wheel|hampelmann|mountain|körpergewicht|schlingentrainer|beinbeuger-slider|dead bug/i;
const SIDE_RE = /einarmig|einbeinig|bulgar|ausfallschritt|split squat|lunge|step.?up|seitliche plank|seitstütz|dead bug/i;
const BAND_RE = /(mit|am) band\b/i;
const HELP_RE = /assistiert|bandhilfe|fußhilfe|negative/i;   // mehr kg heißt hier mehr Unterstützung
const BAR_RE = /kniebeuge|bankdr|kreuzheben|langhantel|military|hip thrust|good morning|\(lh\)/i;
const NOBAR_RE = /\((kh|kb)\)|kurzhantel|körpergewicht|band|maschine|einbeinig|rucksack/i;
const isBar = (name) => ('bar' in (exMeta(name).k || {}) ? exMeta(name).k.bar : BAR_RE.test(name) && !NOBAR_RE.test(name));
function exKind(name, target = '') {
  const band = BAND_RE.test(name);
  return { timed: TIMED_RE.test(name) || /\d\s*(s|sek)\b/i.test(target), bw: BW_RE.test(name) || HELP_RE.test(name) && !/assistiert/i.test(name), side: SIDE_RE.test(name), band, help: HELP_RE.test(name), ...exMeta(name).k };
}
const COMPOUND_RE = /kniebeuge|squat|bankdr|kreuzheben|rudern|schulterdr|military|beinpresse|latz|klimmz|hip thrust|hacken|dips/i;
function restFor(ex) { if (ex.rest) return ex.rest; if (exKind(ex.name, ex.target).timed) return 60; return COMPOUND_RE.test(ex.name) ? Math.max(S.settings.restSec, 150) : S.settings.restSec; }
function fmtSet(s, kind) { return kind.timed ? `${esc(s.reps)} s${num(s.kg) ? ` +${fmt(num(s.kg), 1)} kg` : ''}` : (kind.bw || kind.band) && !num(s.kg) ? `${esc(s.reps)}` : `${fmt(num(s.kg), 1)}×${esc(s.reps)}`; }
// Bildschirm während des Trainings anlassen (Screen Wake Lock, ab iOS 16.4)
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { const w = wakeLock; wakeLock = null; await w.release(); }
  } catch (e) { /* nicht unterstützt */ }
}
function newExercise(name, sets = 3, reps = '', rest = null) {
  const last = lastPerformance(name);
  let sug = suggestNext(name, reps);
  let n = sets;
  if (deloadActive()) {
    n = Math.max(1, sets - 1); const k = exKind(name, reps);
    if (sug) sug = { kg: sug.kg > 0 && !k.help ? kgLess(name, sug.kg) : sug.kg, reps: sug.reps, note: sug.kg > 0 && !k.help ? 'Entlastungswoche: ~10 % leichter, 1 Satz weniger' : 'Entlastungswoche: 1 Satz weniger' };
  }
  const rows = [];
  for (let i = 0; i < n; i++) {
    const l = last && (last.sets[i] || last.sets[last.sets.length - 1]);
    rows.push(sug ? { kg: sug.kg, reps: sug.reps, done: false } : { kg: l ? l.kg : '', reps: l ? l.reps : '', done: false });
  }
  return { name, target: reps, sets: rows, sug: sug || null, stalled: isStalled(name, reps), rest: rest || null };
}
// Übung → Muskelgruppen (Hauptmuskel zählt 1 Satz, Hilfsmuskel ½)
const MUSCLES = ['Brust', 'Rücken', 'Schultern', 'Bizeps', 'Trizeps', 'Quadrizeps', 'Beinbeuger', 'Gesäß', 'Waden', 'Bauch'];
const EX_MUSCLES = [
  [/handtuch/i, {}],   // Notlösung ohne Gerät, kein richtiger Rückensatz
  [/beinheben|dead bug/i, { Bauch: 1 }],
  [/pike push/i, { Schultern: 1, Trizeps: 0.5 }],
  [/bank|brust|liegest|push.?up|dips|fliegend|butterfly/i, { Brust: 1, Trizeps: 0.5, Schultern: 0.5 }],
  [/schulterdr|military|arnold|pike|überkopf|schulterpresse/i, { Schultern: 1, Trizeps: 0.5 }],
  [/seitheben|face ?pull|reverse fly/i, { Schultern: 1 }],
  [/ruder|\brow/i, { Rücken: 1, Bizeps: 0.5 }],
  [/latzug|latziehen|klimmz|pull.?up|pullover/i, { Rücken: 1, Bizeps: 0.5 }],
  [/rumänisch|kreuzheben|rdl|good morning/i, { Beinbeuger: 1, Gesäß: 1, Rücken: 0.5 }],
  [/hip thrust|glute|gesäß/i, { Gesäß: 1, Beinbeuger: 0.5 }],
  [/kniebeuge|squat|beinpresse|hacken|ausfallschritt|split|lunge|step.?up|beinstrecker/i, { Quadrizeps: 1, Gesäß: 0.5 }],
  [/beinbeuger|leg curl|nordic/i, { Beinbeuger: 1 }],
  [/wade|calf/i, { Waden: 1 }],
  [/bizeps|curl|hammer/i, { Bizeps: 1 }],
  [/trizeps|french|pushdown|dips/i, { Trizeps: 1 }],
  [/plank|crunch|bauch|beinheben|ab wheel|sit.?up/i, { Bauch: 1 }],
];
function musclesOf(name) { if (exMeta(name).m) return exMeta(name).m; const m = EX_MUSCLES.find(([re]) => re.test(name)); return m ? m[1] : {}; }
function muscleWeek() {
  const ws = addDays(dayKey(), -6); const sets = Object.fromEntries(MUSCLES.map((m) => [m, 0]));   // letzte 7 Tage
  for (const w of S.workouts.filter((x) => x.date >= ws)) for (const e of w.exercises) {
    const n = e.sets.filter((s) => s.done && !s.warm).length; const mm = musclesOf(e.name);
    for (const k in mm) sets[k] += n * mm[k];
  }
  return sets;
}
// Körper-Grafik: MuscleMap von Melih Colpan (MIT), siehe data/bodymap.LICENSE.txt
let BODY = null; let bodyLoading = null; let mmMode = 'volume';
function loadBody() {
  if (BODY || bodyLoading) return; bodyLoading = fetch('data/bodymap.json').then((r) => r.json()).then((d) => { BODY = d; if (view === 'training') render(); }).catch(() => { bodyLoading = null; });
}
const SLUG_MUSCLE = { chest: 'Brust', upperBack: 'Rücken', lowerBack: 'Rücken', rhomboids: 'Rücken', trapezius: 'Rücken', rotatorCuff: 'Schultern', deltoids: 'Schultern',
  biceps: 'Bizeps', triceps: 'Trizeps', quadriceps: 'Quadrizeps', hamstring: 'Beinbeuger', gluteal: 'Gesäß', calves: 'Waden', abs: 'Bauch', obliques: 'Bauch' };
function muscleLastDays() {
  const out = {};
  for (const w of S.workouts) for (const e of w.exercises) {
    if (!e.sets.some((s) => s.done && !s.warm)) continue;
    for (const m in musclesOf(e.name)) { const d = daysBetween(w.date, dayKey()); if (out[m] === undefined || d < out[m]) out[m] = d; }
  }
  return out;
}
function muscleColor(m, sets, lastDays) {
  if (mmMode === 'volume') { const v = sets[m] || 0; if (!v) return null; return `color-mix(in srgb, var(--accent) ${Math.round(25 + Math.min(1, v / 12) * 75)}%, var(--card-2))`; }
  const d = lastDays[m];
  if (mmMode === 'recovery') return d === undefined ? null : d <= 1 ? 'var(--sun)' : d === 2 ? 'var(--mid)' : 'var(--good)';
  return d === undefined || d >= 10 ? 'var(--sun)' : d >= 6 ? 'var(--mid)' : null;   // vernachlässigt
}
function bodySvg(sets, lastDays) {
  if (!BODY) { loadBody(); return '<div class="empty small">Grafik lädt…</div>'; }
  const side = (s) => `<svg class="body" viewBox="${BODY[s].viewBox}" role="img" aria-label="Körper ${s === 'front' ? 'vorne' : 'hinten'}">${Object.entries(BODY[s].parts).map(([slug, ds]) => {
    const m = SLUG_MUSCLE[slug]; const col = m ? muscleColor(m, sets, lastDays) : null;
    return ds.map((d) => `<path d="${d}" fill="${col || 'var(--line)'}"${m ? ` data-m="${m}"` : ''}><title>${m || ''}</title></path>`).join('');
  }).join('')}</svg>`;
  return `<div class="bodymap">${side('front')}${side('back')}</div>`;
}
function muscleCard() {
  const sets = muscleWeek(); const max = 12; const lastDays = muscleLastDays();
  const legend = mmMode === 'volume' ? 'Je kräftiger, desto mehr Sätze in den letzten 7 Tagen (Ziel 8–12)'
    : mmMode === 'recovery' ? '<span class="dot" style="background:var(--sun)"></span>erholt sich (≤1 Tag) <span class="dot" style="background:var(--mid)"></span>fast <span class="dot" style="background:var(--good)"></span>bereit'
    : '<span class="dot" style="background:var(--sun)"></span>10+ Tage nicht trainiert <span class="dot" style="background:var(--mid)"></span>6–9 Tage';
  return `<div class="card"><div class="row between"><h2>Muskeln</h2></div>
    <div class="seg mm">${[['volume', 'Volumen'], ['recovery', 'Erholung'], ['untrained', 'Vernachlässigt']].map(([m, l]) => `<button class="${mmMode === m ? 'on' : ''}" data-action="mm-mode" data-m="${m}">${l}</button>`).join('')}</div>
    ${bodySvg(sets, lastDays)}
    <p class="muted small" style="margin:4px 0 0">${legend}</p>
    <details><summary>Sätze pro Muskel · letzte 7 Tage</summary>
    ${MUSCLES.map((m) => { const v = sets[m]; const col = v >= 8 ? 'var(--good)' : v >= 4 ? 'var(--mid)' : 'var(--line)';
      return `<div class="bar mus"><div class="lbl"><span>${m}${lastDays[m] !== undefined ? ` <span class="muted small">· vor ${lastDays[m] === 0 ? 'heute' : lastDays[m] === 1 ? '1 Tag' : lastDays[m] + ' Tagen'}</span>` : ''}</span><span class="num ${v >= 8 ? 'good' : 'muted'}">${fmt(v, v % 1 ? 1 : 0)}</span></div>
        <div class="track"><div class="fill" style="width:${Math.min(100, (v / max) * 100)}%;background:${col}"></div></div></div>`; }).join('')}
    <p class="muted small" style="margin-top:6px">Für Muskelerhalt im Defizit reichen meist ~8–12 harte Sätze pro Muskel und Woche.</p></details></div>`;
}
// Gleichwertige Alternativen, falls ein Gerät besetzt ist
const ALT_GROUPS = [
  ['Kniebeuge', 'Beinpresse', 'Hackenschmidt', 'Goblet Squat', 'Bulgarische Split Squats', 'Ausfallschritte'],
  ['Bankdrücken', 'Kurzhantel-Bankdrücken', 'Schrägbankdrücken (KH)', 'Brustpresse Maschine', 'Dips', 'Liegestütze'],
  ['Rudern am Kabel', 'Langhantelrudern', 'Kurzhantelrudern einarmig', 'Rudermaschine', 'T-Bar-Rudern'],
  ['Latziehen', 'Klimmzüge', 'Klimmzüge assistiert', 'Pullover am Kabel'],
  ['Schulterdrücken (KH)', 'Schulterpresse Maschine', 'Military Press', 'Arnold Press'],
  ['Rumänisches Kreuzheben', 'Kreuzheben', 'Hip Thrust', 'Good Mornings', 'Beinbeuger'],
  ['Beinbeuger', 'Beinbeuger sitzend', 'Nordic Curls', 'Rumänisches Kreuzheben'],
  ['Seitheben', 'Seitheben am Kabel', 'Seitheben Maschine', 'Face Pulls'],
  ['Bizepscurls', 'Hammercurls', 'SZ-Curls', 'Kabelcurls'],
  ['Trizepsdrücken am Kabel', 'French Press', 'Dips', 'Overhead-Trizeps Kabel'],
  ['Plank', 'Kabel-Crunches', 'Beinheben hängend', 'Ab Wheel', 'Dead Bug'],
  ['Beinpresse', 'Kniebeuge', 'Hackenschmidt', 'Goblet Squat'],
  ['Hip Thrust', 'Glute Bridge', 'Rumänisches Kreuzheben'],
];
function alternativesFor(name) {
  const n = trainName(name); const low = n.toLowerCase();
  if (S.active && S.active.prog === 'home') {   // zuhause nur, was mit den vorhandenen Geräten geht
    const eq = ((S.trainCfg || {}).home || {}).equip || []; const [key, slot] = Object.entries(TRAIN.slots).find(([, l]) => l.some((o) => o[0] === n)) || [];
    const all = Object.values(TRAIN.slots).flat(); const max = Math.max((((S.trainCfg || {}).home || {}).level || 3) + 1, (all.find((o) => o[0] === n) || [])[2] || 0);   // höchstens eine Stufe über der eigenen
    const own = (TRAIN.swaps[n] || []).filter((x) => all.some((o) => o[0] === x && trainHas(eq, o[1])));
    if (slot) return [...new Set([...own, ...(key === 'kugel' ? [] : slot).filter((o) => o[0] !== n && o[5] !== 'gap' && o[2] <= max && trainHas(eq, o[1])).map((o) => o[0])])];
  }
  const g = ALT_GROUPS.find((grp) => grp.some((x) => x.toLowerCase() === low)) || ALT_GROUPS.find((grp) => grp.some((x) => low.includes(x.toLowerCase().split(' ')[0])));
  return [...new Set([...(TRAIN.swaps[n] || []), ...(g || []).map(trainName)])].filter((x) => x.toLowerCase() !== low);
}
function bestE1rmBefore(name) {
  let best = 0; for (const w of S.workouts) { const e = w.exercises.find((x) => x.name === name); if (e) best = Math.max(best, bestE1rm(e)); }
  return best;
}
// Scheiben pro Seite (Langhantel 20 kg)
function platesFor(kg, bar = 20) {
  let side = (kg - bar) / 2; const out = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (side >= p - 0.001) { out.push(p); side -= p; }
  return { out, rest: Math.round(side * 100) / 100 };
}
function swapExercise(ei, name, perm = !!$('#swap-plan')?.checked) {
  const ex = S.active && S.active.exercises[ei]; if (!ex) return closeSheet();   // Training inzwischen beendet
  if (!name || name === ex.name) return;
  const old = ex.name; const work = ex.sets.filter((s) => !s.warm); const done = work.filter((s) => s.done).length;
  const std = trainStd(name); const target = std ? std.reps : ex.target; const rest = std ? std.rest : ex.rest;
  const fresh = newExercise(name, Math.max(1, work.length - done), target, rest);
  if (ex.ss) fresh.ss = true;
  if (done) {   // erledigte Sätze bleiben bei der alten Übung
    ex.sets = ex.sets.filter((s) => s.done); ex.ss = false; S.active.exercises.splice(ei + 1, 0, fresh);
  } else S.active.exercises[ei] = fresh;
  if (perm) { const plan = S.plans.find((p) => p.id === S.active.planId); const pe = plan && plan.exercises.find((x) => x.name === old); if (pe) { pe.name = name; pe.reps = target; if (std) pe.rest = std.rest; delete pe.gap; } }
  save(); closeSheet(); render(); toast(`${old} → ${name}${perm ? ' (auch im Plan)' : ''}`);
}
const cueHtml = (name) => { const c = trainCue(name); return c ? `<p style="margin:6px 0">${esc(c[0])}</p><p class="small muted" style="margin:0">Häufiger Fehler: ${esc(c[1])}</p>${exMeta(name).safe ? `<p class="small" style="margin:6px 0 0"><b>Sicherheit:</b> ${esc(exMeta(name).safe)}</p>` : ''}` : ''; };
const WARMUP = [[0.4, 8], [0.6, 5], [0.8, 3]];
function openTools(ei) {
  const ex = S.active.exercises[ei]; const kg = num((ex.sets.find((s) => !s.done) || ex.sets[0] || {}).kg);
  const alts = alternativesFor(ex.name);
  const bar = isBar(ex.name); const pl = bar && kg > 20 ? platesFor(kg) : null;
  const kind = exKind(ex.name, ex.target); const warm = kg >= 30 && !kind.help && !kind.timed ? [...(bar ? [`Stange × 10`] : []), ...WARMUP.map(([f, r]) => `${fmt(kgLess(ex.name, kg, f), 1)} kg × ${r}`)] : null;
  openSheet(`<h2>${esc(ex.name)}</h2>${cueHtml(ex.name)}
    ${trainCue(ex.name) ? `<button class="block sm" style="margin-top:10px" data-action="tv-open" data-name="${esc(ex.name)}">Satz filmen und anschauen</button>` : ''}
    ${pl ? `<h3 style="margin:8px 0 4px">Scheiben für ${fmt(kg, 1)} kg</h3><p class="small">Pro Seite: <b>${pl.out.length ? pl.out.map((p) => fmt(p, p % 1 ? 2 : 0)).join(' + ') : 'keine'}</b> (Stange 20 kg)${pl.rest ? ` · Rest ${fmt(pl.rest, 2)} kg geht nicht auf` : ''}</p>` : ''}
    ${warm ? `<h3 style="margin:12px 0 4px">Aufwärmen</h3><p class="small">${warm.join(' · ')}</p><button class="sm" data-action="add-warmup" data-ex="${ei}">Aufwärmsätze einfügen</button>` : ''}
    <h3 style="margin:14px 0 4px">⇄ Übung tauschen</h3>
    ${alts.length ? `<div class="chips">${alts.map((x) => `<button class="chip" data-action="swap-ex" data-ex="${ei}" data-name="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : '<p class="muted small">Keine Vorschläge – eigene Übung eintippen:</p>'}
    <form data-form="swap" data-ex="${ei}" class="row" style="margin-top:8px"><input name="name" list="ex-names3" placeholder="Andere Übung" required><button class="primary sm">Tauschen</button></form>
    <datalist id="ex-names3">${exNameOptions().map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    ${S.active.planId ? `<label class="row" style="gap:8px;margin-top:10px"><input type="checkbox" id="swap-plan" style="width:auto"> Auch im Plan dauerhaft tauschen</label>` : ''}`);
}

// Wochenbericht: diese Woche vs. letzte Woche
// Sonntags-Karte: diese Woche vs. letzte Woche in 3 Zahlen (am Montag: letzte vs. vorletzte)
function weekCompare() {
  const T = targets(); const tr = weightTrend();
  const trendAt = (k) => { const x = tr.filter((w) => w.date <= k).pop(); return x ? x.trend : null; };
  const stats = (from, to) => {
    const days = []; for (let k = from; k <= to && k <= dayKey(); k = addDays(k, 1)) days.push(k);
    const logged = days.filter((k) => fullDay(k) && !plannedOf(k).length);
    const a = trendAt(addDays(from, -1)); const b = trendAt(to);
    return { n: logged.length, kcal: logged.length ? logged.reduce((x, k) => x + dayTotals(k).kcal, 0) / logged.length : null,
      pHit: logged.length ? logged.filter((k) => dayTotals(k).p >= T.protein * 0.9).length : null, wt: a !== null && b !== null && tr.some((w) => w.date >= from && w.date <= to) ? b - a : null };
  };
  const mon = new Date().getDay() === 1; const ws = mon ? addDays(weekStart(), -7) : weekStart();
  return { now: stats(ws, addDays(ws, 6)), prev: stats(addDays(ws, -7), addDays(ws, -1)), label: mon ? 'Letzte Woche' : 'Diese Woche', ws };
}
function weekMiniCard() {
  const { now, prev, label, ws } = weekCompare();
  if (!now.n) return '';
  const arrow = (a, b, better, eps) => (a === null || b === null || Math.abs(a - b) < eps || !better ? '' : `<small class="${(a > b) === (better === 'up') ? 'good' : 'warn'}">${a > b ? '▲' : '▼'}</small>`);
  const cell = (val, lab, a, b, better, eps) => `<div class="stat"><b class="num" style="white-space:nowrap">${val} ${arrow(a, b, better, eps)}</b><span>${lab}</span></div>`;
  return `<div class="card" id="week-mini"><div class="row between"><h2>${label}</h2><span class="muted small">vs. Woche davor</span></div>
    <div class="stats">${cell(now.kcal === null ? '–' : fmt(now.kcal), 'Ø kcal', now.kcal, prev.kcal, inDeficit() ? 'down' : '', 30)}
      ${cell(`${now.pHit}/${now.n}`, 'Tage Eiweiß ✓', prev.n ? now.pHit / now.n : null, prev.n ? prev.pHit / prev.n : null, 'up', 0.05)}
      ${cell(now.wt === null ? '–' : `${now.wt > 0 ? '+' : ''}${fmt(now.wt, 1)} kg`, 'Gewichtstrend', now.wt, prev.wt, 'down', 0.1)}</div>
    <p class="small muted" style="margin:8px 0 0">Woche davor: ${prev.kcal === null ? '–' : fmt(prev.kcal) + ' kcal'} · ${prev.n ? `${prev.pHit}/${prev.n} Tage Eiweiß` : '–'} · ${prev.wt === null ? '–' : `${prev.wt > 0 ? '+' : ''}${fmt(prev.wt, 1)} kg`}</p>
    ${suppWeekLine(ws, addDays(ws, 6))}
    <button class="ghost sm" style="margin-top:6px" data-action="report-open">Mehr im Verlauf</button></div>`;
}
function weightAt(k) {
  const w = [...S.weights].sort((x, y) => x.date.localeCompare(y.date)).filter((x) => x.date <= k);
  return w.length ? w[w.length - 1].kg : (S.profile ? S.profile.weight : 0);
}
function relStrengthHtml() {
  const rows = [];
  for (const n of exerciseNames()) {
    const h = sessionsOf(n).filter((x) => !exKind(n, x.ex.target).timed && bestE1rm(x.ex) > 0); if (!h.length) continue;
    const first = h[0]; const last = h[h.length - 1];
    const r1 = bestE1rm(first.ex) / weightAt(first.date); const r2 = bestE1rm(last.ex) / weightAt(last.date);
    rows.push({ n, r: r2, d: h.length > 1 ? r2 - r1 : null });
  }
  const total = S.workouts.reduce((x, w) => x + (w.volume || 0), 0);
  if (!rows.length) return '';
  rows.sort((x, y) => y.r - x.r);
  return `<h3 style="margin:14px 0 4px">Kraft im Verhältnis zum Körpergewicht</h3>
    <ul class="list">${rows.slice(0, 8).map((x) => `<li><div class="grow">${esc(x.n)}</div><b class="num">${fmt(x.r, 2)}× KG</b>
      <span class="small num ${x.d === null ? 'muted' : x.d > 0.005 ? 'good' : x.d < -0.005 ? 'warn' : 'muted'}" style="min-width:52px;text-align:right">${x.d === null ? '' : `${x.d > 0 ? '+' : ''}${fmt(x.d, 2)}`}</span></li>`).join('')}</ul>
    <p class="muted small">Geschätztes Maximum ÷ dein Gewicht. Steigt die Zahl beim Abnehmen, wirst du relativ stärker.</p>
    <div class="stats" style="margin-top:8px">${stat(`${fmt(total / 1000, total >= 10000 ? 0 : 1)} t`, 'insgesamt bewegt')}${stat(String(S.workouts.length), 'Trainings')}${stat(String(S.workouts.reduce((x, w) => x + w.exercises.reduce((y, e) => y + e.sets.filter((s) => s.pr).length, 0), 0)), 'Rekorde')}</div>`;
}
// Jahres-Übersicht: jedes Kästchen ein Tag
function yearHtml() {
  const today = dayKey(); const end = addDays(weekStart(today), 6); const start = addDays(weekStart(today), -52 * 7);
  const trained = new Set(S.workouts.map((w) => w.date));
  let svg = ''; const cs = 11; const gap = 2;
  for (let w = 0; w < 53; w++) for (let d = 0; d < 7; d++) {
    const k = addDays(start, w * 7 + d); if (k > today) continue;
    const food = dayEntries(k).length > 0 && dayTotals(k).kcal >= 800; const tr = trained.has(k);
    const col = tr && food ? 'var(--good)' : tr ? 'var(--sun)' : food ? 'color-mix(in srgb, var(--good) 35%, var(--card-2))' : 'var(--card-2)';
    svg += `<rect x="${w * (cs + gap)}" y="${d * (cs + gap)}" width="${cs}" height="${cs}" rx="2" fill="${col}"><title>${fmtDay(k)}</title></rect>`;
  }
  const W = 53 * (cs + gap); const H = 7 * (cs + gap);
  return `<div class="year-wrap"><svg class="year" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMinYMin meet">${svg}</svg></div>
    <p class="muted small" style="margin-top:6px"><span class="dot" style="background:var(--sun)"></span>Training <span class="dot" style="background:color-mix(in srgb, var(--good) 35%, var(--card-2))"></span>Essen erfasst <span class="dot" style="background:var(--good)"></span>beides</p>`;
}

function stalledInPlan(plan) { return plan ? plan.exercises.filter((e) => isStalled(e.name, e.reps)).map((e) => e.name) : []; }

// ---------------------------------------------------------------- Pausen-Timer
let timerEnd = 0; let timerDone = false; let audioCtx = null;
function unlockAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) { /* kein Audio */ }
}
function beep() {
  if (!audioCtx) return;
  [0, 0.25, 0.5].forEach((t) => {
    const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
    g.gain.setValueAtTime(0.25, audioCtx.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t + 0.2);
    o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.2);
  });
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}
function startTimer(sec = S.settings.restSec) { timerEnd = Date.now() + sec * 1000; timerDone = false; tickTimer(); }
function stopTimer() { timerEnd = 0; $('#timer').hidden = true; document.body.classList.remove('timer-on'); }
function tickTimer() {
  const el = $('#timer');
  if (!timerEnd) { el.hidden = true; return; }
  const left = Math.round((timerEnd - Date.now()) / 1000);
  el.hidden = false; document.body.classList.add('timer-on');
  el.classList.toggle('over', left <= 0);
  $('#timer-left').textContent = left > 0 ? `${Math.floor(left / 60)}:${pad(left % 60)}` : 'Los geht’s!';
  if (left <= 0 && !timerDone) { timerDone = true; beep(); }
  if (left < -6) stopTimer();
}
setInterval(() => {
  tickTimer();
  const el = $('#elapsed');
  if (el && S.active) el.textContent = fmtDuration(Date.now() - S.active.start);
}, 250);
function fmtDuration(ms) { const m = Math.floor(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${pad(m % 60)} min` : `${m} min`; }

// ---------------------------------------------------------------- Gewohnheiten
const activeHabits = () => HABIT_CATS.flatMap((c) => S.habits.filter((h) => h.active && h.cat === c));
const activeSupps = () => S.habits.filter((h) => h.active && h.cat === 'Supplemente');
const activeNonSupps = () => activeHabits().filter((h) => h.cat !== 'Supplemente');
// ---- Naschen: Budget, Heißhunger-Hilfe, Auslöser
const TREAT_RE = /fruchtgummi|gummib|goldb|haribo|schaumgummi|lakritz|marshmallow|schaumzucker|schoko|praline|mozartkugel|nougat|nutella|riegel(?!.*protein)|waffel|keks|biskuit|kuchen|torte|krapfen|strudel|golatsche|kaiserschmarrn|eis\b|speiseeis|chips|flips|salzstang|soletti|popcorn|bonbon|zuckerl|kaugummi(?!.*ohne)|smarties|m&m|snickers|mars\b|twix|kitkat|milka|manner|kinder|cola(?!.*zero|.*light)|limonade|eistee|energydrink/i;
const isTreatFood = (f) => !!f && TREAT_RE.test(`${f.name || ''} ${f.brand || ''}`) && !/protein|zero|light|ohne zucker/i.test(f.name || '');
// ---------------------------------------------------------------- Deine Muster (aus dem Verlauf)
const VEG_RE = /brokkoli|karfiol|blumenkohl|kaisergem|gemüse|tomate|paradeis|gurke|paprika|zucchini|salat|spinat|karotte|möhre|zwiebel|champignon|pilz|bohne|fisole|erbse|kraut|kürbis|lauch|sellerie|radieschen|romanesco|melanzani|aubergine|spargel|rucola|kohl|mangold|fenchel|rote rübe/i;
const NOT_VEG_RE = /chips|ketchup|ajvar|sauce|soße|dip|pesto|mark|knoblauchschinken|spätzle|kartoffelsalat|erdäpfelsalat|wurst|nudel|pizza|strudel|kuchen|chips/i;
function isVeg(e) { return VEG_RE.test(e.name || '') && !NOT_VEG_RE.test(e.name || ''); }
function patternStats(range) {
  const today = dayKey(); const from = addDays(today, -range);
  const days = Object.keys(S.diary).filter((k) => k < today && k >= from)
    .filter((k) => { const es = dayEntries(k).filter((e) => !e.planned); return es.length && es.reduce((x, e) => x + e.kcal, 0) >= 800 && fullDay(k); }).sort();
  if (days.length < 14) return null;
  const T = targets(); const wd = Array.from({ length: 7 }, () => ({ n: 0, k: 0 }));
  const foods = {}; const meals = {}; const treatMeal = {}; let kcal = 0; let p = 0; let pHit = 0; let over = 0; let treat = 0; let vegDays = 0; let veg3 = 0; const vegFoods = {};
  for (const k of days) {
    const es = dayEntries(k).filter((e) => !e.planned); const d = es.reduce((a, e) => ({ k: a.k + e.kcal, p: a.p + e.p }), { k: 0, p: 0 });
    const w = (keyToDate(k).getDay() + 6) % 7; wd[w].n++; wd[w].k += d.k;
    kcal += d.k; p += d.p; if (d.p >= T.protein * 0.9) pHit++; if (d.k > T.kcal + 100) over++;
    const vegEs = es.filter(isVeg); if (vegEs.length) vegDays++; if (new Set(vegEs.map((e) => e.meal)).size >= 2) veg3++;
    for (const e of vegEs) vegFoods[e.name] = (vegFoods[e.name] || 0) + 1;
    for (const e of es) {
      const f = foods[e.name] || (foods[e.name] = { name: e.name, kcal: 0, p: 0, n: 0, treat: false }); f.kcal += e.kcal; f.p += e.p; f.n++; f.treat = f.treat || !!e.treat;
      meals[e.meal] = (meals[e.meal] || 0) + e.kcal;
      if (e.treat) { treat += e.kcal; treatMeal[e.meal] = (treatMeal[e.meal] || 0) + e.kcal; }
    }
  }
  const n = days.length; const avg = kcal / n;
  const wdAvg = wd.map((x) => (x.n ? x.k / x.n : 0));
  const avgOf = (ix) => { const a = ix.filter((i) => wd[i].n); return a.length ? a.reduce((x, i) => x + wd[i].k, 0) / a.reduce((x, i) => x + wd[i].n, 0) : 0; };
  const fl = Object.values(foods);
  return { n, from: days[0], avg, avgP: p / n, veg: vegDays / n, veg2: veg3 / n, vegTop: Object.entries(vegFoods).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]), T, pHit: pHit / n, over: over / n, treatPerDay: treat / n, wdAvg,
    weekend: avgOf([4, 5, 6]) - avgOf([0, 1, 2, 3]),
    topKcal: [...fl].sort((a, b) => b.kcal - a.kcal).slice(0, 8), topP: [...fl].sort((a, b) => b.p - a.p).slice(0, 5),
    meals: MEALS.map(([id, l]) => ({ id, l, share: (meals[id] || 0) / kcal, perDay: (meals[id] || 0) / n })),
    treatMeal: Object.entries(treatMeal).sort((a, b) => b[1] - a[1])[0] };
}
function patternTips(st) {
  const tips = []; const WD = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  if (st.weekend > 200) tips.push(`Fr–So isst du im Schnitt <b>${fmt(st.weekend)} kcal mehr</b> als Mo–Do. Das sind ≈ ${fmt(st.weekend * 3 / 7700 * 52, 1)} kg Fett im Jahr. Plan das Wochenende vor (Morgen vorplanen) oder spar unter der Woche ein bisschen ein.`);
  const worst = st.wdAvg.indexOf(Math.max(...st.wdAvg));
  if (st.wdAvg[worst] > st.avg + 250 && !(st.weekend > 200 && worst >= 4)) tips.push(`Der <b>${WD[worst]}</b> ist dein schwierigster Tag (Ø ${fmt(st.wdAvg[worst])} kcal). Was ist da anders? Genau den Tag vorplanen.`);
  if (st.pHit < 0.6) {
    const ideas = st.topP.filter((f) => f.kcal > 0 && f.p * 4 / f.kcal > 0.3).slice(0, 3).map((f) => esc(f.name));
    tips.push(`Nur an <b>${fmt(st.pHit * 100)} %</b> der Tage hast du dein Eiweißziel (${st.T.protein} g) erreicht – Ø ${fmt(st.avgP)} g.${ideas.length ? ` Deine besten Eiweißquellen: ${ideas.join(', ')} – davon öfter.` : ''}`);
  }
  if (st.veg < 0.6) tips.push(`Gemüse nur an <b>${fmt(st.veg * 100)} %</b> der Tage${st.vegTop.length ? ` (meist ${st.vegTop.map(esc).join(', ')})` : ''}. Gemüse macht satt fast ohne kcal: 300 g Brokkoli ≈ 100 kcal. Einfachster Start: TK-Gemüse in die Pfanne zu Faschiertem oder Gnocchi, Paprika/Gurke zur Jause – Ideen unter <b>Für dich</b>.`);
  else if (st.veg2 < 0.4) tips.push(`An ${fmt(st.veg * 100)} % der Tage isst du Gemüse – meist aber nur zu einer Mahlzeit. Ziel ≈ 400 g am Tag: zur Jause Gemüse-Sticks dazu.`);
  const big = st.topKcal.find((f) => f.kcal / (st.avg * st.n) >= 0.04 && (f.treat || (f.kcal > 0 && f.p * 4 / f.kcal < 0.12)));
  if (big) tips.push(`<b>${esc(big.name)}</b> bringt dir ${fmt(big.kcal / st.n)} kcal pro Tag (${fmt(big.kcal / (st.avg * st.n) * 100)} % von allem) und wenig Eiweiß. Kleinere Portion oder seltener = einfachster Hebel.`);
  if (st.treatPerDay > snackBudget() && st.treatMeal) tips.push(`Naschen: Ø ${fmt(st.treatPerDay)} kcal/Tag, am meisten bei <b>${(MEALS.find((m) => m[0] === st.treatMeal[0]) || [, 'Snacks'])[1]}</b>. Genau dafür eine fixe Alternative bereitlegen.`);
  const dinner = st.meals.find((m) => m.id === 'dinner');
  if (dinner && dinner.share > 0.42) tips.push(`${fmt(dinner.share * 100)} % deiner Kalorien kommen am Abend. Ein eiweißreicheres Mittagessen macht den Abend leichter.`);
  if (!tips.length) tips.push('Kein klares Problem-Muster – du bist sehr gleichmäßig. Weiter so!');
  return tips.slice(0, 3);
}
// ---- Übersicht im Verlauf: Woche / Monat / Jahr, immer volle Tage bis gestern, verglichen mit dem Zeitraum davor
let ovTab = 'week'; const OV_DAYS = { week: 7, month: 30, year: 365 };
function periodStats(from, to, withHabits) {
  const T = targets(S.profile, currentWeight(), null); const days = []; for (let k = from; k <= to; k = addDays(k, 1)) days.push(k);
  let n = 0; let kcal = 0; let p = 0; let bal = 0; let hN = 0; let hD = 0; const hs = withHabits ? activeHabits().filter((h) => h.type !== 'auto') : [];
  for (const k of days) {
    const d = dayTotals(k); if (fullDay(k)) { n++; kcal += d.kcal; p += d.p; bal += d.kcal - dayExpenditure(k).kcal; }
    for (const h of hs) { const done = habitDone(h, k); if (done || suppDue(h, k)) { hN++; if (done) hD++; } }   // Ruhetage laut Rhythmus zählen nicht mit
  }
  const tr = weightTrend(); const before = tr.filter((w) => w.date <= to); const last = before[before.length - 1]; const first = before.filter((w) => w.date <= from).pop() || before.find((w) => w.date > from);
  const wos = S.workouts.filter((w) => w.date >= from && w.date <= to); const aus = (S.extra || []).filter((x) => x.date >= from && x.date <= to && x.kind !== 'probe').reduce((a, x) => a + x.sec / 60, 0); const mob = (S.mobility || []).filter((m) => m.date >= from && m.date <= to && m.kind !== 'vor').length;
  return { days, n, T, kcal: n ? kcal / n : null, p: n ? p / n : null, bal, hab: hN ? Math.round(hD / hN * 100) : null, wt: last && first && last.date > first.date && last.date >= from ? last.trend - first.trend : null,
    mob, aus, trainings: wos.length, sets: wos.reduce((x, w) => x + w.exercises.reduce((y, e) => y + e.sets.filter((z) => z.done).length, 0), 0), prs: wos.reduce((x, w) => x + w.exercises.reduce((y, e) => y + e.sets.filter((z) => z.pr).length, 0), 0) };
}
function overviewCard() {
  const len = OV_DAYS[ovTab]; const to = addDays(dayKey(), -1); const from = addDays(to, 1 - len);
  const now = periodStats(from, to, ovTab !== 'year'); const prev = periodStats(addDays(from, -len), addDays(from, -1), ovTab !== 'year'); const T = now.T;
  const row = (label, a, b, d, unit, better) => {
    if (a === null) return '';
    const diff = b === null ? null : a - b; const flat = diff === null || Math.abs(diff) < 0.5 / 10 ** d;
    return `<li><div class="grow">${label}</div><b class="num">${fmt(a, d)}${unit}</b><span class="small num ${flat || !better ? 'muted' : (diff > 0) === (better === 'up') ? 'good' : 'warn'}" style="min-width:58px;text-align:right">${diff === null ? '' : flat ? '±0' : `${diff > 0 ? '+' : ''}${fmt(diff, d)}`}</span></li>`;
  };
  const span = { week: 'Woche davor', month: 'Monat davor', year: 'Jahr davor' }[ovTab]; const has = prev.n >= Math.min(3, len);
  const sport = now.trainings || prev.trainings;
  const rows = [row('Ø kcal', now.kcal, has ? prev.kcal : null, 0, '', inDeficit() ? 'down' : ''), row('Ø Eiweiß', now.p, has ? prev.p : null, 0, ' g', 'up'), row('Gewohnheiten', now.hab, has ? prev.hab : null, 0, ' %', 'up'),
    sport ? row('Trainings', now.trainings, prev.trainings, 0, '', 'up') + row('Sätze', now.sets, prev.sets, 0, '', 'up') + row('Rekorde', now.prs, prev.prs, 0, '', 'up') : '', now.aus || prev.aus ? row('Ausdauer', now.aus, prev.aus, 0, ' Min.', 'up') : '', now.mob || prev.mob ? row('Mobility', now.mob, prev.mob, 0, '', 'up') : ''].join('');
  const st = ovTab === 'week' ? null : patternStats(len);
  return `<div class="card" id="overview"><h2>Übersicht</h2>
    <div class="chips">${[['week', 'Woche'], ['month', 'Monat'], ['year', 'Jahr']].map(([v, l]) => `<button class="chip ${ovTab === v ? 'on' : ''}" data-action="ov-tab" data-v="${v}">${l}</button>`).join('')}</div>
    <p class="muted small" style="margin:8px 0">Letzte ${len} volle Tage bis gestern · ${now.n} erfasst</p>
    ${ovTab === 'week' ? kcalBars(now.days, T.kcal) : ovTab === 'year' ? yearHtml() : ''}
    ${now.n ? `<div class="stats" style="margin:10px 0">${stat(now.wt === null ? '–' : `${now.wt > 0 ? '+' : ''}${fmt(now.wt, 1)}`, 'kg Gewicht')}
      ${ovTab === 'year' ? '' : stat(`${now.bal > 0 ? '+' : ''}${fmt(now.bal)}`, 'kcal Bilanz') + stat(`${now.bal > 0 ? '+' : '-'}${fmt(Math.abs(now.bal) / 7700, 1)}`, 'kg Fett ca.')}</div>
      <ul class="list">${rows}</ul><p class="muted small" style="margin:6px 0 0">${has ? `Rechts: Unterschied zum ${span}`.replace('zum Woche', 'zur Woche') + '. ' : ''}Ziel: ${fmt(T.kcal)} kcal, ${T.protein} g Eiweiß.</p>` : '<div class="empty small">In diesem Zeitraum ist noch kein ganzer Tag eingetragen.</div>'}
    ${ovTab === 'week' ? '' : patternsHtml(st)}</div>`;
}
function patternsHtml(st) {
  if (!st) return '<p class="muted small" style="margin-top:10px">Ab 14 erfassten Tagen in diesem Zeitraum siehst du hier deine Muster und Tipps.</p>';
  const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']; const mx = Math.max(...st.wdAvg) || 1; const mn = Math.min(...st.wdAvg.filter((v) => v)) * 0.8;
  const bars = st.wdAvg.map((v, i) => `<div class="pat-col"><div class="pat-bar"><i style="height:${v ? Math.max(8, Math.round((v - mn) / (mx - mn || 1) * 100)) : 0}%;background:${v > st.T.kcal + 100 ? 'var(--sun)' : 'var(--accent)'}"></i></div><span>${WD[i]}</span><small class="num">${v ? (v / 1000).toFixed(1).replace('.', ',') + 'k' : '–'}</small></div>`).join('');
  const top = st.topKcal.map((f) => `<li><span>${esc(f.name)}${f.treat ? ' <span class="muted small">Naschen</span>' : ''}</span><span class="num muted">${fmt(f.kcal / st.n)} kcal/Tag</span></li>`).join('');
  return `<h3 style="margin-top:14px">Was du daraus machen kannst</h3>${patternTips(st).map((t) => `<div class="hint" style="margin:6px 0">${t}</div>`).join('')}
    <details class="stock-box" id="patterns"><summary>Wochentage & Kalorienquellen</summary>
    <div class="stats" style="margin-top:8px">${stat(fmt(st.pHit * 100) + ' %', 'Tage Eiweiß erreicht')}${stat(fmt(st.over * 100) + ' %', 'Tage über Ziel')}${stat(fmt(st.veg * 100) + ' %', 'Tage mit Gemüse')}</div>
    <h3 style="margin-top:14px">Kalorien nach Wochentag</h3><div class="pat-week">${bars}</div>
    <p class="muted small">Gelb = über deinem heutigen Ziel (${fmt(st.T.kcal)} kcal). Balken zeigen die Unterschiede vergrößert.</p>
    <h3 style="margin-top:14px">Größte Kalorienquellen</h3><ol class="pat-top">${top}</ol></details>`;
}

// ---------------------------------------------------------------- Benachrichtigungen
// [id, Name, Uhrzeit, ab Werk an, Wochentage (0 = So) oder null = täglich]
// Trainingstage nach deinem Wochenziel
const TRAIN_DAYS = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
const trainDays = () => TRAIN_DAYS[(S.profile || {}).trainDays] || TRAIN_DAYS[3];
const remindName = (id, name) => (id === 'train' ? `Training (${trainDays().map((d) => ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d]).join(', ')})` : name);
const REMIND = [['supps', 'Supplemente', '08:00', true, null], ['food', 'Essen eintragen', '20:00', true, null],
  ['train', 'Training', '17:00', true, null], ['weigh', 'Wiegen', '07:00', false, null]];
function remindOf(id) { const r = REMIND.find((x) => x[0] === id); return { on: r[3], at: r[2], ...((S.settings.remind || {})[id] || {}) }; }
// Text der Erinnerung oder '' = an diesem Tag nicht nötig (schon erledigt, Pause, Ruhetag)
function remindText(id, k) {
  if (id === 'supps') { const n = activeSupps().filter((h) => suppDue(h, k) && !habitDone(h, k)).length; return n ? (n === 1 ? 'Eines ist heute noch offen.' : `${n} sind heute noch offen.`) : ''; }
  if (id === 'food') { const n = dayEntries(k).length; return n && dayEntries(k).some((e) => e.meal === 'dinner') ? '' : n ? 'Das Abendessen fehlt noch.' : 'Heute ist noch nichts eingetragen.'; }
  if (id === 'train') { const ws = weekStart(k); const n = S.workouts.filter((w) => w.date >= ws && w.date <= k).length; return isPreg() || S.active || S.workouts.some((w) => w.date === k) || n >= trainGoal() ? '' : 'Heute ist Trainingstag.'; }
  return S.weights.some((w) => w.date === k) ? '' : 'Kurz auf die Waage, am besten vor dem Frühstück.';
}
function remindList() {
  const out = [];
  for (let i = 0; i < 14; i++) {
    const k = addDays(dayKey(), i); if (pauseOn(k)) continue;
    for (const [id, name, , , fix] of REMIND) {
      const days = id === 'train' ? trainDays() : fix;
      const r = remindOf(id); if (!r.on || !/^\d\d:\d\d$/.test(r.at) || (days && !days.includes(keyToDate(k).getDay()))) continue;
      const text = remindText(id, k); const [h, m] = r.at.split(':').map(Number); const d = keyToDate(k); d.setHours(h, m);
      if (text) out.push({ t: d.getTime(), titel: name.replace(/ \(.*/, ''), text });
    }
  }
  return out;
}
function remindCard() {
  if (!melder || !melder.eingerichtet()) return '';
  const on = melder.an();
  return `<div class="card" id="remind-card"><h2>Benachrichtigungen</h2>
    ${!melder.kann() ? '<p class="small muted">Am iPhone: Ideal über „Teilen“ zum Home-Bildschirm legen und von dort öffnen (ab iOS 16.4).</p>' : `
    <p class="small muted">${on ? 'Kommen auch, wenn die App zu ist, und nur, wenn noch etwas offen ist. In der Urlaubs- oder Krankpause ist Ruhe. Öffnest du Ideal zwei Wochen nicht, hören sie auf.' : 'Ideal erinnert dich, auch wenn die App zu ist.'}</p>
    ${on ? `<ul class="list">${REMIND.map(([id, n]) => { const r = remindOf(id); const name = remindName(id, n); return `<li><label class="switch"><input type="checkbox" data-bind="remind-on" data-id="${id}" ${r.on ? 'checked' : ''} aria-label="${name}"><span></span></label><div class="grow">${name}</div><input type="time" class="remind-at" data-bind="remind-at" data-id="${id}" value="${r.at}" aria-label="Uhrzeit ${name}"></li>`; }).join('')}</ul>` : ''}
    <button class="block${on ? ' ghost' : ' primary'}" style="margin-top:8px" data-action="${on ? 'remind-off' : 'remind-start'}">${on ? 'Ausschalten' : 'Einschalten'}</button>`}</div>`;
}

// ---------------------------------------------------------------- Backup-Erinnerung
function backupDue() {
  const st = S.settings || {}; const today = dayKey();
  if (Object.keys(S.diary).length < 7) return false;
  if (st.backupSnooze && st.backupSnooze > today) return false;
  return !st.lastBackup || daysBetween(st.lastBackup, today) >= 7;
}
function backupHint() {
  if (!backupDue()) return '';
  const last = S.settings.lastBackup;
  return `<div class="card flat backup-hint"><b>Zeit für ein Backup</b>
    <p class="small muted" style="margin:4px 0 8px">${last ? `Letztes Backup vor ${daysBetween(last, dayKey())} Tagen.` : 'Noch kein Backup gemacht.'} Deine ${Object.keys(S.diary).length} Tage liegen nur auf diesem iPhone – sichere sie in iCloud Drive (Teilen → In Dateien sichern).</p>
    <div class="btns"><button class="primary sm" data-action="export">Jetzt sichern</button><button class="sm" data-action="backup-later">Später</button></div></div>`;
}

// ---------------------------------------------------------------- „Heute“ anpassen: Reihenfolge, An/Aus/Auto, Zeilen der Tageskarte
// [id, Name, Modul-Schalter (für „Aus“), hat Auto-Modus]
const DASH_BLOCKS = [['quote', 'Spruch des Tages', 'quote', false], ['day', 'Tageskarte (Ring & Makros)', null, false],
  ['suggest', 'Was soll ich essen?', 'suggest', false], ['supps', 'Supplemente', 'supps', false], ['habits', 'Gewohnheiten', 'habits', false],
  ['training', 'Training', 'trainingCard', true], ['morning', 'Morgen-Check', 'morning', true],
  ['week', 'Woche vs. Woche', 'report', true]];
const DASH_AUTO = { training: 'wenn du trainierst', morning: 'wenn du trainierst', week: 'Sonntag & Montag' };
const DASH_ROWS = [['steps', 'Schritte'], ['snack', 'Naschen'], ['weight', 'Gewicht'], ['goal', 'Ziel & Prognose'], ['details', 'Verbrauch & Bilanz immer aufgeklappt']];
const DASH_PRESETS = [
  ['cut', 'Abnehmen', { order: ['quote', 'day', 'suggest', 'supps', 'habits', 'week', 'training', 'morning'], vis: {}, rows: {} }],
  ['train', 'Training', { order: ['day', 'training', 'morning', 'supps', 'suggest', 'habits', 'week', 'quote'], vis: { training: 'on', morning: 'on' }, rows: {} }],
  ['health', 'Gesund bleiben', { order: ['day', 'habits', 'supps', 'suggest', 'week', 'quote', 'training', 'morning'], vis: {}, rows: { goal: false } }],
  ['minimal', 'Minimal', { order: ['day', 'supps', 'habits', 'suggest', 'quote', 'training', 'morning', 'week'], vis: { quote: 'off', suggest: 'off', habits: 'off', morning: 'off', week: 'off' }, rows: { snack: false } }],
];
function dashCfg() { S.settings.dash = S.settings.dash || {}; return S.settings.dash; }
function dashOrder() {
  const o = (S.settings.dash && S.settings.dash.order) || []; const all = DASH_BLOCKS.map((b) => b[0]);
  return [...o.filter((id) => all.includes(id)), ...all.filter((id) => !o.includes(id))];
}
function dashVis(id) {
  const b = DASH_BLOCKS.find((x) => x[0] === id); if (!b) return 'off';
  if (b[2] && !mod(b[2])) return 'off';
  return ((S.settings.dash || {}).vis || {})[id] || (b[3] ? 'auto' : 'on');
}
function dashShown(id, isToday) {
  if (id === 'day') return true;
  const v = dashVis(id); if (v === 'off') return false;
  if (!isToday) return id === 'supps' || id === 'habits';            // frühere Tage: nur Abhaken nachtragen
  if (v === 'on') return true;
  if (id === 'training') return !!S.active || S.workouts.some((w) => w.date >= addDays(dayKey(), -21));
  if (id === 'morning') return !!S.active || S.workouts.some((w) => w.date >= addDays(dayKey(), -14));
  if (id === 'week') return [0, 1].includes(new Date().getDay());
  return true;
}
function dashRow(id) { if (id === 'snack') return mod('snack'); const r = (S.settings.dash || {}).rows || {}; return id === 'details' ? !!r.details : r[id] !== false; }
function setDashVis(id, v) {
  const b = DASH_BLOCKS.find((x) => x[0] === id); const c = dashCfg(); c.vis = c.vis || {};
  S.settings.mods = S.settings.mods || {};
  if (b[2]) { if (v === 'off') S.settings.mods[b[2]] = true; else delete S.settings.mods[b[2]]; }
  if (v === 'off' || v === (b[3] ? 'auto' : 'on')) delete c.vis[id]; else c.vis[id] = v;
}
function openDash() {
  const order = dashOrder();
  openSheet(`<h2>„Heute“ anpassen</h2>
    <p class="small muted">Was dir wichtig ist, nach oben. Ausgeblendetes wird nicht gelöscht.</p>
    <div class="chips">${DASH_PRESETS.map(([id, l]) => `<button class="chip ${(S.settings.dash || {}).preset === id ? 'on' : ''}" data-action="dash-preset" data-id="${id}">${l}</button>`).join('')}</div>
    <h3 style="margin-top:14px">Karten</h3>
    <ul class="list dash-list">${order.map((id, i) => { const [, label, , auto] = DASH_BLOCKS.find((b) => b[0] === id); const v = dashVis(id);
      const opts = id === 'day' ? [] : auto ? [['auto', 'Auto'], ['on', 'Immer'], ['off', 'Aus']] : [['on', 'An'], ['off', 'Aus']];
      return `<li data-id="${id}"><div class="grow"><div class="title">${label}</div>${auto ? `<div class="sub">Auto: ${DASH_AUTO[id]}</div>` : id === 'day' ? '<div class="sub">immer da</div>' : ''}
        ${opts.length ? `<div class="seg mini">${opts.map(([o, l]) => `<button class="${v === o ? 'on' : ''}" data-action="dash-vis" data-id="${id}" data-v="${o}">${l}</button>`).join('')}</div>` : ''}</div>
        <div class="dash-move"><button class="ghost sm" data-action="dash-move" data-id="${id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="nach oben">↑</button>
        <button class="ghost sm" data-action="dash-move" data-id="${id}" data-d="1" ${i === order.length - 1 ? 'disabled' : ''} aria-label="nach unten">↓</button></div></li>`; }).join('')}</ul>
    <h3 style="margin-top:14px">In der Tageskarte</h3>
    <ul class="list">${DASH_ROWS.map(([id, l]) => `<li><label class="switch"><input type="checkbox" data-bind="dash-row" data-id="${id}" ${dashRow(id) ? 'checked' : ''}><span></span></label><div class="grow">${l}</div></li>`).join('')}</ul>
    <button class="ghost block" style="margin-top:10px" data-action="dash-reset">Auf Standard zurücksetzen</button>`);
}

const MODULES = [['quote', 'Spruch des Tages'], ['checkin', 'Wochen-Check-in'], ['morning', 'Morgen-Check'],
  ['snack', 'Naschen & Heißhunger'], ['suggest', 'Was soll ich essen?'], ['supps', 'Supplemente'], ['habits', 'Gewohnheiten'],
  ['coach', 'Coach im Training'], ['trainingCard', 'Training auf „Heute“'], ['report', 'Woche vs. Woche (Heute)'], ['overview', 'Übersicht im Verlauf'], ['micro', 'Mikronährstoffe'], ['muscles', 'Muskelkarte'], ['craving', 'Nasch-Muster'], ['measures', 'Körpermaße'], ['photos', 'Fortschrittsfotos']];
function mod(id) { return !((S.settings && S.settings.mods) || {})[id]; }
function snackBudget() { return S.settings && S.settings.snackBudget !== undefined ? S.settings.snackBudget : 150; }
function treatKcal(k) { return dayEntries(k).filter((e) => e.treat).reduce((x, e) => x + e.kcal, 0); }
const TRIGGERS = [['stress', 'Stress'], ['bored', 'Langeweile'], ['tired', 'Müde'], ['hungry', 'Hunger'], ['social', 'Gesellschaft'], ['reward', 'Belohnung'], ['tv', 'Abend/TV'], ['habit', 'Gewohnheit']];
function habitRaw(h, k) { return (S.habitLog[k] || {})[h.id]; }
function habitValue(h, k) {
  if (h.id === 'nosweets' && snackBudget() > 0 && dayEntries(k).length && habitRaw(h, k) === undefined) return treatKcal(k) <= snackBudget();
  if (h.type === 'auto') {
    const d = dayTotals(k);
    if (h.auto === 'protein') return d.p;
    if (h.auto === 'kcal') return d.kcal;
    if (h.auto === 'weight') return S.weights.some((w) => w.date === k);
    if (h.auto === 'logged') return dayEntries(k).length;
  }
  const v = habitRaw(h, k);
  return h.type === 'check' ? !!v : num(v);
}
function habitDone(h, k) {
  if (h.always && h.type === 'check' && (!h.alwaysSince || k >= h.alwaysSince)) return true;   // dauerhafte Antwort, z. B. „Ich rauche nicht“
  const v = habitValue(h, k);
  if (h.type === 'check') return v;
  if (h.type === 'auto') {
    if (!S.profile) return false;
    const T = targets(S.profile, currentWeight(), k);   // Ziel des jeweiligen Tages (Extra-Tag, Diät-Pause)
    if (h.auto === 'protein') return v >= T.protein * 0.95;
    if (h.auto === 'kcal') return dayEntries(k).length > 0 && v >= T.kcal * 0.75 && v <= T.kcal * 1.05;
    return !!v;
  }
  return v >= (h.goal || 1);
}
// Urlaubs-/Krankheitsmodus: pausierte Tage unterbrechen keine Serie
// Diät-Pause: geplante Phase auf Erhaltungskalorien (z. B. rund um die Geburt), danach automatisch wieder Defizit
// ---------------------------------------------------------------- Wochenkonto (nur im Essen-Bereich)
// Woche Mo–So als Ganzes: ein Extra-Tag (z. B. Samstag +500) wird auf die übrigen Tage ab Planung verteilt.
function weekShift(k) {
  const pl = typeof S !== 'undefined' && S && S.weekPlan;
  if (!pl || weekStart(k) !== pl.ws) return 0;
  if (k === pl.day) return pl.extra;
  const others = []; for (let x = pl.from; x <= addDays(pl.ws, 6); x = addDays(x, 1)) if (x !== pl.day && !dietBreakOn(x)) others.push(x);
  return others.includes(k) ? -Math.round(pl.extra / others.length / 10) * 10 : 0;
}
const WD_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
function weekAccount(k = dayKey()) {
  const ws = weekStart(k); const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const tgt = (x) => targets(S.profile, currentWeight(), x).kcal;
  const budget = days.reduce((a, x) => a + tgt(x), 0);
  const past = days.filter((x) => x < dayKey());
  const pastPlan = past.reduce((a, x) => a + tgt(x), 0);
  // vergessene oder nur halb erfasste Tage (unter 800 kcal) zählen mit dem Tagesziel, sonst entstünde ein falscher Puffer
  const missing = past.filter((x) => !fullDay(x));
  const pastEaten = past.reduce((a, x) => a + (missing.includes(x) ? tgt(x) : dayTotals(x).kcal), 0);
  const todayIn = days.includes(dayKey());
  const eatenToday = todayIn ? dayTotals(dayKey()).kcal : 0;
  const rest = days.filter((x) => x >= dayKey());
  const restBudget = budget - pastEaten - eatenToday;
  return { ws, days, budget, past, missing, pastPlan, pastEaten, puffer: pastPlan - pastEaten, rest, restBudget, eaten: pastEaten + eatenToday, tgt };
}
// Was die anderen Tage wirklich einsparen: unter die Untergrenze geht es nicht
function weekPlanText(a, pl) {
  const base = targets(S.profile, currentWeight(), null).kcal; const cut = a.days.filter((x) => x !== pl.day && weekShift(x) < 0).map((x) => base - a.tgt(x));
  const max = Math.max(0, ...cut); const open = pl.extra - cut.reduce((x, y) => x + y, 0);
  if (!cut.length || !max) return 'kommt zu deiner Woche dazu';
  return `dafür an ${cut.length === 1 ? 'einem anderen Tag' : 'den anderen Tagen je'} ${fmt(max)} kcal weniger${open > 60 ? `. Mehr einsparen wäre zu wenig Essen, ${fmt(Math.round(open / 10) * 10)} kcal bleiben extra` : ''}`;
}
function weekAccountCard(k) {
  if (weekStart(k) !== weekStart(dayKey())) return '';   // nur für die laufende Woche
  const a = weekAccount(k); const pl = S.weekPlan && S.weekPlan.ws === a.ws ? S.weekPlan : null;
  const pct = Math.min(100, (a.eaten / a.budget) * 100);
  const futureDays = a.days.filter((x) => x > dayKey());
  return `<div class="card" id="week-account"><div class="row between"><h2>Wochenkonto</h2><span class="muted small">${fmtDay(a.ws)} – ${fmtDay(a.days[6])}</span></div>
    <div class="track" style="margin:6px 0"><div class="fill" style="width:${pct}%;background:var(--good)"></div></div>
    <p class="small" style="margin:0"><b>${fmt(a.eaten)}</b> von ${fmt(a.budget)} kcal${a.past.length > a.missing.length ? ` · bis gestern ${a.puffer >= 0 ? `<b class="good">${fmt(a.puffer)} kcal Puffer</b>` : `<b class="warn">${fmt(-a.puffer)} kcal drüber</b>`}` : ''}</p>
    <p class="small muted" style="margin:4px 0 0">Rest der Woche: ${fmt(Math.max(0, a.restBudget))} kcal für ${a.rest.length} ${a.rest.length === 1 ? 'Tag' : 'Tage'}${a.rest.length ? ` (Ø ${fmt(Math.max(0, a.restBudget) / a.rest.length)})` : ''}</p>
    ${a.missing.length ? `<p class="small muted" style="margin:4px 0 0">${a.missing.map((x) => WD_SHORT[a.days.indexOf(x)]).join(', ')} nicht vollständig erfasst – mit dem Tagesziel gerechnet.</p>` : ''}
    <div class="wk-days">${a.days.map((x, i) => { const t = a.tgt(x); const e = dayTotals(x).kcal; const cls = x < dayKey() ? (e && e <= t + 50 ? 'ok' : e ? 'over' : '') : x === dayKey() ? 'today' : '';
      return `<div class="${cls} ${pl && pl.day === x ? 'extra' : ''}"><span>${WD_SHORT[i]}</span><b class="num">${fmt(x <= dayKey() && e ? e : t)}</b></div>`; }).join('')}</div>
    ${pl ? `<div class="row between" style="margin-top:8px"><span class="small"><b>${WD_SHORT[a.days.indexOf(pl.day)]} +${fmt(pl.extra)} kcal</b> · ${weekPlanText(a, pl)}</span>
        <button class="ghost sm" data-action="week-plan-del" aria-label="Extra-Tag löschen">✕</button></div>`
      : futureDays.length ? `<p class="small" style="margin:10px 0 4px">Mehr für einen Tag einplanen (z. B. Essen mit Freunden):</p>
      <div class="chips">${futureDays.map((x) => `<button class="chip ${weekPick === x ? 'on' : ''}" data-action="week-day" data-k="${x}">${WD_SHORT[a.days.indexOf(x)]}</button>`).join('')}</div>
      ${weekPick && futureDays.includes(weekPick) ? `<div class="chips">${[300, 500, 800].map((v) => `<button class="chip" data-action="week-plan" data-v="${v}">+${v} kcal</button>`).join('')}</div>` : ''}` : ''}
  </div>`;
}
let weekPick = null;
function dietBreakOn(k) { return ((typeof S !== 'undefined' && S && S.dietBreaks) || []).find((b) => k >= b.from && k <= b.to) || null; }
function dietWeeksSinceBreak() {
  const first = [...S.weights].map((w) => w.date).sort()[0]; if (!first || !inDeficit()) return 0;
  const last = (S.dietBreaks || []).filter((b) => b.to < dayKey()).map((b) => b.to).sort().pop();
  return Math.floor(daysBetween(last && last > first ? last : first, dayKey()) / 7);
}
function dietBreakBanner() {
  const b = dietBreakOn(dayKey());
  if (b) {
    const T = targets(); const left = daysBetween(dayKey(), b.to);
    return `<div class="card checkin"><div class="row between"><h2>Diät-Pause</h2><span class="muted small">bis ${fmtDay(b.to)}</span></div>
      <p class="small">Heute auf <b>Erhaltung: ${fmt(T.kcal)} kcal</b> – Eiweiß bleibt bei <b>${fmt(T.protein)} g</b>, damit die Muskeln bleiben. Gewicht darf leicht schwanken (Wasser, Glykogen) – das ist kein Rückschritt.</p>
      ${left <= 2 ? `<p class="small">Ab ${fmtDay(addDays(b.to, 1))} geht's automatisch wieder ins Defizit.</p>` : ''}
      <button class="sm" data-action="break-end">Pause jetzt beenden</button></div>`;
  }
  const next = (S.dietBreaks || []).filter((x) => x.from > dayKey()).sort((a, c) => a.from.localeCompare(c.from))[0];
  if (next && daysBetween(dayKey(), next.from) <= 3) return `<div class="hint">Ab ${fmtDay(next.from)} beginnt deine geplante Diät-Pause (Erhaltung bis ${fmtDay(next.to)}).</div>`;
  return '';
}
function pauseOn(k) { return (S.pauses || []).find((p) => k >= p.from && k <= p.to) || null; }
function habitStreak(h) {
  let k = dayKey(); let n = 0; let guard = 0;
  const sup = h.cat === 'Supplemente';
  if (sup && h.need) return 0;
  if (!habitDone(h, k)) k = addDays(k, -1);
  while (guard++ < 3650) {
    if (habitDone(h, k)) n++;
    else if (sup && !suppDue(h, k)) { /* Ruhetag laut Rhythmus */ }
    else if (!pauseOn(k)) break;
    k = addDays(k, -1);
  }
  return n;
}
function setHabit(h, k, v) {
  if (!S.habitLog[k]) S.habitLog[k] = {};
  if (v === false || v === 0 || v === '' || v == null) delete S.habitLog[k][h.id]; else S.habitLog[k][h.id] = v;
  save();
}
function habitStatus(h, k) {
  if (h.id === 'nosweets' && snackBudget() > 0 && habitRaw(h, k) === undefined) return `${fmt(treatKcal(k))} / ${fmt(snackBudget())} kcal Budget`;
  const v = habitValue(h, k);
  if (h.type === 'check') return v ? 'erledigt' : 'offen';
  if (h.type === 'count' || h.type === 'number') return `${fmt(v)} / ${fmt(h.goal)} ${esc(h.unit || '')}`;
  if (!S.profile) return '';
  const T = targets();
  if (h.auto === 'protein') return `${fmt(v)} / ${T.protein} g`;
  if (h.auto === 'kcal') return dayEntries(k).length ? `${fmt(v)} / ${fmt(T.kcal)} kcal` : 'noch nichts eingetragen';
  if (h.auto === 'weight') return v ? 'erledigt' : 'noch nicht gewogen';
  return v ? `${v} Einträge` : 'offen';
}
function habitTiles(k) {
  const list = activeNonSupps();
  if (!list.length) return '<div class="empty small">Keine Gewohnheiten aktiv.</div>';
  return `<div class="habits">${list.map((h) => {
    const done = habitDone(h, k); const st = habitStreak(h);
    return `<div class="habit ${done ? 'done' : ''}" data-action="habit" data-id="${h.id}" role="button" tabindex="0">
      <div class="grow"><div class="hn">${esc(h.name)}</div><div class="hs">${habitStatus(h, k)}</div></div>
      ${h.type === 'count' && habitValue(h, k) > 0 ? `<button class="minus" data-action="habit-minus" data-id="${h.id}" aria-label="minus eins">−</button>` : ''}
      ${st >= 2 ? `<span class="streak">${st} Tage</span>` : ''}
    </div>`;
  }).join('')}</div>`;
}
// Einnahmezeit & Verträglichkeit: wann was am besten wirkt und was sich gegenseitig stört
const SUPP_TIMES = [['morning', 'Früh'], ['noon', 'Mittag'], ['evening', 'Abend'], ['bed', 'Vor dem Schlafen'], ['flex', 'Egal wann']];
const SUPP_INFO = {
  d3k2: { slot: 'morning', how: 'zu einer Mahlzeit mit etwas Fett (fettlöslich)', re: /vitamin d|d3/i },
  vitd: { slot: 'morning', how: 'zu einer Mahlzeit mit etwas Fett (fettlöslich)', re: /vitamin d|d3/i },
  omega3: { slot: 'noon', how: 'zum Essen – weniger Aufstoßen, bessere Aufnahme', re: /omega|fischöl|algenöl|dha|epa/i },
  q10: { slot: 'morning', how: 'zu einer Mahlzeit mit Fett', re: /q10|coenzym/i },
  folat: { slot: 'morning', how: 'egal ob mit oder ohne Essen – am besten jeden Tag gleich', re: /fols|folat/i },
  b12: { slot: 'morning', how: 'morgens, mit oder ohne Essen', re: /b12|b-12|cobalamin/i },
  vitb: { slot: 'morning', how: 'morgens zum Frühstück (kann wach machen)', re: /vitamin b\b|b-komplex|b komplex/i },
  multi: { slot: 'morning', how: 'zum Frühstück oder Mittagessen', re: /multi/i },
  iodine: { slot: 'morning', how: 'morgens, mit oder ohne Essen', re: /jod/i },
  selen: { slot: 'morning', how: 'zum Frühstück', re: /selen/i },
  carnitin: { slot: 'morning', how: 'zu einer Mahlzeit mit Kohlenhydraten', re: /carnitin/i },
  iron: { slot: 'morning', how: 'nüchtern oder mit Vitamin C (z. B. Orangensaft) – nicht mit Kaffee, Tee oder Milch', re: /eisen|iron/i },
  zinc: { slot: 'noon', how: 'zum Essen (nüchtern wird manchen übel) – nicht gleichzeitig mit Eisen oder Kalzium', re: /zink|zinc/i },
  calcium: { slot: 'evening', how: 'zum Essen, max. 500 mg auf einmal – Abstand zu Eisen und Zink', re: /kalzium|calcium/i },
  magnesium: { slot: 'bed', how: 'abends – entspannt die Muskeln; bei Durchfall Dosis teilen', re: /magnes/i },
  creatine: { slot: 'flex', how: 'jeden Tag, Zeitpunkt egal – wichtig ist die Regelmäßigkeit', re: /kreatin|creatin/i },
  shake: { slot: 'flex', how: 'wenn dir Eiweiß fehlt – z. B. nach dem Training oder als Snack', re: /shake|whey|protein|casein/i },
};
// [a, b, Hinweis, stark?] – stark = deutlich weniger Aufnahme, sonst nur bei hohen Dosen
const SUPP_CONFLICTS = [
  ['iron', 'calcium', 'Kalzium bremst die Eisenaufnahme stark – mind. 2 Stunden Abstand.', true],
  ['iron', 'zinc', 'Eisen und Zink konkurrieren um die Aufnahme – besser getrennt.', true],
  ['iron', 'magnesium', 'Magnesium kann die Eisenaufnahme bremsen – besser getrennt.', false],
  ['calcium', 'zinc', 'Viel Kalzium bremst Zink – besser getrennt.', false],
  ['zinc', 'magnesium', 'Bei üblichen Dosen kaum ein Problem; nur hoch dosiert stören sie sich. Getrennt ist es auf jeden Fall gut.', false],
];
const SUPP_ALT = { iron: ['morning'], calcium: ['evening', 'noon'], zinc: ['noon', 'evening'], magnesium: ['bed', 'evening'] };
function suppKey(h) { if (SUPP_INFO[h.id]) return h.id; const n = h.name || ''; return Object.keys(SUPP_INFO).find((k) => SUPP_INFO[k].re.test(n)) || null; }
function suppSlot(h) { const k = suppKey(h); return h.time || (k && SUPP_INFO[k].slot) || 'morning'; }
// Rhythmus: h.every = n (alle n Tage ab h.start), h.days = [0..6] (Mo=0), h.need = bei Bedarf. Ohne Angabe täglich.
const wdIdx = (k) => (keyToDate(k).getDay() + 6) % 7;
function suppRhythm(h) {
  if (h.need) return 'need';
  if (Array.isArray(h.days) && h.days.length && h.days.length < 7) return 'days';
  return h.every > 1 ? 'every' : 'daily';
}
function suppDue(h, k) {
  const r = suppRhythm(h);
  if (r === 'need') return false;
  if (r === 'days') return h.days.includes(wdIdx(k));
  if (r === 'every') { const d = daysBetween(h.start || k, k); return ((d % h.every) + h.every) % h.every === 0; }
  return true;
}
// Anteil der Tage, an denen es fällig ist (für den Tagesschnitt der Dosis)
function suppShare(h) { const r = suppRhythm(h); return r === 'need' ? 0 : r === 'days' ? h.days.length / 7 : r === 'every' ? 1 / h.every : 1; }
function suppNext(h, k) { for (let i = 1; i <= 14; i++) { const x = addDays(k, i); if (suppDue(h, x)) return x; } return null; }
const RHYTHM_OPTS = [['1', 'Täglich'], ['2', 'Jeden 2. Tag'], ['3', 'Jeden 3. Tag'], ['7', '1× pro Woche'], ['n', 'Eigener Abstand…'], ['days', 'Bestimmte Wochentage'], ['need', 'Bei Bedarf']];
function rhythmText(h) {
  const r = suppRhythm(h);
  if (r === 'need') return 'bei Bedarf';
  if (r === 'days') return h.days.slice().sort().map((i) => WD_SHORT[i]).join(', ');
  if (r === 'every') return h.every === 7 ? '1× pro Woche' : `jeden ${h.every}. Tag`;
  return '';
}
// Fällig heute (oder trotzdem abgehakt) – nur diese zählen für Zähler, Score und Serie
const dueSupps = (k) => activeSupps().filter((h) => suppDue(h, k) || habitDone(h, k));
// Grenzen nach aktueller Studienlage (Dosis aus Supplementen, Tagesschnitt). hint = beobachten, warn = Risiko in Studien belegt.
// Quellen: Zink – Kupfermangel ab ~50 mg/Tag (CRN-Review; Duncan 2023, Br J Clin Pharmacol). Vitamin D – Metaanalyse 22 RCTs, 12.952 Personen:
// 3.200–4.000 IE täglich verdoppeln Hyperkalzämie (Zittermann 2023, PMID 36853379); 10.000 IE: 9 %. Selen – SELECT: Haarausfall ab 330 µg gesamt; NPC:
// mehr Typ-2-Diabetes mit 200 µg (Stranges 2007), Metaanalysen 2018: Vinceti RR 1,11, Kohler nicht signifikant. Eisen – EFSA 2024 „safe level“ 40 mg. Kalzium – Metaanalysen (Bolland 2010/11) zu Herzinfarkt.
const SUPP_UL = {
  zinc: { u: 'mg', n: 'Zink', hint: 25, warn: 40,
    hintT: 'Über Monate kann das Kupfer senken – ab und zu Kupferwert prüfen lassen oder Rhythmus „Jeden 2. Tag“.',
    warnT: 'Ab ~50 mg/Tag kann auf Dauer Kupfer fehlen (Blutarmut, Nervenschäden) – nicht jede Studie zeigt das, Einzelfälle sind aber belegt. Dosis senken oder seltener nehmen.' },
  vitd: { u: 'µg', n: 'Vitamin D', hint: 75, warn: 101,
    hintT: 'Metaanalyse (22 Studien, ~13.000 Personen, 2023): 3.200–4.000 IE täglich verdoppeln das Risiko für zu viel Kalzium im Blut. Ohne Blutwert lieber darunter.',
    warnT: 'Über 4.000 IE täglich steigt das Risiko für zu viel Kalzium im Blut weiter (bei 10.000 IE in einer Studie 9 %). Nur nach Blutwert (25-OH-Vitamin-D) – sonst „Jeden 2. Tag“ oder niedriger.' },
  selen: { u: 'µg', n: 'Selen', hint: 150, warn: 200,
    hintT: 'Mit Essen (~50 µg) bist du nah an der Grenze. Langfristig reichen 50–100 µg.',
    warnT: 'Mit 200 µg täglich gab es in der NPC-Studie mehr Typ-2-Diabetes; neuere Metaanalysen sind uneinig (kein bis +11 %). Ab ~330 µg gesamt Haarausfall. Lieber 50–100 µg oder seltener.' },
  magnesium: { u: 'mg', n: 'Magnesium', hint: 350, warn: 9e9,
    hintT: 'Mehr als ~350 mg als Supplement machen oft Durchfall – ungefährlich, aber dann Dosis teilen.' },
  folat: { u: 'µg', n: 'Folsäure', hint: 800, warn: 1001,
    hintT: 'Mehr als 400–800 µg bringt keinen Zusatznutzen.',
    warnT: 'Über 1.000 µg kann ein B12-Mangel verdeckt werden. 400 µg reichen (auch in der Schwangerschaft).' },
  iodine: { u: 'µg', n: 'Jod', hint: 250, warn: 500,
    hintT: '100–150 µg reichen; mehr nur nach Rücksprache (Schilddrüse).',
    warnT: 'Hohe Jod-Dosen können die Schilddrüse stören. Mit Arzt/Ärztin klären.' },
  iron: { u: 'mg', n: 'Eisen', hint: 25, warn: 9e9,
    hintT: 'Nur sinnvoll bei nachgewiesenem Mangel (Ferritin) – dann ist die Dosis Sache des Arztes. Ohne Mangel: weglassen.' },
  calcium: { u: 'mg', n: 'Kalzium', hint: 600, warn: 1000,
    hintT: 'Kalzium am besten übers Essen (Milchprodukte, Mineralwasser). Supplement max. 500 mg auf einmal.',
    warnT: 'Metaanalysen fanden bei Kalzium-Tabletten (ohne Mangel) etwas mehr Herzinfarkte. Lieber übers Essen decken.' },
};
SUPP_UL.d3k2 = SUPP_UL.vitd;
// „25 mg“, „5.000 IE“, „1,5 mg“ → Menge in der Einheit der Obergrenze
function parseDose(s, key, unit) {
  const ul = unit ? { u: unit } : SUPP_UL[key]; if (!ul || !s) return null;
  const m = String(s).match(/(\d{1,3}(?:\.\d{3})+|\d+(?:[,.]\d+)?)\s*(mg|µg|μg|ug|mcg|ie|i\.e\.|iu|g)(?![a-zäöü])/i); if (!m) return null;
  let v = /^[1-9]\d{0,2}(\.\d{3})+$/.test(m[1]) ? Number(m[1].replace(/\./g, '')) : Number(m[1].replace(',', '.'));
  const u = m[2].toLowerCase().replace('μ', 'µ').replace('i.e.', 'ie');
  if (u === 'ie' || u === 'iu') { if (ul.u !== 'µg') return null; v /= 40; }
  else if (u === 'g') v *= ul.u === 'mg' ? 1000 : 1e6;
  else if (u === 'mg') v *= ul.u === 'µg' ? 1000 : 1;
  else v /= ul.u === 'mg' ? 1000 : 1;   // µg
  const per = /(\d+)\s*[x×]\s*(?:tägl|am tag|pro tag)/i.exec(s); if (per) v *= Number(per[1]);
  return v;
}
function doseCheck(h) {
  const key = suppKey(h); const ul = SUPP_UL[key]; const v = parseDose(h.dose, key); if (!ul || !v) return null;
  const vd = key === 'vitd' || key === 'd3k2';
  const fmtU = (x) => (vd ? `${fmt(Math.round(x * 40 / 100) * 100)} IE` : `${fmt(x, x < 10 ? 1 : 0)} ${ul.u}`);
  const share = suppShare(h); const need = suppRhythm(h) === 'need';
  const avg = need ? 0 : v * share;
  const per = share < 1 && !need ? `Pro Einnahme ${fmtU(v)}, im Schnitt ${fmtU(avg)}/Tag` : `${fmtU(v)}${need ? ' pro Einnahme' : ' täglich'}`;
  // eigene Grenze (z. B. vom Arzt) hat Vorrang
  const own = num(h.ul) > 0 ? (vd ? num(h.ul) / 40 : num(h.ul)) : 0;
  if (own) return avg > own ? { level: 'warn', ok: false, text: `${per} – über deiner eigenen Grenze von ${fmtU(own)}.` }
    : { level: 'ok', ok: true, text: `${per} – innerhalb deiner eigenen Grenze (${fmtU(own)}).` };
  const labOk = (k, lo, hi) => { const l = labLatest(k); return l && daysBetween(l.date, dayKey()) <= 183 && l.vals[k] >= lo && l.vals[k] <= hi ? l : null; };
  const lab = vd ? avg <= 250 && labOk('vitd', 30, 60)   // über 10.000 IE/Tag entwarnt auch ein guter Blutwert nicht
     : key === 'zinc' && avg < 50 ? labOk('copper', 70, 155) : key === 'iron' ? labOk('ferritin', 0, 29.9) : null;
  if (lab && avg >= ul.hint) return { level: 'ok', ok: true, text: `${per} – dein Blutwert vom ${fmtDay(lab.date)} (${vd ? 'Vitamin D' : key === 'zinc' ? 'Kupfer' : 'Ferritin'} ${fmt(lab.vals[vd ? 'vitd' : key === 'zinc' ? 'copper' : 'ferritin'])}) passt dazu.` };
  if (need) return v >= ul.hint ? { level: 'ok', ok: true, text: `${per} – als Dauerdosis zu viel, gelegentlich ok.` } : null;
  if (avg >= ul.warn) return { level: 'warn', ok: false, text: `${per}: ${ul.warnT}` };
  if (avg >= ul.hint) return { level: 'hint', ok: true, text: `${per}: ${ul.hintT}` };
  if (share < 1 && v >= ul.hint) return { level: 'ok', ok: true, text: `${per} – durch den Rhythmus passt das.` };
  return null;
}
function openSuppCfg(id) {
  const h = S.habits.find((x) => x.id === id); if (!h) return;
  const r = suppRhythm(h); const sel = r === 'every' ? ([2, 3, 7].includes(h.every) ? String(h.every) : 'n') : r === 'daily' ? '1' : r;
  const dc = doseCheck(h);
  openSheet(`<h2>${esc(h.name)}</h2>
    <form data-form="supp-cfg" data-id="${h.id}" class="supp-cfg">
      <label>Name<input name="name" value="${esc(h.name)}" required></label>
      <label>Dosis pro Einnahme<input name="dose" value="${esc(h.dose || '')}" placeholder="z. B. 25 mg, 2.000 IE, 5 g"></label>
      <label>Einnahmezeit<select name="time">${SUPP_TIMES.map(([v, l]) => `<option value="${v}" ${suppSlot(h) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Wie oft?<select name="rhythm" data-bind="supp-rhythm">${RHYTHM_OPTS.map(([v, l]) => `<option value="${v}" ${sel === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="rh-n" ${sel === 'n' ? '' : 'hidden'}>Alle wie viele Tage?<input name="n" type="number" min="2" max="30" inputmode="numeric" value="${h.every || 4}"></label>
      <div class="rh-days" ${sel === 'days' ? '' : 'hidden'}><div class="small muted">An diesen Tagen</div><div class="chips">${WD_SHORT.map((d, i) => `<label class="chip-check"><input type="checkbox" name="d" value="${i}" ${(h.days || []).includes(i) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div></div>
      <label class="rh-start" ${r === 'every' ? '' : 'hidden'}>Nächste Einnahme / Start<input name="start" type="date" value="${h.start && r === 'every' ? (suppDue(h, dayKey()) ? dayKey() : suppNext(h, dayKey()) || dayKey()) : dayKey()}"></label>
      <label>Eigene Obergrenze pro Tag <span class="muted small">(optional, z. B. vom Arzt – in ${SUPP_UL[suppKey(h)] ? (['vitd', 'd3k2'].includes(suppKey(h)) ? 'IE' : SUPP_UL[suppKey(h)].u) : 'derselben Einheit wie die Dosis'})</span><input name="ul" inputmode="decimal" value="${h.ul || ''}" placeholder="leer = nach Studienlage"></label>
      <details class="stock-box" ${h.pack || h.stock != null ? 'open' : ''}><summary>Vorrat & Kosten</summary>
        <div class="grid2"><label>Stück pro Packung<input name="pack" inputmode="numeric" value="${h.pack || ''}" placeholder="z. B. 120"></label>
          <label>Stück pro Einnahme<input name="per" inputmode="decimal" value="${h.per || 1}"></label>
          <label>Noch vorrätig (Stück)<input name="stock" inputmode="numeric" value="${stockLeft(h) ?? ''}" placeholder="z. B. 80"></label>
          <label>Preis pro Packung (€)<input name="price" inputmode="decimal" value="${h.price || ''}" placeholder="z. B. 12,90"></label></div>
        ${(() => { const si = stockInfo(h); return si && si.until ? `<div class="small muted">Reicht bis ca. ${fmtDay(si.until)}.</div>` : ''; })()}
      </details>
      ${dc ? `<div class="hint ${dc.level === 'warn' ? 'strong supp-conflict' : ''}">${esc(dc.text)}</div>` : ''}
      <button class="primary block" style="margin-top:12px">Speichern</button>
    </form>`);
}
function suppConflicts(list = activeSupps()) {
  const out = [];
  for (const [a, b, text, strong] of SUPP_CONFLICTS) {
    const A = list.find((h) => suppKey(h) === a); const B = list.find((h) => suppKey(h) === b);
    if (!A || !B || suppSlot(A) !== suppSlot(B) || suppSlot(A) === 'flex') continue;
    // verschieben: das Supplement, das eine passende andere Zeit hat, auf eine Zeit ohne Konflikt
    const busy = (h, slot) => SUPP_CONFLICTS.some(([x, y]) => { const other = x === suppKey(h) ? y : y === suppKey(h) ? x : null; const O = other && list.find((z) => suppKey(z) === other && z !== h); return O && suppSlot(O) === slot; });
    let move = null; let to = null;
    const def = (h) => SUPP_INFO[suppKey(h)].slot;
    const cands = [B, A].sort((x, y) => (def(y) !== suppSlot(y)) - (def(x) !== suppSlot(x)));   // zuerst das, was nicht auf seiner üblichen Zeit liegt
    for (const h of cands) { const alt = [def(h), ...(SUPP_ALT[suppKey(h)] || []), 'noon', 'evening', 'bed', 'morning'].find((sl) => sl !== 'flex' && sl !== suppSlot(h) && !busy(h, sl)); if (alt) { move = h; to = alt; break; } }
    out.push({ A, B, text, strong, move, to });
  }
  return out;
}
let suppEdit = false;
function suppList(k) {
  const list = activeSupps();
  const known = [...new Set([...S.habits.filter((h) => h.cat === 'Supplemente').map((h) => h.name),
    'Kreatin', 'Vitamin D3', 'Vitamin D3 + K2', 'Omega-3', 'Magnesium', 'Zink', 'Multivitamin', 'Whey Protein', 'Casein',
    'Eisen', 'Vitamin B12', 'Vitamin C', 'Ashwagandha', 'Koffein', 'Elektrolyte', 'Kollagen', 'Probiotika', 'Melatonin'])];
  const conf = suppConflicts(list);
  const item = (h) => {
    const done = habitDone(h, k); const st = habitStreak(h); const key = suppKey(h);
    return `<li class="${suppEdit ? '' : 'tap'} ${done ? 'done' : ''}" ${suppEdit ? '' : `data-action="habit" data-id="${h.id}"`}>
      <span class="chk-circle">${done ? '✓' : ''}</span>
      <div class="grow"><div class="title">${esc(h.name)}</div><div class="sub">${[h.dose, rhythmText(h) ? '' + rhythmText(h) : '', suppEdit && stockInfo(h) ? `${fmt(stockInfo(h).left)} Stk.` : '', key ? SUPP_INFO[key].how : ''].filter(Boolean).map(esc).join(' · ')}</div>
        ${(() => { const dc = doseCheck(h); return !dc || dc.level === 'ok' ? '' : dc.level === 'warn' ? `<details class="supp-warn small warn" data-action="" ${keep('dose-' + h.id)}><summary>Dosis eher hoch – warum?</summary>${esc(dc.text)}</details>` : `<div class="small muted">${esc(dc.text)}</div>`; })()}
        ${suppEdit ? `<select class="supp-time" data-bind="supp-time" data-id="${h.id}" aria-label="Einnahmezeit">${SUPP_TIMES.map(([id, l]) => `<option value="${id}" ${suppSlot(h) === id ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}</div>
      ${st >= 2 ? `<span class="small muted">${st} Tage</span>` : ''}
      ${suppEdit ? `<button class="ghost" data-action="supp-cfg" data-id="${h.id}" aria-label="${esc(h.name)} einstellen">✎</button>` : ''}
      ${suppEdit ? `<button class="ghost" data-action="supp-remove" data-id="${h.id}" aria-label="${esc(h.name)} entfernen">✕</button>` : ''}</li>`;
  };
  const shown = suppEdit ? list : list.filter((h) => suppDue(h, k) || habitDone(h, k));
  const off = suppEdit ? [] : list.filter((h) => !shown.includes(h));
  const groups = SUPP_TIMES.map(([id, l]) => [l, shown.filter((h) => suppSlot(h) === id)]).filter(([, xs]) => xs.length);
  const offLine = off.length ? `<div class="supp-off small muted">${off.map((h) => { const nx = suppNext(h, k);
    return `<button class="ghost sm" data-action="habit" data-id="${h.id}" title="Trotzdem abhaken">${esc(h.name)}${h.need ? ' · bei Bedarf' : nx ? ` · wieder ${daysBetween(k, nx) === 1 ? 'morgen' : WD_SHORT[wdIdx(nx)]}` : ''}</button>`; }).join('')}</div>` : '';
  return `${labHints()}${stockHints()}${conf.map((c) => `<div class="hint supp-conflict ${c.strong ? 'strong' : ''}"><b>${esc(c.A.name)} + ${esc(c.B.name)}</b> zur selben Zeit: ${esc(c.text)}
      ${c.move ? `<button class="sm primary" data-action="supp-move" data-id="${c.move.id}" data-to="${c.to}">${esc(c.move.name)} → ${SUPP_TIMES.find((x) => x[0] === c.to)[1]}</button>` : ''}</div>`).join('')}
    ${list.length ? groups.map(([label, xs]) => `${groups.length > 1 ? `<h3 class="supp-slot">${label}</h3>` : ''}<ul class="list supps">${xs.map(item).join('')}</ul>`).join('') + (off.length ? `${groups.length ? '' : '<div class="small muted">Heute steht nichts an.</div>'}<h3 class="supp-slot">Heute frei / bei Bedarf</h3>${offLine}` : '')
      : '<div class="empty small">Noch keine Supplemente. <button class="ghost sm" data-action="supp-guide">Welche brauche ich?</button></div>'}
    ${suppEdit ? `<form data-form="supp-add" class="supp-add">
      <input name="name" list="supp-names" placeholder="Supplement" required autocomplete="off">
      <input name="dose" placeholder="Dosis, z. B. 5 g">
      <button class="primary" aria-label="Hinzufügen">+</button>
    </form>
    <datalist id="supp-names">${known.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px"><button class="ghost sm" data-action="supp-guide">Was brauche ich wirklich?</button>
      <button class="ghost sm" data-action="labs-open">Blutwerte</button></div>
    ${suppCostMonth() != null ? `<p class="small muted" style="margin-top:6px">Supplemente kosten dich ca. <b>${fmt(suppCostMonth(), 2)} € pro Monat</b> (nur die mit Preis).</p>` : ''}` : ''}`;
}
// ---------------------------------------------------------------- Supplement-Check: was brauche ich wirklich?
// Stufen: basis = für Fettabbau & Muskelerhalt sinnvoll, optional = nur in bestimmten Fällen, skip = (nicht mehr) nötig
function suppContext() {
  const today = dayKey(); const T = S.profile ? targets() : null; const p = S.profile || {};
  const cfg = (S.settings && S.settings.supp) || {};
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, -1 - i)).filter((k) => dayTotals(k).kcal >= 800);
  const pHit = T && days.length >= 5 ? days.filter((k) => dayTotals(k).p >= T.protein * 0.9).length / days.length : null;
  let fish = 0;
  for (let i = 1; i <= 28; i++) for (const e of dayEntries(addDays(today, -i))) if (/lachs|thunfisch|makrele|hering|forelle|sardine|saibling|sardelle|matjes|fisch/i.test(e.name || '')) { fish++; break; }
  const from = addDays(today, -21); const training = S.workouts.filter((w) => w.date >= from).length;
  const mo = new Date().getMonth(); const winter = mo >= 9 || mo <= 2;
  const female = p.sex === 'f';
  return { pHit, fish: fish / 4, training, winter, female, age: p.age || 30,
    goal: cfg.goal || 'cut', diet: cfg.diet || 'mixed', phase: female ? cfg.phase || 'none' : 'none' };
}
const SUPP_GOALS = [['cut', 'Abnehmen'], ['build', 'Muskelaufbau'], ['health', 'Gesund bleiben']];
const SUPP_DIETS = [['mixed', 'Mischkost'], ['veg', 'Vegetarisch'], ['vegan', 'Vegan']];
const SUPP_PHASES = [['none', '–'], ['kw', 'Kinderwunsch'], ['preg', 'Schwanger'], ['still', 'Stillzeit']];
const pregLike = (c) => ['kw', 'preg', 'still'].includes(c.phase);
const SUPP_GUIDE = [
  { ids: ['d3k2', 'vitd'], name: 'Vitamin D3', dose: '800–2.000 IE täglich (Oktober–März)',
    why: 'In Österreich bildet die Haut von Oktober bis März kaum Vitamin D. Wichtig für Knochen, Muskeln und Immunsystem – für fast alle sinnvoll.',
    tier: (c) => (c.winter || c.age >= 65 || pregLike(c) ? 'basis' : 'optional'),
    note: (c, h) => [c.age >= 65 ? 'Ab 65 ganzjährig empfohlen.' : c.winter ? 'Jetzt Winter → sinnvoll.' : 'Im Sommer reicht oft die Sonne.',
      h && /5\.000/.test(h.dose || '') ? '5.000 IE täglich ist hoch – auf Dauer nur nach Blutwert (25-OH-Vitamin-D) beim Hausarzt.' : ''].join(' ') },
  { ids: ['folat'], name: 'Folsäure', dose: '400 µg täglich',
    why: 'Für Frauen mit Kinderwunsch und in der Schwangerschaft die wichtigste Ergänzung (schützt das Baby). Für alle anderen meist nicht nötig.',
    tier: (c) => (c.female && ['kw', 'preg'].includes(c.phase) ? 'basis' : 'skip'),
    note: (c) => (c.female && ['kw', 'preg'].includes(c.phase) ? 'Idealerweise schon 4 Wochen vor der Schwangerschaft beginnen.' : !c.female ? 'Ist deine Partnerin schwanger oder ihr plant ein Baby: für sie wichtig, nicht für dich.' : '') },
  { ids: ['iodine'], name: 'Jod', dose: '100–150 µg täglich',
    why: 'Schilddrüse und Gehirnentwicklung des Babys. Sonst reicht Jodsalz, Fisch und Milch.',
    tier: (c) => (pregLike(c) ? 'basis' : c.diet === 'vegan' ? 'optional' : 'skip'),
    note: (c) => (pregLike(c) ? 'Bei Schilddrüsen-Erkrankung vorher mit der Ärztin abklären.' : c.diet === 'vegan' ? 'Vegan ohne Jodsalz und Algen fehlt oft Jod.' : '') },
  { ids: ['b12'], name: 'Vitamin B12', dose: '25–100 µg täglich oder 1.000 µg 2× pro Woche',
    why: 'Steckt fast nur in tierischen Lebensmitteln. Ein Mangel schadet Nerven und Blutbildung.',
    tier: (c) => (c.diet === 'vegan' ? 'basis' : c.diet === 'veg' || c.age >= 60 ? 'optional' : 'skip'),
    note: (c) => (c.diet === 'vegan' ? 'Vegan: unverzichtbar.' : c.diet === 'veg' ? 'Vegetarisch: bei wenig Eiern & Milchprodukten sinnvoll.' : c.age >= 60 ? 'Ab 60 nimmt der Körper B12 schlechter auf – Blutwert prüfen lassen.' : '') },
  { ids: ['shake'], name: 'Proteinshake', dose: '1 Portion (~25–30 g Eiweiß), wenn das Ziel sonst nicht reicht',
    why: 'Eiweiß hält beim Abnehmen die Muskeln und baut sie im Training auf. Ein Shake ist nur ein bequemes Lebensmittel.',
    tier: (c) => (c.goal === 'health' ? 'optional' : c.pHit != null && c.pHit < 0.6 ? 'basis' : 'optional'),
    note: (c) => [c.pHit == null ? 'Noch zu wenig Daten.' : `Du erreichst dein Eiweißziel an ${Math.round(c.pHit * 100)} % der Tage${c.pHit < 0.6 && c.goal !== 'health' ? ' → ein Shake würde helfen.' : ' → mit Essen klappt es, Shake nur bei Bedarf.'}`,
      c.diet === 'vegan' ? 'Vegan: Erbsen-/Reisprotein.' : ''].join(' ') },
  { ids: ['creatine'], name: 'Kreatin', dose: '3–5 g täglich, Zeitpunkt egal',
    why: 'Am besten untersuchtes Sport-Supplement: mehr Kraft und Muskeln, hilft sie beim Abnehmen zu halten. Lagert etwas Wasser ein (+1 kg auf der Waage).',
    tier: (c) => (pregLike(c) ? 'skip' : c.goal === 'build' || c.training >= 3 ? 'basis' : 'optional'),
    note: (c) => (pregLike(c) ? 'In Schwangerschaft & Stillzeit zu wenig untersucht – weglassen.' : c.goal === 'build' ? 'Für Muskelaufbau die erste Wahl.' : c.training >= 3 ? 'Du trainierst regelmäßig → lohnt sich.'
      : `Bringt vor allem mit Krafttraining etwas${c.diet !== 'mixed' ? ' – vegetarisch/vegan ist der Effekt oft größer' : ''}${c.age >= 50 ? '; ab 50 hilft es zusätzlich gegen Muskelabbau' : ''}.`) },
  { ids: ['omega3'], name: 'Omega-3 (EPA/DHA)', dose: '~250–500 mg EPA+DHA täglich (Schwangerschaft: mind. 200 mg DHA)',
    why: 'Herz, Gehirn und Augen. Nur nötig, wenn du selten fetten Fisch isst.',
    tier: (c) => (pregLike(c) && c.fish < 1 ? 'basis' : c.fish < 1 || c.diet === 'vegan' ? 'optional' : 'skip'),
    note: (c) => `${c.diet === 'vegan' ? 'Vegan: Algenöl-Kapseln. ' : ''}Fisch: ~${fmt(c.fish, 1)}× pro Woche${c.fish < 1 ? ' → Kapsel kann Sinn machen (oder 1–2× Lachs/Makrele pro Woche).' : ' → reicht.'}` },
  { ids: ['iron'], name: 'Eisen', dose: 'nur nach Blutwert (Ferritin)',
    why: 'Frauen mit starker Regel, Schwangere und Veganer haben öfter zu wenig. Zu viel Eisen schadet – nie auf Verdacht.',
    tier: (c) => (c.female && (pregLike(c) || c.diet !== 'mixed') ? 'optional' : c.female ? 'optional' : 'skip'),
    note: (c) => (c.female ? 'Bei Müdigkeit Ferritin beim Hausarzt messen lassen.' : 'Männer: nur bei nachgewiesenem Mangel.') },
  { ids: ['calcium'], name: 'Kalzium', dose: '500 mg, nur wenn es mit Essen nicht reicht',
    why: 'Knochen. Mit Milch, Käse, Joghurt oder angereicherten Pflanzendrinks meist ausreichend.',
    tier: (c) => (c.diet === 'vegan' ? 'optional' : 'skip'), note: (c) => (c.diet === 'vegan' ? 'Vegan: Pflanzendrinks „mit Calcium“ und kalziumreiches Mineralwasser zuerst.' : '') },
  { ids: ['magnesium'], name: 'Magnesium', dose: '200–300 mg abends',
    why: 'Nur bei Wadenkrämpfen (auch in der Schwangerschaft häufig) oder wenig Vollkorn/Nüssen. Für den Schlaf schwach belegt.', tier: () => 'optional' },
  { ids: ['multi'], name: 'Multivitamin', dose: '1 Tablette',
    why: 'Absicherung bei starkem Defizit, sehr einseitigem Essen oder im Alter – ersetzt kein Gemüse. In der Schwangerschaft ein eigenes Präparat statt normalem Multi.',
    tier: () => 'optional' },
  { ids: ['zinc'], name: 'Zink', dose: '7–10 mg',
    why: 'Nur wenn du wenig Fleisch, Käse und Vollkorn isst. Auf Dauer nicht über 25 mg.', tier: (c) => (c.diet === 'vegan' ? 'optional' : 'optional'),
    note: (c) => (c.diet !== 'mixed' ? 'Vegetarisch/vegan: Hülsenfrüchte & Vollkorn einweichen – oder 7 mg ergänzen.' : '') },
  { ids: ['vitb'], name: 'Vitamin-B-Komplex', dose: '',
    why: 'Bei normaler Mischkost kein Bedarf. Wichtig ist nur B12 bei veganer Ernährung (siehe oben).', tier: () => 'skip' },
  { ids: ['carnitin'], name: 'L-Carnitin', dose: '',
    why: 'Für Fettabbau wirkungslos – der Körper bildet genug selbst.', tier: () => 'skip' },
  { ids: ['q10'], name: 'Coenzym Q10', dose: '',
    why: 'Kein belegter Nutzen für Gesunde.', tier: () => 'skip' },
  { ids: ['selen'], name: 'Selen', dose: '',
    why: 'Über Fisch, Fleisch und Eier meist gedeckt. 200 µg täglich auf Dauer nicht empfohlen (zusammen mit Essen nahe an der Obergrenze).', tier: () => 'skip' },
];
const TIERS = [['basis', 'Basis – sinnvoll für dich'], ['optional', 'Optional – nur wenn …'], ['skip', 'Nicht nötig']];
function suppGuideHtml() {
  const c = suppContext();
  const items = SUPP_GUIDE.map((g) => {
    const hs = g.ids.map((id) => S.habits.find((h) => h.id === id)).filter(Boolean);
    const on = hs.find((h) => h.active);
    return { g, h: on || hs[0], on: !!on, tier: g.tier(c) };
  });
  const cut = items.filter((x) => x.on && x.tier === 'skip');
  return `<div id="supp-guide"><h2>Was brauche ich wirklich?</h2>
    <p class="muted small">Passend zu deinem Ziel, deiner Ernährung und deinen Daten der letzten Wochen. Kein Ersatz für ärztlichen Rat.</p>
    <div class="chips scroll">${SUPP_GOALS.map(([id, l]) => `<button class="chip ${c.goal === id ? 'on' : ''}" data-action="sg-set" data-k="goal" data-v="${id}">${l}</button>`).join('')}</div>
    <div class="chips scroll">${SUPP_DIETS.map(([id, l]) => `<button class="chip ${c.diet === id ? 'on' : ''}" data-action="sg-set" data-k="diet" data-v="${id}">${l}</button>`).join('')}</div>
    ${c.female ? `<div class="chips scroll"><span class="small muted" style="align-self:center">Phase:</span>${SUPP_PHASES.map(([id, l]) => `<button class="chip ${c.phase === id ? 'on' : ''}" data-action="sg-set" data-k="phase" data-v="${id}">${l}</button>`).join('')}</div>` : ''}
    ${cut.length ? `<div class="card flat" style="margin:10px 0"><b>Aufräumen</b><p class="small">${cut.map((x) => esc(x.h.name)).join(', ')} brauchst du nicht (mehr).</p>
      <button class="primary block" data-action="supp-cut">Nicht nötige entfernen (${cut.length})</button></div>` : ''}
    ${TIERS.map(([t, label]) => { const list = items.filter((x) => x.tier === t); return list.length ? `<h3 style="margin-top:14px">${label}</h3>
      <ul class="list supp-guide">${list.map(({ g, h, on }) => { const note = g.note ? g.note(c, on ? h : null) : '';
        return `<li><div class="grow"><div class="title">${esc(on ? h.name : g.name)}${on ? ' <span class="tag-on">nehme ich</span>' : ''}</div>
        <div class="sub">${esc(g.why)}</div>${note.trim() ? `<div class="sub note">${esc(note.trim())}</div>` : ''}${g.dose ? `<div class="sub">Dosis: ${esc(g.dose)}</div>` : ''}${SUPP_INFO[g.ids[0]] ? `<div class="sub">Wann: ${SUPP_TIMES.find((x) => x[0] === SUPP_INFO[g.ids[0]].slot)[1]} – ${esc(SUPP_INFO[g.ids[0]].how)}</div>` : ''}</div>
        <button class="${on || t === 'skip' ? 'ghost' : 'tint'} sm" data-action="supp-toggle" data-id="${esc(h ? h.id : g.ids[0])}">${on ? 'Entfernen' : '+ Nehmen'}</button></li>`; }).join('')}</ul>` : ''; }).join('')}
    <p class="muted small" style="margin-top:12px">Für niemanden nötig: Fatburner, BCAA (bei genug Eiweiß), „Detox“, Testo-Booster.${pregLike(c) ? ' In Schwangerschaft & Stillzeit: keine hochdosierten Vitamin-A-Präparate, Kräuter nur nach Rücksprache.' : ''}</p></div>`;
}
function openSuppGuide() { openSheet(suppGuideHtml()); }
function refreshSuppGuide() { const el = $('#supp-guide'); if (el) el.outerHTML = suppGuideHtml(); render(); }

function habitHistory() {
  const days = Array.from({ length: 28 }, (_, i) => addDays(dayKey(), i - 27));
  const list = activeHabits();
  if (!list.length) return '<div class="empty small">Keine Gewohnheiten aktiv.</div>';
  const row = (h) => {
    const done = days.filter((k) => habitDone(h, k)).length;
    const due = days.filter((k) => suppDue(h, k) || habitDone(h, k)).length;
    const st = habitStreak(h);
    const cell = (k) => (habitDone(h, k) ? 'on' : (h.type === 'count' || h.type === 'number') && habitValue(h, k) > 0 ? 'part' : '');
    return `<details class="hrow" ${keep('hh-' + h.id)}><summary><span class="grow">${esc(h.name)}</span>
      <span class="hweek" aria-hidden="true">${days.slice(-7).map((k) => `<i class="${cell(k)}"></i>`).join('')}</span>
      <span class="muted small num hpct">${h.need ? `${done}×` : `${due ? Math.round((done / due) * 100) : 0} %`}</span></summary>
      ${st >= 1 ? `<div class="muted small">${st} ${st === 1 ? 'Tag' : 'Tage'} in Folge</div>` : ''}
      <div class="hgrid">${days.map((k) => {
        return `<span class="hc ${cell(k)} ${k === dayKey() ? 'today' : ''}" ${h.type === 'auto' ? '' : `data-action="habit-cell" data-id="${h.id}" data-k="${k}"`} title="${fmtDay(k)}"></span>`;
      }).join('')}</div></details>`;
  };
  const sup = list.filter((h) => h.cat === 'Supplemente'); const rest = list.filter((h) => h.cat !== 'Supplemente');
  return rest.map(row).join('') + (sup.length ? `<details class="fold" ${keep('hist-supps')} ${rest.length ? '' : 'open'}><summary>Supplemente (${sup.length})</summary>${sup.map(row).join('')}</details>` : '');
}
function openHabitNumber(h, k) {
  openSheet(`<h2>${esc(h.name)}</h2><p class="muted small">${fmtDay(k)} · Ziel: ${fmt(h.goal)} ${esc(h.unit || '')}</p>
    <form data-form="habit-number" data-id="${h.id}" data-k="${k}">
      <input name="v" inputmode="numeric" value="${habitValue(h, k) || ''}" placeholder="${esc(h.unit || 'Wert')}" autofocus>
      ${h.id === 'steps' ? `<div class="btns" style="margin-top:8px"><button type="button" class="sm" data-action="steps-health">Aus Health holen</button>
        <button type="button" class="sm" data-action="steps-paste">Einsetzen</button></div>
        <p class="muted small" style="margin-top:6px">„Aus Health holen“ startet den Kurzbefehl „Ideal Schritte“ (<a href="health.html">einmalig einrichten</a>). Danach zurück zu Ideal und „Einsetzen“ tippen.</p>` : ''}
      <button class="primary block" style="margin-top:12px">Speichern</button></form>`);
}
function openHabitManager() {
  const typeLabel = { check: 'abhaken', count: 'zählen', number: 'Zahl', auto: 'automatisch' };
  openSheet(`<h2>Gewohnheiten</h2>
    <p class="muted small">Aktiviere, was du täglich tracken willst. Eigene Supplemente o. Ä. kannst du unten hinzufügen.</p>
    ${HABIT_CATS.map((c) => {
      const hs = S.habits.filter((h) => h.cat === c);
      if (!hs.length) return '';
      return `<h3 style="margin:16px 0 4px">${c}</h3><ul class="list">${hs.map((h) => `<li>
        <label class="switch"><input type="checkbox" data-bind="habit-active" data-id="${h.id}" ${h.active ? 'checked' : ''}><span></span></label>
        <div class="grow"><div class="title">${esc(h.name)}</div><div class="sub">${typeLabel[h.type]}${h.goal ? ` · Ziel ${fmt(h.goal)} ${esc(h.unit || '')}` : ''}</div></div>
        ${h.type === 'count' || h.type === 'number' ? `<input class="goal" inputmode="numeric" value="${h.goal}" data-bind="habit-goal" data-id="${h.id}" aria-label="Ziel">` : ''}
        ${h.type === 'check' && h.cat !== 'Supplemente' ? `<button class="sm always ${h.always ? 'on' : ''}" data-action="habit-always" data-id="${h.id}" title="Dauerhaft erfüllt (z. B. Nichtraucher)">${h.always ? '∞ immer' : '∞'}</button>` : ''}
        ${h.custom ? `<button class="ghost" data-action="habit-delete" data-id="${h.id}" aria-label="Löschen">✕</button>` : ''}
      </li>`).join('')}</ul>`;
    }).join('')}
    <div class="card flat small" style="margin-top:14px"><b>Kreatin</b> (3–5 g täglich, Zeitpunkt egal) ist das am besten untersuchte Supplement für Kraft- und Muskelerhalt im Defizit.
      Bei hoch dosiertem <b>Vitamin D</b> lohnt sich ab und zu ein Bluttest. Keine medizinische Beratung.</div>
    <p class="muted small" style="margin-top:10px"><b>∞</b> = dauerhaft erfüllt: z. B. „Rauchfrei“ einmal setzen, dann wird es jeden Tag automatisch abgehakt.</p>
    <h3 style="margin:16px 0 4px">Eigene hinzufügen</h3>
    <form data-form="habit-new">
      <div>
        <div><label>Name</label><input name="name" required placeholder="z. B. Ashwagandha"></div></div>
      <div class="grid2"><div><label>Kategorie</label><select name="cat">${HABIT_CATS.slice(0, 3).map((c) => `<option>${c}</option>`).join('')}</select></div>
        <div><label>Art</label><select name="type"><option value="check">Abhaken</option><option value="count">Zähler (+1)</option><option value="number">Zahl eingeben</option></select></div></div>
      <div class="grid2"><div><label>Tagesziel</label><input name="goal" inputmode="numeric" placeholder="nur bei Zähler/Zahl"></div>
        <div><label>Einheit</label><input name="unit" placeholder="z. B. Minuten"></div></div>
      <button class="primary block" style="margin-top:12px">Hinzufügen</button>
    </form>`);
}

// ---------------------------------------------------------------- UI-Bausteine
function ring(value, goal) {
  const ratio = goal ? value / goal : 0;
  const R = 52; const C = 2 * Math.PI * R;
  const over = ratio > 1.05;
  const color = over ? 'var(--head-text)' : 'var(--sun)';   // drüber: ganzer Ring weiß
  const left = goal - value;
  return `<div class="ring"><svg viewBox="0 0 120 120">
      <circle cx="60" cy="60" r="${R}" fill="none" stroke="var(--head-2)" stroke-width="11"/>
      <circle cx="60" cy="60" r="${R}" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round"
        stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - Math.min(1, ratio))}"/></svg>
    <div class="center"><div class="big num">${fmt(Math.abs(left))}</div>
    <div class="small muted">${left >= 0 ? 'kcal übrig' : 'kcal drüber'}</div></div></div>`;
}
function bar(label, val, goal, color, unit = 'g') {
  const pct = goal ? Math.min(100, (val / goal) * 100) : 0;
  return `<div class="bar"><div class="lbl"><span>${label}</span><span class="num">${fmt(val)} / ${fmt(goal)} ${unit}</span></div>
    <div class="track"><div class="fill" style="width:${pct}%;background:${color}"></div></div></div>`;
}
const FMT_DAY = new Intl.DateTimeFormat('de-AT', { weekday: 'long', day: 'numeric', month: 'long' });
function dayNav(k, text, last, big) {   // Tag links, Pfeile rechts; big = mit Seitentitel
  return `<div class="daynav">${big ? `<h1>${big}</h1><b>${text}</b>` : `<h1 class="date">${text}</h1>`}<span class="arrows"><button data-action="day" data-d="-1" aria-label="Vortag">‹</button><button data-action="day" data-d="1" ${last ? 'disabled' : ''} aria-label="Nächster Tag">›</button></span></div>`;
}
function stat(value, label) { return `<div class="stat"><b class="num">${value}</b><span>${label}</span></div>`; }

function lineChart(series, { h = 170, yUnit = '' } = {}) {
  const pts = series.flatMap((s) => s.pts);
  if (pts.length < 2) return '<div class="empty small">Noch zu wenige Daten für ein Diagramm.</div>';
  const W = 320; const H = h; const L = 34; const R = 8; const T = 10; const B = 20;
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs) || x0 + 1;
  let y0 = Math.min(...ys); let y1 = Math.max(...ys);
  const padY = Math.max(0.5, (y1 - y0) * 0.12); y0 -= padY; y1 += padY;
  const X = (x) => L + ((x - x0) / Math.max(1, x1 - x0)) * (W - L - R);
  const Y = (y) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  let out = `<svg class="chart" viewBox="0 0 ${W} ${H}">`;
  for (let i = 0; i <= 3; i++) {
    const v = y0 + ((y1 - y0) * i) / 3;
    out += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width="1"/>`;
    out += `<text x="${L - 4}" y="${Y(v) + 3}" text-anchor="end">${fmt(v, y1 - y0 < 8 ? 1 : 0)}${yUnit}</text>`;
  }
  const first = series[0].labels;
  if (first) {
    out += `<text x="${L}" y="${H - 4}">${first[0]}</text>`;
    out += `<text x="${W - R}" y="${H - 4}" text-anchor="end">${first[first.length - 1]}</text>`;
  }
  for (const s of series) {
    if (s.dots) s.pts.forEach((p) => { out += `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="2.6" fill="${s.color}" opacity=".55"/>`; });
    if (s.line && s.pts.length > 1) out += `<polyline fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${s.pts.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')}"/>`;
  }
  return out + '</svg>';
}

// Bei jedem Öffnen ein neuer Spruch – gemischt wie ein Kartendeck, ohne Wiederholungen
let currentQuote = null;
function nextQuote() {
  let deck = [];
  try { deck = JSON.parse(localStorage.getItem('ideal-quote-deck') || '[]'); } catch (e) { /* neu mischen */ }
  deck = deck.filter((i) => Number.isInteger(i) && i < QUOTES.length);
  if (!deck.length) {
    deck = QUOTES.map((_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  }
  currentQuote = QUOTES[deck.shift()];
  try { localStorage.setItem('ideal-quote-deck', JSON.stringify(deck)); } catch (e) { /* egal */ }
}
function quoteOfDay() {
  if (!currentQuote) nextQuote();
  return currentQuote;
}

// ---------------------------------------------------------------- Ansichten
let view = 'today';
let foodDate = dayKey();
let progressExercise = '';

// Zeile mit Pfeil: Name, kleine Zeile, Wert. extra steht neben dem Knopf (z. B. ein Eingabefeld)
function rowBtn({ act, data = '', label, sub = '', val = '', cls = '', extra = '', nav = '' }) {
  return `<li class="${cls}"><button class="rowb" data-action="${act}" ${data} ${nav}><span class="grow"><span class="rt">${label}</span>${sub ? `<span class="rs">${sub}</span>` : ''}</span>${val}<i class="chev" aria-hidden="true"></i></button>${extra}</li>`;
}
// ---------------------------------------------------------------- Hinweise auf „Heute“: höchstens einer offen, der Rest auf Tipp
let notesOpen = false;
// Geplantes aus den letzten Tagen, das nie bestätigt wurde: im Essen-Bereich nachfragen, sonst zählt es nicht
function openPlanRow(k) {
  if (k > dayKey()) return '';
  if (k < dayKey()) { const n = plannedOf(k).length; return n ? `<div class="hint">${n === 1 ? 'Ein geplanter Eintrag ist' : `${n} geplante Einträge sind`} noch offen und ${n === 1 ? 'zählt' : 'zählen'} nicht mit.<div class="btns"><button class="sm" data-action="plan-confirm">Alles gegessen</button><button class="sm" data-action="plan-drop-all">Nichts davon</button></div></div>` : ''; }
  const d = [1, 2, 3, 4, 5, 6, 7].map((i) => addDays(k, -i)).find((x) => plannedOf(x).length); if (!d) return '';
  const n = plannedOf(d).length;
  return `<ul class="rows">${rowBtn({ act: 'food-day', data: `data-k="${d}"`, label: `${d === addDays(k, -1) ? 'Gestern' : fmtDay(d)}: ${n} ${n === 1 ? 'Eintrag' : 'Einträge'} offen`, sub: 'Hast du das Geplante gegessen?' })}</ul>`;
}
function notesHtml(k, d, T) {
  const isToday = k === dayKey(); const plan = plannedOf(k);
  const list = [
    k > dayKey() ? `<div class="hint"><b>Plan für ${fmtDay(k).toLowerCase()}</b>: Was du jetzt einträgst, ist dein Plan. So siehst du vorab, wie viel Platz bleibt.</div>` : '',
    k <= dayKey() && plan.length ? `<div class="hint plan-hint">${plan.length === 1 ? 'Ein geplanter Eintrag' : `${plan.length} geplante Einträge`} (${fmt(plan.reduce((x, e) => x + e.kcal, 0))} kcal). Gegessen wie geplant?
      <div class="btns"><button class="sm" data-action="plan-confirm">Alle bestätigen</button><button class="sm ghost" data-nav="food">Einzeln</button></div>${plannedFromToday().n ? '<button class="sm ghost" data-action="plan-clear">Alle geplanten ab heute entfernen</button>' : ''}</div>` : '',
    ...(isToday ? [goalCard(), tempoBanner(), mod('checkin') ? checkinCard() : '', rateCard(), backupHint(), pauseBanner(), dietBreakBanner(), proteinHint(d, T)] : []),
  ].filter(Boolean);
  if (!list.length) return '';
  const more = list.length - 1;
  return `<div class="notes">${(notesOpen ? list : list.slice(0, 1)).join('')}${more ? `<button class="ghost sm notes-more" data-action="notes-more">${notesOpen ? 'Weniger zeigen' : `noch ${more} ${more === 1 ? 'Hinweis' : 'Hinweise'}`}</button>` : ''}</div>`;
}
// ---------------------------------------------------------------- Vorschlag für die nächste Mahlzeit (eine Zeile auf „Heute“)
let topRec = null;
function nextMealType() {
  const order = ['breakfast', 'lunch', 'snack', 'dinner']; const from = order.indexOf(mealNow());
  return order.slice(from).find((m) => !dayEntries(dayKey()).some((e) => e.meal === m)) || 'snack';
}
function suggestRow() {
  const T = targets(); const d = dayTotals(foodDate); const kLeft = Math.round(T.kcal - d.kcal); const pLeft = Math.max(0, Math.round(T.protein - d.p));
  topRec = null;
  if (kLeft < 80) return `<ul class="rows">${rowBtn({ cls: 'suggest-row', act: 'suggest-open', label: 'Genug für heute', sub: 'Noch hungrig? Das geht fast ohne kcal' })}</ul>`;
  const type = nextMealType(); const m = mealRecs(kLeft, pLeft, type, null, 0).list[0];
  if (!m) return `<ul class="rows">${rowBtn({ cls: 'suggest-row', act: 'suggest-open', label: 'Was soll ich essen?' })}</ul>`;
  topRec = { m, type };
  return `<ul class="rows">${rowBtn({ cls: 'suggest-row', act: 'suggest-open', label: `Vorschlag: ${esc(gdName(m.tpl))}`, sub: `${fmt(m.kcal)} kcal · ${fmt(m.p)} g Eiweiß`, extra: '<button class="sm" data-action="suggest-top">Eintragen</button>' })}</ul>`;
}
function suggestSheet() {
  return `<h2>Was soll ich essen?</h2>
    <div class="chips scroll">${[['home', 'Mahlzeit'], ['single', 'Einzeln'], ...Object.entries(PLACE_TIPS).filter(([, v]) => v).map(([id, v]) => [id, v.label])].map(([id, l]) => `<button class="chip ${suggestPlace === id ? 'on' : ''}" data-action="suggest" data-place="${id}">${l}</button>`).join('')}</div>
    <div id="suggest">${suggestHtml(suggestPlace)}</div>`;
}
// ---------------------------------------------------------------- „Noch offen“: Supplemente als eine Zeile, darunter nur, was man selbst abhakt
const SUPP_NOW = { morning: 'Früh', noon: 'Mittags', evening: 'Abends', bed: 'Vor dem Schlafen', flex: 'Egal wann' };
function suppNowText(k) {
  const open = dueSupps(k).filter((h) => !habitDone(h, k)); if (!open.length || k !== dayKey()) return '';
  const order = ['morning', 'noon', 'evening', 'bed']; const h = new Date().getHours(); const now = h < 11 ? 0 : h < 15 ? 1 : h < 21 ? 2 : 3;
  const names = (xs) => { const n = xs.map((x) => esc(x.name.replace(/ \(.*/, ''))); return n.length > 2 ? `${n[0]} und ${n.length - 1} weitere` : n.join(', '); };
  const due = open.filter((x) => { const i = order.indexOf(suppSlot(x)); return i <= now; });   // auch „egal wann“ (−1) und was schon früher dran war
  if (due.length) return `Jetzt: ${names(due)}`;
  const nx = order.find((o) => open.some((x) => suppSlot(x) === o)); return `${SUPP_NOW[nx]}: ${names(open.filter((x) => suppSlot(x) === nx))}`;
}
function suppRow(k) {
  const due = dueSupps(k); const done = due.filter((h) => habitDone(h, k)).length; const some = activeSupps().length;
  return `<details class="supp-fold" ${keep('supps')}><summary class="rowb"><span class="grow"><span class="rt">Supplemente</span>${suppNowText(k) ? `<span class="rs">${suppNowText(k)}</span>` : ''}</span>
      <b class="num">${some ? (due.length ? `${done} von ${due.length}` : 'heute frei') : 'keine'}</b><i class="chev" aria-hidden="true"></i></summary>
    ${suppList(k)}<button class="ghost sm" data-action="supp-edit">${suppEdit ? 'Fertig' : 'Bearbeiten'}</button></details>`;
}
// Zählt die App selbst (Essen, Wiegen, Nasch-Budget, Schritte mit eigener Zeile) → nicht noch einmal zum Abhaken
function habitAuto(h) { return h.type === 'auto' || (h.id === 'nosweets' && snackBudget() > 0) || (h.id === 'steps' && dashRow('steps')); }
function habitOpenRows(k) {
  return activeNonSupps().filter((h) => !habitAuto(h) && !habitDone(h, k)).map((h) => `<li><button class="rowb" data-action="habit" data-id="${h.id}"><span class="grow"><span class="rt">${esc(h.name)}</span>${h.type === 'check' ? '' : `<span class="rs">${habitStatus(h, k)}</span>`}</span>
      ${h.type === 'count' ? '<span class="plus">+ 1</span>' : h.type === 'number' ? '<span class="plus">Eintragen</span>' : '<i class="circle" aria-hidden="true"></i>'}</button></li>`).join('');
}
function openSection(k, id, openIds, ids) {
  const first = openIds[0] === id; const joined = ids[ids.indexOf(id) - 1] === openIds[0] && !first;
  const all = activeNonSupps(); const doneN = all.filter((h) => habitDone(h, k)).length;
  const left = (openIds.includes('supps') ? dueSupps(k).filter((h) => !habitDone(h, k)).length : 0) + (openIds.includes('habits') ? all.filter((h) => !habitAuto(h) && !habitDone(h, k)).length : 0);
  const any = (openIds.includes('supps') && activeSupps().length) || (openIds.includes('habits') && all.length);
  const head = first ? `<h2>${left ? 'Noch offen' : any ? (k === dayKey() ? 'Für heute alles erledigt.' : 'Alles erledigt.') : 'Abhaken'}</h2>` : '';
  const mine = all.some((h) => !habitAuto(h) && !habitDone(h, k));
  const body = id === 'supps' ? suppRow(k) : `<ul class="rows habit-rows">${habitOpenRows(k)}${all.length ? rowBtn({ cls: 'habit-all', act: 'habits-all', label: `${doneN} von ${all.length} erledigt`, sub: !mine && doneN < all.length ? 'Den Rest zählt Ideal selbst' : '' }) : rowBtn({ act: 'habits-manage', label: 'Gewohnheiten auswählen' })}</ul>`;
  return `<section class="card open-sec ${joined ? 'joined' : ''}" data-sec="${id}">${head}${body}</section>`;
}
function habitsSheet() {
  return `<h2>Gewohnheiten</h2><p class="muted small">${foodDate === dayKey() ? 'Heute' : fmtDay(foodDate)}. Antippen hakt ab oder nimmt es zurück.</p>${habitTiles(foodDate)}
    <button class="block" style="margin-top:14px" data-action="habits-manage">Gewohnheiten bearbeiten</button>`;
}
// ---------------------------------------------------------------- Naschen und Gewicht im Detail (Zeilen auf „Heute“)
function treatSheet() {
  const k = foodDate; const b = snackBudget(); const isToday = k === dayKey(); const es = dayEntries(k).filter((e) => e.treat);
  const days = Array.from({ length: 7 }, (_, i) => addDays(k, -1 - i)).filter((x) => dayEntries(x).length);
  const val = (kcal) => `<b class="num ${b > 0 && kcal > b ? 'over' : ''}">${fmt(kcal)} kcal</b>`;
  return `<h2>Naschen</h2><p class="small muted">${isToday ? 'Heute' : fmtDay(k)}: ${fmt(treatKcal(k))}${b > 0 ? ` von ${fmt(b)}` : ''} kcal${b > 0 ? (treatKcal(k) > b ? ', über dem Budget' : `, noch ${fmt(b - treatKcal(k))} frei`) : ''}.</p>
    ${isToday ? '<button class="primary block" data-action="sos">Heißhunger</button>' : ''}
    ${es.length ? `<ul class="list">${es.map((e) => `<li><div class="grow"><div class="title">${esc(e.name)}</div>${e.grams ? `<div class="sub">${amountText(e, e.grams)}</div>` : ''}</div><b class="num">${fmt(e.kcal)} kcal</b></li>`).join('')}</ul>` : ''}
    <h3 style="margin:18px 0 4px">Die Tage davor</h3>
    ${days.length ? `<ul class="list">${days.map((x) => `<li><div class="grow">${fmtDay(x)}</div>${val(treatKcal(x))}</li>`).join('')}</ul>` : '<p class="small muted">Noch nichts eingetragen.</p>'}
    ${mod('craving') ? '<button class="block" style="margin-top:12px" data-nav="progress">Muster im Verlauf ansehen</button>' : ''}`;
}
const kgText = (v) => fmt(v, v % 1 ? 1 : 0);
function weightSheet() {
  const k = foodDate; const isToday = k === dayKey(); const p = S.profile; const ex = dayExpenditure(k); const bal = dayTotals(k).kcal - ex.kcal;
  const w = S.weights.find((x) => x.date === k); const wc = weeklyChange(); const fc = goalForecast(); const m = fc ? milestones() : null;
  const li = (l, v, sub) => `<li><span>${l}${sub ? ` <span class="muted small">${sub}</span>` : ''}</span><b class="num">${v}</b></li>`;
  return `<h2>Gewicht</h2><ul class="kv">
      ${w ? li(isToday ? 'Heute' : fmtDay(k), `${fmt(w.kg, 1)} kg`) : ''}
      ${S.weights.length ? li('Trend', `${fmt(currentWeight(), 1)} kg`) : ''}
      ${wc ? li('Pro Woche', `${wc.perWeek > 0 ? '+' : ''}${fmt(wc.perWeek, 2)} kg`) : ''}
      ${fc ? li(`Ziel ${kgText(fc.goal || p.goalWeight)} kg`, fc.done ? 'erreicht' : fc.date.toLocaleDateString('de-AT', { month: 'long', year: 'numeric' }), fc.done ? '' : 'voraussichtlich') : ''}
      ${!p.rate && !noDeficit() ? li('Ziel', 'Gewicht halten', p.holdKg ? `um ${fmt(p.holdKg, 1)} kg` : '') : ''}
      ${m && m.next ? `${li('Nächste Etappe', `${fmt(m.next, 1)} kg`, `noch ${fmt(m.left, 1)} kg`)}<li class="ms-dots">${m.list.map((x) => `<span class="${m.reached.includes(x) ? 'on' : ''}" title="${fmt(x, 1)} kg"></span>`).join('')}<span class="muted small">${m.reached.length} von ${m.list.length}</span></li>` : ''}</ul>
    <h3 style="margin:18px 0 0">Energie ${isToday ? 'heute' : fmtDay(k)}</h3><ul class="kv">${li('Verbrauch', `${fmt(ex.kcal)} kcal`, ex.steps ? `mit ${fmt(ex.steps)} Schritten` : '')}${li(isToday ? 'Bilanz bisher' : 'Bilanz', `${bal > 0 ? '+' : ''}${fmt(bal)} kcal`)}</ul>
    <p class="muted small">Verbrauch geschätzt${p.tdeeFactor && Math.abs(p.tdeeFactor - 1) > 0.005 ? ' (aus deinem Wochen-Check-in)' : ''}${ex.steps ? ' und an deine Schritte angepasst' : ''}. Schritte kommen aus der Zwischenablage (Kurzbefehl „Ideal Schritte“, <a href="health.html">einrichten</a>).</p>
    <div class="btns"><button data-action="weight-list">Alle Einträge</button><button data-nav="progress">Zum Verlauf</button></div>`;
}

const views = {
  today() {
    if (!S.profile) return viewSetup();
    const k = foodDate; const isToday = k === dayKey();
    const T = targets(S.profile, currentWeight(), k); const d = dayTotals(k);
    const q = quoteOfDay(); const np = nextPlan();
    const dayWeight = S.weights.find((w) => w.date === k);
    const trainedToday = S.workouts.some((w) => w.date === k);
    const streak = loggingStreak();
    const ex = dayExpenditure(k); const bal = d.kcal - ex.kcal;
    const fc = goalForecast();
    const ids = dashOrder().filter((id) => dashShown(id, isToday)); const openIds = ids.filter((id) => id === 'supps' || id === 'habits');
    return `<header class="top">${dayNav(k, isToday ? FMT_DAY.format(new Date()) : fmtDay(k), k > dayKey())}</header>
      ${ids.map((id) => ({
        quote: () => `<div class="card quote slim">${esc(q.t)}${q.a ? ` <span class="by">— ${esc(q.a)}</span>` : ''}</div>`,
        day: () => `<section class="hero">
        <div class="ring-wrap">${ring(d.kcal, T.kcal)}
          <div class="grow">
            ${bar('Eiweiß', d.p, T.protein, 'var(--head-text)')}
            ${bar(stilLow(dietStyle()) ? 'KH höchstens' : 'Kohlenhydrate', d.c, T.carbs, 'var(--head-text)')}
            ${bar('Fett', d.f, T.fat, 'var(--head-text)')}
          </div>
        </div>
        <div class="btns" style="margin-top:14px"><button class="primary main" data-action="add-food" data-meal="${isToday ? mealNow() : 'snack'}">Essen eintragen</button></div>
        </section>${notesHtml(k, d, T)}<ul class="rows">
          ${mod('snack') && (snackBudget() > 0 || isToday) ? rowBtn({ cls: 'treat-row', act: 'treat-open', label: 'Naschen', val: snackBudget() > 0 ? `<b class="num ${treatKcal(k) > snackBudget() ? 'over' : ''}">${fmt(treatKcal(k))} / ${fmt(snackBudget())} kcal</b>` : `<b class="num">${fmt(treatKcal(k))} kcal</b>` }) : ''}
          ${dashRow('steps') && k <= dayKey() ? `<li><span class="rowb"><span class="grow"><span class="rt">Schritte</span></span>${ex.steps ? `<b class="num">${fmt(ex.steps)}</b>` : '<span class="muted">noch keine</span>'}</span><button class="sm steps-btn" data-action="steps-paste">${ex.steps ? 'Aktualisieren' : 'Einsetzen'}</button></li>` : ''}
          ${dashRow('weight') ? rowBtn({ cls: 'weight-row', act: 'weight-open', label: 'Gewicht', sub: fc && dashRow('goal') ? (fc.done ? 'Ziel erreicht' : `noch ${fmt(fc.left, 1)} kg bis zum Ziel`) : '', val: dayWeight ? `<b class="num">${fmt(dayWeight.kg, 1)} kg</b>` : '',
            extra: dayWeight || k > dayKey() ? '' : `<form data-form="weight" class="inline-weight"><input type="hidden" name="date" value="${k}"><input name="kg" inputmode="decimal" placeholder="kg" required aria-label="Gewicht"><button class="sm">OK</button></form>` })
            : fc && dashRow('goal') ? rowBtn({ cls: 'weight-row', act: 'weight-open', label: `Ziel ${kgText(fc.goal || S.profile.goalWeight)} kg`, val: `<b class="num">${fc.done ? 'erreicht' : `noch ${fmt(fc.left, 1)} kg`}</b>` })
            : rowBtn({ cls: 'weight-row', act: 'weight-open', label: 'Verbrauch und Bilanz' })}
          ${dashRow('details') ? `<li><span class="rowb"><span class="grow"><span class="rt">Verbrauch</span></span><b class="num">${fmt(ex.kcal)} kcal</b></span></li>
            <li><span class="rowb"><span class="grow"><span class="rt">${isToday ? 'Bilanz bisher' : 'Bilanz'}</span></span><b class="num">${bal > 0 ? '+' : ''}${fmt(bal)} kcal</b></span></li>` : ''}
        </ul>`,
        suggest: () => suggestRow(),
        supps: () => openSection(k, 'supps', openIds, ids),
        habits: () => openSection(k, 'habits', openIds, ids),
        training: () => (coachShown() && isToday && !S.active ? coachTodayCard() : `<div class="card">
        <div class="row between"><h2>Training</h2><span class="muted small">${workoutsThisWeek()} / ${trainGoal()} diese Woche</span></div>
        ${S.active ? `<p>Training läuft: <b>${esc(S.active.name)}</b></p><button class="primary block" data-nav="training">Weitermachen</button>`
          : trainedToday ? '<p class="good">✓ Heute schon trainiert – stark!</p>'
          : np ? `<p class="muted small">Als Nächstes dran:</p><p><b>${esc(np.name)}</b></p>
                 <button class="primary block" data-action="start-workout" data-id="${np.id}">Training starten</button>` : ''}
      </div>`),
        morning: () => morningCard(),
        week: () => weekMiniCard(),
      })[id]()).join('')}
      ${isToday && streak > 1 ? `<p class="muted small gap" style="text-align:center">${streak} Tage in Folge Essen eingetragen</p>` : ''}
      ${isToday ? '<button class="ghost sm block" data-action="dash-open" style="margin-top:4px">„Heute“ anpassen</button>' : ''}`;
  },

  food() {
    if (!S.profile) return viewSetup();
    const T = targets(S.profile, currentWeight(), foodDate); const d = dayTotals(foodDate); const entries = dayEntries(foodDate);
    const left = T.kcal - d.kcal;
    return `<header class="top">${dayNav(foodDate, fmtDay(foodDate), foodDate >= lastPlannedDay(), 'Essen')}
        <div class="sum"><span class="num">${fmt(d.kcal)} von ${fmt(T.kcal)} kcal</span><b class="num">${fmt(Math.abs(left))} ${left >= 0 ? 'übrig' : 'drüber'}</b></div>
        <div class="track"><div class="fill" style="width:${Math.min(100, (d.kcal / T.kcal) * 100)}%"></div></div>
        <p class="num">${fmt(d.p)} von ${T.protein} g Eiweiß</p></header>
      ${foodDate > dayKey() ? `<div class="hint" style="margin:14px 0 0"><b>Plan für ${foodDate === addDays(dayKey(), 1) ? 'morgen' : fmtDay(foodDate)}</b> – trag ein, was du da essen willst. Am Tag bestätigst du mit einem Tipp.</div>` : ''}
      ${kiWait.length ? kiWaitCard() : ''}
      ${openPlanRow(foodDate)}
      ${foodDate === dayKey() ? boxCard() : ''}
      ${MEALS.map(([id, label]) => {
        const es = entries.filter((e) => e.meal === id);
        const sum = es.reduce((a, e) => a + e.kcal, 0);
        return `<div class="card meal">
          <div class="row between"><h2>${label}</h2>
            <div class="row">${sum ? `<b class="num">${fmt(sum)}</b>` : ''}
            <button class="add-round" data-action="add-food" data-meal="${id}" aria-label="${label} hinzufügen">＋</button></div></div>
          ${es.length ? `<ul class="list">${es.map((e) => `<li class="tap ${e.planned ? 'planned' : ''}" data-action="edit-entry" data-id="${e.id}">
              <div class="grow"><div class="title">${esc(e.name)}</div>
              <div class="sub">${e.planned ? 'geplant · ' : ''}${e.treat ? 'Naschen · ' : ''}${e.grams ? amountText(e, e.grams) + ' · ' : ''}E ${fmt(e.p)} · K ${fmt(e.c)} · F ${fmt(e.f)}</div></div>
              <span class="num">${fmt(e.kcal)}</span>
              ${e.planned && foodDate <= dayKey() ? `<button class="sm" data-action="plan-confirm" data-id="${e.id}" aria-label="Gegessen">✓</button><button class="ghost sm" data-action="plan-drop" data-id="${e.id}" aria-label="Nicht gegessen">✕</button>` : ''}</li>`).join('')}</ul>
            ${mealProteinLine(id, es, foodDate)}
            <button class="ghost sm" data-action="meal-save" data-meal="${id}">Als Mahlzeit speichern</button>` : ''}
          ${usualHtml(foodDate, id)}
        </div>`;
      }).join('')}
      <button class="block gap" data-action="copy-day">${foodDate > dayKey() ? (foodDate === addDays(dayKey(), 1) ? 'Heute als Plan übernehmen' : 'Tag davor als Plan übernehmen') : foodDate === dayKey() ? 'Von gestern übernehmen' : `${fmtDay(addDays(foodDate, -1))} übernehmen`}</button>
      ${(() => { const m = mealProteinStats(foodDate); return m.n && foodDate <= dayKey() ? `<p class="small muted meal-p-sum" style="margin:8px 0 0">Eiweiß verteilt: <b class="${m.hit === m.n ? 'good' : ''}">${m.hit} von ${m.n}</b> Hauptmahlzeiten mit ≥ ${m.goal} g ${m.hit === m.n ? '✓' : '– gleichmäßig verteilt hält die Muskeln besser'}</p>` : ''; })()}
      ${kiWait.length ? '' : kiWaitCard()}
      ${foodDate === dayKey() ? prepCard() : ''}
      ${weekAccountCard(foodDate)}
      ${mod('micro') ? microCard(foodDate) : ''}`;
  },

  training() {
    if (S.mobAct) return viewMobi();
    if (S.krAct) return viewKr();
    if (S.active) return viewActiveWorkout();
    const hist = [...S.workouts, ...(S.mobility || []).filter((m) => m.kind !== 'vor'), ...(S.extra || [])].map((w, i) => [w, i]).sort((a, b) => b[0].date.localeCompare(a[0].date) || b[1] - a[1]).slice(0, 15).map(([w]) => w);
    const groups = progList(); const cur = curProg(); const np = nextPlan(); const own = cur === 'own'; const preg = isPreg();
    return `<header class="top"><h1>Training</h1></header>
      ${coachCard()}
      ${preg ? pregTrainCard() : deloadCard()}
      ${groups.length > 1 ? `<div class="chips" style="margin-top:20px">${groups.map(([id, l]) => `<button class="chip ${id === cur ? 'on' : ''}" data-action="prog" data-id="${id}">${l}</button>`).join('')}</div>` : ''}
      ${preg && !own ? '' : curPlans().map((p) => `<div class="card">
          <div class="row between"><h2 style="margin:0">${esc(p.name)}</h2>
          <button class="ghost sm" data-action="edit-plan" data-id="${p.id}">Bearbeiten</button></div>
          <p class="muted small" style="margin:6px 0 12px">${p.exercises.map((e) => esc(e.name)).join(' · ') || 'Keine Übungen'}</p>
          <button class="${np.id === p.id && !coachShown() ? 'primary ' : ''}block" data-action="start-workout" data-id="${p.id}">Starten</button></div>`).join('')}
      ${preg ? '' : `<ul class="rows" style="margin:20px 0">${rowBtn({ act: 'tp-open', label: own ? 'Fertigen Trainingsplan holen' : 'Trainingsplan ändern', sub: own ? 'Fürs Studio oder für zuhause, passend zu deinen Geräten' : 'Ort, Geräte, Tage und Dauer' })}${holdPlan().length >= 3 ? rowBtn({ act: 'hold-week', label: 'Wenig Zeit diese Woche?', sub: holdWeek() ? `Kurze Einheit, diese Woche ${trainGoal() === 1 ? 'reicht eine' : 'reichen zwei'}` : 'Eine kurze Einheit hält Kraft und Muskeln' }) : ''}</ul>`}
      ${mobCard()}
      ${krRows()}
      ${preg ? '' : `<ul class="rows">${rowBtn({ act: 'tv-open', label: 'Technik-Check', sub: 'Satz filmen und in Zeitlupe anschauen' })}</ul>`}
      <div class="btns gap"><button data-action="edit-plan" data-id="">+ Neuer Plan</button><button data-action="start-workout" data-id="">Freies Training</button></div>
      <details><summary>Wie oft und wie schwer?</summary><p class="small muted">Für Muskelerhalt im Defizit: <b>2–4× pro Woche schwer trainieren</b>, 1–3 Wiederholungen vor dem Muskelversagen aufhören und versuchen, Gewicht oder Wiederholungen zu halten oder zu steigern. Die App schlägt dir dafür bei jeder Übung das nächste Gewicht vor.</p></details>
      ${mod('muscles') ? muscleCard() : ''}
      <div class="card"><h2>Verlauf</h2>${hist.length ? `<ul class="list">${hist.map((w) => w.kind && !w.moves ? `<li class="tap" data-action="ex-show" data-id="${w.id}"><div class="grow"><div class="title">${esc(w.name)}</div><div class="sub">${fmtDay(w.date)} · ${w.kind === 'probe' ? mobClock(w.sec) : Math.max(1, Math.round(w.sec / 60))} Min.</div></div></li>` : w.moves ? `<li class="tap" data-action="mob-show" data-id="${w.id}"><div class="grow"><div class="title">Mobility: ${esc(w.name)}</div><div class="sub">${fmtDay(w.date)} · ${Math.max(1, Math.round(w.sec / 60))} Min.</div></div></li>` : `<li class="tap" data-action="show-workout" data-id="${w.id}">
          <div class="grow"><div class="title">${esc(w.name)}</div>
          <div class="sub">${fmtDay(w.date)} · ${fmtDuration(w.duration)} · ${((n) => `${n} ${n === 1 ? 'Satz' : 'Sätze'}`)(w.exercises.reduce((a, e) => a + e.sets.filter((s) => s.done).length, 0))}</div></div>
          <span class="muted num small">${fmt(w.volume)} kg</span></li>`).join('')}</ul>` : '<div class="empty">Noch keine Trainings. Starte oben mit einem Plan!</div>'}</div>`;
  },

  dishes() {
    if (!S.profile) return viewSetup();
    if (S.cook) return viewCook();
    const meal = gdMeal || mealNow();
    return `<header class="top"><h1>Gerichte</h1></header>
      <ul class="rows" style="margin-top:20px">${rowBtn({ act: 'dh-open', label: 'Was hab ich daheim?', sub: 'Zutaten antippen, passende Gerichte sehen' })}${rowBtn({ act: 'kp-open', label: 'Kochplan', sub: 'Zwei oder drei Gerichte zugleich, Schritt für Schritt' })}</ul>
      <div class="card gd-filter">
        <input type="search" data-bind="gd-q" placeholder="Gericht suchen …" autocomplete="off" value="${esc(gdQ)}">
        <div class="chips scroll">${GD_TYPES.map(([id, l]) => `<button class="chip ${meal === id ? 'on' : ''}" data-action="gd-meal" data-v="${id}">${l}</button>`).join('')}</div>
        <details class="fold" ${keep('gd-opt')}><summary>Für ${gdDayText()} · ${fmt(gdPort, gdPort % 1 ? 1 : 0)} ${gdPort === 1 ? 'Portion' : 'Portionen'}${gdAll ? ' · alle Mahlzeiten' : ''}${stilAktiv() && !gdStil ? ` · ${stilText()}` : ''}</summary>
          <div class="chips">${[...(gdDay === 0 || gdDay === 1 ? [] : [[gdDay, gdDayText().replace(/^g/, 'G')]]), [0, 'Heute'], [1, 'Morgen']].map(([v, l]) => `<button class="chip ${gdDay === v ? 'on' : ''}" data-action="gd-day" data-v="${v}">${l}</button>`).join('')}</div>
          <div class="chips">${[0.5, 1, 1.5, 2].map((x) => `<button class="chip ${gdPort === x ? 'on' : ''}" data-action="gd-port" data-v="${x}" aria-label="${fmt(x, x % 1 ? 1 : 0)} Portionen">${fmt(x, x % 1 ? 1 : 0)}×</button>`).join('')}</div>
          <label class="row small" style="margin-top:10px;gap:8px"><input type="checkbox" data-bind="gd-all" ${gdAll ? 'checked' : ''} style="width:auto"> Auch Gerichte für andere Mahlzeiten zeigen</label>
          ${stilAktiv() ? `<label class="row small" style="margin-top:10px;gap:8px"><input type="checkbox" data-bind="gd-stil" ${gdStil ? 'checked' : ''} style="width:auto"> Auch Gerichte, die nicht zu „${stilText()}“ passen</label>` : ''}</details>
      </div>
      <div id="gd-list">${gdListHtml()}</div>`;
  },
  progress() {
    if (!S.profile) return viewSetup();
    const T = targets(); const tr = weightTrend(); const wc = weeklyChange();
    const recent = tr.filter((e) => daysBetween(e.date, dayKey()) <= 120);
    const base = recent.length ? recent[0].date : dayKey();
    const labels = recent.map((e) => fmtShort(e.date));
    const names = exerciseNames().filter((n) => S.workouts.some((w) => w.exercises.some((e) => e.name === n && e.sets.some((s) => s.done))));
    if (!names.includes(progressExercise)) progressExercise = names[0] || '';
    const exPts = []; const exLabels = [];
    S.workouts.forEach((w) => {
      const ex = w.exercises.find((e) => e.name === progressExercise); if (!ex) return;
      const best = Math.max(0, ...ex.sets.filter((s) => s.done).map((s) => e1rm(num(s.kg), num(s.reps))));
      if (best > 0) { exPts.push([daysBetween(S.workouts[0].date, w.date), best]); exLabels.push(fmtShort(w.date)); }
    });
    const goal = S.profile.goalWeight;
    const hasCraving = (S.cravings || []).some((c) => daysBetween(c.date, dayKey()) <= 28) || Array.from({ length: 7 }, (_, i) => addDays(dayKey(), -i)).some((k) => treatKcal(k) > 0);
    const line = (l, sub, act) => `<li><span class="rowb"><span class="grow"><span class="rt">${l}</span><span class="rs">${sub}</span></span></span>${act ? `<button class="sm" data-action="${act}" aria-label="${l} eintragen">Eintragen</button>` : ''}</li>`;
    const empty = [mod('measures') && !S.measures.length ? line('Körpermaße', 'Alle 1–2 Wochen messen', 'measure-open') : '',
      mod('photos') && !photoCount && !photoAdd ? line('Fortschrittsfotos', 'Bleiben nur auf diesem iPhone', 'photo-add') : '',
      names.length ? '' : line('Kraft', 'Kommt nach dem ersten Training'), mod('craving') && !hasCraving ? line('Naschen-Muster', 'Kommt, sobald du Naschen einträgst') : ''].join('');
    return `<header class="top"><h1>Verlauf</h1></header>
      <div class="card">
        <div class="row between"><h2>Gewicht</h2><button class="ghost sm" data-action="weight-list">Einträge</button></div>
        <div class="stats">${stat(tr.length ? fmt(currentWeight(), 1) : '–', 'Trend (kg)')}
          ${stat(wc ? `<span class="${rateClass(wc.perWeek)}">${wc.perWeek > 0 ? '+' : ''}${fmt(wc.perWeek, 2)}</span>` : '–', 'kg pro Woche')}
          ${stat(goal ? fmt(Math.max(0, currentWeight() - goal), 1) : '–', 'kg bis zum Ziel')}</div>
        <div style="margin-top:12px">${lineChart([
          { pts: recent.map((e) => [daysBetween(base, e.date), e.kg]), color: 'var(--muted)', dots: true, labels },
          { pts: recent.map((e) => [daysBetween(base, e.date), e.trend]), color: 'var(--accent)', line: true },
        ], { yUnit: '' })}</div>
        <p class="muted small" style="margin-top:6px">Punkte = Messungen, Linie = geglätteter Trend.</p>
        ${rateHint(wc, T)}
        <form data-form="weight" style="margin-top:12px"><div class="grid2"><input name="kg" inputmode="decimal" placeholder="Gewicht (kg)" required>
          <input name="date" type="date" aria-label="Datum" value="${dayKey()}" max="${dayKey()}"></div><button class="primary main block" style="margin-top:8px">Gewicht eintragen</button></form>
      </div>
      ${mod('overview') ? overviewCard() : ''}
      ${mod('craving') && hasCraving ? cravingCard() : ''}
      ${mod('measures') && S.measures.length ? measuresCard() : ''}
      ${mod('photos') && (photoCount || photoAdd) ? `<div class="card">
        <div class="row between"><h2>Fortschrittsfotos</h2><label class="btn sm">+ Foto<input type="file" accept="image/*" id="photo-input" hidden></label></div>
        <p class="muted small">Gleiche Pose, gleiches Licht, am besten morgens. Fotos bleiben nur auf diesem iPhone (nicht im Backup).</p>
        <div class="seg" style="margin:8px 0"><label><input type="radio" name="pose" value="Vorne" checked><span>Vorne</span></label>
          <label><input type="radio" name="pose" value="Seite"><span>Seite</span></label><label><input type="radio" name="pose" value="Hinten"><span>Hinten</span></label></div>
        <div id="photo-grid" class="photo-grid"><div class="empty small">Lädt…</div></div>
      </div>` : ''}
      <div class="card">
        <h2>Verbrauch</h2>
        ${energyStatus()}
      </div>
      <div class="card">
        <div class="row between"><h2>Gewohnheiten · 4 Wochen</h2><button class="ghost sm" data-action="habits-manage">Bearbeiten</button></div>
        <p class="muted small" style="margin-top:-4px">Punkte = letzte 7 Tage. Antippen zeigt 4 Wochen, dort kannst du vergessene Tage nachtragen.</p>
        ${habitHistory()}
      </div>
      ${names.length ? `<div class="card">
        <h2>Kraft</h2>
        <select data-bind="progress-ex" aria-label="Übung">${names.map((n) => `<option ${n === progressExercise ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
          <div style="margin-top:10px">${lineChart([{ pts: exPts, color: 'var(--accent)', line: true, dots: true, labels: exLabels }])}</div>
          <p class="muted small" style="margin-top:6px">Geschätztes 1-Wiederholungs-Maximum (bester Satz pro Training). Bleibt die Kurve stabil, behältst du deine Muskeln.</p>
          ${relStrengthHtml()}
      </div>` : ''}
      ${empty ? `<div class="card" id="empty-areas"><h2>Noch leer</h2><ul class="rows">${empty}</ul></div>` : ''}`;
  },

  settings() {
    const p = S.profile; const T = p ? targets() : null;
    const row = (id, label, sub, val) => rowBtn({ act: 'pf', data: `data-id="${id}"`, label, sub, val: val ? `<span class="muted rv">${val}</span>` : '' });
    const group = (title, rows) => `<div class="card"><h2>${title}</h2><ul class="rows">${rows}</ul></div>`;
    const pz = (S.pauses || []).filter((x) => x.to >= dayKey()).sort((x, y) => x.from.localeCompare(y.from))[0]; const db = (S.dietBreaks || []).filter((x) => x.to >= dayKey()).sort((x, y) => x.from.localeCompare(y.from))[0];
    const span = (x) => (x ? (x.from <= dayKey() ? `bis ${fmtShort(x.to)}` : `ab ${fmtShort(x.from)}`) : 'keine');
    const due = p ? labDue() : []; const wk = p ? dietWeeksSinceBreak() : 0; const lb = S.settings.lastBackup;
    return `<header class="top"><h1>Profil</h1></header>
      ${p ? group('Deine Ziele', row('ziel', 'Tagesziel', `${T.protein} g Eiweiß · ${T.carbs} g KH · ${T.fat} g Fett`, `${fmt(T.kcal)} kcal`) + row('stil', 'Wie willst du essen?', 'Mediterran, weniger Kohlenhydrate, Keto, vegetarisch', stilText())
        + row('person', 'Über dich', [`${fmt(p.height)} cm`, `${fmt(p.age)} Jahre`, p.goalWeight ? `Ziel ${fmt(p.goalWeight, 1).replace(/,0$/, '')} kg` : ''].filter(Boolean).join(' · '))
        + rowBtn({ act: 'labs-open', label: 'Blutwerte', sub: due.length ? `Fällig: ${due.map((d) => esc(d.name.split(' (')[0])).join(', ')}` : '', val: `<span class="muted rv">${(S.labs || []).length ? 'eingetragen' : 'keine'}</span>` }))
        + group('Pausen', row('pause', 'Urlaub oder krank', '', span(pz)) + row('diaet', 'Diät-Pause', wk >= 12 && !dietBreakOn(dayKey()) ? `Seit ${wk} Wochen im Defizit` : '', span(db)))
        : `<div class="card">${profileForm(p)}</div>`}
      ${group('App', row('mods', 'Startseite und Bereiche', 'Was du siehst und in welcher Reihenfolge')
        + (melder && melder.eingerichtet() ? row('remind', 'Benachrichtigungen', '', melder.an() ? 'an' : 'aus') : '')
        + row('essen', 'Essen und Training', `Naschen ${snackBudget() ? `${fmt(snackBudget())} kcal` : 'aus'} · Teller ${plateCm()} cm · Pause ${S.settings.restSec} s`)
        + rowBtn({ act: 'habits-manage', label: 'Gewohnheiten', val: `<span class="muted rv">${activeHabits().length} aktiv</span>` })
        + '<li><a class="rowb" href="widget.html"><span class="grow"><span class="rt">Widget</span><span class="rs">Sprüche am Home- und Sperrbildschirm</span></span><i class="chev" aria-hidden="true"></i></a></li>')}
      ${group('Daten', row('daten', 'Backup und Import', portionFoods().length ? `${portionFoods().length} Yazio-Portionen umrechnen` : '', lb ? (daysBetween(lb, dayKey()) ? `vor ${daysBetween(lb, dayKey())} ${daysBetween(lb, dayKey()) === 1 ? 'Tag' : 'Tagen'}` : 'heute') : 'noch keines')
        + rowBtn({ act: 'reset', label: 'Alle Daten löschen' }) + row('info', 'Quellen und Version', '', APP_VERSION))}
      <input type="file" id="import-file" accept="application/json,.json" hidden>`;
  },
};
// Unterseiten im Profil (öffnen als Dialog, die Liste bleibt dahinter an derselben Stelle)
const PF = {
  ziel: () => { const p = S.profile; const T = targets(); return `<h2>Deine Tagesziele</h2>
        <div class="stats">${stat(fmt(T.kcal), 'kcal')}${stat(T.protein + ' g', 'Eiweiß')}${stat(Math.abs(T.deficit) < 20 ? '±0' : fmt(Math.abs(T.deficit)), T.deficit > -20 ? 'kcal Defizit' : 'kcal Überschuss')}</div>
        <div class="stats" style="margin-top:8px">${stat(T.carbs + ' g', 'Kohlenhydrate')}${stat(T.fat + ' g', 'Fett')}${stat(fmt(T.tdee), 'kcal Verbrauch')}</div>
        <details><summary>Wie wird das berechnet?</summary><p class="small muted" style="margin-top:8px">
          Verbrauch = Grundumsatz (Mifflin-St Jeor, ${fmt(T.bmr)} kcal) × Aktivitätsfaktor ${fmt(p.activity, 2)}.
          ${noDeficit() ? 'In Schwangerschaft und Stillzeit rechnet Ideal kein Defizit.' : !p.rate ? `Gewicht halten: Ziel = Verbrauch${p.holdAdj ? `, vorübergehend ${fmt(p.holdAdj)} kcal` : ''}.` : `Defizit für ${fmt(p.rate, 2)} % Körpergewicht pro Woche (≈ ${fmt(T.weeklyKg, 2)} kg) bei ca. 7.700 kcal pro kg Fett.`}
          Eiweiß ${dietStyle() === 'keto' ? '1,8' : '2'} g pro kg${T.bmi > 30 ? ' Referenzgewicht (BMI 27)' : ' Körpergewicht'} – das schützt die Muskeln.
          ${{ bal: 'Fett 0,8 g/kg für die Hormone, der Rest Kohlenhydrate als Trainingsenergie.', med: 'Mediterran: rund 35 % der Kalorien aus Fett, der Rest Kohlenhydrate.', lc: 'Weniger Kohlenhydrate: höchstens ein Viertel der Kalorien und 130 g, der Rest Fett.', keto: 'Keto: 30 g Kohlenhydrate, der Rest Fett.' }[dietStyle()]}
          Die Ziele passen sich automatisch an, wenn dein Gewicht sinkt.
          ${p.tdeeFactor && Math.abs(p.tdeeFactor - 1) > 0.005 ? `<br><br>Aus deinen echten Daten (Wochen-Check-in) ist dein Verbrauch ×${fmt(p.tdeeFactor, 2)} gegenüber der Formel (${fmt(T.formulaTdee)} → ${fmt(T.tdee)} kcal).` : ''}</p></details>
        ${p.tdeeFactor && Math.abs(p.tdeeFactor - 1) > 0.005 ? '<button class="ghost sm" data-action="tdee-reset">Auf Formel zurücksetzen</button>' : ''}`; },
  stil: () => stilPage(),
  person: () => `<h2>Über dich</h2>${profileForm(S.profile)}`,
  pause: () => `<h2>Urlaub oder krank</h2>
        <p class="small muted">In dieser Zeit laufen deine Serien nicht ab und der Morgen-Check pausiert.</p>
        <form data-form="pause"><div class="seg" style="margin:8px 0"><label><input type="radio" name="type" value="vacation" checked><span>Urlaub</span></label>
          <label><input type="radio" name="type" value="sick"><span>Krank</span></label></div>
          <div class="grid2"><div><label>Von</label><input type="date" name="from" value="${dayKey()}"></div><div><label>Bis</label><input type="date" name="to" value="${addDays(dayKey(), 6)}"></div></div>
          <button class="block" style="margin-top:10px">Pause eintragen</button></form>
        ${(S.pauses || []).filter((x) => x.to >= dayKey()).map((x) => `<div class="row between" style="margin-top:6px"><span class="small">${x.type === 'sick' ? 'Krank' : 'Urlaub'} ${fmtDay(x.from)} – ${fmtDay(x.to)}</span><button class="ghost sm" data-action="pause-del" data-from="${x.from}" data-to="${x.to}" aria-label="Pause löschen">✕</button></div>`).join('')}`,
  diaet: () => `<div id="diet-break"><h2>Diät-Pause</h2>
        <p class="small muted">Ein paar Wochen bewusst auf <b>Erhaltung</b> essen: Kalorienziel = dein Verbrauch, Eiweiß bleibt gleich. Hilft gegen Diät-Müdigkeit und für stressige Zeiten (z. B. rund um die Geburt). Danach geht's automatisch wieder ins Defizit.</p>
        ${dietWeeksSinceBreak() >= 12 && !dietBreakOn(dayKey()) ? `<div class="hint">Du bist seit ${dietWeeksSinceBreak()} Wochen im Defizit – nach 8–12 Wochen tut 1–2 Wochen Pause oft gut.</div>` : ''}
        <form data-form="diet-break"><div class="grid2"><div><label>Von</label><input type="date" name="from" value="${dayKey()}"></div><div><label>Bis</label><input type="date" name="to" value="${addDays(dayKey(), 13)}"></div></div>
          <div class="chips" style="margin-top:8px">${[[7, '1 Woche'], [14, '2 Wochen'], [28, '4 Wochen'], [42, '6 Wochen']].map(([d, l]) => `<button type="button" class="chip" data-action="break-len" data-d="${d}">${l}</button>`).join('')}</div>
          <button class="block" style="margin-top:10px">Diät-Pause eintragen</button></form>
        ${(S.dietBreaks || []).filter((x) => x.to >= dayKey()).sort((a, c) => a.from.localeCompare(c.from)).map((x) => `<div class="row between" style="margin-top:6px"><span class="small">${fmtDay(x.from)} – ${fmtDay(x.to)}${dietBreakOn(dayKey()) === x ? ' · läuft' : ''}</span>
          <button class="ghost sm" data-action="break-del" data-from="${x.from}" aria-label="Diät-Pause löschen">✕</button></div>`).join('')}</div>`,
  mods: () => `<h2>Startseite und Bereiche</h2><button class="block" style="margin:8px 0" data-action="dash-open">Startseite anpassen</button>
    <p class="small muted">Blende aus, was du nicht brauchst. Es wird nichts gelöscht.</p><ul class="list">${MODULES.map(([id, l]) => `<li><label class="switch"><input type="checkbox" data-bind="mod" data-id="${id}" ${mod(id) ? 'checked' : ''}><span></span></label><div class="grow">${l}</div></li>`).join('')}</ul>`,
  remind: () => remindCard(),
  essen: () => `<h2>Essen und Training</h2><h3 class="pf-h">Naschen</h3>
        <label>Tägliches Nasch-Budget</label>
        <select data-bind="snack-budget">${[[0, 'aus (gar nicht naschen)'], [100, '100 kcal'], [150, '150 kcal (empfohlen)'], [200, '200 kcal'], [250, '250 kcal']].map(([v, l]) => `<option value="${v}" ${snackBudget() === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="row" style="gap:8px;margin-top:10px"><input type="checkbox" data-bind="ask-trigger" style="width:auto" ${S.settings.askTrigger === false ? '' : 'checked'}> Nach dem Naschen nach dem Auslöser fragen</label>
        <p class="muted small" style="margin-top:6px">Süßes wird beim Eintragen automatisch erkannt (Häkchen „Zählt als Naschen“). „Kein Naschen“ gilt als erfüllt, solange du im Budget bleibst.</p>
    <h3 class="pf-h">Tellerfoto</h3>
        <label>Durchmesser deiner Teller</label>
        <select data-bind="plate">${[21, 23, 25, 26, 27, 28, 30, 32].map((c) => `<option value="${c}" ${plateCm() === c ? 'selected' : ''}>${c} cm${c === 27 ? ' (üblich)' : ''}</option>`).join('')}</select>
        <p class="muted small" style="margin-top:6px">Von Rand zu Rand. Damit schätzt die App die Menge am Foto genauer.</p>
    <h3 class="pf-h">Training</h3>
        <label>Pausenzeit zwischen Sätzen</label>
        <select data-bind="rest">${[60, 90, 120, 150, 180].map((s) => `<option value="${s}" ${S.settings.restSec === s ? 'selected' : ''}>${s / 60 >= 1 ? fmt(s / 60, s % 60 ? 1 : 0) + ' min' : s + ' s'}</option>`).join('')}</select>`,
  daten: () => `<h2>Backup und Import</h2>
        <p class="small muted">Deine Daten liegen ${abgleich && abgleich.aktiv() ? '' : 'nur '}auf diesem iPhone. Mach ab und zu ein Backup (z. B. in die Dateien-App oder iCloud Drive).</p>
        <div class="btns"><button data-action="export">Backup exportieren</button><button data-action="import">Backup / Import laden</button></div>
        ${portionHint() ? `<div class="btns" style="margin-top:8px">${portionHint()}</div>` : ''}
        <p class="small muted">Import aus Yazio: Apple-Health-Export → umgewandelte Datei hier laden. Wird <b>dazugefügt</b>, nichts wird überschrieben.</p>
        ${abgleich ? `<h3 class="pf-h">Abgleich mit dem Dashboard</h3><div id="abgleich-box">${abgleichBox()}</div>` : ''}`,
  info: () => `<h2>Quellen und Version</h2><p class="small">App-Version ${APP_VERSION}</p><p class="muted small">Lebensmitteldaten: Open Food Facts (ODbL) · Bundeslebensmittelschlüssel BLS 4.0, Max Rubner-Institut (2025), CC BY 4.0, Auszug gerundet. Fotomengen: gelernt mit Nutrition5k (Google, CC BY 4.0). Körper-Grafik: MuscleMap von Melih Colpan (MIT). Richtwerte ohne Gewähr.</p>`,
};

// Abgleich mit dem Dashboard (Profil → Backup und Import)
function abgleichBox() {
  const info = '<p class="small muted">Nur Gewicht und erledigte Trainings werden verschlüsselt hochgeladen, damit das Dashboard sie lesen kann.</p>';
  if (!abgleich.aktiv()) return `${info}<div class="btns"><button data-action="abgleich-an">Einschalten</button></div>`;
  const st = abgleich.status(); const z = abgleich.zuletzt();
  const wann = z ? `Zuletzt hochgeladen ${dayKey(new Date(z)) === dayKey() ? 'heute' : 'am ' + fmtDay(dayKey(new Date(z)))} um ${new Date(z).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })}` : 'Noch nichts hochgeladen';
  return `${info}<p>Dein Code: <b style="user-select:all">${abgleich.code()}</b></p>
    <p class="small muted" role="status">${st.art === 'fehler' ? `<b>Fehler: ${esc(st.text)}.</b> ${wann}.` : st.art === 'laeuft' ? 'Lädt hoch …' : wann + '.'}</p>
    <div class="btns"><button data-action="abgleich-kopieren">Code kopieren</button><button data-action="abgleich-aus">Ausschalten</button></div>`;
}
function abgleichZeigen() { const el = document.getElementById('abgleich-box'); if (el) el.innerHTML = abgleichBox(); }

function viewSetup() {
  return `<header class="top"><h1>Willkommen</h1></header>
    <div class="card quote">Lass uns deine Ziele festlegen: abnehmen und dabei die Muskeln behalten.</div>
    <div class="card">${profileForm(null)}</div>`;
}

function profileForm(p) {
  const v = p || { sex: 'm', age: '', height: '', weight: '', goalWeight: '', activity: 1.45, rate: 0.5, trainDays: 3 };
  const opt = (list, cur) => list.map(([val, lab]) => `<option value="${val}" ${Number(cur) === val ? 'selected' : ''}>${lab}</option>`).join('');
  return `<form data-form="profile">
    ${p ? '' : '<h2>Über dich</h2>'}
    <div class="seg"><label><input type="radio" name="sex" value="m" ${v.sex === 'm' ? 'checked' : ''}><span>Mann</span></label>
      <label><input type="radio" name="sex" value="f" ${v.sex === 'f' ? 'checked' : ''}><span>Frau</span></label></div>
    <div class="grid2">
      <div><label>Alter</label><input name="age" inputmode="numeric" value="${v.age}" required></div>
      <div><label>Größe (cm)</label><input name="height" inputmode="numeric" value="${v.height}" required></div>
      ${p ? '' : `<div><label>Gewicht (kg)</label><input name="weight" inputmode="decimal" value="${v.weight}" required></div>`}
      <div><label>Zielgewicht (kg)</label><input name="goalWeight" inputmode="decimal" value="${v.goalWeight || ''}" placeholder="optional"></div>
    </div>
    <label>Alltagsaktivität (inkl. Training)</label><select name="activity">${opt(ACTIVITY, v.activity)}</select>
    <label>Abnehmen oder halten</label><select name="rate">${opt(RATES, v.rate)}</select>
    <label>Etappen auf dem Weg zum Ziel</label><select name="stepKg">${opt([[1, 'alle 1 kg'], [2, 'alle 2 kg'], [3, 'alle 3 kg'], [5, 'alle 5 kg']], v.stepKg || 2)}</select>
    <label>Trainings pro Woche (Ziel)</label><select name="trainDays">${opt([[2, '2×'], [3, '3× (empfohlen)'], [4, '4×'], [5, '5×'], [6, '6×']], v.trainDays || 3)}</select>
    ${p ? `<details><summary>Ziele manuell überschreiben</summary><div class="grid2">
      <div><label>kcal pro Tag</label><input name="kcalOverride" inputmode="numeric" value="${p.kcalOverride || ''}" placeholder="automatisch"></div>
      <div><label>Eiweiß (g)</label><input name="proteinOverride" inputmode="numeric" value="${p.proteinOverride || ''}" placeholder="automatisch"></div></div></details>` : ''}
    <button class="primary main block" style="margin-top:16px">${p ? 'Speichern' : 'Los geht’s'}</button>
  </form>`;
}

function viewActiveWorkout() {
  const a = S.active;
  return `<header class="top"><div class="row between"><div><h1>${esc(a.name)}</h1>
      <span class="small" id="elapsed">${fmtDuration(Date.now() - a.start)}</span></div>
      <button class="primary" data-action="finish-workout">Fertig</button></div></header>
    ${mobWarmRow(a)}
    ${a.exercises.map((ex, ei) => {
      const last = lastPerformance(ex.name); const kind = exKind(ex.name, ex.target);
      const ssTop = ex.ss && a.exercises[ei + 1]; const ssBottom = ei > 0 && a.exercises[ei - 1].ss;
      return `<div class="card ${ssTop ? 'ss-top' : ''} ${ssBottom ? 'ss-bottom' : ''}">
        ${ssTop ? '<div class="ss-label">Supersatz – abwechselnd, Pause erst nach beiden</div>' : ''}
        <div class="row between"><h2 style="margin:0">${esc(ex.name)}</h2>
          <div class="row" style="gap:2px"><button class="ghost sm" data-action="ex-tools" data-ex="${ei}" aria-label="Werkzeuge">Mehr</button>
          <button class="ghost sm" data-action="remove-ex" data-ex="${ei}" aria-label="${esc(ex.name)} entfernen">✕</button></div></div>
        <div class="muted small">${ex.target ? `Ziel: ${ex.sets.length} × ${esc(ex.target)}${kind.side ? ' pro Seite' : ''}` : ''}${last ? `${ex.target ? ' · ' : ''}Letztes Mal: ${last.sets.map((s) => fmtSet(s, kind)).join(', ')}` : ''} · ${fmt(restFor(ex) / 60, 1).replace(',0', '')} min Pause</div>
        ${ex.sug ? `<div class="sug ${ex.sug.up ? 'up' : ''}"><b>${kind.timed ? `${ex.sug.reps} s` : (kind.bw || kind.band) && !ex.sug.kg ? `${ex.sug.reps} Wdh.` : `${fmt(ex.sug.kg, 1)} kg × ${ex.sug.reps}`}</b> · ${esc(ex.sug.note)}${ex.sug.next ? `<button class="sm block" style="margin-top:8px" data-action="ladder" data-ex="${ei}" data-name="${esc(ex.sug.next)}">Wechseln zu: ${esc(ex.sug.next)}</button>` : ''}</div>` : trainCue(ex.name) && !last ? `<div class="sug">${esc(trainCue(ex.name)[0])}</div>` : ''}
        ${ex.stalled && !deloadActive() ? '<div class="sug warnbox">Seit 3 Einheiten kein Fortschritt. Mehr dazu im Hinweis unter „Training“.</div>' : ''}
        <table class="sets"><thead><tr><th>Satz</th>${kind.band ? '' : `<th>${kind.help && !kind.bw ? 'kg Hilfe' : kind.bw || kind.timed ? '+kg' : 'kg'}</th>`}<th>${kind.timed ? 'Sek.' : kind.side ? 'Wdh./Seite' : 'Wdh.'}</th><th></th></tr></thead><tbody>
        ${ex.sets.map((s, si) => `<tr class="${s.done ? 'done' : ''} ${s.warm ? 'warm' : ''} ${s.drop ? 'drop' : ''}"><td>${s.warm ? 'A' : s.drop ? 'D' : s.pr ? '★' : si + 1 - ex.sets.slice(0, si).filter((x) => x.warm || x.drop).length}</td>
          ${kind.band ? '' : `<td><input inputmode="decimal" value="${esc(s.kg)}" data-bind="set" data-ex="${ei}" data-set="${si}" data-field="kg" aria-label="Satz ${si + 1}: kg"></td>`}
          <td><input inputmode="numeric" value="${esc(s.reps)}" data-bind="set" data-ex="${ei}" data-set="${si}" data-field="reps" placeholder="${(repRange(ex.target) || [''])[0]}" aria-label="Satz ${si + 1}: ${kind.timed ? 'Sekunden' : 'Wiederholungen'}"></td>
          <td><button class="chk" data-action="toggle-set" data-ex="${ei}" data-set="${si}" aria-label="Satz erledigt">✓</button></td></tr>`).join('')}
        </tbody></table>
        <div class="feel"><span class="muted small">Wie war's?</span>
          ${[['easy', 'Leicht'], ['good', 'Gut'], ['hard', 'Am Limit']].map(([v, l]) => `<button class="sm ${ex.feel === v ? 'on' : ''}" data-action="set-feel" data-ex="${ei}" data-v="${v}">${l}</button>`).join('')}</div>
        <div class="btns" style="margin-top:8px"><button class="sm" data-action="add-set" data-ex="${ei}">+ Satz</button>
          ${kind.timed ? '' : `<button class="sm" data-action="add-drop" data-ex="${ei}">+ Drop</button>`}
          ${ex.sets.length > 1 ? `<button class="sm" data-action="remove-set" data-ex="${ei}">− Satz</button>` : ''}
          ${a.exercises[ei + 1] ? `<button class="sm ${ex.ss ? 'on-ss' : ''}" data-action="toggle-ss" data-ex="${ei}">${ex.ss ? 'Supersatz lösen' : 'Supersatz'}</button>` : ''}</div>
      </div>`;
    }).join('')}
    <button class="block" data-action="add-ex">+ Übung hinzufügen</button>
    <button class="danger block" style="margin-top:8px" data-action="cancel-workout">Training verwerfen</button>`;
}

const MEASURES = [['waist', 'Bauch (Nabelhöhe)'], ['hips', 'Hüfte'], ['chest', 'Brust'], ['arm', 'Oberarm'], ['thigh', 'Oberschenkel']];
function measuresCard() {
  const ms = [...S.measures].sort((x, y) => x.date.localeCompare(y.date));
  const first = (k) => ms.find((m) => m[k]); const last = (k) => [...ms].reverse().find((m) => m[k]);
  const rows = MEASURES.map(([k, l]) => {
    const f = first(k); const z = last(k); if (!z) return '';
    const d = f && f !== z ? z[k] - f[k] : null;
    return `<li><div class="grow">${l}</div><b class="num">${fmt(z[k], 1)} cm</b>
      <span class="small num ${d === null ? 'muted' : d < 0 ? 'good' : d > 0 ? (k === 'waist' || k === 'hips' ? 'warn' : 'good') : 'muted'}" style="min-width:64px;text-align:right">${d === null ? '' : `${d > 0 ? '+' : ''}${fmt(d, 1)}`}</span></li>`;
  }).join('');
  const waist = ms.filter((m) => m.waist);
  const base = waist.length ? waist[0].date : dayKey();
  return `<div class="card">
    <div class="row between"><h2>Körpermaße</h2><button class="ghost sm" data-action="measure-open">+ Messen</button></div>
    ${rows ? `<ul class="list">${rows}</ul><p class="muted small">Veränderung seit der ersten Messung.</p>` : '<div class="empty small">Noch keine Messungen.</div>'}
    ${waist.length >= 2 ? `<div style="margin-top:8px">${lineChart([{ pts: waist.map((m) => [daysBetween(base, m.date), m.waist]), color: 'var(--accent)', line: true, dots: true, labels: waist.map((m) => fmtShort(m.date)) }])}</div>` : ''}
    <div class="hint">Bauchumfang sinkt + Kraft bleibt = Fett weg, Muskeln behalten – auch wenn die Waage mal hängt. Alle 1–2 Wochen messen, morgens, entspannt.</div>
  </div>`;
}
function openMeasure() {
  const lastV = (k) => { const z = [...S.measures].sort((x, y) => y.date.localeCompare(x.date)).find((m) => m[k]); return z ? z[k] : ''; };
  openSheet(`<h2>Körpermaße</h2><p class="muted small">In cm, Maßband locker anlegen. Leere Felder werden ignoriert.</p>
    <form data-form="measure">
      <label>Datum</label><input type="date" name="date" value="${dayKey()}" max="${dayKey()}">
      <div class="grid2">${MEASURES.map(([k, l]) => `<div><label>${l}</label><input name="${k}" inputmode="decimal" placeholder="${lastV(k) ? fmt(lastV(k), 1) : 'cm'}"></div>`).join('')}</div>
      <button class="primary block" style="margin-top:14px">Speichern</button>
    </form>`);
}

// Fotos liegen in IndexedDB (zu groß für localStorage)
const fotoDB = (name) => ({
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('photos', mode); const req = fn(t.objectStore('photos'));
      t.oncomplete = () => res(req ? req.result : undefined); t.onerror = () => rej(t.error);
    });
  },
  all() { return this.run('readonly', (s) => s.getAll()); },
  put(p) { return this.run('readwrite', (s) => s.put(p)); },
  del(id) { return this.run('readwrite', (s) => s.delete(id)); },
});
const PhotoDB = fotoDB('ideal-photos');
const TellerDB = fotoDB('ideal-teller');   // Tellerfotos, die noch auf das Eintragen warten
let photoUrls = [];
function compressImage(file, max = 1280) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild'))), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Bild')); };
    img.src = url;
  });
}
let photoCount = 0; let photoAdd = false;   // ohne Fotos nur eine Zeile im Verlauf
async function fillPhotos() {
  let grid = $('#photo-grid');
  let list = [];
  try { list = await PhotoDB.all(); } catch (e) { if (grid) grid.innerHTML = '<div class="empty small">Fotos werden in diesem Browser nicht unterstützt.</div>'; return; }
  if (view !== 'progress') return;
  if (!!photoCount !== !!list.length) { photoCount = list.length; if (photoCount) photoAdd = false; render(); return; }
  photoUrls.forEach((u) => URL.revokeObjectURL(u)); photoUrls = [];
  list.sort((x, y) => y.date.localeCompare(x.date) || y.id.localeCompare(x.id));
  grid = $('#photo-grid'); if (!grid) return;
  grid.innerHTML = list.length ? list.map((p) => {
    const u = URL.createObjectURL(p.blob); photoUrls.push(u);
    return `<button class="ph" data-action="photo-open" data-id="${p.id}" style="background-image:url('${u}')"><span>${fmtShort(p.date)} · ${esc(p.pose)}</span></button>`;
  }).join('') : '<div class="empty small">Noch keine Fotos.</div>';
}
async function openPhoto(id) {
  const list = (await PhotoDB.all()).sort((x, y) => x.date.localeCompare(y.date));
  const p = list.find((x) => x.id === id); if (!p) return;
  const same = list.filter((x) => x.pose === p.pose);
  const first = same[0];
  const u1 = URL.createObjectURL(p.blob); photoUrls.push(u1);
  let cmp = '';
  if (first && first.id !== p.id) {
    const u0 = URL.createObjectURL(first.blob); photoUrls.push(u0);
    cmp = `<h3 style="margin:14px 0 6px">Vergleich ${esc(p.pose)}</h3><div class="cmp"><figure><img src="${u0}" alt=""><figcaption>${fmtDay(first.date)}</figcaption></figure>
      <figure><img src="${u1}" alt=""><figcaption>${fmtDay(p.date)} · ${daysBetween(first.date, p.date)} Tage später</figcaption></figure></div>`;
  }
  openSheet(`<h2>${esc(p.pose)} · ${fmtDay(p.date)}</h2><img class="photo-full" src="${u1}" alt="">${cmp}
    <button class="danger block" data-action="photo-delete" data-id="${p.id}">Foto löschen</button>`);
}

function deloadCard() {
  if (deloadActive()) return `<div class="card checkin"><h2>Entlastungswoche aktiv</h2>
    <p class="small">Bis ${fmtDay(S.deloadUntil)}: ~10 % weniger Gewicht und 1 Satz weniger pro Übung. Danach geht's meist mit frischer Kraft weiter.</p>
    <button class="sm" data-action="deload-stop">Vorzeitig beenden</button></div>`;
  const st = strengthTrend(); const cut = cutting();
  if (cut && st && st.falls.length >= 2) { const [txt, act] = strengthCause(); return `<div class="card checkin"><h2>Deine Kraft geht zurück</h2>
    <p class="small">Bei <b>${st.falls.slice(0, 3).map(esc).join(', ')}</b> schaffst du weniger als vor ein paar Wochen. ${txt}</p>${act ? '<button class="block" data-action="deload-start">1 Woche entlasten</button>' : ''}</div>`; }
  if (cut && st && st.med > -0.03) { const tr = weightTrend(); const b = tr.find((x) => x.date >= addDays(dayKey(), -42)); const d = b ? b.trend - tr[tr.length - 1].trend : 0; const w = b ? Math.round(daysBetween(b.date, dayKey()) / 7) : 0;
    return `<p class="small strength">${w > 1 ? `Seit ${w} Wochen: ` : ''}Gewicht −${fmt(Math.max(0, d), 1)} kg, <b>Kraft ${st.med >= 0.03 ? 'gestiegen' : 'gehalten'}</b>. Genau so soll es beim Abnehmen sein.</p>`; }
  const names = [...new Set(curPlans().flatMap(stalledInPlan))];
  if (names.length < 2) return '';
  return `<div class="card checkin"><h2>Entlastungswoche empfohlen</h2>
    <p class="small">Bei <b>${names.slice(0, 4).map(esc).join(', ')}</b> geht seit 3 Einheiten nichts weiter. Eine leichtere Woche bringt oft wieder Schwung.</p>
    <button class="block" data-action="deload-start">1 Woche entlasten</button></div>`;
}

function kcalBars(days, goal) {
  const W = 320; const H = 120; const max = Math.max(goal * 1.25, ...days.map((k) => dayTotals(k).kcal));
  const bw = (W - 20) / days.length;
  let out = `<svg class="chart" viewBox="0 0 ${W} ${H + 16}">`;
  const gy = H - (goal / max) * H;
  days.forEach((k, i) => {
    const v = dayTotals(k).kcal; const h = (v / max) * H;
    const color = !v ? 'var(--card-2)' : v > goal * 1.05 ? 'var(--sun)' : 'var(--accent)';
    out += `<rect x="${10 + i * bw + 5}" y="${H - Math.max(h, 3)}" width="${bw - 10}" height="${Math.max(h, 3)}" rx="5" fill="${color}"/>`;
    out += `<text x="${10 + i * bw + bw / 2}" y="${H + 13}" text-anchor="middle">${keyToDate(k).toLocaleDateString('de-AT', { weekday: 'short' })}</text>`;
  });
  out += `<line x1="6" x2="${W - 6}" y1="${gy}" y2="${gy}" stroke="var(--text)" stroke-dasharray="4 4" opacity=".5"/>`;
  return out + '</svg>';
}

function mealNow() { const h = new Date().getHours(); return h < 10 ? 'breakfast' : h < 14 ? 'lunch' : h < 17 ? 'snack' : 'dinner'; }
function rateClass(perWeek) {
  const pct = (-perWeek / currentWeight()) * 100;
  return pct > 1.1 ? 'warn' : pct >= 0.2 ? 'good' : 'muted';
}
function proteinHint(d, T) {
  const h = new Date().getHours();
  if (h >= 15 && d.p < T.protein * 0.5) return `<div class="hint">Noch <b>${fmt(T.protein - d.p)} g Eiweiß</b> offen – z. B. Skyr, Magerquark, Hühnerbrust oder ein Shake.</div>`;
  return '';
}
function rateHint(wc, T) {
  if (noDeficit()) return '<div class="hint">In Schwangerschaft und Stillzeit rechnet Ideal kein Defizit. Wie viel du zunehmen sollst, weiß deine Ärztin oder Hebamme.</div>';
  if (dietBreakOn(dayKey())) return '';
  if (!wc || wc.days < 13) return '<div class="hint">Wiege dich möglichst täglich. Nach ca. 2 Wochen bekommst du hier Tipps, ob dein Tempo passt.</div>';
  const pct = (-wc.perWeek / currentWeight()) * 100;
  const target = S.profile.rate; const g = goalSince();
  if (!target || (g && g.n >= 3)) {
    if (Math.abs(pct) < 0.25) return '<div class="hint">✓ Dein Gewicht bleibt stabil.</div>';
    return pct > 0 ? `<div class="hint">Du nimmst noch ab (${fmt(-wc.perWeek, 2)} kg pro Woche). Zum Halten: <b>100–200 kcal mehr</b> essen.</div>`
      : `<div class="hint">Du nimmst gerade zu (${fmt(wc.perWeek, 2)} kg pro Woche). Ein paar Tage sind meist Wasser. Bleibt es so: <b>100–200 kcal weniger</b> oder mehr gehen.</div>`;
  }
  if (pct > target + 0.4) return `<div class="hint">Du nimmst schneller ab als geplant (${fmt(pct, 2)} % statt ${fmt(target, 2)} %/Woche). Für den Muskelerhalt: ruhig <b>100–200 kcal mehr</b> essen.</div>`;
  if (pct < Math.max(0.15, target - 0.3)) {
    // schlank oder schon an der Untergrenze: nie zu noch weniger Essen raten
    if (T.bmi < 20 || T.kcal <= (S.profile.sex === 'm' ? 1500 : 1200)) return `<div class="hint">Es geht langsamer als geplant. Noch weniger essen wäre hier nicht gut. ${T.bmi < 20 ? 'Du bist schon schlank: Gewicht halten und trainieren bringt dir mehr.' : 'Besser: <b>2.000 Schritte mehr</b> pro Tag und prüfen, ob alles eingetragen ist.'}</div>`;
    return '<div class="hint">Es geht langsamer als geplant. Prüfe, ob du alles einträgst. Sonst: <b>ca. 100–150 kcal weniger</b> oder <b>2.000 Schritte mehr</b> pro Tag.</div>';
  }
  return `<div class="hint">✓ Dein Tempo passt (${fmt(pct, 2)} % pro Woche). Weiter so!</div>`;
}
function loggingStreak() {
  const eaten = (k) => dayEntries(k).some((e) => !e.planned || k === dayKey());
  let n = 0; let k = dayKey(); let guard = 0;
  if (!eaten(k)) k = addDays(k, -1);
  while (guard++ < 3650) { if (eaten(k)) n++; else if (!pauseOn(k)) break; k = addDays(k, -1); }   // Urlaub und Kranksein unterbrechen die Serie nicht
  return n;
}

// ---------------------------------------------------------------- Render
function render() {
  $('#main').innerHTML = views[view](); $('#main').dataset.view = view; a11y($('#main'));
  document.body.classList.toggle('mobi-on', view === 'training' && !!(S.mobAct || S.krAct));
  keepAwake(((!!S.active || mobRun() || krOn()) && view === 'training') || (!!S.cook && view === 'dishes'));
  if (view === 'progress') fillPhotos();
  if (sheetLive) { const s = $('#sheet'); const y = s.scrollTop; s.innerHTML = SHEET_TOP + sheetLive(); s.scrollTop = y; a11y(s); }
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.nav === view));
}
function go(v) { if (v !== 'training') { mobPause(); krPause(); } view = v; notesOpen = false; render(); window.scrollTo(0, 0); }

let toastT;
let toastUndo = null;
function toast(msg, undo) {   // undo: Funktion, die den alten Stand wiederherstellt
  const el = $('#toast'); el.textContent = msg; el.hidden = false; toastUndo = undo || null;
  el.classList.toggle('undo', !!undo);
  if (undo) { const b = document.createElement('button'); b.type = 'button'; b.dataset.action = 'undo'; b.textContent = 'Rückgängig'; el.append(b); }
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; toastUndo = null; }, undo ? 7000 : 2200);
}

// Bottom Sheet
let sheetClose = null; let sheetDirty = false;   // sheetDirty: im Dialog wurde etwas eingetippt
let sheetLive = null;   // zeichnet den offenen Dialog nach einer Änderung neu
const SHEET_TOP = '<div class="sheet-top"><div class="handle"></div><button type="button" class="close" data-action="close-sheet" aria-label="Schließen">✕</button></div>';
// Bedienhilfen: Beschriftungen mit ihren Feldern verbinden, Dialog benennen
function a11y(root) {
  root.querySelectorAll('label').forEach((l) => {
    if (l.htmlFor || l.querySelector('input, select, textarea')) return;
    const f = l.nextElementSibling; const c = f && (f.matches('input, select, textarea') ? f : null);
    if (c && !c.getAttribute('aria-label')) c.setAttribute('aria-label', l.textContent.trim());
  });
  if (root.id === 'sheet') { const h = root.querySelector('h2'); root.setAttribute('aria-label', h ? h.textContent.trim() : 'Dialog'); }
}
function openLive(fn) { openSheet(fn()); sheetLive = fn; }
function openSheet(html, onClose) {
  sheetLive = null; sheetDirty = false; const wasOpen = !$('#sheet-backdrop').hidden;
  if (sheetClose) { const f = sheetClose; sheetClose = null; f(); }
  $('#sheet').innerHTML = SHEET_TOP + html;
  $('#sheet').style.transform = '';
  $('#sheet-backdrop').hidden = false;
  $('#sheet').scrollTop = 0; a11y($('#sheet'));
  ['#main', '#nav'].forEach((x) => { $(x).inert = true; });
  if (!wasOpen) $('#sheet').focus({ preventScroll: true });
  sheetClose = onClose || null;
}
function closeSheet() {
  const live = sheetLive; sheetLive = null; sheetDirty = false;
  ['#main', '#nav'].forEach((x) => { $(x).inert = false; });
  $('#sheet-backdrop').hidden = true;
  $('#sheet').innerHTML = '';
  if (sheetClose) { const f = sheetClose; sheetClose = null; f(); }
  if (addSession) { const t = addSession.treat; addSession = null; if (t) afterTreat(foodDate); }   // Naschen erst nach „Fertig“ abfragen
  if (live && view === 'settings') render();   // Werte in der Liste nachziehen
}

// ---------------------------------------------------------------- Essen-Dialoge
let addMeal = 'breakfast';
let searchResults = [];

function mealTotals(m) { return m.items.reduce((t, i) => ({ kcal: t.kcal + i.kcal, p: t.p + i.p }), { kcal: 0, p: 0 }); }
// Favoriten: häufigste Lebensmittel der letzten 30 Tage mit deiner üblichen Menge
let favList = [];
function favorites() {
  const counts = {};
  for (let i = 0; i < 30; i++) {
    const k = addDays(dayKey(), -i);
    for (const e of dayEntries(k)) {
      if (!e.foodId || !e.grams) continue;
      const c = counts[e.foodId] || (counts[e.foodId] = { n: 0, grams: [], e });
      c.n++; c.grams.push(e.grams);
    }
  }
  return Object.values(counts).filter((c) => c.n >= 2).sort((x, y) => y.n - x.n).slice(0, 8).map((c) => {
    const g = c.grams.sort((x, y) => x - y)[Math.floor(c.grams.length / 2)];   // Median-Menge
    const food = getFood(c.e.foodId) || { id: c.e.foodId, name: c.e.name, brand: c.e.brand, n: c.e.n, portion: c.e.portion, portionName: c.e.portionName, pp: c.e.pp };
    return { food, grams: g, n: c.n, treat: !!c.e.treat };
  });
}
function favoritesHtml() {
  favList = favorites();
  if (!favList.length) return '';
  return `<div class="favs"><p class="muted small" style="margin:12px 0 6px">Mit einem Tipp – deine Häufigsten</p><div class="chips">${favList.map((f, i) =>
    `<button class="chip fav" data-action="fav-add" data-i="${i}">${esc(f.food.name.length > 22 ? f.food.name.slice(0, 21) + '…' : f.food.name)} <span class="muted">${amountText(f.food, f.grams)}</span></button>`).join('')}</div></div>`;
}
function addFavorite(i) {
  const f = favList[i]; if (!f) return;
  const m = macrosFor(f.food.n, f.grams);
  const entry = { id: uid(), foodId: f.food.id, name: f.food.name, brand: f.food.brand, n: f.food.n, portion: f.food.portion, portionName: f.food.portionName, ...(f.food.pp ? { pp: true } : {}),
    grams: f.grams, meal: addMeal, treat: f.treat || isTreatFood(f.food), ...m };
  addEntry(foodDate, entry); rememberFood(f.food);
  entryAdded(entry, foodDate);
}
// ---- Wie immer?: was du zu dieser Mahlzeit meistens isst (Werktag und Wochenende getrennt), mit einem Tipp eintragen
let usualLast = null;   // zuletzt so eingetragen, zum Zurücknehmen
function usualMeal(k, meal) {
  const wd = (d) => { const x = new Date(`${d}T12:00`).getDay(); return x === 0 || x === 6; }; const key = (e) => e.foodId || `${e.name}|${e.brand || ''}`;
  const days = [];   // die letzten 12 passenden Mahlzeiten aus 8 Wochen; Boxen, Naschen, reine kcal-Einträge und offene Pläne zählen nicht
  for (let i = 1; i <= 56 && days.length < 12; i++) {
    const d = addDays(k, -i); if (wd(d) !== wd(k) || d > dayKey()) continue;
    const m = new Map(); dayEntries(d).filter((e) => e.meal === meal && e.grams && e.kcal > 0 && !e.planned && !e.box && !e.treat).forEach((e) => { if (!m.has(key(e))) m.set(key(e), e); });
    if (m.size) days.push(m);
  }
  let best = null;   // Kombination, die oft vorkommt und möglichst vollständig ist
  const sets = days.map((m) => [...m.keys()]);
  for (const a of sets) for (const b of sets) {
    const set = a.filter((x) => b.includes(x)); if (!set.length) continue;
    const n = sets.filter((s) => set.every((x) => s.includes(x))).length; if (n < 3 || n / days.length < 0.4) continue;
    const score = n * set.length ** 0.7; if (!best || score > best.score) best = { score, set, n };
  }
  if (!best) return null;
  const items = best.set.map((x) => { const l = days.filter((m) => m.has(x)).map((m) => m.get(x)).sort((p, q) => p.grams - q.grams); return l[Math.floor((l.length - 1) / 2)]; });   // mittlere Menge
  const kcal = items.reduce((t, e) => t + e.kcal, 0);
  return kcal < 30 ? null : { items, kcal, p: items.reduce((t, e) => t + e.p, 0), n: best.n, of: days.length };
}
function usualHtml(k, meal) {
  if (dayEntries(k).some((e) => e.meal === meal)) return usualLast && usualLast.k === k && usualLast.meal === meal ? '<button class="ghost sm" data-action="usual-undo">Zurücknehmen</button>' : '';
  const u = usualMeal(k, meal); if (!u) return '';
  return `<button class="usual ${k === dayKey() && meal === mealNow() ? '' : 'quiet'}" data-action="usual-add" data-meal="${meal}"><span class="grow"><b>Wie immer?</b><span class="sub">${u.items.map((e) => `${esc(e.name)} ${amountText(e, e.grams)}`).join(', ')}</span></span><span class="num">${fmt(u.kcal)} kcal</span></button>`;
}
function savedMealsHtml() {
  if (!S.meals.length) return '';
  return `<div id="saved-meals"><p class="muted small" style="margin:12px 0 0">Gespeicherte Mahlzeiten</p><ul class="list">${S.meals.map((m) => {
    const t = mealTotals(m);
    return `<li class="tap" data-action="meal-use" data-id="${m.id}"><div class="grow"><div class="title">${esc(m.name)}</div>
      <div class="sub">${m.items.map((i) => esc(i.name)).join(', ')}</div></div>
      <span class="num small">${fmt(t.kcal)} kcal<br><span class="muted">${fmt(t.p)} g E</span></span>
      <button class="ghost" data-action="meal-delete" data-id="${m.id}" aria-label="Löschen">✕</button></li>`;
  }).join('')}</ul></div>`;
}
function openSaveMeal(mealId) {
  const es = dayEntries(foodDate).filter((e) => e.meal === mealId);
  const label = MEALS.find((x) => x[0] === mealId)[1];
  openSheet(`<h2>Als Mahlzeit speichern</h2>
    <p class="muted small">${es.map((e) => esc(e.name)).join(', ')} · ${fmt(es.reduce((x, e) => x + e.kcal, 0))} kcal</p>
    <form data-form="meal-save" data-meal="${mealId}"><label>Name</label><input name="name" value="Mein ${esc(label)}" required>
    <button class="primary block" style="margin-top:12px">Speichern</button></form>`);
}

// Freitext: "2 Eier, 1 Semmel mit 20 g Butter und ein Kaffee"
const NUMWORDS = { ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, zehn: 10, halbe: 0.5, halben: 0.5, halber: 0.5, halbes: 0.5, '½': 0.5 };
const TEXT_UNITS = [[/^(g|gr|gramm)$/, 'g'], [/^kg$/, 'kg'], [/^ml$/, 'ml'], [/^(l|liter)$/, 'l'], [/^(el|esslöffel)$/, 'el'], [/^(tl|teelöffel)$/, 'tl'],
  [/^(stk|stück|scheiben?|portion(en)?|becher|gläser|glas|dosen?|tassen?|handvoll|packung(en)?|riegel|krügerl|flaschen?|kugeln?)$/, 'pc']];
const FILLER = /^(von|vom|mit|etwas|bisschen|ca|circa|so|ein paar|stück)$/;
function singular(q) {
  const special = { eier: 'ei', äpfel: 'apfel', nüsse: 'nuss', würstel: 'würstel', semmeln: 'semmel', erdäpfel: 'erdäpfel' };
  if (special[q]) return special[q];
  if (/[el]n$/.test(q) && q.length > 5) return q.slice(0, -1);   // bananen → banane, semmeln → semmel
  if (/en$/.test(q) && q.length > 6) return q.slice(0, -2);
  return q;
}
// Einfache Wörter meinen das einfache Lebensmittel („Käse“ ist keine Käsekrainer)
const TEXT_FOOD = { käse: 'Gouda', brot: 'Vollkornbrot', mandel: 'Mandeln', mandeln: 'Mandeln', avocado: 'Avocado', schinken: 'Kochschinken', milch: "Milch 3,5 %", reis: 'Reis (gekocht)', nudel: 'Nudeln (gekocht)', nudeln: 'Nudeln (gekocht)' };
function textFood(q, qs) {
  for (const x of [q, qs]) { const n = TEXT_FOOD[x]; const f = n && getFood('b:' + n); if (f) return f; }
  for (const x of [q, qs]) { const own = Object.values(S.foods).find((f) => f.name.toLowerCase() === x) || getFood('b:' + x[0].toUpperCase() + x.slice(1)); if (own) return own; }
  return localMatches(qs)[0] || localMatches(q)[0] || null;
}
function parseFoodText(text) {
  const parts = String(text).toLowerCase().replace(/(\d),(\d)/g, '$1.$2').split(/,|;|\n|\s+und\s+|\s+mit\s+|\s\+\s/).map((s) => s.trim()).filter(Boolean);
  return parts.map((part) => {
    let words = part.split(/\s+/).filter(Boolean); let qty = 1; let unit = null;
    const glued = words[0] && words[0].match(/^(\d+(?:\.\d+)?)(g|kg|ml|l)$/);
    if (glued) { qty = +glued[1]; unit = glued[2]; words.shift(); }
    else if (words[0] && /^\d+(\.\d+)?$/.test(words[0])) { qty = +words.shift(); }
    else if (words[0] && /^\d+\/\d+$/.test(words[0])) { const [x, y] = words.shift().split('/'); qty = x / y; }
    else if (words[0] && NUMWORDS[words[0]] !== undefined) { qty = NUMWORDS[words.shift()]; if (words[1] && NUMWORDS[words[0]] === 0.5) { qty *= 0.5; words.shift(); } }   // „eine halbe Avocado“
    if (!unit && words[0]) { const u = TEXT_UNITS.find(([re]) => re.test(words[0])); if (u) { unit = u[1]; if (words[0] === 'handvoll') unit = 'hand'; if (/^scheibe/.test(words[0])) unit = 'slice'; words.shift(); } }
    words = words.filter((w) => !FILLER.test(w));
    const q = words.join(' ').trim(); if (!q) return null;
    const qs = singular(q.split(' ')[0]) + (q.includes(' ') ? ' ' + q.split(' ').slice(1).join(' ') : '');
    const food = textFood(q, qs);
    let grams = 100;
    if (unit === 'g' || unit === 'ml') grams = qty;
    else if (unit === 'kg' || unit === 'l') grams = qty * 1000;
    else if (unit === 'el') grams = qty * 15;
    else if (unit === 'tl') grams = qty * 5;
    else if (food && food.portion) grams = qty * (/^½/.test(food.portionName || '') ? 2 : 1) * food.portion;   // „½ Avocado“ ist die halbe Portion
    else if (unit === 'hand') grams = qty * 30;
    else if (unit === 'slice') grams = qty * 30;
    else grams = qty * 100;
    return { text: part, food, grams: Math.round(grams) };
  }).filter(Boolean);
}
// ---- Tellerfoto: Speisen am Foto erkennen, vollständig am Gerät (Modell in ki/, Rechnung in ki-worker.js)
let kiData = null; let kiWorker = null; let kiPic = null; let kiUrl = null; let kiHits = []; let kiSpot = []; let kiRows = []; let kiJob = 0; let kiMsg = 0;
let kiScale = null; let kiFelder = null; let kiWhole = null; let kiBlob = null; let kiFrom = null; let kiWait = [];
async function kiDishes() {
  if (kiData) return kiData;
  const r = await fetch('data/speisen.json'); if (!r.ok) throw new Error('Speisen');
  const d = await r.json(); const raw = Int8Array.from(atob(d.e), (c) => c.charCodeAt(0)); const n = d.dim; const kombi = new Set(d.kombi);
  const vec = (i) => { const v = raw.subarray(i * n, (i + 1) * n); let len = 0; for (const x of v) len += x * x; return { v, len: Math.sqrt(len) }; };
  kiData = d.f.map(([name, kcal, p, c, f, g], i) => ({ name, n: { kcal, p, c, f }, portion: g, kombi: kombi.has(name), bias: d.b[i], ...vec(i) }));
  kiData.bg = []; for (let i = d.f.length; i < raw.length / n; i++) kiData.bg.push({ bias: d.b[i], ...vec(i) });   // Tisch, leerer Teller, Besteck …
  return kiData;
}
// Waage fürs Foto (ki-menge.js). Fehlt sie, bleibt es bei üblichen Portionen
async function kiScaleLoad() {
  if (!kiScale) try { const r = await fetch('data/menge.bin'); if (r.ok) kiScale = kiMengeLaden(await r.arrayBuffer()); } catch (e) { /* ohne */ }
}
// Die Erkennung bleibt beim Schließen bereit: Safari gibt den Speicher sonst nicht zuverlässig frei, und der nächste Start scheitert
function kiEnd() { if (kiUrl) URL.revokeObjectURL(kiUrl); kiUrl = null; kiPic = null; kiHits = []; kiSpot = []; kiRows = []; kiWhole = null; kiFelder = null; kiBlob = null; kiFrom = null; kiJob++; }
// Foto einmal auf höchstens 2048 Pixel halbieren, daraus kommen alle Ausschnitte
function kiShrink(img) {
  let src = img; let w = img.naturalWidth; let h = img.naturalHeight;
  do {
    const half = Math.max(w, h) > 2048; const c = document.createElement('canvas'); c.width = half ? Math.round(w / 2) : w; c.height = half ? Math.round(h / 2) : h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, c.width, c.height); src = c; w = c.width; h = c.height;
  } while (Math.max(w, h) > 2048);
  return src;
}
// Ausschnitt auf 224×224 mitteln und in Modellwerte umrechnen. Selbst gerechnet, weil jeder Browser anders verkleinert und das die Erkennung verfälscht
function kiPixels(src, x, y, w, h) {
  const x0 = Math.round(x); const y0 = Math.round(y); const cw = Math.max(1, Math.round(x + w) - x0); const ch = Math.max(1, Math.round(y + h) - y0);
  const d = src.getContext('2d').getImageData(x0, y0, cw, ch).data; const N = 224;
  const taps = (n) => { const sc = n / N; const f = Math.max(1, sc); return Array.from({ length: N }, (_, i) => { const m = (i + 0.5) * sc; const from = Math.max(0, Math.round(m - f)); const to = Math.min(n, Math.round(m + f)); const k = []; for (let q = from; q < to; q++) k.push(Math.max(0, 1 - Math.abs((q + 0.5 - m) / f))); const t = k.reduce((a, b) => a + b, 0); return [from, k.map((z) => z / t)]; }); };
  const tx = taps(cw); const ty = taps(ch); const mid = new Float32Array(ch * N * 3); const out = new Float32Array(3 * N * N);
  for (let r = 0; r < ch; r++) for (let i = 0; i < N; i++) { const [from, k] = tx[i]; for (let q = 0; q < k.length; q++) { const p = (r * cw + from + q) * 4; const o = (r * N + i) * 3; mid[o] += d[p] * k[q]; mid[o + 1] += d[p + 1] * k[q]; mid[o + 2] += d[p + 2] * k[q]; } }
  for (let j = 0; j < N; j++) { const [from, k] = ty[j]; for (let q = 0; q < k.length; q++) for (let i = 0; i < N; i++) { const o = ((from + q) * N + i) * 3; for (let c = 0; c < 3; c++) out[c * N * N + j * N + i] += mid[o + c] * k[q]; } }
  for (let i = 0; i < out.length; i++) out[i] = out[i] / 127.5 - 1;
  return out;
}
function kiStart() { if (!kiWorker) kiWorker = new Worker('ki-worker.js', { type: 'module' }); }
// Schon beim Öffnen vorbereiten, aber nur wenn das Modell bereits am Gerät liegt (kein ungefragter großer Download)
async function kiWarm() {
  try {
    if (!('caches' in window) || !(await caches.match(new URL('ki/rumpf4.onnx', location.href).href)) || !(await caches.match(new URL('ki/kopf.onnx', location.href).href))) return;
    if (!$('#ki-photo') || kiWorker) return;
    kiStart(); kiWorker.postMessage({ warm: true }); kiDishes().catch(() => {});
  } catch (e) { /* dann eben beim Foto */ }
}
// Kasten in Bildanteilen (0–1); ks: [Fenstergröße im 14er-Raster, Schritt] …
async function kiRun(box, ks) {
  try { return await kiAsk(box, ks); } catch (e) {   // einmal ganz frisch starten, bevor wir aufgeben
    if (!kiPic || !$('#ki-status')) throw e;
    await new Promise((r) => setTimeout(r, 400)); if (!kiPic) throw e; return kiAsk(box, ks);
  }
}
function kiAsk([bx, by, bw, bh], ks) {
  if (kiPic.smallOf !== kiPic.src) { kiPic.small = kiShrink(kiPic); kiPic.smallOf = kiPic.src; }
  const { width: w, height: h } = kiPic.small; const x = kiPixels(kiPic.small, bx * w, by * h, bw * w, bh * h);
  return new Promise((resolve, reject) => {
    kiStart(); const id = ++kiMsg; const wk = kiWorker; let timer = 0;
    const done = () => { clearTimeout(timer); wk.removeEventListener('message', on); wk.removeEventListener('error', bad); };
    const fail = (t) => { done(); wk.terminate(); if (kiWorker === wk) kiWorker = null; reject(new Error(t)); };
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => fail('keine Antwort'), 60000); };   // jede Meldung beim Laden verlängert
    const on = ({ data }) => {
      wait();
      if (data.pct) { const e = $('#ki-status'); if (e && data.pct < 100) e.textContent = `Erkennung wird geladen… ${data.pct} %`; return; }
      if (data.id !== id) return;
      if (data.err) fail(data.err); else { done(); if (data.roh && kiScale && kiPic) kiFelder = kiMengeFelder(kiScale, data.roh); resolve(data.out.map((list) => list.map((q) => ({ v: q.v, b: [bx + q.x * bw, by + q.y * bh, q.s * bw, q.s * bh] })))); }
    };
    const bad = (e) => fail(e.message || 'Start blockiert');
    wk.addEventListener('message', on); wk.addEventListener('error', bad); wait();
    wk.postMessage({ id, x, ks, roh: bw === 1 && bh === 1 }, [x.buffer]);
  });
}
function kiShow() {
  const box = $('#ki-hits'); if (!box) return;
  const places = [...new Set(kiHits.map((d) => d.at))];
  box.innerHTML = places.map((at) => `<div class="ki-place"><span class="ki-no"${at ? '' : ' title="Ganzer Teller"'}>${at || '•'}</span><div class="row wrap">${kiHits.map((d, i) => (d.at === at ? kiHitHtml(d, 'hit', i) : '')).join('')}</div></div>`).join('');
  $('#ki-spot').innerHTML = kiSpot.length ? `<p class="small" style="margin:8px 0 6px">An dieser Stelle:</p><div class="row wrap">${kiSpot.map((d, i) => kiHitHtml(d, 'spot', i)).join('')}</div>` : '';
  $('#ki-pins').innerHTML = places.filter((at) => at).map((at) => { const d = kiHits.find((h) => h.at === at); return `<span class="ki-pin" style="left:${d.px * 100}%;top:${d.py * 100}%">${at}</span>`; }).join('');
}
function kiFail(err) { const el = $('#ki-status'); if (el) el.textContent = navigator.onLine === false ? 'Für das erste Mal brauchst du Internet.' : `Erkennung hat nicht geklappt. Bitte nochmal versuchen oder unten suchen. (Grund: ${String(err && err.message || err).slice(0, 90)})`; }
// ---- Tellerfoto lernt mit: zu bestätigten Speisen merkt sich die App Aussehen (768 Zahlen, kein Bild) und deine Menge
// S.ki = { Name: { n, id, p, g: [letzte Mengen], v: [bis 3 Aussehen], t } }
const kiPack = (v) => { let m = 0; for (const x of v) m = Math.max(m, Math.abs(x)); let s = ''; for (const x of v) s += String.fromCharCode(Math.round(x / m * 127) & 255); return btoa(s); };
const kiUnpack = {};
function kiVec(t) {
  if (!kiUnpack[t]) { const v = Int8Array.from(atob(t), (c) => c.charCodeAt(0)); let len = 0; for (const x of v) len += x * x; kiUnpack[t] = { v, len: Math.sqrt(len) }; }
  return kiUnpack[t];
}
function kiAmount(name) { const g = S.ki && S.ki[name] && S.ki[name].g; return g && g.length ? [...g].sort((a, b) => a - b)[Math.floor((g.length - 1) / 2)] : 0; }
// Ähnlichstes gemerktes Essen. Grenzen gemessen: strenger bei allem, was die App laut eigener Rechnung nicht vermutet
function kiMine(v, p, dishes) {
  let len = 0; for (const x of v) len += x * x; len = Math.sqrt(len); let best = null;
  for (const [name, o] of Object.entries(S.ki || {})) {
    const i = dishes.findIndex((d) => d.name === name);
    for (const t of o.v || []) {
      const e = kiVec(t); if (e.v.length !== v.length) continue; let c = 0; for (let q = 0; q < v.length; q++) c += v[q] * e.v[q]; c /= len * e.len;
      if ((c >= 0.82 || (c >= 0.74 && i >= 0 && p[i] >= 0.02)) && (!best || c > best.c)) best = { c, i, name, o };
    }
  }
  return best && { c: best.c, d: best.i >= 0 && !best.o.id ? dishes[best.i] : { name: best.name, n: best.o.n, id: best.o.id, portion: best.o.p } };
}
// Gemerktes in die Vorschläge einer Stelle einreihen: ganz vorne nur, wenn die App unsicher ist oder es fast gleich aussieht
function kiOwn(v, p, dishes, list) {
  const m = kiMine(v, p, dishes); if (!m) return list;
  const rest = list.filter((d) => d.name !== m.d.name); const d = { ...m.d, mine: true };
  const first = !rest.length || (list[0] && list[0].name === d.name) || m.c >= 0.88 || Math.max(...p.slice(0, dishes.length)) < 0.5;
  return first ? [d, ...rest] : [rest[0], d, ...rest.slice(1)];
}
function kiLearn(rows) {
  const eat = rows.filter((r) => r.name !== 'Öl'); S.ki = S.ki || {};
  for (const r of eat) {
    const look = r.look || (eat.length === 1 ? r.whole : null); const alone = look && eat.filter((x) => x.look === look).length < 2;   // zwei Sachen an derselben Stelle: Aussehen nicht eindeutig
    if (!r.own && !alone) continue;
    const o = S.ki[r.name] || (S.ki[r.name] = { g: [], v: [] });
    o.n = r.n; if (r.foodId) o.id = r.foodId; o.p = r.base; o.t = Date.now();
    if (r.own) o.g = [...o.g, r.grams].slice(-3);
    if (alone) o.v = [...o.v, kiPack(look)].slice(-3);
  }
  const names = Object.keys(S.ki); if (names.length > 80) names.sort((a, b) => S.ki[a].t - S.ki[b].t).slice(0, names.length - 80).forEach((n) => delete S.ki[n]);
}
function openKiMine() {
  const list = Object.entries(S.ki || {}).sort((a, b) => a[0].localeCompare(b[0], 'de'));
  openSheet(`<h2>Gemerkte Speisen</h2>
    <p class="muted small">Das hast du beim Tellerfoto bestätigt. Gespeichert sind nur Zahlen zum Aussehen und deine Menge, keine Fotos.</p>
    ${list.length ? `<ul class="list">${list.map(([n, o]) => `<li><div class="grow"><div class="title">${esc(n)}</div><div class="sub">${kiAmount(n) ? `zuletzt meist ${fmt(kiAmount(n))} g` : 'Menge: übliche Portion'}${(o.v || []).length ? '' : ' · nur die Menge gemerkt'}</div></div>
      <button class="ghost" data-action="ki-forget" data-name="${esc(n)}" aria-label="${esc(n)} vergessen">✕</button></li>`).join('')}</ul>` : '<div class="empty small">Noch nichts gemerkt.</div>'}
    <button class="block" data-action="ki-open" style="margin-top:12px">Zurück zum Tellerfoto</button>`);
}
// ---- Jetzt fotografieren, später eintragen
let kiWaitUrls = [];
async function kiWaitLoad() {
  let list = []; try { list = await TellerDB.all(); } catch (e) { /* kein Fotospeicher */ }
  kiWaitUrls.forEach((u) => URL.revokeObjectURL(u)); kiWaitUrls = [];
  kiWait = list.sort((a, b) => a.t - b.t).map((p) => { const url = URL.createObjectURL(p.blob); kiWaitUrls.push(url); return { id: p.id, date: p.date, meal: p.meal, t: p.t, url }; });
  if (view === 'food') render();
}
async function kiKeep(blobs, date, meal) {
  try { let i = 0; for (const blob of blobs) await TellerDB.put({ id: uid(), date: date > dayKey() ? dayKey() : date, meal, t: Date.now() + i++, blob }); } catch (e) { toast('Foto konnte nicht gespeichert werden'); return false; }
  await kiWaitLoad(); toast(blobs.length > 1 ? `${blobs.length} Fotos warten unter „Essen“` : 'Foto wartet unter „Essen“'); return true;
}
async function kiKeepFiles(files, date, meal) {
  const out = []; for (const f of files) { try { out.push(await compressImage(f, 1280)); } catch (e) { toast('Foto nicht lesbar'); } }
  return out.length ? kiKeep(out, date, meal) : false;
}
const mealLabel = (id) => (MEALS.find((m) => m[0] === id) || ['', ''])[1];
function kiWaitCard() {
  return kiWait.length ? `<div class="card ki-wait"><h2>${kiWait.length === 1 ? 'Ein Foto wartet' : `${kiWait.length} Fotos warten`}</h2>
      <div class="photo-grid">${kiWait.map((p) => `<button class="ph" data-action="ki-wait-open" data-id="${p.id}" style="background-image:url('${p.url}')" aria-label="Foto eintragen: ${fmtShort(p.date)}, ${mealLabel(p.meal)}"><span>${p.date === dayKey() ? 'Heute' : fmtShort(p.date)} · ${mealLabel(p.meal)}</span></button>`).join('')}</div>
      ${kiQuick('Noch ein Foto merken')}</div>` : foodDate === dayKey() ? kiQuick('Schnell fotografieren, später eintragen') : '';
}
const kiQuick = (t) => `<label class="btn block ki-quick"><span>${t}</span><input type="file" accept="image/*" id="ki-quick" multiple hidden></label>`;
async function kiWaitOpen(id) {
  let p = null; try { p = (await TellerDB.all()).find((x) => x.id === id); } catch (e) { /* unten */ }
  if (!p) { toast('Foto nicht mehr da'); kiWaitLoad(); return; }
  addMeal = p.meal; openKi(); kiFrom = { id: p.id, date: p.date }; kiFromHtml(); kiShowPhoto(p.blob);
}
function kiFromHtml() {
  $('#ki-from').innerHTML = `<p class="small" style="margin:0 0 6px">Foto von ${kiFrom.date === dayKey() ? 'heute' : fmtDay(kiFrom.date)}. Wird eingetragen bei:</p>
    <div class="chips">${MEALS.map(([m, l]) => `<button class="chip ${m === addMeal ? 'on' : ''}" data-action="ki-meal" data-id="${m}">${l}</button>`).join('')}</div>
    <button class="ghost sm" data-action="ki-wait-del">Foto löschen</button>`;
}
// Ganzes Foto: Stellen suchen (ki-finden.js), je Stelle ein paar mögliche Namen
async function kiLook() {
  const job = ++kiJob; const ok = () => job === kiJob && kiPic && $('#ki-hits'); const st = (t) => { if (ok()) $('#ki-status').textContent = t; };
  kiHits = []; kiSpot = []; $('#ki-mark').hidden = true; kiShow(); st('Schaue mir den Teller an…');
  try {
    const dishes = await kiDishes(); await kiScaleLoad(); if (!ok()) return;
    const look = async (b, ks) => { const r = await kiRun(b, ks); if (!ok()) throw new Error('abgebrochen'); return r; };
    const found = await kiFind(look, dishes, (i, n) => st(`Schaue genauer hin… ${i} von ${n}`)); if (!ok()) return;
    kiWhole = found.whole || null;
    kiHits = found.flatMap((o, i) => kiOwn(o.v, kiProb(o.v, dishes), dishes, o.al.filter((a, q) => q < 1 || o.p[a] > 0.01).map((a) => dishes[a])).map((d) => ({ ...d, at: i + 1, px: o.x, py: o.y, look: o.v })));
    const all = kiWhole && kiMine(kiWhole, kiProb(kiWhole, dishes), dishes);   // gemerktes Gericht, das der ganze Teller ist
    if (all && !kiHits.some((h) => h.name === all.d.name)) kiHits.unshift({ ...all.d, mine: true, at: 0, look: kiWhole });
    kiShow(); st(kiHits.length ? 'Gefunden. Tippe an, was stimmt.' : 'Nicht sicher, ob da Essen ist. Tippe im Foto auf das Lebensmittel oder such es unten.');
  } catch (e) { if (job === kiJob) kiFail(e); }
}
// Angetippte Stelle (0–1) einzeln bestimmen
async function kiPoint(px, py) {
  if (!kiPic || !$('#ki-status')) return;
  const job = ++kiJob; const iw = kiPic.naturalWidth; const ih = kiPic.naturalHeight; const size = Math.min(iw, ih) * 0.34;
  const w = size / iw; const h = size / ih; const x = Math.max(0, Math.min(1 - w, px - w / 2)); const y = Math.max(0, Math.min(1 - h, py - h / 2));
  const m = $('#ki-mark'); m.hidden = false; m.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%`;
  $('#ki-status').textContent = 'Schaue mir die Stelle an…'; kiSpot = []; kiShow();
  try {
    const dishes = await kiDishes(); const [[r]] = await kiRun([x, y, w, h], [[14, 1]]); if (job !== kiJob || !$('#ki-hits')) return;
    const p = kiProb(r.v, dishes); kiSpot = kiOwn(r.v, p, dishes, dishes.map((d, i) => ({ ...d, prob: p[i] })).sort((a, c) => c.prob - a.prob).slice(0, 5)).map((d) => ({ ...d, look: r.v })); kiShow(); $('#ki-status').textContent = 'Tippe an, was stimmt.';
  } catch (e) { if (job === kiJob) kiFail(e); }
}
const kiHitHtml = (d, src, i) => { const on = kiRows.some((r) => r.name === d.name); return `<button class="sm${on ? ' ki-on' : ''}" data-action="ki-add" data-src="${src}" data-i="${i}" aria-pressed="${on}">${on ? '✓' : d.mine ? '★' : '+'} ${esc(d.name)}</button>`; };
let kiFound = [];
function kiSearch(q) {
  const box = $('#ki-found'); if (!box) return; const ql = q.trim().toLowerCase();
  if (ql.length < 2) { kiFound = []; box.innerHTML = ''; return; }
  const own = (kiData || []).filter((d) => d.name.toLowerCase().includes(ql)).slice(0, 4);
  kiFound = own.concat(localMatches(q).filter((f) => f.n && !isPortionFood(f)).slice(0, 5));
  box.innerHTML = kiFound.map((d, i) => kiHitHtml(d, 'found', i)).join('') || '<span class="muted small">Nichts gefunden</span>';
}
function openKi() {
  const known = Object.keys(S.ki || {}).length;
  openSheet(`<h2>Tellerfoto</h2><div id="ki-from"></div>
    <div id="ki-start"><p class="muted small">Ideal erkennt das Essen direkt am Handy, das Foto bleibt bei dir. Beim ersten Mal werden einmalig rund 115 MB geladen, am besten im WLAN.</p>
      ${known ? `<button class="ghost sm" data-action="ki-mine">${known === 1 ? 'Eine Speise' : `${known} Speisen`} gemerkt</button>` : ''}</div>
    <div class="ki-pic" id="ki-pic" hidden><img id="ki-img" alt="Dein Foto" data-action="ki-tap"><div id="ki-pins"></div><div class="ki-mark" id="ki-mark" hidden></div></div>
    <p class="small" id="ki-status" role="status"></p><div class="row wrap" id="ki-hits"></div><div id="ki-spot"></div>
    <div id="ki-more" hidden><p class="muted small" style="margin:10px 0 6px">Fehlt etwas oder stimmt etwas nicht? Tippe im Foto genau darauf.</p>
      <input id="ki-q" placeholder="Nicht dabei? Hier suchen…" aria-label="Lebensmittel suchen" autocomplete="off"><div class="row wrap" id="ki-found" style="margin-top:8px"></div></div>
    <div id="ki-preview"></div>
    <label class="btn primary block photo-btn" id="ki-label" style="margin-top:12px"><span id="ki-pick">Foto aufnehmen oder wählen</span><input type="file" accept="image/*" id="ki-photo" hidden></label>
    <label class="btn block ki-quick" id="ki-later-new"><span>Nur fotografieren, später eintragen</span><input type="file" accept="image/*" id="ki-later" multiple hidden></label>
    <button class="block" id="ki-later-this" data-action="ki-later" style="margin-top:8px" hidden>Dieses Foto später eintragen</button>`, kiEnd);
  kiWarm();
}
function kiPhoto(file) { compressImage(file, 1280).then(kiShowPhoto).catch(() => toast('Foto nicht lesbar')); }
function kiShowPhoto(b) {
  return new Promise((ok, bad) => {
    const img = $('#ki-img'); if (!img) return; if (kiUrl) URL.revokeObjectURL(kiUrl);
    kiUrl = URL.createObjectURL(b); img.onload = () => ok(img); img.onerror = bad; img.src = kiUrl;
  }).then((img) => {
    kiPic = img; kiBlob = b; kiWhole = null; kiFelder = null; $('#ki-later-new').hidden = true; $('#ki-later-this').hidden = !!kiFrom; $('#ki-start').hidden = true; $('#ki-pic').hidden = false; $('#ki-more').hidden = false;
    $('#ki-pick').textContent = 'Anderes Foto'; $('#ki-label').classList.replace('primary', 'ki-again'); kiLook();
  }).catch(() => toast('Foto nicht lesbar'));
}
const kiSum = () => kiRows.reduce((t, r) => { const m = macrosFor(r.n, r.grams); return { kcal: t.kcal + m.kcal, p: t.p + m.p }; }, { kcal: 0, p: 0 });
const kiSumHtml = () => { const t = kiSum(); return `Zusammen <b>${fmt(t.kcal)} kcal</b> · ${fmt(t.p)} g Eiweiß`; };
const kiSub = (r) => { const m = macrosFor(r.n, r.grams); return `${fmt(m.kcal)} kcal · ${fmt(m.p)} g Eiweiß`; };
const KI_SIZES = [['wenig', 0.35], ['klein', 0.65], ['normal', 1], ['groß', 1.4]];
// Mengen, solange du sie nicht selbst einstellst: aus dem Foto geschätzt, sonst eine übliche Portion (bei mehreren Sachen von jeder weniger)
function kiAuto() {
  const rows = kiRows.filter((r) => r.name !== 'Öl'); const x = rows.length > 2 ? 0.35 : rows.length > 1 ? 0.65 : 1; const foto = kiGrams(rows);
  kiRows.forEach((r) => { r.foto = false; if (!r.auto) return; const g = foto && foto.get(r); r.foto = !!g; r.grams = g || Math.round(r.base * x); });
}
// Nur wenn ein Teller zu sehen ist und jede Speise bekannt. Nie weit weg von einer üblichen Portion, gerundet auf 5 oder 10 g
function kiGrams(rows) {
  if (!kiFelder || !kiData || kiFelder.plate < 25 || !rows.length) return null;
  const ids = rows.map((r) => kiData.findIndex((d) => d.name === r.name)); if (ids.some((i) => i < 0)) return null;
  const g = kiMenge(kiScale, kiFelder, ids, plateCm()); const out = new Map();
  rows.forEach((r, i) => { if (KM_DEEP.test(r.name)) return; const v = Math.min(r.base * 2, Math.max(r.base * 0.2, g[i])); const step = v < 100 ? 5 : 10; out.set(r, Math.max(5, Math.round(v / step) * step)); });
  return out;
}
const plateCm = () => S.settings.plate || 27;
function kiPreview() {
  const box = $('#ki-preview'); if (!box) return;
  box.innerHTML = !kiRows.length ? '' : `<h3 style="margin:16px 0 4px">Auf dem Teller</h3><ul class="list">${kiRows.map((r, i) => `<li class="ki-row"><div class="grow"><div class="title">${esc(r.name)}</div><div class="sub">${kiSub(r)}${r.last ? ' · wie zuletzt' : r.foto ? ' · Menge vom Foto' : ''}</div>
      <div class="row ki-sizes">${KI_SIZES.map(([t, x]) => `<button class="sm${r.grams === Math.round(r.base * x) ? ' primary' : ''}" data-action="ki-size" data-i="${i}" data-x="${x}">${t}</button>`).join('')}
      <input class="goal" inputmode="decimal" value="${r.grams}" data-bind="ki-g" data-i="${i}" aria-label="Gramm ${esc(r.name)}"><span class="small muted">g</span></div></div>
      <button class="ghost" data-action="ki-del" data-i="${i}" aria-label="${esc(r.name)} entfernen">✕</button></li>`).join('')}</ul>
    <p id="ki-sum" style="margin:8px 0">${kiSumHtml()}</p>
    ${kiRows.some((r) => r.name === 'Öl') ? '' : '<button class="block" data-action="ki-oil">+ 1 EL Öl (sieht man am Foto nicht)</button>'}
    <p class="muted small">${kiRows.some((r) => r.foto) ? `Mengen vom Foto liegen im Schnitt rund ein Viertel daneben. Gerechnet mit einem Teller von ${plateCm()} cm (änderbar im Profil).` : 'Mengen sind geschätzt: eine übliche Portion, bei mehreren Sachen von jeder weniger.'} Was du selbst einstellst, merkt sich die App fürs nächste Mal.</p>
    <button class="primary block" data-action="ki-commit">Alles eintragen</button>`;
}
let textPlan = [];
function textPlanHtml(mode) {
  if (!textPlan.length) return '';
  const tot = textPlan.reduce((t, r) => { if (!r.food) return t; const m = macrosFor(r.food.n, r.grams); return { kcal: t.kcal + m.kcal, p: t.p + m.p, g: t.g + r.grams }; }, { kcal: 0, p: 0, g: 0 });
  return `<ul class="list">${textPlan.map((r, i) => `<li>
      <div class="grow"><div class="title">${r.food ? esc(r.food.name) : `<span class="warn">Nicht gefunden: „${esc(r.text)}“</span>`}</div>
        <div class="sub">${r.food ? `aus „${esc(r.text)}“ · ${fmt(macrosFor(r.food.n, r.grams).kcal)} kcal` : 'bitte anders formulieren'}</div></div>
      ${r.food ? `<input class="goal" inputmode="decimal" value="${r.grams}" data-bind="tp-g" data-i="${i}" aria-label="Gramm"><span class="small muted">g</span>` : ''}
      <button class="ghost" data-action="tp-del" data-i="${i}" aria-label="Entfernen">✕</button></li>`).join('')}</ul>
    <p class="small"><b>${fmt(tot.kcal)} kcal</b> · ${fmt(tot.p)} g Eiweiß${mode === 'recipe' ? ` · ${fmt(tot.g)} g roh` : ''}</p>`;
}
function openTextAdd() {
  textPlan = [];
  openSheet(`<h2>Per Text eintragen</h2>
    <p class="muted small">Mehrere Lebensmittel auf einmal, z. B. „2 Eier, 1 Semmel mit 20 g Butter und ein Kaffee“. Tipp: Mikrofon auf der Tastatur zum Diktieren.</p>
    <form data-form="tp-parse" data-mode="log"><textarea name="t" rows="3" placeholder="Was hast du gegessen?" required></textarea>
      <button class="primary block" style="margin-top:8px">Erkennen</button></form>
    <div id="tp-preview" style="margin-top:8px"></div>`);
  setTimeout(() => $('#sheet textarea')?.focus(), 50);
}
function openRecipe() {
  textPlan = [];
  openSheet(`<h2>Rezept erstellen</h2>
    <p class="muted small">Zutaten mit Mengen (roh) eingeben – die App berechnet die Werte pro Portion und speichert das Rezept als Lebensmittel.</p>
    <form data-form="tp-parse" data-mode="recipe">
      <label>Name</label><input name="name" required placeholder="z. B. Chili con Carne">
      <label>Zutaten</label><textarea name="t" rows="4" required placeholder="500 g Rinderfaschiertes, 1 Dose Kidneybohnen, 400 g Paradeiser, 1 Zwiebel, 1 EL Olivenöl"></textarea>
      <div class="grid2"><div><label>Portionen</label><input name="portions" inputmode="numeric" value="4"></div>
        <div><label>Gewicht fertig (g)</label><input name="cooked" inputmode="numeric" placeholder="optional"></div></div>
      <button class="primary block" style="margin-top:10px">Zutaten erkennen</button></form>
    <div id="tp-preview" style="margin-top:8px"></div>`);
}
function tpButtons(mode) {
  if (!textPlan.some((r) => r.food)) return '';
  return mode === 'recipe' ? '<button class="primary block" data-action="recipe-save">Rezept speichern</button>'
    : '<button class="primary block" data-action="tp-commit">Alle eintragen</button>';
}
function sumNutrients(rows) {
  const n = { kcal: 0, p: 0, c: 0, f: 0 }; const m = {}; let grams = 0; let hasM = false;
  for (const r of rows) {
    if (!r.food) continue; grams += r.grams;
    const x = macrosFor(r.food.n, r.grams); n.kcal += x.kcal; n.p += x.p; n.c += x.c; n.f += x.f;
    if (r.food.n.m) { hasM = true; for (const k in r.food.n.m) m[k] = (m[k] || 0) + (r.food.n.m[k] || 0) * r.grams / 100; }
  }
  return { n, m: hasM ? m : null, grams };
}

function afterTreat(k) {
  const t = treatKcal(k); const b = snackBudget();
  const over = b > 0 && t > b;
  if (S.settings && S.settings.askTrigger === false) { toast(b > 0 ? `Naschen heute: ${fmt(t)} / ${fmt(b)} kcal` : 'Als Naschen gezählt'); return; }
  openSheet(`<h2>${b > 0 ? `${fmt(t)} / ${fmt(b)} kcal Nasch-Budget` : 'Naschen eingetragen'}</h2>
    ${over ? `<div class="hint">Budget heute überschritten – kein Drama. Morgen ist ein neuer Tag; wichtig ist der Wochenschnitt.</div>` : b > 0 ? `<p class="small good">Noch ${fmt(b - t)} kcal im Budget – alles im Plan.</p>` : ''}
    <p class="small" style="margin-top:10px">Was war der Auslöser? <span class="muted">(hilft, dein Muster zu erkennen)</span></p>
    <div class="chips">${TRIGGERS.map(([id, l]) => `<button class="chip" data-action="trigger" data-id="${id}" data-k="${k}" data-outcome="ate">${l}</button>`).join('')}</div>
    <div class="btns" style="margin-top:12px"><button data-action="close-sheet">Überspringen</button></div>`);
}
// Heißhunger-Hilfe: 10 Minuten durchhalten, Alternativen anbieten
let sosEnd = 0; let sosTimer = null;
const SOS_TIPS = ['Großes Glas Wasser oder Tee trinken', 'Zähne putzen – danach schmeckt Süßes kaum', '5 Minuten raus oder ein paar Stockwerke Stiegen', 'Zuckerfreien Kaugummi kauen', 'Weg vom Ort, wo du sonst naschst (Couch, Küche)'];
function sosAlternatives() {
  const want = ['Proteinpudding', 'Skyr natur', 'Beeren (TK)', 'Weintrauben', 'Proteinriegel', 'Magertopfen / Magerquark', 'Apfel', 'Cola Zero'];
  const sweet = /topfen|quark|skyr|joghurt|pudding|protein.?riegel|beeren|erdbeer|himbeer|heidelbeer|apfel|banane|mango|weintrauben/i;   // nur, was wirklich süß schmeckt
  const fromRecent = S.recent.map(getFood).filter((f) => f && !isTreatFood(f) && sweet.test(f.name) && !/erdapfel|granatapfel.*sauce/i.test(f.name) && f.n.kcal <= 200).slice(0, 3);
  const basics = want.map((n) => allFoods().find((f) => f.name === n || f.name.startsWith(n))).filter(Boolean);
  const seen = new Set(); return [...fromRecent, ...basics].filter((f) => !seen.has(f.id) && seen.add(f.id)).slice(0, 6);
}
let sosList = [];
function openSos() {
  sosEnd = Date.now() + 10 * 60 * 1000;
  sosList = sosAlternatives();
  openSheet(`<h2>Heißhunger</h2>
    <div class="sos-timer"><b id="sos-left">10:00</b><span>Heißhunger klingt meist nach 10–15 Minuten ab. Halte durch – du entscheidest danach.</span></div>
    <ul class="small sos-tips">${SOS_TIPS.map((t) => `<li>${t}</li>`).join('')}</ul>
    <h3 style="margin:12px 0 4px">Süß, aber mit wenig kcal</h3>
    <ul class="list">${sosList.map((f, i) => `<li><div class="grow"><div class="title">${esc(f.name)}</div><div class="sub">${f.portion ? `${esc(f.portionName || 'Portion')} · ${fmt(macrosFor(f.n, f.portion).kcal)} kcal` : `${fmt(f.n.kcal)} kcal / 100 g`}</div></div>
      <button class="sm" data-action="sos-alt" data-i="${i}">Nehmen</button></li>`).join('')}</ul>
    <p class="small" style="margin-top:12px">Was ist gerade der Auslöser?</p>
    <div class="chips">${TRIGGERS.map(([id, l]) => `<button class="chip" data-action="sos-trigger" data-id="${id}">${l}</button>`).join('')}</div>
    <div class="btns" style="margin-top:14px"><button class="primary" data-action="sos-done" data-outcome="resisted">Geschafft</button>
      <button data-action="sos-done" data-outcome="ate">Ich nasche bewusst</button></div>`, () => { clearInterval(sosTimer); sosTimer = null; });
  clearInterval(sosTimer);
  sosTimer = setInterval(() => {
    const el = $('#sos-left'); if (!el) { clearInterval(sosTimer); return; }
    const left = Math.max(0, Math.round((sosEnd - Date.now()) / 1000));
    el.textContent = left ? `${Math.floor(left / 60)}:${pad(left % 60)}` : 'Geschafft?';
    if (!left) { clearInterval(sosTimer); beep(); }
  }, 500);
}
function logCraving(outcome, trigger) {
  S.cravings = S.cravings || [];
  const now = new Date(); const last = S.cravings[S.cravings.length - 1];
  // gleicher Heißhunger-Moment (innerhalb 20 Min.) → zusammenführen
  if (last && Date.now() - last.ts < 20 * 60 * 1000 && (!last.outcome || !outcome || last.outcome === outcome)) {
    if (outcome) last.outcome = outcome; if (trigger) last.trigger = trigger;
  } else S.cravings.push({ ts: Date.now(), date: dayKey(now), hour: now.getHours(), outcome: outcome || null, trigger: trigger || null });
  save();
}
function cravingCard() {
  const list = (S.cravings || []).filter((c) => daysBetween(c.date, dayKey()) <= 28);
  const treatDays = Array.from({ length: 7 }, (_, i) => addDays(dayKey(), i - 6));
  const weekTreat = treatDays.reduce((x, k) => x + treatKcal(k), 0);
  const b = snackBudget();
  const inBudget = treatDays.filter((k) => dayEntries(k).length && (!b || treatKcal(k) <= b)).length;
  const resisted = list.filter((c) => c.outcome === 'resisted').length;
  const trig = {}; list.forEach((c) => { if (c.trigger) trig[c.trigger] = (trig[c.trigger] || 0) + 1; });
  const tTot = Object.values(trig).reduce((x, y) => x + y, 0);
  const slots = [['Vormittag', 5, 11], ['Mittag', 11, 15], ['Nachmittag', 15, 18], ['Abend', 18, 21], ['Spätabend', 21, 29]];
  const bySlot = slots.map(([l, f, t]) => [l, list.filter((c) => (c.hour < 5 ? c.hour + 24 : c.hour) >= f && (c.hour < 5 ? c.hour + 24 : c.hour) < t).length]);
  const topSlot = bySlot.reduce((x, y) => (y[1] > x[1] ? y : x), ['', 0]);
  const topTrig = Object.entries(trig).sort((x, y) => y[1] - x[1])[0];
  return `<div class="card"><h2>Naschen · Muster</h2>
    <div class="stats">${stat(fmt(weekTreat), 'kcal Naschen / 7 Tage')}${stat(`${inBudget}/7`, b ? 'Tage im Budget' : 'Tage erfasst')}${stat(String(resisted), 'Heißhunger besiegt')}</div>
    ${tTot ? `<h3 style="margin:12px 0 4px">Auslöser (4 Wochen)</h3>${Object.entries(trig).sort((x, y) => y[1] - x[1]).map(([id, n]) => {
      const l = (TRIGGERS.find((t) => t[0] === id) || [id, id])[1];
      return `<div class="bar mus"><div class="lbl"><span>${l}</span><span class="num muted">${Math.round((n / tTot) * 100)} %</span></div><div class="track"><div class="fill" style="width:${(n / tTot) * 100}%;background:var(--good)"></div></div></div>`;
    }).join('')}` : ''}
    ${list.length >= 5 && topTrig ? `<div class="hint">Dein Muster: meistens <b>${topSlot[0].toLowerCase()}</b>, Auslöser <b>${(TRIGGERS.find((t) => t[0] === topTrig[0]) || ['', topTrig[0]])[1]}</b>. ${TRIGGER_TIPS[topTrig[0]] || ''}</div>`
      : '<p class="muted small" style="margin-top:8px">Nach ein paar Einträgen (Heißhunger-Knopf oder nach dem Naschen) zeigt die App hier dein Muster.</p>'}
  </div>`;
}
const TRIGGER_TIPS = {
  stress: 'Tipp: 5 Minuten Bewegung oder Atemübung als „Ventil“ – und Süßes nicht griffbereit am Arbeitsplatz.',
  bored: 'Tipp: Langeweile-Plan – Spaziergang, kurz jemanden anrufen, Hände beschäftigen.',
  tired: 'Tipp: Müdigkeit macht Heißhunger – früher ins Bett bringt hier am meisten.',
  hungry: 'Tipp: echter Hunger → mehr Eiweiß & Volumen in die Mahlzeiten davor, nicht hungern lassen.',
  social: 'Tipp: in Gesellschaft bewusst eine Portion nehmen und genießen – Budget dafür einplanen.',
  reward: 'Tipp: andere Belohnungen suchen (Musik, Serie, Bad) – oder die Belohnung bewusst ins Budget legen.',
  tv: 'Tipp: abends vorab eine Portion abfüllen statt Packung auf die Couch, oder Tee/Zero-Getränk als Ritual.',
  habit: 'Tipp: Gewohnheit unterbrechen – anderer Weg, andere Uhrzeit, Süßes nicht mehr zuhause lagern.',
};

// Mehrere Sachen hintereinander eintragen: nach jedem Eintrag zurück ins Suchfenster, bis „Fertig“.
let addSession = null;
function addSessionHtml() {
  if (!addSession || !addSession.items.length) return '';
  const kc = addSession.items.reduce((x, i) => x + i.kcal, 0); const p = addSession.items.reduce((x, i) => x + i.p, 0);
  return `<div class="add-basket"><div class="row between"><b>✓ ${addSession.items.length} eingetragen · ${fmt(kc)} kcal · ${fmt(p)} g E</b>
    <button class="sm primary" data-action="add-done">Fertig</button></div>
    <div class="small muted">${addSession.items.map((i) => `${esc(i.name)}${i.grams ? ` ${fmt(i.grams)} g` : ''}`).join(' · ')}</div></div>`;
}
function entryAdded(entry, k) {
  if (addSession) {
    addSession.items.push({ name: entry.name, grams: entry.grams, kcal: entry.kcal, p: entry.p });
    if (entry.treat) addSession.treat = true;
    save(); render(); openAddFood(addMeal, true);
    toast(`${entry.name} · ${fmt(entry.kcal)} kcal ✓ – nächstes?`);
    return;
  }
  save(); closeSheet(); render(); toast(`${fmt(entry.kcal)} kcal eingetragen`);
  if (entry.treat) afterTreat(k);
}
function openAddFood(meal, keep) {
  addMeal = meal;
  if (!keep || !addSession) addSession = { meal, items: [] };
  loadBls();
  openSheet(`<h2>${MEALS.find((m) => m[0] === meal)[1]} hinzufügen</h2>
    ${addSessionHtml()}
    ${usualHtml(foodDate, meal).includes('usual-add') ? usualHtml(foodDate, meal) : ''}
    <form data-form="food-search" class="row"><input id="food-q" type="search" placeholder="Lebensmittel suchen…" autocomplete="off" enterkeyhint="search">
      <button class="primary" >Suchen</button></form>
    <div id="add-idle"><div class="btns" style="margin-top:8px">
      <button class="sm" data-action="scan">Barcode</button>
      <button class="sm" data-action="label-scan">Etikett</button>
      <button class="sm" data-action="custom-food">Eigenes</button>
      <button class="sm" data-action="quick-add">Nur kcal</button>
      <button class="sm" data-action="ki-open">Tellerfoto</button>
      <button class="sm" data-action="text-add">Text</button>
      <button class="sm" data-action="recipe">Rezept</button>
    </div>
    ${favoritesHtml()}
    ${boxSheetHtml()}
    ${savedMealsHtml()}</div>
    <div id="food-results" style="margin-top:8px">${foodList(localMatches(''), 'Zuletzt & Favoriten', gdMid(''))}</div>`);
  if (!keep) setTimeout(() => $('#food-q')?.focus(), 50);
}

// Österreichisch ↔ Deutsch, damit z. B. "Topfen" auch "Quark" im BLS findet
const SYNONYMS = [
  ['topfen', 'quark'], ['erdäpfel', 'kartoffel'], ['erdapfel', 'kartoffel'], ['paradeiser', 'tomate'], ['paradeis', 'tomate'],
  ['faschiert', 'hackfleisch'], ['schlagobers', 'schlagsahne'], ['obers', 'sahne'], ['sauerrahm', 'saure sahne'], ['rahm', 'sahne'],
  ['marille', 'aprikose'], ['karfiol', 'blumenkohl'], ['fisolen', 'grüne bohnen'], ['kren', 'meerrettich'], ['ribisel', 'johannisbeere'],
  ['melanzani', 'aubergine'], ['kohlsprossen', 'rosenkohl'], ['schwammerl', 'pilze'], ['eierschwammerl', 'pfifferling'],
  ['semmel', 'brötchen'], ['weckerl', 'brötchen'], ['germ', 'hefe'], ['powidl', 'pflaumenmus'], ['zwetschke', 'pflaume'], ['zwetschge', 'pflaume'],
  ['kukuruz', 'mais'], ['vogerlsalat', 'feldsalat'], ['häuptelsalat', 'kopfsalat'], ['weichsel', 'sauerkirsche'], ['kraut', 'kohl'],
  ['jause', 'brotzeit'], ['palatschinke', 'pfannkuchen'], ['nockerl', 'spätzle'], ['leberkäs', 'fleischkäse'], ['beiried', 'roastbeef'],
  ['rostbraten', 'rinderbraten'], ['hendl', 'hähnchen'], ['huhn', 'hähnchen'], ['pute', 'truthahn'], ['kipferl', 'hörnchen'],
  ['krapfen', 'berliner'], ['stamperl', 'schnaps'], ['knödel', 'kloß'], ['brösel', 'paniermehl'], ['rote rüben', 'rote bete'],
  ['rote rübe', 'rote bete'], ['sellerie', 'sellerie'], ['speck', 'speck'], ['orangen', 'apfelsine'], ['hühnerbrust', 'hähnchenbrust'],
];
function expandWord(w) {
  const alts = new Set([w]);
  const swap = (a, b) => {
    if (a.startsWith(w) && w.length >= 4) alts.add(b);
    else if (w.startsWith(a)) alts.add(w.length - a.length <= 2 ? b : b + w.slice(a.length));   // „Marillenknödel“ → „Aprikosenknödel“, nicht „Aprikose“
  };
  for (const [at, de] of SYNONYMS) { swap(at, de); swap(de, at); }
  return [...alts];
}
const HAY = new WeakMap();   // Suchtext je Produkt der mitgelieferten Listen (eigene Lebensmittel können sich ändern)
function hayOf(f) {
  let h = HAY.get(f); if (h !== undefined) return h;
  h = (f.name + ' ' + (f.brand || '') + ' ' + (f.alias || '')).toLowerCase();
  if (!S.foods[f.id]) HAY.set(f, h); return h;
}
function localMatches(q) {
  const ql = q.trim().toLowerCase();
  if (!ql) {
    const rec = S.recent.map(getFood).filter(Boolean);
    return rec.length ? rec : allFoods().filter((f) => f.id.startsWith('b:')).slice(0, 20);
  }
  if (!BLS) loadBls();
  const words = ql.split(/\s+/).filter(Boolean).map(expandWord);
  const first = words[0];
  const score = (f) => {
    const n = f.name.toLowerCase();
    let s = first.some((w) => n.startsWith(w)) ? 0 : n.split(/[\s/(,-]+/).some((x) => first.some((w) => x.startsWith(w))) ? 1 : 2;
    if ((n + ' ' + (f.brand || '').toLowerCase()).split(/[^a-zäöüß0-9]+/).some((x) => first.includes(x))) s -= 0.5;   // ganzes Wort passt exakt (Ei ≠ Eiklar, auch Marke)
    if (S.recent.includes(f.id)) s -= 1.5;
    if (f.id.startsWith('b:') || f.id.startsWith('c:') || S.foods[f.id]) s -= 0.6;       // eigene & Grundnahrungsmittel zuerst
    if (/\b(roh|gegart|gekocht|natur)\b/.test(n)) s -= 0.2;      // einfache Zubereitungen bevorzugen
    return s + Math.min(n.length, 80) / 200;                     // kurze Namen zuerst
  };
  return allFoods().filter((f) => {
    if (ql.length < 2 && f.at !== undefined && !S.foods[f.id]) return false;   // ein Buchstabe: nur Grundnahrungsmittel und Eigenes
    const hay = hayOf(f);
    return words.every((alts) => alts.some((w) => hay.includes(w)));
  }).map((f) => [score(f), f]).sort((x, y) => x[0] - y[0]).slice(0, 50).map((x) => x[1]);
}

// ---------------------------------------------------------------- Sattmacher: wie lange hält ein Lebensmittel pro kcal satt?
// Nach Sättigungsstudien (Holt 1995 Satiety Index; Energiedichte nach Rolls): wenig kcal pro Gramm, viel Eiweiß und Ballaststoffe
// machen satt; flüssige kcal und Süß-Fett-Kombis kaum.
const DRINK_RE = /saft|nektar|limo|cola|fanta|sprite|eistee|ice tea|smoothie|energy|red bull|sirup|spritzer|bier\b|radler|wein\b|sekt|prosecco|frappé|frappe/i;
const MILKY_RE = /milch|kefir|buttermilch|drink|shake|kakao|latte|cappuccino/i;
const SOUP_RE = /suppe|eintopf|brühe|bouillon/i;
function satiety(f) {
  if (!f || !f.n || f.incomplete || isPortionFood(f)) return null;
  const name = `${f.name || ''}`; const kcal = f.n.kcal || 0; if (kcal < (SOUP_RE.test(name) ? 5 : 15)) return null;
  const why = []; let s = 0;
  const drink = DRINK_RE.test(name); const milky = !drink && MILKY_RE.test(name) && kcal < 120 && !/schokolade|riegel|pulver/i.test(name);
  if (drink) { s -= 2; why.push('flüssige kcal machen kaum satt'); }
  else if (!milky) {
    if (kcal <= 80) { s += 3; why.push('sehr wenig kcal pro Bissen'); } else if (kcal <= 120) { s += 2; why.push('wenig kcal pro Bissen'); }
    else if (kcal <= 200) s += 1; else if (kcal > 400) { s -= 2; why.push('sehr viele kcal pro Bissen'); } else if (kcal > 300) { s -= 1; why.push('viele kcal pro Bissen'); }
  }
  const ps = (f.n.p * 4) / kcal;
  if (ps >= 0.3) { s += 2; why.push('viel Eiweiß'); } else if (ps >= 0.18) s += 1;
  const fib = f.n.m && f.n.m.fib; if (fib && (fib / kcal) * 100 >= 2.5) { s += 1; why.push('viele Ballaststoffe'); }
  if (SOUP_RE.test(name)) { s += 1; why.push('Suppe füllt den Magen'); }
  if (!drink && isTreatFood(f)) { s -= 1; why.push('Süß + Fett: schmeckt nach mehr'); }
  return { s, level: s >= 3 ? 'good' : s <= -2 ? 'bad' : null, why };
}
const satDot = (f) => { const x = satiety(f); return !x || !x.level ? '' : x.level === 'good' ? '<span class="sat good" title="Sattmacher">macht satt</span>' : '<span class="sat bad" title="Macht kaum satt">macht kaum satt</span>'; };
function satLine(f) {
  const x = satiety(f); if (!x || !x.level) return '';
  return `<p class="small sat-line ${x.level}">${x.level === 'good' ? '<b>Sattmacher</b>' : '<b>Macht kaum satt</b>'} – ${esc(x.why.join(', '))}${x.level === 'bad' ? '. Ruhig essen, aber bewusst die Menge.' : '.'}</p>`;
}
function foodList(list, title, mid = '') {   // mid: Gerichte, erst nach den ersten 5 Lebensmitteln
  searchResults = list;
  if (!list.length) return mid || `<div class="empty">Nichts gefunden. Tippe auf „Suchen“ für die Online-Suche.</div><div class="btns"><button class="sm" data-action="scan">Barcode</button><button class="sm" data-action="custom-food">Eigenes anlegen</button><button class="sm" data-action="quick-add">Nur kcal</button></div>`;
  const row = (f, i) => `
    <li class="tap" data-action="pick-food" data-i="${i}"><div class="grow"><div class="title">${esc(f.name)} ${satDot(f)}</div>
    <div class="sub">${f.at ? 'AT · ' : ''}${esc(f.brand || '')} · ${f.incomplete ? 'Werte beim Antippen laden' : `${fmt(f.n.kcal)} kcal · ${fmt(f.n.p, 1)} g E / ${isPortionFood(f) ? (f.pp ? 'Stück' : 'Portion') : '100 g'}`}</div></div><span class="muted">›</span></li>`;
  return `${title ? `<p class="muted small" style="margin:8px 0 0">${title}</p>` : ''}<ul class="list">${list.slice(0, 5).map(row).join('')}</ul>${mid}${list.length > 5 ? `<ul class="list">${list.slice(5).map((f, i) => row(f, i + 5)).join('')}</ul>` : ''}`;
}

let amountFood = null;   // das gerade geöffnete Lebensmittel (auch Online-Treffer, die noch nicht gespeichert sind)
// Beim letzten Mal eingetragene Menge (90 Tage zurück) als Vorschlag
function lastGrams(food) {
  for (let i = 0; i < 90; i++) { const e = dayEntries(addDays(dayKey(), -i)).filter((x) => x.foodId === food.id && x.grams > 0 && !x.planned).pop(); if (e) return e.grams; }
  return 0;
}
function amountChips(food) {
  const pn = food.portionName || ''; const one = /^1 ([^\d(]+)$/.exec(pn); const pl = { Ei: 'Eier', Semmel: 'Semmeln', Scheibe: 'Scheiben', Becher: 'Becher', Stück: 'Stück' }; const out = [];
  if (food.portion) {
    out.push([food.portion, `${pn || 'Portion'}${/\d\s*(g|ml)\b/i.test(pn) ? '' : ` (${fmt(food.portion)} g)`}`]);
    if (one && pl[one[1]]) for (const n of [2, 3]) out.push([food.portion * n, `${n} ${pl[one[1]]}`]);
  }
  if (pn !== '1 Ei') {
    for (const g of [50, 100, 150, 200, 250]) out.push([g, `${g} g`]);
    if (food.pack) for (const [f, l] of [[0.25, '¼'], [0.5, '½'], [1, '1']]) out.push([Math.round(food.pack * f), `${l} Packung (${fmt(food.pack * f)} g)`]);
  }
  const seen = new Set();
  return out.filter(([g]) => !seen.has(g) && seen.add(g)).map(([g, l]) => `<button type="button" class="chip" data-action="set-grams" data-g="${g}">${esc(l)}</button>`).join('');
}
function openAmount(food, entry) {
  amountFood = food;
  const last = entry ? 0 : lastGrams(food); const grams = entry ? entry.grams : (last || food.portion || 100);
  const meal = entry ? entry.meal : addMeal;
  const per = isPortionFood(food);   // Werte pro Stück/Portion statt pro 100 g
  const amountUi = per
    ? `<label>Anzahl (${food.pp ? 'Stück' : 'Portionen'})</label><input id="amount-g" name="grams" inputmode="decimal" value="${r1(grams / 100)}" data-bind="amount" required>
      <div class="chips">${[[0.5, '½'], [1, '1'], [2, '2'], [3, '3']].map(([g, l]) => `<button type="button" class="chip" data-action="set-grams" data-g="${g}">${l}</button>`).join('')}</div>`
    : `<label>Menge (g / ml)</label><input id="amount-g" name="grams" inputmode="decimal" value="${r1(grams)}" data-bind="amount" required>
      <div class="chips">${amountChips(food)}</div>`;
  openSheet(`<h2>${esc(food.name)}</h2><p class="muted small">${esc(food.brand || '')} · pro ${per ? (food.pp ? 'Stück' : 'Portion') : '100 g'}: ${fmt(food.n.kcal)} kcal, E ${fmt(food.n.p, 1)} g, K ${fmt(food.n.c, 1)} g, F ${fmt(food.n.f, 1)} g</p>${satLine(food)}
    <form data-form="amount" data-food="${esc(food.id)}" data-entry="${entry ? entry.id : ''}">
      ${amountUi}
      ${last ? '<p class="small muted" style="margin:6px 0 0">↩︎ Menge vom letzten Mal</p>' : ''}
      ${entry ? '<div class="grid2"><div>' : ''}<label>Mahlzeit</label><select name="meal">${MEALS.map(([id, l]) => `<option value="${id}" ${id === meal ? 'selected' : ''}>${l}</option>`).join('')}</select>${entry ? `</div>${dayField()}</div>` : ''}
      <label class="row treat-check"><input type="checkbox" name="treat" ${(entry ? entry.treat : isTreatFood(food)) ? 'checked' : ''}> Zählt als Naschen</label>
      <div class="card flat" style="margin-top:12px" id="amount-preview"></div>
      <button class="primary block">${entry ? 'Speichern' : 'Hinzufügen'}</button>
      ${entry ? `<button type="button" class="danger block" data-action="delete-entry" data-id="${entry.id}">Löschen</button>` : ''}
    </form>`);
  updateAmountPreview(food);
}
function updateAmountPreview(food) {
  const el = $('#amount-preview'); if (!el) return;
  food = food || amountFood || getFood($('form[data-form="amount"]').dataset.food);
  if (!food) return;
  const m = macrosFor(food.n, num($('#amount-g').value) * (isPortionFood(food) ? 100 : 1));
  el.innerHTML = `<div class="stats">${stat(fmt(m.kcal), 'kcal')}${stat(fmt(m.p, 1) + ' g', 'Eiweiß')}${stat(`${fmt(m.c)} / ${fmt(m.f)}`, 'KH / Fett g')}</div>`;
}

function addEntry(k, entry) {
  if (!S.diary[k]) S.diary[k] = [];
  if (k > dayKey()) entry.planned = true; else delete entry.planned;   // Einträge für morgen = Plan
  S.diary[k].push(entry); if (S.dayOk) delete S.dayOk[k];   // neu gefragt wird erst beim nächsten Check-in
}
const plannedOf = (k) => dayEntries(k).filter((e) => e.planned);
const plannedFromToday = () => { let n = 0; let days = 0; for (const k of Object.keys(S.diary)) { if (k < dayKey()) continue; const c = plannedOf(k).length; if (c) { n += c; days++; } } return { n, days }; };

function openQuickAdd(entry) {
  openSheet(`<h2>${entry ? 'Eintrag bearbeiten' : 'Schnell eintragen'}</h2>
    <form data-form="quick" data-entry="${entry ? entry.id : ''}">
      <label>Bezeichnung</label><input name="name" value="${esc(entry ? entry.name : '')}" placeholder="z. B. Schnitzel im Gasthaus">
      <div class="grid4"><div><label>kcal</label><input name="kcal" inputmode="numeric" value="${entry ? r0(entry.kcal) : ''}" required></div>
        <div><label>Eiweiß</label><input name="p" inputmode="decimal" value="${entry ? r1(entry.p) : ''}"></div>
        <div><label>KH</label><input name="c" inputmode="decimal" value="${entry ? r1(entry.c) : ''}"></div>
        <div><label>Fett</label><input name="f" inputmode="decimal" value="${entry ? r1(entry.f) : ''}"></div></div>
      ${entry ? '<div class="grid2"><div>' : ''}<label>Mahlzeit</label><select name="meal">${MEALS.map(([id, l]) => `<option value="${id}" ${id === (entry ? entry.meal : addMeal) ? 'selected' : ''}>${l}</option>`).join('')}</select>${entry ? `</div>${dayField()}</div>` : ''}
      <label class="row treat-check"><input type="checkbox" name="treat" ${entry && entry.treat ? 'checked' : ''}> Zählt als Naschen</label>
      <button class="primary block" style="margin-top:14px">Speichern</button>
      ${entry ? `<button type="button" class="danger block" data-action="delete-entry" data-id="${entry.id}">Löschen</button>` : ''}
    </form>`);
}

function openCustomFood(prefill = {}, autoPhoto = false) {
  openSheet(`<h2>Eigenes Lebensmittel</h2><p class="muted small">Werte pro 100 g – fotografiere einfach die Nährwerttabelle.</p>
    <label class="btn primary block photo-btn">Foto oder Screenshot auslesen
      <input type="file" accept="image/*" id="label-photo" hidden></label>
    <p class="muted small" style="margin:6px 0 0">Nährwerttabelle fotografieren – oder einen Screenshot aus einer anderen App wählen.</p>
    <p id="ocr-status" class="muted small" style="margin:8px 0 0"></p>
    <details id="ocr-live"><summary>Oder mit iOS „Text scannen“</summary>
      <p class="small muted" style="margin:8px 0">In das Feld tippen, dann nochmal tippen → <b>Text scannen</b> (Symbol mit Rahmen) und die Tabelle anvisieren → <b>Einsetzen</b>.</p>
      <textarea id="label-text" rows="4" placeholder="Nährwerttabelle hier einfügen…"></textarea></details>
    <form data-form="custom-food" data-code="${esc(prefill.code || '')}">
      <label>Name</label><input name="name" required value="${esc(prefill.name || '')}" placeholder="z. B. Clever Haferflocken">
      <div class="grid4"><div><label>kcal</label><input name="kcal" inputmode="decimal" required></div>
        <div><label>Eiweiß</label><input name="p" inputmode="decimal"></div>
        <div><label>KH</label><input name="c" inputmode="decimal"></div>
        <div><label>Fett</label><input name="f" inputmode="decimal"></div></div>
      <div class="grid2"><div><label>Portion (g)</label><input name="portion" inputmode="decimal" placeholder="optional"></div>
        <div><label>Portionsname</label><input name="portionName" placeholder="z. B. 1 Riegel"></div></div>
      ${prefill.code ? `<p class="muted small" style="margin-top:8px">Barcode ${esc(prefill.code)} wird gespeichert – beim nächsten Scan ist das Produkt sofort da.</p>` : ''}
      <button class="primary block" style="margin-top:14px">Speichern & weiter</button>
    </form>`);
  if (autoPhoto) $('#label-photo')?.click();
}

function fillNutrition(r, source) {
  const form = $('form[data-form="custom-food"]'); if (!form) return;
  const status = $('#ocr-status');
  const fields = { kcal: r.kcal, p: r.p, c: r.c, f: r.f };
  let n = 0;
  for (const [k, v] of Object.entries(fields)) {
    if (v === null || v === undefined) continue;
    const el = form.elements[k]; el.value = String(v).replace('.', ','); el.classList.add('filled'); n++;
  }
  if (!n) { status.innerHTML = `<span class="warn">Keine Nährwerte erkannt.</span> ${source === 'photo' ? 'Versuch es näher, gerade und gut beleuchtet – oder mit „Text scannen“ unten.' : ''}`; return; }
  const missing = ['kcal', 'p', 'c', 'f'].filter((k) => fields[k] === null).map((k) => ({ kcal: 'kcal', p: 'Eiweiß', c: 'KH', f: 'Fett' }[k]));
  if (r.amount) status.dataset.note = `Werte für ${fmt(r.amount)} g → auf 100 g umgerechnet. `; else delete status.dataset.note;
  status.innerHTML = `${status.dataset.note || ''}${r.plausible === false ? '<span class="warn">Werte passen nicht ganz zusammen – bitte prüfen.</span>'
    : `<span class="good">✓ ${n} von 4 Werten erkannt.</span>`} ${missing.length ? `Fehlt: ${missing.join(', ')}.` : 'Bitte kurz mit der Packung vergleichen.'}`;
  if (!form.elements.name.value) form.elements.name.focus();
}

async function runLabelOcr(file) {
  const status = $('#ocr-status');
  status.textContent = 'Texterkennung wird geladen… (beim ersten Mal einige Sekunden)';
  try {
    const r = await window.IdealOCR.readLabel(file, (p) => { if ($('#ocr-status')) $('#ocr-status').textContent = `Lese Etikett… ${Math.round(p * 100)} %`; });
    if (!$('#ocr-status')) return;
    fillNutrition(r, 'photo');
  } catch (e) {
    if ($('#ocr-status')) $('#ocr-status').innerHTML = '<span class="warn">Texterkennung nicht verfügbar (Internet nötig beim ersten Mal).</span> Nutze „Text scannen“ unten.';
  }
}

// Barcode-Scanner
let scanStop = null;
async function openScanner() {
  openSheet(`<h2>Barcode scannen</h2>
    <div class="scanner"><video id="scan-video" playsinline muted autoplay></video></div>
    <p class="muted small" id="scan-status" style="margin-top:8px">Kamera wird gestartet…</p>
    <form data-form="barcode" class="row" style="margin-top:8px"><input name="code" inputmode="numeric" placeholder="oder Nummer eintippen"><button class="primary">OK</button></form>`,
  () => { if (scanStop) { scanStop(); scanStop = null; } });
  const video = $('#scan-video');
  const status = (t) => { const el = $('#scan-status'); if (el) el.textContent = t; };
  try {
    if ('BarcodeDetector' in window) {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = stream; await video.play();
      const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
      let alive = true;
      scanStop = () => { alive = false; stream.getTracks().forEach((t) => t.stop()); };
      status('Halte den Barcode in den Rahmen.');
      const loop = async () => {
        if (!alive) return;
        try { const r = await det.detect(video); if (r.length) { scanStop(); scanStop = null; return onBarcode(r[0].rawValue); } } catch (e) { /* weiter */ }
        requestAnimationFrame(loop);
      };
      loop();
    } else {
      status('Scanner wird geladen…');
      await loadScript('https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js');
      if (!video.isConnected) return;
      const Z = window.ZXing;
      const hints = new Map();
      hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]);
      const reader = new Z.BrowserMultiFormatReader(hints);
      scanStop = () => reader.reset();
      status('Halte den Barcode in den Rahmen.');
      await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video, (result) => {
        if (result) { reader.reset(); scanStop = null; onBarcode(result.getText()); }
      });
    }
  } catch (e) {
    status('Kamera nicht verfügbar. Erlaube den Kamerazugriff oder tippe die Nummer ein.');
  }
}
function loadScript(src) {
  if (window.ZXing) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res;
    s.onerror = () => rej(new Error('Laden fehlgeschlagen')); document.head.appendChild(s);
  });
}
async function onBarcode(code) {
  code = String(code).replace(/\D/g, '');
  if (!code) return;
  if (barcodeHook) { const h = barcodeHook; barcodeHook = null; return h(code); }
  const known = Object.values(S.foods).find((f) => f.code === code);
  if (known) return openAmount(known);
  if (!OFFAT) await loadOffAt();
  if (OFFAT_BY_CODE && OFFAT_BY_CODE[code]) return openAmount(OFFAT_BY_CODE[code]);   // offline gefunden
  toast('Suche Produkt…');
  try {
    const food = await offBarcode(code);
    if (food) { S.foods[food.id] = food; save(); return openAmount(food); }
    toast('Nicht in der Datenbank – fotografiere die Nährwerte');
    openCustomFood({ code });
  } catch (e) {
    toast('Keine Verbindung – Werte selbst eintragen');
    openCustomFood({ code });
  }
}

// ---------------------------------------------------------------- Training-Dialoge
// ---------------------------------------------------------------- Plan-Assistent: ein paar Fragen, Vorschau, übernehmen
const pregTrainCard = () => `<div class="card"><h2>Training in der Schwangerschaft</h2>
    <p class="small">Die fertigen Pläne sind dafür nicht gemacht, deshalb pausieren sie. Schonen musst du dich deshalb nicht: Bewegung und angepasstes Krafttraining gelten bei unkompliziertem Verlauf als gut verträglich. Besprich mit deiner Ärztin oder Hebamme, was für dich passt. Frei mitschreiben kannst du weiter, die App schlägt dabei keine Steigerung vor.</p>
    <details><summary>Wann sofort aufhören?</summary><p class="small">Bei Blutung, Flüssigkeitsabgang, regelmäßigen schmerzhaften Wehen, Brustschmerz, Atemnot in Ruhe, Schwindel, starkem Kopfweh oder Schmerzen und Schwellung in der Wade: aufhören und ärztlichen Rat holen. Im Notfall 144.</p></details></div>`;
let tpD = null;   // Antworten im Plan-Assistenten
const tpKg = (t) => [...new Set((String(t || '').replace(/(\d),(\d)/g, '$1.$2').match(/\d+(\.\d+)?/g) || []).map(Number).filter((x) => x > 0 && x <= 100))].sort((a, b) => a - b);
const tplOf = (d) => (d.tpl && (TRAIN.plans || []).find((p) => p.id === d.tpl && p.place === d.place)) || null;
function tpPlans(d) {
  const t = tplOf(d); if (t) return TRAIN.gym[t.id].map((p, i) => ({ name: p.name, exercises: p.ex.map(([name, sets, reps, rest], n) => ({ name, sets, reps, rest, ...(t.paare && t.paare[i].some((x) => x[0] === n) ? { ss: true } : {}) })) }));
  return d.place === 'gym' ? trainGym({ days: d.days, short: d.short }) : trainHome({ equip: d.equip, level: d.level, short: d.short });
}
const NEED = { lh: 'Langhantel', rack: 'Ständer', bank: 'Bank', kh: 'Kurzhanteln', kb: 'Kettlebell', kabel: 'Kabelzug', maschine: 'Maschinen', band: 'Band', rucksack: 'Rucksack' };
const TPL_LEVEL = ['Für jede und jeden', 'Zum Einsteigen', 'Mit etwas Erfahrung', 'Für Geübte'];
const tpPreview = (plans) => plans.map((p, pi) => `<h3 style="margin:18px 0 0">${esc(p.name)}</h3>${p.exercises.map((e, i) => `<details class="tp-ex" ${keep(`tp-${pi}-${i}`)}><summary><span class="grow">${esc(e.name)}</span><span class="muted small num">${e.sets} × ${esc(e.reps)}</span></summary>${cueHtml(e.name)}</details>`).join('')}`).join('');
const TP_SAFE = '<p class="small muted">Hör jeden Satz auf, wenn noch 1–3 saubere Wiederholungen gehen. Bei Herzkrankheit, unbehandeltem Bluthochdruck, frischer Verletzung oder Operation vorher ärztlich abklären. Bei stechendem Schmerz aufhören.</p>';
function tplHtml(d) {   // fertige Pläne zum Aussuchen
  const t = tplOf(d); const mins = (p) => { const m = tpPlans({ place: d.place, tpl: p.id }).map(trainMinutes); return Math.round(m.reduce((a, b) => a + b, 0) / m.length / 5) * 5; };
  if (!t) return `<ul class="rows" style="margin-top:14px">${TRAIN.plans.filter((p) => p.place === d.place).map((p) => rowBtn({ act: 'tp-tpl', data: `data-id="${p.id}"`, label: esc(p.title), sub: `${p.perWeek}× pro Woche, rund ${mins(p)} Min. · ${TPL_LEVEL[p.level]}` })).join('')}</ul>`;
  const plans = tpPlans(d); const opts = t.perWeekOptions || [t.perWeek]; const old = S.plans.some((p) => p.prog === d.place);
  return `<h2 style="margin-top:24px">${esc(t.title)}</h2><p class="small">${esc(t.forWhom)}${t.note ? ` ${esc(t.note.replace(/Übungen mit derselben Nummer in .*? abwechselnd machen, das spart Pausen\./, 'Die ersten vier Übungen machst du paarweise abwechselnd, das spart Pausen.'))}` : ''}${t.kurz ? ` ${esc(t.kurz)}` : ''}</p>
    <p class="small muted">Rund ${mins(t)} Minuten · ${TPL_LEVEL[t.level]} · Du brauchst: ${t.need.map((n) => NEED[n]).join(', ')}</p>
    ${opts.length > 1 ? `<div class="chips">${opts.map((n) => `<button class="chip ${d.days === n ? 'on' : ''}" data-action="tp-set" data-k="days" data-v="${n}">${n}× pro Woche</button>`).join('')}</div>` : ''}
    ${t.verlauf ? `<ul class="list">${t.verlauf.map((v) => `<li><div class="grow"><div class="title">Woche ${esc(v.wochen)}</div><div class="sub">${esc(v.text)}</div></div></li>`).join('')}</ul>` : ''}
    ${tpPreview(plans)}${TP_SAFE}
    <button class="primary main block" data-action="tp-apply">${old ? 'Plan ersetzen' : 'Plan übernehmen'}</button><button class="ghost block" data-action="tp-tpl" data-id="">Andere Pläne zeigen</button>
    ${old ? `<p class="small muted">Ersetzt deinen bisherigen Plan für ${d.place === 'gym' ? 'das Studio' : 'zuhause'}. Eigene Pläne und dein Verlauf bleiben.</p>` : ''}`;
}
function planSheet() {
  const d = tpD; const chip = (k, v, l) => `<button class="chip ${d[k] === v ? 'on' : ''}" data-action="tp-set" data-k="${k}" data-v="${v}">${l}</button>`;
  const q = (t, body, sub = '') => `<h3 style="margin:18px 0 0">${t}</h3>${sub ? `<p class="small muted" style="margin:2px 0 0">${sub}</p>` : ''}<div class="chips">${body}</div>`;
  const eq = (k, l) => `<button class="chip ${d.equip.includes(k) ? 'on' : ''}" aria-pressed="${d.equip.includes(k)}" data-action="tp-eq" data-v="${k}">${l}</button>`;
  let h = `<h2>Dein Trainingsplan</h2>${q('Wo trainierst du?', chip('place', 'gym', 'Im Studio') + chip('place', 'home', 'Zuhause'))}`;
  if (!d.place) return h;
  h += q('Welcher Plan?', `<button class="chip ${d.list ? '' : 'on'}" data-action="tp-list" data-v="">Passt zu meinen Antworten</button><button class="chip ${d.list ? 'on' : ''}" data-action="tp-list" data-v="1">Selbst aussuchen</button>`);
  if (d.list) return h + tplHtml(d);
  if (d.place === 'gym') h += q('Wie viel Erfahrung hast du?', chip('level', 1, 'Neu') + chip('level', 2, 'Ein paar Monate') + chip('level', 3, 'Länger als ein halbes Jahr'));
  else {
    const kg = (k, l) => `<label>${l}</label><input data-bind="tp-kg" data-k="${k}" value="${esc(d[k].map((x) => fmt(x, x % 1 ? 1 : 0)).join(' / '))}" placeholder="z. B. 4 / 6 / 10">`;
    h += q('Was hast du zuhause?', TRAIN.equip.map(([k, l]) => eq(k, l)).join('') + `<button class="chip ${d.none ? 'on' : ''}" data-action="tp-eq" data-v="none">Nichts davon</button>`, 'Mehrere möglich');
    const extra = [d.equip.includes('band') ? eq('anker', 'Türanker fürs Band') : '', d.equip.includes('lh') ? eq('rack', 'Ständer mit Ablagen') : '',
      ['kh', 'kb', 'band', 'sling', 'lh'].some((x) => d.equip.includes(x)) ? '' : eq('rucksack', 'Stabiler Rucksack zum Beladen')].join('');
    if ((d.equip.length || d.none) && extra) h += q('Hast du auch das?', extra);
    if (d.equip.includes('kh')) h += kg('khKg', 'Welche Kurzhanteln? (kg pro Stück, leer = beliebig)');
    if (d.equip.includes('kb')) h += kg('kbKg', 'Welche Kettlebells? (kg, leer = beliebig)');
    h += q('Wie viele Liegestütze schaffst du sauber?', chip('level', 1, '0–5') + chip('level', 2, '6–15') + chip('level', 3, 'Mehr als 15'));
  }
  h += q('Wie lange pro Training?', chip('short', 0, '45–60 Minuten') + chip('short', 1, 'Rund 30 Minuten'));
  h += q('Wie oft pro Woche?', [2, 3, ...(d.place === 'gym' && !d.short ? [4] : [])].map((n) => chip('days', n, `${n}×`)).join(''),
    d.place === 'gym' && d.level === 1 ? 'Für den Anfang reichen 2×' : '');
  if (!d.level || (d.place === 'home' && !d.equip.length && !d.none)) return `${h}<p class="muted small" style="margin-top:18px">Noch ${!d.level ? 'eine Antwort' : 'die Geräte'}, dann siehst du deinen Plan.</p>`;
  const plans = tpPlans(d); const per = d.days / plans.length; const w = {};
  plans.forEach((p) => p.exercises.forEach((e) => { const m = musclesOf(e.name); for (const k in m) w[k] = (w[k] || 0) + m[k] * e.sets * per; }));
  const gap = plans.some((p) => p.exercises.some((e) => e.gap)); const min = plans.map(trainMinutes); const old = S.plans.some((p) => p.prog === d.place);
  return `${h}<h2 style="margin-top:28px">Dein Plan</h2>
    <p class="small muted" style="margin:0">Rund ${Math.round(min.reduce((x, y) => x + y, 0) / min.length / 5) * 5} Minuten · ${d.days}× pro Woche${plans.length !== d.days ? ', der Reihe nach' : ''}</p>
    ${gap ? '<div class="hint">Für den Rücken fehlt dir etwas zum Ziehen. Das Handtuch ist nur eine Notlösung: Ein Band oder ein beladener Rucksack bringt viel mehr.</div>' : ''}
    ${d.place === 'gym' && d.level === 1 && d.days === 4 ? '<div class="hint">4× pro Woche zahlt sich meist erst nach einem halben Jahr aus. 2× oder 3× bringt am Anfang gleich viel.</div>' : ''}
    ${tpPreview(plans)}
    <details><summary>Sätze pro Muskel und Woche</summary><p class="small">${MUSCLES.map((m) => `${m} ${fmt(w[m] || 0, (w[m] || 0) % 1 ? 1 : 0)}`).join(' · ')}</p></details>
    ${d.level === 1 ? '<p class="small">In den ersten zwei Wochen macht die App einen Satz weniger pro Übung.</p>' : ''}
    ${TP_SAFE}
    <button class="primary main block" data-action="tp-apply">${old ? `Plan ersetzen` : 'Plan übernehmen'}</button>
    <p class="small muted" style="margin-top:8px">${old ? `Ersetzt deinen bisherigen Plan für ${d.place === 'gym' ? 'das Studio' : 'zuhause'}, samt Änderungen daran. ` : ''}Eigene Pläne und dein Verlauf bleiben. Dein Wochenziel wird ${d.days}×.</p>`;
}

function openPlanEditor(id) {
  const plan = S.plans.find((p) => p.id === id) || { id: '', name: '', exercises: [{ name: '', sets: 3, reps: '8–10' }] };
  const row = (e) => `<div class="plan-row"><div class="row" style="gap:4px"><input name="ex" list="ex-names" value="${esc(e.name)}" placeholder="Übung" aria-label="Übung">
      <button type="button" class="ghost" data-action="plan-row-up" aria-label="Nach oben">↑</button>
      <button type="button" class="ghost" data-action="plan-row-del" aria-label="Entfernen">✕</button></div>
      <div class="plan-nums"><label>Sätze<input name="sets" inputmode="numeric" value="${e.sets}"></label>
      <label>Wdh.<input name="reps" value="${esc(e.reps)}"></label>
      <label>Pause (s)<input name="rest" inputmode="numeric" value="${e.rest || ''}" placeholder="${restFor({ name: e.name || '', target: e.reps || '' })}"></label></div></div>`;
  openSheet(`<h2>${id ? 'Plan bearbeiten' : 'Neuer Plan'}</h2>
    <form data-form="plan" data-id="${esc(plan.id)}">
      <label>Name</label><input name="name" value="${esc(plan.name)}" required placeholder="z. B. Oberkörper">
      <label>Übungen</label>
      <div id="plan-rows" style="display:grid;gap:8px">${plan.exercises.map(row).join('')}</div>
      <datalist id="ex-names">${exNameOptions().map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      <button type="button" class="block" style="margin-top:8px" data-action="plan-row-add">+ Übung</button>
      <button class="primary block" style="margin-top:12px">Speichern</button>
      ${id ? `<button type="button" class="danger block" data-action="delete-plan" data-id="${esc(id)}">Plan löschen</button>` : ''}
    </form>`);
  window._planRow = row;
}

function openAddExercise() {
  openSheet(`<h2>Übung hinzufügen</h2><form data-form="add-ex">
    <input name="name" list="ex-names2" required placeholder="Name der Übung" autocomplete="off">
    <datalist id="ex-names2">${exNameOptions().map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    <div class="grid2"><div><label>Sätze</label><input name="sets" inputmode="numeric" value="3"></div>
      <div><label>Wdh.-Ziel</label><input name="reps" value="8–10"></div></div>
    <button class="primary block" style="margin-top:12px">Hinzufügen</button></form>`);
}

function showWorkout(id) {
  const w = S.workouts.find((x) => x.id === id); if (!w) return;
  openSheet(`<h2>${esc(w.name)}</h2><p class="muted small">${fmtDay(w.date)} · ${fmtDuration(w.duration)} · ${fmt(w.volume)} kg bewegt</p>
    ${w.exercises.map((e) => `<div class="card"><b>${esc(e.name)}</b><div class="small muted">${e.sets.filter((s) => s.done).map((s) => fmtSet(s, exKind(e.name, e.target))).join(' · ') || 'keine Sätze'}</div></div>`).join('')}
    <button class="danger block" data-action="delete-workout" data-id="${w.id}">Training löschen</button>`);
}

// ---------------------------------------------------------------- Aktionen
const actions = {
  'close-sheet': () => closeSheet(),
  'sos': () => { logCraving(null, null); openSos(); },
  'sos-trigger': (el) => { logCraving(null, el.dataset.id); document.querySelectorAll('[data-action=sos-trigger]').forEach((b) => b.classList.toggle('on', b === el)); },
  'sos-done': (el) => {
    logCraving(el.dataset.outcome, null);
    if (el.dataset.outcome === 'resisted') { closeSheet(); render(); toast('Stark! Heißhunger besiegt.'); }
    else { addMeal = 'snack'; closeSheet(); openAddFood('snack'); }
  },
  'sos-alt': (el) => { const f = sosList[Number(el.dataset.i)]; if (!f) return; logCraving('resisted', null); addMeal = 'snack'; openAmount(f); },
  'trigger': (el) => { logCraving('ate', el.dataset.id); closeSheet(); toast('Notiert – danke!'); },
  'suggest': (el) => {
    suggestPlace = el.dataset.place;
    document.querySelectorAll('[data-action=suggest]').forEach((b) => b.classList.toggle('on', b === el));
    const box = $('#suggest'); if (box) box.innerHTML = suggestHtml(el.dataset.place);
  },
  'suggest-open': () => { mrType = topRec ? topRec.type : null; mrStyle = null; mrSeed = 0; openLive(suggestSheet); },
  'suggest-top': () => { const r = topRec; if (!r) return; addMealRec(r.m, dayKey(), r.type); render(); toast(`${gdName(r.m.tpl)} eingetragen · ${fmt(r.m.kcal)} kcal`); },
  'treat-open': () => openLive(treatSheet),
  'weight-open': () => openLive(weightSheet),
  'habits-all': () => openLive(habitsSheet),
  'notes-more': () => { notesOpen = !notesOpen; render(); },
  'photo-add': () => { photoAdd = true; render(); },
  'pf': (el) => openLive(PF[el.dataset.id]),
  'gd-meal': (el) => { gdMeal = el.dataset.v; render(); },
  'gd-port': (el) => { gdPort = Number(el.dataset.v); render(); },
  'gd-day': (el) => { gdDay = Number(el.dataset.v); render(); },
  'gd-more': (el) => { gdMore[el.dataset.v] = true; const r = $('#gd-list'); if (r) r.innerHTML = gdListHtml(); },
  'gd-toggle': (el) => { const m = el.closest('.gd-row').querySelector('.gd-more'); m.hidden = !m.hidden; el.setAttribute('aria-expanded', String(!m.hidden)); },
  'gd-add': (el) => gdAdd(el.dataset.k),
  'gd-add-sheet': (el) => gdAddSheet(el.dataset.k),
  'gd-open-tab': () => { const d = daysBetween(dayKey(), foodDate); const m = addMeal; closeSheet(); go('dishes'); gdDay = d; gdMeal = m; render(); },
  'mr-type': (el) => { mrType = el.dataset.v; mrSeed = 0; const box = $('#suggest'); if (box) box.innerHTML = suggestHtml('home'); },
  'mr-style': (el) => { mrStyle = el.dataset.v; mrSeed = 0; const box = $('#suggest'); if (box) box.innerHTML = suggestHtml('home'); },
  'mr-show': () => { mrShow = 3; const box = $('#suggest'); if (box) box.innerHTML = suggestHtml('home'); },
  'mr-more': () => { mrSeed++; const box = $('#suggest'); if (box) box.innerHTML = suggestHtml('home'); },
  'mr-add': (el) => {
    const m = mrList[Number(el.dataset.i)]; if (!m) return;
    addMealRec(m, foodDate, mrType || mealNow()); closeSheet(); render(); toast(`${m.tpl.name} eingetragen · ${fmt(m.kcal)} kcal`);
  },
  'mr-plan': (el) => {
    const m = mrList[Number(el.dataset.i)]; if (!m) return;
    addMealRec(m, addDays(dayKey(), 1), mrType || mealNow()); closeSheet(); render(); toast(`Für morgen geplant: ${m.tpl.name}`);
  },
  'suggest-add': (el) => {
    const s = suggestPlan[Number(el.dataset.i)]; if (!s) return;
    const k = foodDate; const meal = mealNow();
    if (s.type === 'meal') s.meal.items.forEach((i) => addEntry(k, { ...i, id: uid(), meal }));
    else if (s.type === 'combo') s.items.forEach(([f, n]) => { addEntry(k, { id: uid(), foodId: f.id, name: f.name, brand: f.brand, n: f.n, portion: f.portion, portionName: f.portionName, pp: true, grams: n * 100, meal, ...macrosFor(f.n, n * 100) }); rememberFood(f); });
    else if (s.type === 'food') { const m = macrosFor(s.food.n, s.grams); addEntry(k, { id: uid(), foodId: s.food.id, name: s.food.name, brand: s.food.brand, n: s.food.n, portion: s.food.portion, portionName: s.food.portionName, ...(s.food.pp ? { pp: true } : {}), grams: s.grams, meal, ...m }); rememberFood(s.food); }
    else addEntry(k, { id: uid(), name: s.name + ' (geschätzt)', meal, kcal: s.kcal, p: s.p, c: Math.max(0, (s.kcal - s.p * 4) * 0.55 / 4), f: Math.max(0, (s.kcal - s.p * 4) * 0.45 / 9) });
    save(); closeSheet(); render(); toast(`${s.name} eingetragen`);
  },
  'steps-health': () => {
    try { localStorage.setItem('ideal-await-steps', String(Date.now())); } catch (e) { /* egal */ }
    location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent('Ideal Schritte');
  },
  'steps-paste': async () => {
    let txt = '';
    try { txt = await navigator.clipboard.readText(); } catch (e) { return toast('Zwischenablage nicht lesbar – Zahl bitte eintippen'); }
    const v = parseInt(String(txt).replace(/[.\s]/g, '').match(/\d+/)?.[0] || '', 10);
    if (!v || v > 150000) return toast('Keine Schrittzahl in der Zwischenablage');
    const h = S.habits.find((x) => x.id === 'steps'); const k = view === 'today' ? foodDate : dayKey();
    setHabit(h, k, v); try { localStorage.removeItem('ideal-await-steps'); } catch (e) { /* egal */ }
    closeSheet(); render(); toast(`${fmt(v)} Schritte übernommen`);
  },
  'ki-open': () => openKi(),
  'ki-mine': () => openKiMine(),
  'ki-forget': (el) => { delete S.ki[el.dataset.name]; save(); openKiMine(); },
  'ki-meal': (el) => { addMeal = el.dataset.id; kiFromHtml(); },
  'ki-wait-open': (el) => kiWaitOpen(el.dataset.id),
  'ki-wait-del': async () => { const f = kiFrom; if (!f || !confirm('Foto löschen, ohne es einzutragen?')) return; await TellerDB.del(f.id).catch(() => {}); closeSheet(); await kiWaitLoad(); },
  'ki-later': async () => { if (kiBlob && await kiKeep([kiBlob], foodDate, addMeal)) closeSheet(); },
  'ki-tap': (el, ev) => { const r = el.getBoundingClientRect(); kiPoint((ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height); },
  'ki-add': (el) => {
    const d = ({ hit: kiHits, spot: kiSpot, found: kiFound })[el.dataset.src][Number(el.dataset.i)]; if (!d) return;
    const at = kiRows.findIndex((r) => r.name === d.name);
    if (at >= 0) kiRows.splice(at, 1); else {
      const g = Math.round(d.portion || 150); const last = kiAmount(d.name);   // eigene Menge vom letzten Mal schlägt die übliche Portion
      const look = d.look || (el.dataset.src === 'found' && kiSpot[0] && kiSpot[0].look) || null;
      kiRows.push({ name: d.name, n: d.n, grams: last || g, base: g, foodId: d.id, auto: !last, last: !!last, look, whole: kiWhole });
    }
    if (el.dataset.src === 'found') { $('#ki-q').value = ''; kiSearch(''); }
    kiAuto(); kiShow(); kiPreview(); if (at < 0) toast(`${d.name} dazu`);
  },
  'ki-size': (el) => { const r = kiRows[Number(el.dataset.i)]; if (r) { r.auto = false; r.foto = false; r.own = true; r.last = false; r.grams = Math.round(r.base * Number(el.dataset.x)); kiPreview(); } },
  'ki-del': (el) => { kiRows.splice(Number(el.dataset.i), 1); kiAuto(); kiShow(); kiPreview(); },
  'ki-oil': () => { kiRows.push({ name: 'Öl', grams: 12, base: 12, n: { kcal: 884, p: 0, c: 0, f: 100 } }); kiPreview(); },
  'ki-commit': () => {
    const rows = kiRows.filter((r) => r.grams > 0); if (!rows.length) return;
    const from = kiFrom; const k = from ? from.date : foodDate; let treat = false; const kc = kiSum().kcal;
    rows.forEach((r) => { const f = { name: r.name, brand: 'Fotoschätzung', n: r.n }; const t = isTreatFood(f); treat = treat || t; addEntry(k, { id: uid(), ...(r.foodId ? { foodId: r.foodId } : {}), ...f, grams: r.grams, meal: addMeal, treat: t, ...macrosFor(r.n, r.grams) }); });
    kiLearn(rows); addSession = null; save(); closeSheet(); render(); toast(`${fmt(kc)} kcal eingetragen`); if (treat) afterTreat(k);
    if (from) TellerDB.del(from.id).catch(() => {}).then(kiWaitLoad);
  },
  'text-add': () => openTextAdd(),
  'recipe': () => openRecipe(),
  'tp-del': (el) => {
    textPlan.splice(Number(el.dataset.i), 1);
    const box = $('#tp-preview'); const mode = $('form[data-form="tp-parse"]')?.dataset.mode;
    if (box) box.innerHTML = textPlanHtml(mode) + tpButtons(mode);
  },
  'tp-commit': () => {
    const rows = textPlan.filter((r) => r.food); if (!rows.length) return;
    const k = foodDate;
    rows.forEach((r) => {
      const m = macrosFor(r.food.n, r.grams);
      addEntry(k, { id: uid(), foodId: r.food.id, name: r.food.name, brand: r.food.brand, n: r.food.n, portion: r.food.portion, portionName: r.food.portionName, ...(r.food.pp ? { pp: true } : {}), grams: r.grams, meal: addMeal, treat: isTreatFood(r.food), ...m });
      rememberFood(r.food);
    });
    save(); closeSheet(); render(); toast(`${rows.length} Lebensmittel eingetragen`);
  },
  'recipe-save': () => {
    const form = $('form[data-form="tp-parse"]'); if (!form) return;
    const fd = new FormData(form); const rows = textPlan.filter((r) => r.food); if (!rows.length) return;
    const tot = sumNutrients(rows);
    const cooked = num(fd.get('cooked')); const base = cooked > 0 ? cooked : tot.grams;
    const portions = Math.max(1, num(fd.get('portions')) || 1);
    const per = (v) => (v * 100) / base;
    const n = { kcal: per(tot.n.kcal), p: per(tot.n.p), c: per(tot.n.c), f: per(tot.n.f) };
    if (tot.m) { n.m = {}; for (const key in tot.m) n.m[key] = per(tot.m[key]); }
    const food = { id: 'r-' + uid(), name: String(fd.get('name')).trim(), brand: 'Rezept', n, portion: Math.round(base / portions), portionName: '1 Portion',
      recipe: { items: rows.map((r) => ({ name: r.food.name, grams: r.grams })), portions, cooked: cooked || null } };
    S.foods[food.id] = food; rememberFood(food); save(); toast('Rezept gespeichert'); openAmount(food);
  },
  'habit-always': (el) => {
    const h = S.habits.find((x) => x.id === el.dataset.id); if (!h) return;
    h.always = !h.always; h.alwaysSince = h.always ? dayKey() : null; if (h.always) h.active = true;
    save(); openHabitManager(); render(); toast(h.always ? `${h.name}: ab jetzt dauerhaft erfüllt` : 'Wieder täglich abhaken');
  },
  'checkin-accept': () => {
    const e = energyEstimate(); if (!e || !e.ready) return;
    S.profile.tdeeFactor = Math.round(e.factor * 1000) / 1000; S.profile.kcalOverride = null;
    S.checkins.push({ date: dayKey(), est: Math.round(e.est), factor: S.profile.tdeeFactor, kcal: targets().kcal, accepted: true });
    save(); render(); toast(`Neues Ziel: ${fmt(targets().kcal)} kcal`);
  },
  'checkin-skip': () => {
    const e = energyEstimate();
    S.checkins.push({ date: dayKey(), est: e && e.ready ? Math.round(e.est) : null, kcal: targets().kcal, accepted: false });
    save(); render(); toast('Ziel bleibt – nächster Check-in in 7 Tagen');
  },
  'tdee-reset': () => { if (confirm('Verbrauch wieder nur nach Formel berechnen?')) { S.profile.tdeeFactor = 1; save(); render(); } },
  'set-feel': (el) => {
    const ex = S.active.exercises[el.dataset.ex]; ex.feel = ex.feel === el.dataset.v ? null : el.dataset.v; save();
    el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === ex.feel));
  },
  'deload-start': () => { S.deloadUntil = addDays(dayKey(), 6); S.lastDeload = dayKey(); save(); render(); toast('Entlastungswoche gestartet'); },
  'deload-stop': () => { S.deloadUntil = null; save(); render(); },
  'meal-save': (el) => openSaveMeal(el.dataset.meal),
  'meal-use': (el) => {
    const m = S.meals.find((x) => x.id === el.dataset.id); if (!m) return;
    const k = foodDate;
    m.items.forEach((i) => addEntry(k, { ...i, id: uid(), meal: addMeal }));
    save(); closeSheet(); render(); toast(`${m.name} eingetragen · ${fmt(mealTotals(m).kcal)} kcal`);
  },
  'meal-delete': (el) => {
    const m = S.meals.find((x) => x.id === el.dataset.id);
    if (!m || !confirm(`„${m.name}“ löschen?`)) return;
    S.meals = S.meals.filter((x) => x.id !== m.id); save();
    const box = $('#saved-meals'); if (box) box.outerHTML = savedMealsHtml() || '<div id="saved-meals"></div>';
  },
  'measure-open': () => openMeasure(),
  'photo-open': (el) => openPhoto(el.dataset.id),
  'photo-delete': async (el) => {
    if (!confirm('Foto löschen?')) return;
    await PhotoDB.del(el.dataset.id); closeSheet(); fillPhotos();
  },
  'add-food': (el) => openAddFood(el.dataset.meal),
  'day': (el) => { const n = addDays(foodDate, Number(el.dataset.d)); if (n <= addDays(dayKey(), 1) || (view === 'food' && n <= lastPlannedDay())) { foodDate = n; render(); } },
  'plan-confirm': (el) => {
    const k = foodDate; const ids = el.dataset.id ? [el.dataset.id] : plannedOf(k).map((e) => e.id);
    dayEntries(k).forEach((e) => { if (ids.includes(e.id)) delete e.planned; });
    const left = boxLink(k, ids); save(); render(); if (left) return toast(`Gegessen ✓ · ${left}`);
    toast(ids.length > 1 ? `${ids.length} geplante Einträge bestätigt ✓` : 'Als gegessen bestätigt ✓');
  },
  'plan-clear': () => {
    const { n, days } = plannedFromToday(); if (!n) return;
    if (!confirm(`${n} geplante Einträge an ${days} ${days === 1 ? 'Tag' : 'Tagen'} entfernen?`)) return;
    for (const k of Object.keys(S.diary)) { if (k < dayKey()) continue; S.diary[k] = dayEntries(k).filter((e) => !e.planned); if (!S.diary[k].length) delete S.diary[k]; }
    save(); render(); toast(`${n} geplante Einträge entfernt`);
  },
  'food-day': (el) => { foodDate = el.dataset.k; render(); window.scrollTo(0, 0); },
  'plan-drop-all': () => { const k = foodDate; const old = dayEntries(k); S.diary[k] = old.filter((e) => !e.planned); save(); render(); toast('Nicht gegessen – entfernt', () => { S.diary[k] = old; }); },
  'plan-drop': (el) => { S.diary[foodDate] = dayEntries(foodDate).filter((e) => e.id !== el.dataset.id); save(); render(); toast('Aus dem Plan entfernt'); },
  'fav-add': (el) => addFavorite(Number(el.dataset.i)),
  'add-done': () => { const n = addSession ? addSession.items.length : 0; closeSheet(); if (n) toast(`✓ ${n} Sachen eingetragen`); },
  'pick-food': async (el) => {
    const f = searchResults[Number(el.dataset.i)]; if (!f) return;
    if (!f.incomplete) return openAmount(f);
    toast('Lade Nährwerte…');
    try {
      const full = await offBarcode(f.code);
      if (full && !full.incomplete) { S.foods[full.id] = full; save(); return openAmount(full); }
    } catch (e) { /* unten */ }
    toast('Keine Nährwerte hinterlegt – bitte Etikett fotografieren');
    openCustomFood({ code: f.code, name: f.name });
  },
  'set-grams': (el) => { $('#amount-g').value = el.dataset.g; updateAmountPreview(); },
  'edit-entry': (el) => {
    const e = dayEntries(foodDate).find((x) => x.id === el.dataset.id); if (!e) return;
    if (e.n && e.grams) openAmount({ id: e.foodId, name: e.name, brand: e.brand, n: e.n, portion: e.portion, portionName: e.portionName, pack: e.pack, pp: e.pp || (getFood(e.foodId) || {}).pp }, e);
    else openQuickAdd(e);
  },
  'undo': () => { const fn = toastUndo; if (!fn) return; fn(); save(); render(); toast('Wiederhergestellt'); },
  'delete-entry': (el) => {
    const k = foodDate; const old = dayEntries(k); const i = old.findIndex((x) => x.id === el.dataset.id); if (i < 0) return; const e = old[i];
    S.diary[k] = old.filter((x) => x !== e);
    save(); closeSheet(); render(); toast(`${e.name} gelöscht`, () => { S.diary[k] = dayEntries(k); S.diary[k].splice(i, 0, e); });
  },
  'usual-add': (el) => {
    const meal = el.dataset.meal; const u = usualMeal(foodDate, meal); if (!u || dayEntries(foodDate).some((e) => e.meal === meal)) return;
    const ids = u.items.map((e) => { const x = { ...e, id: uid(), meal }; delete x.planned; addEntry(foodDate, x); return x.id; });
    usualLast = { k: foodDate, meal, ids }; addSession = null; save(); closeSheet(); render(); toast(`${fmt(u.kcal)} kcal ${foodDate > dayKey() ? 'geplant' : 'eingetragen'}`);
  },
  'usual-undo': () => {
    const u = usualLast; usualLast = null; if (!u) return;
    S.diary[u.k] = dayEntries(u.k).filter((e) => !u.ids.includes(e.id)); save(); render(); toast('Zurückgenommen');
  },
  'quick-add': () => openQuickAdd(),
  'custom-food': () => openCustomFood({ name: $('#food-q')?.value || '' }),
  'label-scan': () => openCustomFood({}, true),
  'scan': () => { barcodeHook = null; openScanner(); },

  'start-workout': (el) => {
    if (S.active && !confirm('Es läuft bereits ein Training. Verwerfen und neu starten?')) return;
    startWorkout(el.dataset.id);
  },
  'toggle-set': (el) => {
    unlockAudio();
    const ex = S.active.exercises[el.dataset.ex]; const si = Number(el.dataset.set); const s = ex.sets[si];
    const kind = exKind(ex.name, ex.target);
    if (!s.done) {   // leere Sätze würden den nächsten Vorschlag verfälschen
      const miss = !(num(s.reps) > 0) ? 'reps' : String(s.kg).trim() === '' && !kind.bw && !kind.timed && !kind.band ? 'kg' : null;
      if (miss) { toast(miss === 'kg' ? 'Erst das Gewicht eintragen (0 = ohne)' : kind.timed ? 'Erst die Sekunden eintragen' : 'Erst die Wiederholungen eintragen'); el.closest('tr').querySelector(`[data-field=${miss}]`)?.focus(); return; }
    }
    s.done = !s.done;
    let msg = ''; let filled = false;
    if (s.done && !s.warm) ex.sets.forEach((x, i) => {   // erster Satz eingetippt: Werte für die leeren Sätze übernehmen
      if (i <= si || x.done) return; for (const f of ['kg', 'reps']) if (String(x[f]).trim() === '' && String(s[f]).trim() !== '') { x[f] = s[f]; filled = true; }
    });
    if (s.done && !s.warm && !kind.timed && !kind.help && !isPreg() && num(s.kg) > 0) {
      // Rekord? (geschätztes Maximum über allen bisherigen Trainings)
      const e = e1rm(num(s.kg), num(s.reps)); const best = Math.max(bestE1rmBefore(ex.name), ...ex.sets.filter((x, i) => i !== si && x.done && x.pr).map((x) => e1rm(num(x.kg), num(x.reps))));
      s.pr = best > 0 && e > best * 1.001;
      if (s.pr) msg = `Neuer Rekord: ${fmt(num(s.kg), 1)} kg × ${s.reps}`;
      // Empfehlung für die nächsten Sätze anpassen (wie Alpha Progression)
      const range = repRange(ex.target); const up = kgUp(ex.name, num(s.kg)); const down = kgDown(ex.name, num(s.kg));
      if (range && num(s.kg) > 0) {
        const [lo, hi] = range; const reps = num(s.reps);
        const next = ex.sets.filter((x, i) => i > si && !x.done && !x.warm && num(x.kg) === num(s.kg));
        if (reps >= hi + 2 && next.length && up && !(kgList(ex.name) && up / num(s.kg) > 1.15 && reps < hi + 5)) { next.forEach((x) => { x.kg = up; }); msg = msg || `Zu leicht → nächste Sätze ${fmt(up, 1)} kg`; }
        else if (reps > 0 && reps < lo - 1 && next.length && down < num(s.kg)) { next.forEach((x) => { x.kg = down; }); msg = msg || `Zu schwer → nächste Sätze ${fmt(down, 1)} kg`; }
      }
    } else if (!s.done) s.pr = false;
    save();
    // Supersatz: nach Übung A direkt zu B ohne Pause; Drop-Satz direkt anschließen
    const ei = Number(el.dataset.ex); const partner = ex.ss ? S.active.exercises[ei + 1] : null;
    const doneHere = ex.sets.filter((x) => x.done && !x.warm).length;
    const goPartner = s.done && partner && partner.sets.filter((x) => x.done && !x.warm).length < doneHere && partner.sets.some((x) => !x.done && !x.warm);
    const nextDrop = s.done && ex.sets[si + 1] && ex.sets[si + 1].drop && !ex.sets[si + 1].done;
    if (goPartner && !msg) msg = `Weiter mit ${partner.name}`;
    if (nextDrop && !msg) msg = 'Drop-Satz direkt anschließen';
    if (msg || filled) { render(); if (msg) toast(msg); } else el.closest('tr').classList.toggle('done', s.done);
    if (s.done && s.warm) startTimer(Math.min(60, restFor(ex)));   // Aufwärmsatz: kurz durchatmen reicht
    else if (s.done && !goPartner && !nextDrop) startTimer(restFor(ei > 0 && S.active.exercises[ei - 1].ss ? S.active.exercises[ei - 1] : ex)); else stopTimer();
  },
  'add-drop': (el) => {
    const ex = S.active.exercises[el.dataset.ex]; const last = [...ex.sets].reverse().find((x) => !x.warm) || {};
    const kg = num(last.kg); const nk = kg < 20 ? Math.round(kg * 0.8 * 2) / 2 : Math.round((kg * 0.8) / 2.5) * 2.5;
    ex.sets.push({ kg: nk || '', reps: last.reps || '', done: false, drop: true }); save(); render(); toast('Drop-Satz: ~20 % leichter, ohne Pause');
  },
  'toggle-ss': (el) => { const ex = S.active.exercises[el.dataset.ex]; ex.ss = !ex.ss; save(); render(); },
  'ladder': (el) => swapExercise(Number(el.dataset.ex), el.dataset.name, true),
  'mm-mode': (el) => { mmMode = el.dataset.m; render(); },
  'ex-tools': (el) => openTools(Number(el.dataset.ex)),
  'swap-ex': (el) => swapExercise(Number(el.dataset.ex), el.dataset.name),
  'add-warmup': (el) => {
    const ex = S.active.exercises[el.dataset.ex]; const kg = num((ex.sets.find((s) => !s.warm) || {}).kg);
    if (!kg || ex.sets.some((s) => s.warm)) return closeSheet();
    const w = WARMUP.map(([f, r]) => ({ kg: kgLess(ex.name, kg, f), reps: r, done: false, warm: true }));
    ex.sets = [...w, ...ex.sets]; save(); closeSheet(); render(); toast('Aufwärmsätze eingefügt (A)');
  },
  'morning': (el) => {
    S.morning = S.morning || {}; const k = dayKey(); S.morning[k] = { ...(S.morning[k] || {}), [el.dataset.id]: Number(el.dataset.v) };
    if (el.dataset.id === 'stress') { const h = S.habits.find((x) => x.id === 'lowstress'); if (h && h.active) setHabit(h, k, Number(el.dataset.v) >= 2); }
    if (el.dataset.id === 'sleep') { const h = S.habits.find((x) => x.id === 'sleep'); if (h && h.active && habitRaw(h, k) === undefined) setHabit(h, k, Number(el.dataset.v) === 3); }
    save(); render();
  },
  'week-day': (el) => { weekPick = el.dataset.k; render(); },
  'week-plan': (el) => {
    if (!weekPick) return;
    S.weekPlan = { ws: weekStart(weekPick), day: weekPick, extra: Number(el.dataset.v), from: dayKey() === weekPick ? addDays(dayKey(), 1) : dayKey() };
    weekPick = null; save(); render(); toast(`Extra-Tag eingeplant – heute ${fmt(targets().kcal)} kcal`);
  },
  'week-plan-del': () => { delete S.weekPlan; save(); render(); },
  'break-len': (el) => { const f = $('#diet-break input[name=from]'); const t = $('#diet-break input[name=to]'); if (f && t) t.value = addDays(f.value || dayKey(), Number(el.dataset.d) - 1); },
  'pause-del': (el) => { const old = S.pauses || []; S.pauses = old.filter((x) => !(x.from === el.dataset.from && x.to === el.dataset.to)); save(); render(); toast('Pause gelöscht', () => { S.pauses = old; }); },
  'break-del': (el) => { if (!confirm('Diät-Pause löschen?')) return; S.dietBreaks = (S.dietBreaks || []).filter((b) => b.from !== el.dataset.from); save(); render(); },
  'break-end': () => { const b = dietBreakOn(dayKey()); if (!b) return; b.to = addDays(dayKey(), -1); S.dietBreaks = S.dietBreaks.filter((x) => x.to >= x.from); save(); render(); toast('Weiter im Defizit'); },
  'pause-end': () => { S.pauses = (S.pauses || []).map((p) => (pauseOn(dayKey()) === p ? { ...p, to: addDays(dayKey(), -1) } : p)).filter((p) => p.to >= p.from); save(); render(); },
  'add-set': (el) => {
    const ex = S.active.exercises[el.dataset.ex]; const l = ex.sets[ex.sets.length - 1];
    ex.sets.push({ kg: l ? l.kg : '', reps: l ? l.reps : '', done: false }); save(); render();
  },
  'remove-set': (el) => {
    const { sets } = S.active.exercises[el.dataset.ex]; let i = sets.length - 1; while (i >= 0 && sets[i].done) i--;   // zuerst offene Sätze
    if (i < 0) { if (!confirm('Alle Sätze sind erledigt. Den letzten trotzdem löschen?')) return; i = sets.length - 1; }
    sets.splice(i, 1); save(); render();
  },
  'remove-ex': (el) => { if (!confirm('Übung entfernen?')) return; const i = Number(el.dataset.ex); const l = S.active.exercises; if (i > 0 && !l[i].ss) l[i - 1].ss = false; l.splice(i, 1); save(); render(); },
  'add-ex': () => openAddExercise(),
  'finish-workout': () => {
    const a = S.active;
    const doneSets = a.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
    if (!doneSets) { if (confirm('Noch kein Satz abgehakt. Training verwerfen?')) { S.active = null; save(); stopTimer(); render(); } return; }
    a.exercises = a.exercises.filter((e) => e.sets.some((s) => s.done));
    const volume = a.exercises.reduce((v, e) => v + (exKind(e.name, e.target).timed ? 0 : e.sets.filter((s) => s.done && !s.warm).reduce((x, s) => x + num(s.kg) * num(s.reps), 0)), 0);
    S.workouts.push({ id: a.id, planId: a.planId, name: a.name, date: dayKey(new Date(a.start)), duration: Date.now() - a.start, volume, exercises: a.exercises, ...(deloadActive() ? { deload: true } : {}), ...(a.hold ? { hold: true } : {}) });
    S.active = null; save(); stopTimer(); render(); window.scrollTo(0, 0);
    toast(`Training gespeichert ${doneSets} ${doneSets === 1 ? 'Satz' : 'Sätze'}`);
  },
  'cancel-workout': () => { if (confirm('Training wirklich verwerfen?')) { S.active = null; save(); stopTimer(); render(); } },
  'prog': (el) => { S.prog = el.dataset.id; save(); render(); },
  'tp-open': () => { if (isPreg()) return; const cur = curProg(); const c = S.trainCfg || {}; const place = cur === 'own' ? (c.gym ? 'gym' : c.home ? 'home' : null) : cur;
    tpD = { place, level: null, days: 3, short: 0, equip: [], none: false, khKg: [], kbKg: [], ...(c[place] || {}) }; tpD.equip = [...tpD.equip]; tpD.days = Math.min(tpD.days, tpD.place === 'gym' && !tpD.short ? 4 : 3); openLive(planSheet); },
  'tp-set': (el) => { const { k, v } = el.dataset;
    if (k === 'place' && v !== tpD.place) tpD = { level: null, days: 3, short: 0, equip: [], none: false, khKg: [], kbKg: [], ...((S.trainCfg || {})[v] || {}), place: v };
    else tpD[k] = k === 'place' ? v : Number(v);
    if (k === 'level' && tpD.place === 'gym' && v === '1' && !(S.trainCfg || {}).gym) tpD.days = 2;
    if (!tpD.tpl && tpD.days > 3 && (tpD.short || tpD.place !== 'gym')) tpD.days = 3; if (!tpD.tpl && tpD.days > 4) tpD.days = 4; render(); },
  'tp-eq': (el) => { const v = el.dataset.v;
    if (v === 'none') { tpD.none = !tpD.none; if (tpD.none) tpD.equip = tpD.equip.filter((x) => x === 'rucksack'); }
    else { tpD.equip = tpD.equip.includes(v) ? tpD.equip.filter((x) => x !== v) : [...tpD.equip, v]; if (v !== 'rucksack') tpD.none = false; }
    if (!tpD.equip.includes('band')) tpD.equip = tpD.equip.filter((x) => x !== 'anker'); if (!tpD.equip.includes('lh')) tpD.equip = tpD.equip.filter((x) => x !== 'rack');
    if (['kh', 'kb', 'band', 'sling', 'lh'].some((x) => tpD.equip.includes(x))) tpD.equip = tpD.equip.filter((x) => x !== 'rucksack'); render(); },
  'tp-list': (el) => { tpD.list = !!el.dataset.v; tpD.tpl = null; tpD.days = Math.min(tpD.days, tpD.place === 'gym' && !tpD.short ? 4 : 3); render(); },
  'tp-tpl': (el) => { const t = TRAIN.plans.find((p) => p.id === el.dataset.id); tpD.tpl = t ? t.id : null; if (t) tpD.days = t.perWeek; render(); },
  'hold-week': () => {
    if (isPreg()) return; const n = trainGoal(); const l = zwPlan(holdPlan(), curProg() === 'home').list; if (!l.length) return toast('Mit dem, was gerade zwickt, bleibt keine Übung übrig'); const two = (S.profile || {}).age >= 60; const row = [0, 7, 14].every((x) => (S.holdWeeks || []).includes(addDays(weekStart(), -7 - x)));
    if (!confirm(`Kurze Einheit: ${l.map((e) => e.name).join(', ')}, je 2 Sätze mit dem Gewicht vom letzten Mal. Diese Woche zählt damit als geschafft${two ? ', wenn du es zweimal machst' : ''}. Jetzt starten?`)) return;
    if (!holdWeek()) S.holdWeeks = [...(S.holdWeeks || []), weekStart()].slice(-26);
    S.active = { id: uid(), planId: null, prog: curProg(), name: 'Kurze Einheit', hold: true, start: Date.now(), exercises: l.map((e) => { if (e.ease) return zwExercise(e, 2); const x = newExercise(e.name, 2, e.reps, e.rest); const p = lastPerformance(e.name);
      if (p) { const kg = Math.max(...p.sets.map((s) => num(s.kg))); const r = Math.min(...p.sets.filter((s) => num(s.kg) === kg).map((s) => num(s.reps))); x.sets = x.sets.map(() => ({ kg, reps: r, done: false })); x.sug = { kg, reps: r, note: 'Gleich wie letztes Mal, das reicht zum Halten' }; x.stalled = false; } return x; }) };
    save(); view = 'training'; render(); window.scrollTo(0, 0); if (row) toast(`Schon die vierte volle Woche: Vielleicht passt ein Ziel unter ${(S.profile || {}).trainDays || 3}× besser`);
  },
  'tp-apply': () => {
    const d = tpD; const t = d && d.list ? tplOf(d) : null; if (t) { d.level = d.level || Math.max(1, t.level); d.short = 0; if (d.place === 'home') { d.equip = [...new Set([...d.equip, ...t.need])]; d.none = false; } }
    if (isPreg() || !d || !d.place || !d.level || (d.list && !t)) return;
    const plans = tpPlans(d).map((p) => ({ id: 'p-' + uid(), prog: d.place, name: p.name, exercises: p.exercises }));
    const lvl = t ? Math.max(1, t.level) : d.level;
    S.plans = [...S.plans.filter((p) => p.prog !== d.place), ...plans];
    S.trainCfg = { ...(S.trainCfg || {}), [d.place]: { level: lvl, days: d.days, short: d.short, equip: d.equip, none: d.none, khKg: d.khKg, kbKg: d.kbKg, since: dayKey() } };
    S.prog = d.place; if (S.profile) S.profile.trainDays = d.days;
    tpD = null; save(); closeSheet(); render(); window.scrollTo(0, 0); toast('Plan übernommen');
  },
  'edit-plan': (el) => openPlanEditor(el.dataset.id),
  'plan-row-add': () => { $('#plan-rows').insertAdjacentHTML('beforeend', window._planRow({ name: '', sets: 3, reps: '8–10' })); },
  'plan-row-up': (el) => { const r = el.closest('.plan-row'); if (r.previousElementSibling) r.parentElement.insertBefore(r, r.previousElementSibling); },
  'plan-row-del': (el) => el.closest('.plan-row').remove(),
  'delete-plan': (el) => {
    if (!confirm('Plan löschen? Dein Trainingsverlauf bleibt erhalten.')) return;
    S.plans = S.plans.filter((p) => p.id !== el.dataset.id); save(); closeSheet(); render();
  },
  'show-workout': (el) => showWorkout(el.dataset.id),
  'delete-workout': (el) => {
    if (!confirm('Training löschen?')) return;
    S.workouts = S.workouts.filter((w) => w.id !== el.dataset.id); save(); closeSheet(); render();
  },

  'weight-list': () => {
    const list = [...S.weights].sort((a, b) => b.date.localeCompare(a.date));
    openSheet(`<h2>Gewichtseinträge</h2>${list.length ? `<ul class="list">${list.map((w) => `<li><div class="grow">${fmtDay(w.date)}</div>
      <b class="num">${fmt(w.kg, 1)} kg</b><button class="ghost" data-action="delete-weight" data-d="${w.date}" aria-label="Wiegung vom ${fmtDay(w.date)} löschen">✕</button></li>`).join('')}</ul>` : '<div class="empty">Keine Einträge</div>'}`);
  },
  'delete-weight': (el) => { const w = S.weights.find((x) => x.date === el.dataset.d); if (!w) return; S.weights = S.weights.filter((x) => x !== w); save(); render(); actions['weight-list']();
    toast('Wiegung gelöscht', () => { S.weights = [...S.weights.filter((x) => x.date !== w.date), w].sort((a, b) => a.date.localeCompare(b.date)); if (!$('#sheet-backdrop').hidden) actions['weight-list'](); }); },

  'habit': (el) => {
    const h = S.habits.find((x) => x.id === el.dataset.id); if (!h) return;
    const k = view === 'today' ? foodDate : dayKey();
    if (h.type === 'check') setHabit(h, k, !habitValue(h, k));
    else if (h.type === 'count') setHabit(h, k, habitValue(h, k) + 1);
    else if (h.type === 'number') return openHabitNumber(h, k);
    else return toast(h.auto === 'weight' ? 'Wird erledigt, sobald du dein Gewicht einträgst' : 'Wird automatisch aus deinem Essen berechnet');
    if (habitDone(h, k) && navigator.vibrate) navigator.vibrate(15);
    render();
    if (view === 'today' && $('#sheet-backdrop').hidden && h.cat !== 'Supplemente' && habitDone(h, k)) toast(`${h.name} erledigt`);   // Zeile verschwindet
  },
  'habit-minus': (el) => { const h = S.habits.find((x) => x.id === el.dataset.id); const k = view === 'today' ? foodDate : dayKey(); setHabit(h, k, Math.max(0, habitValue(h, k) - 1)); render(); },
  'habit-cell': (el) => {
    const h = S.habits.find((x) => x.id === el.dataset.id); const k = el.dataset.k; if (!h) return;
    if (h.type === 'check') { setHabit(h, k, !habitValue(h, k)); render(); } else openHabitNumber(h, k);
  },
  'habits-manage': () => openHabitManager(),
  'supp-guide': () => openSuppGuide(),
  'dash-open': () => openDash(),
  'dash-vis': (el) => { setDashVis(el.dataset.id, el.dataset.v); delete dashCfg().preset; save(); render(); openDash(); },
  'dash-move': (el) => {
    const o = dashOrder(); const i = o.indexOf(el.dataset.id); const j = i + Number(el.dataset.d); if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]]; dashCfg().order = o; delete dashCfg().preset; save(); render(); openDash();
  },
  'dash-preset': (el) => {
    const [, label, p] = DASH_PRESETS.find((x) => x[0] === el.dataset.id);
    S.settings.mods = S.settings.mods || {};
    for (const [id] of DASH_BLOCKS) if (id !== 'day' && (id !== 'quote' || p.vis.quote)) setDashVis(id, p.vis[id] || (DASH_BLOCKS.find((b) => b[0] === id)[3] ? 'auto' : 'on'));
    const c = dashCfg(); c.order = [...p.order]; c.rows = Object.fromEntries(Object.entries(p.rows).filter(([k]) => k !== 'snack'));
    if (p.rows.snack === false) S.settings.mods.snack = true; else delete S.settings.mods.snack;
    c.preset = el.dataset.id; save(); render(); openDash(); toast(`Vorlage „${label}“ übernommen`);
  },
  'dash-reset': () => { delete S.settings.dash; for (const [, , m] of DASH_BLOCKS) if (m) delete (S.settings.mods || {})[m]; if (S.settings.mods) delete S.settings.mods.snack; S.settings.mods = { ...(S.settings.mods || {}), quote: true }; save(); render(); openDash(); },
  'sg-set': (el) => { S.settings.supp = { ...(S.settings.supp || {}), [el.dataset.k]: el.dataset.v }; save(); refreshSuppGuide(); },
  'supp-move': (el) => { const h = S.habits.find((x) => x.id === el.dataset.id); if (!h) return; h.time = el.dataset.to; save(); render(); toast(`${h.name}: jetzt ${SUPP_TIMES.find((x) => x[0] === h.time)[1]}`); },
  'supp-edit': () => { suppEdit = !suppEdit; render(); },
  'report-open': () => { ovTab = 'week'; go('progress'); },
  'supp-toggle': (el) => {
    const h = S.habits.find((x) => x.id === el.dataset.id); if (!h) return;
    h.active = !h.active; if (suppKey(h) === 'creatine') S.estFrom = addDays(dayKey(), 8);
    if (h.active && !h.dose) { const g = SUPP_GUIDE.find((x) => x.ids.includes(h.id)); if (g && g.dose) h.dose = g.dose.split(' (')[0]; }
    save(); refreshSuppGuide(); toast(h.active ? `${h.name} hinzugefügt` : `${h.name} entfernt – Verlauf bleibt`);
  },
  'supp-cut': () => {
    const c = suppContext(); let n = 0;
    for (const g of SUPP_GUIDE) if (g.tier(c) === 'skip') for (const id of g.ids) { const h = S.habits.find((x) => x.id === id); if (h && h.active) { h.active = false; n++; } }
    save(); refreshSuppGuide(); toast(`${n} Supplemente entfernt – Verlauf bleibt`);
  },
  'supp-cfg': (el) => openSuppCfg(el.dataset.id),
  'supp-remove': (el) => {
    const h = S.habits.find((x) => x.id === el.dataset.id); if (!h) return;
    if (!confirm(`${h.name} aus der Liste entfernen? (Der Verlauf bleibt erhalten.)`)) return;
    h.active = false; save(); render();
  },
  'habit-delete': (el) => {
    if (!confirm('Gewohnheit löschen? Der Verlauf dazu geht verloren.')) return;
    S.habits = S.habits.filter((h) => h.id !== el.dataset.id); save(); openHabitManager(); render();
  },
  'timer-add': () => { if (timerEnd) { timerEnd = Math.max(timerEnd, Date.now()) + 15000; timerDone = false; tickTimer(); } },
  'timer-stop': () => stopTimer(),

  'ov-tab': (el) => { ovTab = el.dataset.v; const c = $('#overview'); if (c) c.outerHTML = overviewCard(); },
  'remind-start': async (el) => { el.disabled = true; try { await melder.einschalten(); toast('Eingeschaltet'); } catch (e) { toast('Nicht geklappt: ' + e.message); } render(); },
  'remind-off': async (el) => { el.disabled = true; await melder.ausschalten(); render(); toast('Ausgeschaltet'); },
  'abgleich-an': () => { try { abgleich.einschalten(); } catch (e) { toast(e.message); } render(); },
  'abgleich-kopieren': async () => { try { await navigator.clipboard.writeText(abgleich.code()); toast('Code kopiert'); } catch (e) { toast('Kopieren nicht möglich, bitte abschreiben'); } },
  'abgleich-aus': async (el) => {
    if (!confirm('Abgleich ausschalten? Der hochgeladene Stand wird dabei geleert.')) return;
    el.disabled = true;
    try { await abgleich.ausschalten(); toast('Ausgeschaltet, Stand am Server geleert'); }
    catch (e) { if (confirm(`Der Stand am Server konnte nicht geleert werden (${e.message}). Trotzdem ausschalten? Die verschlüsselten Daten bleiben dann dort liegen.`)) abgleich.vergessen(); }
    render();
  },
  'backup-later': () => { S.settings.backupSnooze = addDays(dayKey(), 2); save(); render(); },
  'export': async () => {
    // Erst wenn die Datei wirklich geteilt oder geladen ist, gilt das Backup als gemacht
    const done = () => { S.settings.lastBackup = dayKey(); delete S.settings.backupSnooze; save(); render(); };
    const json = JSON.stringify(S, null, 1);
    const name = `ideal-backup-${dayKey()}.json`;
    const file = new File([json], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Ideal Backup' }); done(); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); done();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  'import': () => $('#import-file').click(),
  'reset': () => {
    if (!confirm('Wirklich ALLE Daten löschen? Auch Fortschrittsfotos. Das kann nicht rückgängig gemacht werden.')) return;
    if (melder) melder.ausschalten();
    if (abgleich && abgleich.aktiv()) abgleich.ausschalten().catch(() => abgleich.vergessen()).finally(abgleichZeigen);
    [PhotoDB, TellerDB].forEach((d) => d.run('readwrite', (s) => s.clear()).catch(() => {})); photoCount = 0; kiWait = [];
    closeSheet(); S = freshState(); save(); foodDate = dayKey(); go('today');
  },
};

// ---------------------------------------------------------------- Formulare
const forms = {
  profile(fd) {
    const old = S.profile;
    const p = {
      sex: fd.get('sex') || 'm', age: num(fd.get('age')), height: num(fd.get('height')),
      weight: old ? old.weight : num(fd.get('weight')), goalWeight: num(fd.get('goalWeight')) || null,
      activity: num(fd.get('activity')), rate: num(fd.get('rate')), trainDays: num(fd.get('trainDays')) || 3,
      kcalOverride: num(fd.get('kcalOverride')) || null, proteinOverride: num(fd.get('proteinOverride')) || null, stepKg: num(fd.get('stepKg')) || 2,
    };
    // Gelerntes behalten: gemessener Verbrauch und die Angaben zum Halten
    if (old) for (const k of ['tdeeFactor', 'holdKg', 'holdSince', 'holdAdj', 'holdSkip']) if (old[k] !== undefined) p[k] = old[k];
    if (p.age < 14 || p.age > 100 || p.height < 120 || p.height > 230 || p.weight < 35 || p.weight > 300) return toast('Bitte Alter, Größe und Gewicht prüfen');
    const now = old ? currentWeight() : p.weight; const h2 = (p.height / 100) ** 2;
    if (p.goalWeight && (!old || old.goalWeight !== p.goalWeight)) {
      if (p.goalWeight / h2 < 18.5) return toast(`Zielgewicht zu niedrig – für deine Größe mindestens ${fmt(Math.ceil(18.5 * h2))} kg`);
      if (p.rate && p.goalWeight >= now) return toast('Zielgewicht liegt über deinem Gewicht. Leer lassen oder „Gewicht halten“ wählen.');
    }
    if (!p.rate && (!old || old.rate)) Object.assign(p, { holdKg: r1(p.goalWeight && Math.abs(p.goalWeight - now) < now * 0.03 ? p.goalWeight : now), holdSince: dayKey(), holdAdj: 0 });
    S.profile = p;
    if (!old) S.weights = [{ date: dayKey(), kg: p.weight }];
    save(); toast('Gespeichert'); if (old) { closeSheet(); render(); } else go('today');
  },
  weight(fd) {
    const kg = num(fd.get('kg')); const date = fd.get('date') || dayKey();
    if (kg < 30 || kg > 350) return toast('Bitte ein gültiges Gewicht eingeben');
    S.weights = S.weights.filter((w) => w.date !== date);
    S.weights.push({ date, kg }); S.weights.sort((a, b) => a.date.localeCompare(b.date));
    save(); checkGoal(); render(); toast('Gewicht gespeichert'); checkMilestone();
  },
  async 'food-search'(fd, form) {
    const q = $('#food-q').value.trim(); if (!q) return;
    const res = $('#food-results');
    if (/^\d{8,14}$/.test(q)) return onBarcode(q);
    const local = localMatches(q);
    const gm = gdMid(q);
    res.innerHTML = foodList(local, local.length ? 'Gespeichert' : '', gm) + '<p class="muted small" style="text-align:center">Suche online…</p>';
    try {
      const online = await offSearch(q);
      if (!res.isConnected || $('#food-q')?.value.trim() !== q) return;
      const ids = new Set(local.map((f) => f.id));
      res.innerHTML = foodList([...local, ...online.filter((f) => !ids.has(f.id))], 'Ergebnisse', gm);
    } catch (e) {
      if (res.isConnected) res.innerHTML = foodList(local, 'Gespeichert', gm) + '<p class="muted small" style="text-align:center">Online-Suche gerade nicht erreichbar.</p>';
    }
  },
  amount(fd, form) {
    const food = (amountFood && String(amountFood.id) === form.dataset.food ? amountFood : null) || getFood(form.dataset.food) || (() => {
      const e = dayEntries(foodDate).find((x) => x.id === form.dataset.entry);
      return e && { id: e.foodId, name: e.name, brand: e.brand, n: e.n, portion: e.portion, portionName: e.portionName, pp: e.pp };
    })();
    const grams = num(fd.get('grams')) * (isPortionFood(food) ? 100 : 1); if (!food) return; if (!(grams > 0)) return toast('Bitte eine Menge über 0 eingeben');
    const m = macrosFor(food.n, grams);
    const entry = { id: form.dataset.entry || uid(), foodId: food.id, name: food.name, brand: food.brand, n: food.n,
      portion: food.portion, portionName: food.portionName, pack: food.pack, ...(food.pp ? { pp: true } : {}), grams, meal: fd.get('meal'), treat: !!fd.get('treat'), ...m };
    const k = form.dataset.entry ? foodDate : (foodDate);
    if (form.dataset.entry) { const old = dayEntries(k).find((x) => x.id === entry.id); if (old) for (const x of ['planned', 'box', 'prep', 'tpl']) if (old[x] !== undefined) entry[x] = old[x]; S.diary[k] = dayEntries(k).map((x) => (x.id === entry.id ? entry : x)); if (S.dayOk) delete S.dayOk[k]; if (moveEntry(entry, k, fd.get('day'))) return; }
    else { addEntry(k, entry); if (food.id) rememberFood(food); return entryAdded(entry, k); }
    save(); closeSheet(); render(); toast(`${fmt(m.kcal)} kcal eingetragen`);
  },
  quick(fd, form) {
    const k = form.dataset.entry ? foodDate : (foodDate);
    const entry = { id: form.dataset.entry || uid(), name: fd.get('name') || 'Schnelleintrag', meal: fd.get('meal'),
      kcal: num(fd.get('kcal')), p: num(fd.get('p')), c: num(fd.get('c')), f: num(fd.get('f')), treat: !!fd.get('treat') };
    if (form.dataset.entry) { const old = dayEntries(k).find((x) => x.id === entry.id); if (old) for (const x of ['planned', 'box', 'prep', 'tpl']) if (old[x] !== undefined) entry[x] = old[x]; S.diary[k] = dayEntries(k).map((x) => (x.id === entry.id ? entry : x)); if (S.dayOk) delete S.dayOk[k]; if (moveEntry(entry, k, fd.get('day'))) return; }
    else { addEntry(k, entry); return entryAdded(entry, k); }
    save(); closeSheet(); render(); toast('Eingetragen');
  },
  'custom-food'(fd, form) {
    const code = form.dataset.code;
    const food = { id: code ? 'off' + code : 'c' + uid(), code: code || null, name: fd.get('name'), brand: 'Eigenes',
      n: { kcal: num(fd.get('kcal')), p: num(fd.get('p')), c: num(fd.get('c')), f: num(fd.get('f')) },
      portion: num(fd.get('portion')) || null, portionName: fd.get('portionName') || null };
    S.foods[food.id] = food; save(); openAmount(food);
  },
  barcode(fd) { onBarcode(fd.get('code')); },
  plan(fd, form) {
    const names = fd.getAll('ex'); const sets = fd.getAll('sets'); const reps = fd.getAll('reps');
    const rests = fd.getAll('rest');
    const exercises = names.map((n, i) => ({ name: n.trim(), sets: Math.max(1, Math.min(10, num(sets[i]) || 3)), reps: reps[i].trim(), rest: num(rests[i]) || null })).filter((e) => e.name);
    const id = form.dataset.id; const old = S.plans.find((p) => p.id === id);
    exercises.forEach((e, i) => { const o = old && old.exercises.find((x) => x.name === e.name); if (o) exercises[i] = { ...o, ...e }; });
    const plan = { ...old, id: id || 'p-' + uid(), name: fd.get('name').trim(), exercises }; if (!old) S.prog = 'own';
    S.plans = id ? S.plans.map((p) => (p.id === id ? plan : p)) : [...S.plans, plan];
    save(); closeSheet(); render(); toast('Plan gespeichert');
  },
  'tp-parse'(fd, form) {
    const mode = form.dataset.mode;
    if (!BLS) { toast('Datenbank lädt…'); loadBls().then(() => forms['tp-parse'](fd, form)); return; }
    textPlan = parseFoodText(fd.get('t'));
    const box = $('#tp-preview'); if (box) box.innerHTML = textPlanHtml(mode) + tpButtons(mode);
  },
  swap(fd, form) { swapExercise(Number(form.dataset.ex), String(fd.get('name') || '').trim()); },
  'diet-break'(fd) {
    const from = fd.get('from') || dayKey(); const to = fd.get('to') || from;
    if (to < from) return toast('Ende liegt vor dem Beginn');
    if ((S.dietBreaks || []).some((b) => from <= b.to && to >= b.from)) return toast('Überschneidet sich mit einer anderen Diät-Pause');
    S.dietBreaks = [...(S.dietBreaks || []), { from, to }]; save(); render();
    toast(from <= dayKey() ? `Diät-Pause aktiv – heute ${fmt(targets().kcal)} kcal` : 'Diät-Pause geplant');
  },
  pause(fd) {
    const from = fd.get('from') || dayKey(); const to = fd.get('to') || from;
    if (to < from) return toast('Ende liegt vor dem Beginn');
    S.pauses = [...(S.pauses || []), { from, to, type: fd.get('type') || 'vacation' }]; save(); render(); toast('Pause eingetragen');
  },
  'meal-save'(fd, form) {
    const es = dayEntries(foodDate).filter((e) => e.meal === form.dataset.meal);
    if (!es.length) return;
    const items = es.map(({ id, meal, ...rest }) => rest);
    S.meals.push({ id: 'm-' + uid(), name: String(fd.get('name') || 'Mahlzeit').trim(), items });
    save(); closeSheet(); render(); toast('Mahlzeit gespeichert');
  },
  measure(fd) {
    const date = fd.get('date') || dayKey(); const m = { date };
    let any = false;
    for (const [k] of MEASURES) { const v = num(fd.get(k)); if (v > 0) { m[k] = v; any = true; } }
    if (!any) return toast('Bitte mindestens einen Wert eingeben');
    const ex = S.measures.find((x) => x.date === date);
    if (ex) Object.assign(ex, m); else S.measures.push(m);
    save(); closeSheet(); render(); toast('Maße gespeichert');
  },
  'supp-cfg'(fd, form) {
    const h = S.habits.find((x) => x.id === form.dataset.id); if (!h) return;
    if (fd.get('rhythm') === 'days' && !fd.getAll('d').length) return toast('Bitte mindestens einen Wochentag wählen');   // vor jeder Änderung prüfen
    const name = String(fd.get('name') || '').trim(); if (name) h.name = name;
    h.dose = String(fd.get('dose') || '').trim(); h.time = fd.get('time') || h.time;
    const ulv = num(fd.get('ul')); if (ulv > 0) h.ul = ulv; else delete h.ul;
    const pack = Math.round(num(fd.get('pack'))); if (pack > 0) h.pack = pack; else delete h.pack;
    const per = num(fd.get('per')); if (per > 0 && per !== 1) h.per = per; else delete h.per;
    const price = num(fd.get('price')); if (price > 0) h.price = price; else delete h.price;
    const st = String(fd.get('stock') || '').trim();
    if (st === '') { delete h.stock; delete h.stockDate; }
    else if (num(st) !== stockLeft(h)) { h.stock = num(st); h.stockDate = habitDone(h, dayKey()) ? addDays(dayKey(), 1) : dayKey(); }
    const r = fd.get('rhythm'); delete h.every; delete h.days; delete h.need; delete h.start;
    if (r === 'need') h.need = true;
    else if (r === 'days') { const ds = fd.getAll('d').map(Number); if (ds.length < 7) h.days = ds; }
    else { const n = r === 'n' ? Math.round(num(fd.get('n'))) : Number(r); if (n > 1) { h.every = Math.min(30, n); h.start = fd.get('start') || dayKey(); } }
    save(); closeSheet(); render();
    const dc = doseCheck(h); toast(dc && dc.level === 'warn' ? `${h.name}: Dosis zu hoch` : `${h.name} gespeichert${rhythmText(h) ? ' · ' + rhythmText(h) : ''}`);
  },
  'supp-add'(fd) {
    const name = String(fd.get('name') || '').trim(); const dose = String(fd.get('dose') || '').trim();
    if (!name) return;
    // gleicher Name schon vorhanden (auch entfernt)? → wieder aktivieren, Verlauf bleibt
    const ex = S.habits.find((h) => h.cat === 'Supplemente' && h.name.toLowerCase() === name.toLowerCase());
    if (ex) { ex.active = true; if (dose) ex.dose = dose; }
    else S.habits.push({ id: 'h-' + uid(), name, dose, type: 'check', cat: 'Supplemente', active: true, custom: true });
    save(); render(); toast(`${name} hinzugefügt`);
  },
  'habit-number'(fd, form) {
    const h = S.habits.find((x) => x.id === form.dataset.id);
    setHabit(h, form.dataset.k, num(fd.get('v'))); closeSheet(); render();
  },
  'habit-new'(fd) {
    const type = fd.get('type');
    S.habits.push({ id: 'h-' + uid(), name: fd.get('name').trim(), type, cat: fd.get('cat'),
      goal: type === 'check' ? undefined : Math.max(1, num(fd.get('goal')) || 1), unit: fd.get('unit') || '', active: true, custom: true });
    save(); openHabitManager(); render(); toast('Hinzugefügt');
  },
  'add-ex'(fd) {
    S.active.exercises.push(newExercise(fd.get('name').trim(), Math.max(1, num(fd.get('sets')) || 3), fd.get('reps')));
    save(); closeSheet(); render();
  },
};

// ---------------------------------------------------------------- Events
document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { closeSheet(); if (nav.dataset.nav === 'dishes') { gdDay = 0; gdMeal = null; } return go(nav.dataset.nav); }
  if (e.target.id === 'sheet-backdrop') { if (sheetDirty && !confirm('Eingaben verwerfen?')) return; return closeSheet(); }
  const a = e.target.closest('[data-action]');
  if (a && actions[a.dataset.action]) { e.preventDefault(); actions[a.dataset.action](a, e); }
});
document.addEventListener('toggle', (e) => {
  const id = e.target.dataset && e.target.dataset.keep; if (id) openDetails[e.target.open ? 'add' : 'delete'](id);
}, true);
document.addEventListener('submit', (e) => {
  const f = e.target; const h = forms[f.dataset.form];
  if (h) { e.preventDefault(); document.activeElement?.blur?.(); h(new FormData(f), f); }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.closest('#sheet form') && t.id !== 'food-q' && t.type !== 'radio' && t.type !== 'checkbox' && t.tagName !== 'SELECT') sheetDirty = true;
  if (t.id === 'food-q') {
    const r = $('#food-results'); const q = t.value;
    const local = localMatches(q); const idle = $('#add-idle'); if (idle) idle.hidden = !!q.trim();   // beim Tippen nur Treffer, nichts dazwischen
    if (r) r.innerHTML = foodList(local, q.trim() ? 'Gespeichert' : 'Zuletzt & Favoriten', gdMid(q));
    clearTimeout(window._onl);
    // automatisch online suchen, wenn lokal wenig passt (nach kurzer Tipp-Pause)
    if (q.trim().length >= 3 && !/^\d+$/.test(q.trim())) {
      window._onl = setTimeout(() => { if ($('#food-q')?.value === q) forms['food-search'](null, null); }, 900);
    }
  }
  if (t.dataset.bind === 'gd-q') { gdQ = t.value; const r = $('#gd-list'); if (r) r.innerHTML = gdListHtml(); }
  if (t.dataset.bind === 'gd-all') { gdAll = t.checked; const r = $('#gd-list'); if (r) r.innerHTML = gdListHtml(); }
  if (t.dataset.bind === 'gd-stil') { gdStil = t.checked; render(); }
  if (t.dataset.bind === 'cp-from' && t.value && t.value <= dayKey()) { cpFrom = t.value; openLive(cpSheet); }
  if (t.dataset.bind === 'plan-q') { const q = t.value.trim().toLowerCase(); document.querySelectorAll('#plan-dis [data-q]').forEach((b) => { b.hidden = !!q && !b.dataset.q.includes(q); }); }
  if (t.dataset.bind === 'amount') updateAmountPreview();
  if (t.dataset.bind === 'tp-g') {
    const r = textPlan[Number(t.dataset.i)]; if (r) r.grams = num(t.value);
    const sub = t.closest('li')?.querySelector('.sub'); if (sub && r.food) sub.textContent = `aus „${r.text}“ · ${fmt(macrosFor(r.food.n, r.grams).kcal)} kcal`;
  }
  if (t.dataset.bind === 'ki-g') {
    const r = kiRows[Number(t.dataset.i)]; if (r) { r.auto = false; r.foto = false; r.own = true; r.last = false; r.grams = num(t.value); t.closest('li').querySelector('.sub').innerHTML = kiSub(r); $('#ki-sum').innerHTML = kiSumHtml(); }
  }
  if (t.id === 'ki-q') kiSearch(t.value);
  if (t.id === 'label-text') {
    clearTimeout(window._lt);
    window._lt = setTimeout(() => { if (t.value.trim().length > 15) fillNutrition(window.IdealOCR.parseNutrition(t.value), 'text'); }, 400);
  }
  if (t.dataset.bind === 'ca-min' && caD) caD.min = t.value;
  if (t.dataset.bind === 'so') zwChange(t);
  if (t.dataset.bind === 'kp-q') { kpQ = t.value; const at = t.selectionStart; render(); const n = $('[data-bind=kp-q]'); if (n) { n.focus(); n.setSelectionRange(at, at); } }
  if (t.dataset.bind === 'tp-kg' && tpD) tpD[t.dataset.k] = tpKg(t.value);
  if (t.dataset.bind === 'set') { S.active.exercises[t.dataset.ex].sets[t.dataset.set][t.dataset.field] = t.value; save(); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (zwChange(e.target)) return;
  if (t.dataset.bind === 'supp-rhythm') { const f = t.form; const v = t.value;
    f.querySelector('.rh-n').hidden = v !== 'n'; f.querySelector('.rh-days').hidden = v !== 'days'; f.querySelector('.rh-start').hidden = !['2', '3', '7', 'n'].includes(v); }
  if (t.dataset.bind === 'supp-time') { const h = S.habits.find((x) => x.id === t.dataset.id); if (h) { h.time = t.value; save(); render(); } }
  if (t.dataset.bind === 'dash-row') {
    const id = t.dataset.id; S.settings.mods = S.settings.mods || {};
    if (id === 'snack') { if (t.checked) delete S.settings.mods.snack; else S.settings.mods.snack = true; }
    else { const c = dashCfg(); c.rows = c.rows || {}; if (id === 'details') c.rows.details = t.checked; else if (t.checked) delete c.rows[id]; else c.rows[id] = false; }
    delete dashCfg().preset; save(); render();
  }
  if (t.dataset.bind === 'mod') { S.settings.mods = S.settings.mods || {}; if (t.checked) delete S.settings.mods[t.dataset.id]; else S.settings.mods[t.dataset.id] = true; save(); }
  if (t.dataset.bind === 'remind-on' || t.dataset.bind === 'remind-at') {
    const id = t.dataset.id; if (t.type === 'time' && !t.value) { t.value = remindOf(id).at; return; }
    S.settings.remind = { ...(S.settings.remind || {}), [id]: { ...remindOf(id), ...(t.type === 'time' ? { at: t.value } : { on: t.checked }) } }; save(); toast('Gespeichert');
  }
  if (t.dataset.bind === 'snack-budget') { S.settings.snackBudget = Number(t.value); const h = S.habits.find((x) => x.id === 'nosweets'); if (h && Number(t.value) > 0) { h.name = 'Im Nasch-Budget'; h.active = true; } else if (h) h.name = 'Kein Naschen'; save(); toast('Gespeichert'); }
  if (t.dataset.bind === 'ask-trigger') { S.settings.askTrigger = t.checked; save(); }
  if (t.dataset.bind === 'plate') { S.settings.plate = Number(t.value); save(); toast('Gespeichert'); }
  if (t.dataset.bind === 'rest') { S.settings.restSec = Number(t.value); save(); toast('Gespeichert'); }
  if (t.dataset.bind === 'habit-active') { const h = S.habits.find((x) => x.id === t.dataset.id); h.active = t.checked; save(); render(); }
  if (t.dataset.bind === 'habit-goal') { const h = S.habits.find((x) => x.id === t.dataset.id); h.goal = Math.max(1, num(t.value) || 1); save(); render(); }
  if (t.dataset.bind === 'progress-ex') { progressExercise = t.value; render(); }
  if (t.id === 'ki-quick' && t.files.length) { kiKeepFiles([...t.files], foodDate, mealNow()); t.value = ''; return; }
  if (t.id === 'ki-later' && t.files.length) { kiKeepFiles([...t.files], foodDate, addMeal).then((ok) => { if (ok) closeSheet(); }); t.value = ''; return; }
  if (t.id === 'ki-photo' && t.files[0]) { kiPhoto(t.files[0]); t.value = ''; }
  if (t.id === 'label-photo' && t.files[0]) { runLabelOcr(t.files[0]); t.value = ''; }
  if (t.id === 'photo-input' && t.files[0]) {
    const file = t.files[0]; const pose = (document.querySelector('input[name=pose]:checked') || {}).value || 'Vorne';
    t.value = '';
    compressImage(file).then((blob) => PhotoDB.put({ id: 'p-' + uid(), date: dayKey(), pose, blob }))
      .then(() => { toast('Foto gespeichert'); fillPhotos(); }).catch(() => toast('Foto konnte nicht gespeichert werden'));
  }
  if (t.id === 'import-file' && t.files[0]) {
    t.files[0].text().then((txt) => {
      const data = JSON.parse(txt);
      if (data && data.kind === 'ideal-import') return mergeImport(data);
      if (!data || typeof data !== 'object' || !('diary' in data)) throw new Error('Format');
      if (!confirm('Backup laden? Die aktuellen Daten werden ersetzt.')) return;
      S = Object.assign(defaultState(), data); save(); go('today'); toast('Backup geladen');
    }).catch(() => toast('Datei ist kein gültiges Backup'));
    t.value = '';
  }
});
// Fremddaten (z. B. Yazio über Apple Health) zusammenführen – nichts Bestehendes wird überschrieben.
function mergeImport(data) {
  const diary = data.diary || {}, foods = data.foods || {}, steps = data.steps || {};
  const days = Object.keys(diary).filter((k) => k < dayKey() && !dayEntries(k).length);
  const weights = (data.weights || []).filter((w) => w && w.date && w.kg > 0 && !S.weights.some((x) => x.date === w.date));
  const stepsH = S.habits.find((x) => x.id === 'steps');
  const stepDays = stepsH ? Object.keys(steps).filter((k) => k < dayKey() && !num(habitRaw(stepsH, k))) : [];
  if (!days.length && !weights.length && !stepDays.length) { toast('Nichts Neues – alles schon vorhanden'); return; }
  if (!confirm(`${data.source || 'Import'} übernehmen?\n\n• ${days.length} Tage Tagebuch\n• ${weights.length} Gewichtsmessungen\n• ${stepDays.length} Tage Schritte\n\nVorhandene Einträge bleiben unverändert.`)) return;
  for (const f of Object.values(foods)) if (f && f.id && f.n && !S.foods[f.id]) S.foods[f.id] = f;
  for (const k of days) {
    S.diary[k] = diary[k].map((e) => ({ ...e, id: e.id || uid(), treat: e.treat ?? isTreatFood(e) }));
  }
  S.weights.push(...weights.map((w) => ({ date: w.date, kg: Math.round(w.kg * 10) / 10 })));
  S.weights.sort((a, b) => a.date.localeCompare(b.date));
  for (const k of stepDays) { if (!S.habitLog[k]) S.habitLog[k] = {}; S.habitLog[k].steps = Math.round(steps[k]); }
  save(); go('today'); toast(`Importiert: ${days.length} Tage, ${weights.length} Gewichte`);
}
// ---------------------------------------------------------------- Meal-Prep-Woche & Einkaufsliste
// So einfach wie möglich: pro Mahlzeit EIN Gericht für die ganze Woche, einmal kochen, fertig.
const SLOT_LABEL = { breakfast: 'Frühstück', lunch: 'Mittag', dinner: 'Abend', snack: 'Snack' };
function tplKey(t) { return (t.own ? 'o:' : 't:') + t.name; }
function findTpl(key) {
  if (!key) return null;
  if (key.startsWith('o:')) return ownMeals().find((t) => t.name === key.slice(2)) || null;
  return [...(window.MEAL_TEMPLATES || []), ...(window.KETO_TEMPLATES || [])].find((t) => t.name === key.slice(2)) || null;
}
function nextMonday() { const t = dayKey(); const wd = (keyToDate(t).getDay() + 6) % 7; return addDays(t, 7 - wd); }
function prepMeal(slot, key) { const t = findTpl(key); return t ? buildMeal(t, targets().kcal * MEAL_SHARE[slot]) : null; }
// Kochanleitung für Wochen, die noch mit dem alten „Woche planen“ eingetragen wurden
function prepGuide(prep) {
  if (!prep) return '';
  const cook = Object.entries(prep.slots).filter(([slot, key]) => key && findTpl(key));
  if (!cook.length) return '';
  const n = prep.days.length * (prep.people || 1);
  return cook.map(([slot, key]) => {
    const m = prepMeal(slot, key); const warm = m.tpl.styles && (m.tpl.styles.includes('warm') || m.tpl.styles.includes('prep'));
    const items = m.rows.map((r) => `<li><span>${esc(r.food.name.replace(/ \((roh oder gekocht|roh|gekocht)\)/, ''))}</span><span class="num muted">${shopAmount(r.food, r.grams * n)}</span></li>`).join('');
    return `<div class="prep-guide"><b>${SLOT_LABEL[slot]}: ${esc(m.tpl.name)}</b> <span class="muted small">× ${n} Portionen</span>
      <ul class="mr-items">${items}</ul>
      ${m.tpl.steps && m.tpl.steps.length ? `<ol class="small" style="margin:6px 0 0;padding-left:20px">${m.tpl.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}
      <p class="small muted" style="margin:4px 0 0">${warm
        ? `Alles auf einmal kochen, in ${n} Boxen teilen. Im Kühlschrank hält's 3–4 Tage${prep.days.length > 4 ? ` – Boxen ab Tag 4 gleich einfrieren und am Vorabend in den Kühlschrank` : ''}.`
        : (() => { const prepTodo = [m.rows.some((r) => VEG_RE.test(r.food.name)) && 'Gemüse für 2–3 Tage schneiden (in einer Box mit Küchenrolle)', m.rows.some((r) => /^Ei \(/.test(r.food.name)) && 'Eier für mehrere Tage auf einmal kochen'].filter(Boolean);
          return prepTodo.length ? `Jeden Tag schnell frisch – vorbereiten: ${prepTodo.join(', ')}.` : 'Jeden Tag in 2 Minuten frisch gemacht – nichts vorzubereiten.'; })()}</p></div>`;
  }).join('');
}
// ---- Einkaufsliste
const SHOP_CATS = [
  ['tk', 'Tiefkühl', /\(TK\)|\bTK\b|gefroren|tiefkühl/i],
  ['bread', 'Brot & Gebäck', /semmel|brot|kornspitz|wrap|tortilla|toast|brötchen|weckerl|baguette|gebäck/i],
  ['pantry', 'Vorrat (schau, ob du\'s daheim hast)', /passiert|ajvar|dose|konserve|\böl\b|olivenöl|rapsöl|nudeln|reis\b|reis \(|haferflocken|whey|protein|reiswaffel|schokolade|mehl|honig|chia|flohsamen|senf|sojasauce|pesto/i],
  ['fridge', 'Kühlregal', /topfen|quark|skyr|joghurt|milch|käse|mozzarella|frischkäse|sauerrahm|kochcreme|cremefine|gnocchi|schinken|\bei\b|eier|butter|parmesan|gouda|leberkäse|wurst/i],
  ['meat', 'Fleisch & Fisch', /faschiert|hühner|hendl|pute|rind|schwein|lachs|fisch|garnelen|steak|filet|schnitzel/i],
  ['veg', 'Obst & Gemüse', /apfel|banane|beere|obst|zitrone|mango|kiwi|orange|birne|trauben|erdäpfel|kartoffel|avocado/i],
];
function shopCat(name) { for (const [id, , re] of SHOP_CATS) if (re.test(name)) return id; return VEG_RE.test(name) ? 'veg' : 'other'; }
function shopAmount(food, g) {
  if (isPortionFood(food)) return `${fmt(Math.ceil(g / 25) / 4, 2).replace(/,?0+$/, '')} ${unitOf(food)}`;
  if (food.portion && /^1 (Ei|Semmel|Stück|Kugel|Fladen|Filet)$/.test(food.portionName || '')) {
    const n = Math.max(1, Math.ceil(g / food.portion - 0.15)); const w = food.portionName.slice(2);
    const pl = { Ei: 'Eier', Semmel: 'Semmeln', Kugel: 'Kugeln', Filet: 'Filets' };
    return `${n} ${n > 1 ? pl[w] || w : w}`;
  }
  return g >= 1000 ? `${fmt(Math.ceil(g / 50) / 20, 2).replace(/,?0+$/, '')} kg` : `${fmt(Math.ceil(g / 10) * 10)} g`;
}
function buildShop(fromK, toK) {
  const agg = {};
  for (const k of Object.keys(S.diary)) {
    if (k < fromK || k > toK) continue;
    for (const e of dayEntries(k)) {
      if (!e.planned || !e.grams) continue;
      const mult = e.prep && S.prep && S.prep.people > 1 && S.prep.days.includes(k) ? S.prep.people : 1;   // Meal-Prep für 2: Einkauf doppelt
      const a = agg[e.name] || (agg[e.name] = { name: e.name, g: 0, food: getFood(e.foodId) || { name: e.name, brand: e.brand, portion: e.portion, portionName: e.portionName } });
      a.g += e.grams * mult;
    }
  }
  const old = (S.shop && S.shop.items) || [];
  const items = Object.values(agg).map((a) => ({ id: uid(), name: a.name.replace(/ \((roh oder gekocht|roh|gekocht)\)/, ''), amount: shopAmount(a.food, a.g), cat: shopCat(a.name), done: false }));
  S.shop = { from: fromK, to: toK, items: [...items, ...old.filter((x) => x.manual && !x.done)] };
}
function openShop() {
  const sh = S.shop || { items: [] }; const open = sh.items.filter((x) => !x.done).length;
  const cats = [...SHOP_CATS.map(([id, l]) => [id, l]), ['other', 'Sonstiges']];
  const order = ['veg', 'meat', 'fridge', 'bread', 'tk', 'pantry', 'other'];   // grob in Laufrichtung Supermarkt
  const groups = order.map((id) => [id, (cats.find((c) => c[0] === id) || [])[1], sh.items.filter((x) => x.cat === id)]).filter(([, , xs]) => xs.length);
  openSheet(`<h2>Einkaufsliste</h2>
    ${sh.from ? `<p class="small muted">Für ${fmtDay(sh.from)}${sh.to !== sh.from ? ` – ${fmtDay(sh.to)}` : ''} · ${open} offen</p>` : ''}
    ${groups.length ? groups.map(([, label, xs]) => `<h3 style="margin:14px 0 4px">${label}</h3><ul class="list shop">${xs.map((x) => `<li class="tap ${x.done ? 'done' : ''}" data-action="shop-toggle" data-id="${x.id}">
        <span class="check">${x.done ? '✓' : ''}</span><div class="grow"><div class="title">${esc(x.name)}</div>${x.sub ? `<div class="sub">${esc(x.sub)}</div>` : ''}</div><span class="num muted">${esc(x.amount || '')}</span></li>`).join('')}</ul>`).join('')
      : '<div class="empty small">Noch leer. Plane eine Woche oder trag etwas für morgen ein – dann entsteht die Liste automatisch.</div>'}
    ${sh.items.some((x) => /Port\.$/.test(x.amount || '')) && portionHint() ? `<div class="hint" style="margin-top:10px">„Port.“ = Yazio-Portion. ${portionHint()}</div>` : ''}
    <form data-form="shop-add" class="row" style="margin-top:12px;gap:8px"><input name="name" placeholder="Eigener Eintrag (z. B. Küchenrolle)" style="flex:1"><button class="sm">+</button></form>
    <div class="btns" style="margin-top:10px"><button class="sm" data-action="shop-share">Teilen</button><button class="sm" data-action="shop-refresh">Neu aus Plan</button>
      ${sh.items.some((x) => x.done) ? '<button class="sm ghost" data-action="shop-clear">Erledigte weg</button>' : ''}</div>`);
}
function lastPlannedDay() { return Object.keys(S.diary).filter((k) => k > dayKey() && dayEntries(k).some((e) => e.planned)).sort().pop() || addDays(dayKey(), 1); }
const planEnd = (plan) => addDays(plan.sunday, plan.days);
function prepCard() {
  const sh = S.shop; const open = sh ? sh.items.filter((x) => !x.done).length : 0;
  const prep = S.prep && S.prep.days && S.prep.days[S.prep.days.length - 1] >= dayKey() ? S.prep : null;
  const plan = S.plan && planEnd(S.plan) >= dayKey() ? S.plan : null;
  return `<div class="card"><div class="row between"><h2 style="margin:0">Wochenplan</h2>${plan ? `<span class="muted small">bis ${fmtDay(planEnd(plan))}</span>` : ''}</div>
    <div class="btns" style="margin-top:10px"><button class="sm primary" data-action="plan-open">${plan ? 'Plan ansehen & ändern' : 'Woche planen'}</button>
      <button class="sm" data-action="shop-open">Einkaufsliste${open ? ` (${open})` : ''}</button>
      <button class="sm" data-action="box-new">Boxen eintragen</button>${prep ? '<button class="sm" data-action="prep-guide">Kochanleitung</button>' : ''}${plannedFromToday().n ? '<button class="sm ghost" data-action="plan-clear">Geplante Einträge entfernen</button>' : ''}</div></div>`;
}
Object.assign(actions, {
  'prep-guide': () => openSheet(`<h2>Kochanleitung</h2><p class="small muted">Gesamtmengen für ${S.prep.days.length} Tage${S.prep.people > 1 ? ` · ${S.prep.people} Personen` : ''}.</p>${prepGuide(S.prep)}${/Port\./.test(prepGuide(S.prep)) && portionHint() ? `<div class="hint">${portionHint()}</div>` : ''}`),
  'shop-open': () => openShop(),
  'shop-toggle': (el) => { const x = S.shop.items.find((i) => i.id === el.dataset.id); if (x) { x.done = !x.done; save(); openShop(); } },
  'shop-clear': () => { S.shop.items = S.shop.items.filter((x) => !x.done); save(); openShop(); },
  'shop-refresh': () => {
    if (S.shop && S.shop.plan && S.plan) { planToShop(); save(); openShop(); return toast('Liste aus dem Wochenplaner neu erstellt'); }
    buildShop(addDays(dayKey(), 1), lastPlannedDay()); save(); openShop(); toast('Liste aus deinem Plan erstellt');
  },
  'shop-share': async () => {
    const txt = 'Einkaufsliste\n' + S.shop.items.filter((x) => !x.done).map((x) => `- ${x.name}${x.amount ? ` (${x.amount})` : ''}`).join('\n');
    if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(txt); toast('In die Zwischenablage kopiert'); } catch (e) { toast('Teilen nicht möglich'); }
  },
});
Object.assign(forms, {
  'shop-add'(fd) {
    const name = String(fd.get('name') || '').trim(); if (!name) return;
    S.shop = S.shop || { items: [] }; S.shop.items.push({ id: uid(), name, amount: '', cat: shopCat(name), done: false, manual: true }); save(); openShop();
  },
});

// ---------------------------------------------------------------- Automatischer Wochenplaner
// Wählt passende Meal-Prep-Gerichte (Vorlieben, Bewertungen, Schwangerschaft), rechnet auf ganze Packungen und erzeugt
// Wochentabelle, Kochanleitung und Einkaufsliste. Alles offline und deterministisch (Zufallssamen → „Neu mischen“).
const PLAN_DEF = { dislike: null, tk: true, preg: true, people: 2, cookDays: 1, dishes: 2, breakfast: false, lunch: true, dinner: true, snack: false, days: 6, start: 'mon', sizes: [1, 1, 1] };   // sizes: Portion von Person 2–4 im Verhältnis zu deiner
const PLAN_SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'];   // Mittag/Abend kommen aus Boxen, Frühstück/Snack werden frisch gemacht
const PLAN_RAW_RE = /blattsalat|gurke|rucola|radieschen/i;                                  // rohes Salatgemüse
const PLAN_PREG_RE = /räucher|rohschinken|thunfisch|leber|rohmilch|tatar|carpaccio|sushi|rohwurst/i;
const PLAN_TK_RE = /^(Brokkoli|Karfiol|Erbsen|Karotten|Paprika|Zucchini|Kaisergemüse|Spinat|Fisolen|Zwiebel)/;
const PLAN_LETTERS = 'ABCDEFGHIJKL';
let planOpenPrefs = true; let planFoodMap = null;
function planPrefs() {
  const p = S.planPrefs = { ...PLAN_DEF, ...(S.planNeu ? { people: 1, preg: isPreg(), tk: false, dislike: [] } : {}), ...(S.settings.prepPeople ? { people: S.settings.prepPeople } : {}), ...(S.planPrefs || {}) };
  if (!Array.isArray(p.dislike)) p.dislike = ['Blattsalat', 'Gurke', 'Skyr natur', 'Reis (roh)', 'Reis (gekocht)', 'Vollkornreis (roh)'].filter((n) => BASIC_FOODS.some((f) => f[0] === n));
  const cl = (v, a, b, d) => (Number.isFinite(Number(v)) ? Math.min(b, Math.max(a, Math.round(Number(v)))) : d);
  p.people = cl(p.people, 1, 4, 2); p.cookDays = cl(p.cookDays, 1, 2, 1); p.dishes = cl(p.dishes, 1, 4, 2); p.days = cl(p.days, 1, 7, 6);
  p.sizes = [0, 1, 2].map((i) => { const v = Number((p.sizes || [])[i]); return v >= 0.5 && v <= 2 ? v : 1; });
  if (!PLAN_SLOTS.some((x) => p[x])) p.lunch = p.dinner = true;
  return p;
}
const planSizes = (p) => [1, ...p.sizes.slice(0, p.people - 1)];
// Boxen eines Gerichts und Portionen in „deiner“ Größe sind zweierlei, sobald jemand größer oder kleiner isst
const planUnits = (plan) => (plan.sizes ? plan.sizes.reduce((a, x) => a + x, 0) : plan.people);
const planPer = (d, r) => r.pp || r.total / d.portions;   // Gramm in deiner Portion
const sizeText = (x) => `${fmt(x, Number.isInteger(x) ? 0 : Number.isInteger(x * 10) ? 1 : 2)}-fache`;
function planSig(p) { return [p.people, p.cookDays, p.dishes, p.days, +p.lunch, +p.dinner, +p.tk, +p.preg, [...p.dislike].sort().join('|')].join(';') + (p.breakfast ? ';b' : '') + (p.snack ? ';s' : '') + (p.start === 'tomorrow' ? ';t' : '') + (planSizes(p).some((x) => x !== 1) ? ';z' + planSizes(p).join() : '') + (planStil(p) !== 'bal' ? ';' + planStil(p) : '') + (kueche() !== 'mixed' ? ';' + kueche() : ''); }
function planFood(name) {
  if (!planFoodMap) { allFoods(); planFoodMap = new Map(allFoods.basics.map((f) => [f.name, f])); }
  return planFoodMap.get(name) || null;
}
const planRowFood = (r) => r.f || planFood(r.name);   // r.f: eigenes Lebensmittel (nicht in der Grundliste)
const planClean = (n) => n.replace(/ \((roh oder gekocht|roh|gekocht)\)/, '');
function planIngredients() {
  const set = new Set(planPrefs().dislike);
  for (const t of window.MEAL_TEMPLATES || []) if (t.types.some((x) => x === 'lunch' || x === 'dinner') && (t.styles.includes('prep') || t.styles.includes('warm'))) t.items.forEach((i) => set.add(i[0]));
  return [...set].sort((a, b) => planClean(a).localeCompare(planClean(b), 'de'));
}
function planEligible(t, P) {
  if (!t.types.some((x) => (x === 'lunch' && P.lunch) || (x === 'dinner' && P.dinner))) return false;
  if (!(t.styles.includes('prep') || t.styles.includes('warm'))) return false;
  if (ratingOf(tplKey(t)) === -1) return false;
  if (t.nobox || !tplOk(t, null, planStil(P))) return false;
  const names = t.items.map((i) => i[0]);
  if (names.some((n) => P.dislike.includes(n))) return false;
  if (!t.styles.includes('prep') && names.some((n) => /^Ei(klar| \()/.test(n))) return false;   // frische Pfannengerichte mit Ei taugen nicht für die Box
  if (!t.styles.includes('prep') && names.some((n) => /garnelen|lachs|forelle|kabeljau|fisch/i.test(n))) return false;   // aufgewärmter Fisch schmeckt nicht
  if (P.tk && names.some((n) => PLAN_RAW_RE.test(n) || (!t.styles.includes('warm') && /paradeiser/i.test(n)))) return false;
  if (P.preg && (PLAN_PREG_RE.test(t.name) || names.some((n) => PLAN_PREG_RE.test(n)))) return false;
  return true;
}
// Frühstück & Snack: jeden Tag frisch, daher zählen nur Vorlieben und Schwangerschaft
function planFreshOk(t, slot, P) {
  return t.types.includes(slot) && tplOk(t, null, planStil(P)) && ratingOf(tplKey(t)) !== -1 && !t.items.some((i) => P.dislike.includes(i[0])) && !(P.preg && (PLAN_PREG_RE.test(t.name) || t.items.some((i) => PLAN_PREG_RE.test(i[0]))));
}
function planRng(seed) {
  let a = (Math.imul(seed + 1, 2654435761) + 12345) >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function planWeight(t) {
  let w = 1; const r = ratingOf(tplKey(t));
  if (t.styles.includes('fav')) w += 1.5;
  if (r === 2) w += 1.5; else if (r === 1) w += 0.8; else if (r === 0) w *= 0.5;
  if (t.fixed) w += 1.5;
  if (dietStyle() === 'med' && (t.diet || []).includes('med')) w *= 3;
  if (t.styles.includes('prep')) w += 0.5; else w *= 0.4;
  if ((S.planHistory || []).includes(t.name)) w *= 0.15;   // letzte Woche schon gehabt
  return w;
}
function planMain(rows) { return rows.reduce((b, r) => ((r.pp * r.food.n.p > (b ? b.pp * b.food.n.p : -1)) ? r : b), null); }
// Mengen pro Portion → Gesamtmengen für `portions` Boxen; Hauptzutat wird auf ganze Packungen gerundet, der Rest skaliert mit.
function planScale(t, portions, target, fresh) {
  const rows = buildMeal(t, target).rows.map((r) => ({ food: r.food, name: r.food.name, pp: r.grams, ...(planFood(r.food.name) && r.food.id.startsWith('b:') ? {} : { f: r.food }) }));
  const countable = (f) => !!f.portion && /^1 Ei$/.test(f.portionName || '');
  const totalOf = (r, f) => (fresh || isPortionFood(r.food) ? r.pp * portions : countable(r.food) ? Math.max(r.food.portion, Math.round(r.pp * f * portions / r.food.portion) * r.food.portion) : Math.max(5, Math.round(r.pp * f / 5) * 5) * portions);
  let factor = 1; const main = planMain(rows);
  if (!fresh && !t.fixed && main && main.food.pack) {
    const need = main.pp * portions; const packs = Math.max(1, Math.round(need / main.food.pack));
    factor = packs * main.food.pack / need;
    if (factor > 1.35 || factor < 0.75) factor = 1;
    else main.exact = packs * main.food.pack;
  }
  // krumme Portionszahl (z. B. 1 + 1,25 Personen): Summe auf sinnvolle Mengen aufrunden
  const whole = (r, x) => { const st = countable(r.food) ? r.food.portion : isPortionFood(r.food) ? 25 : 5; return Number.isInteger(portions) ? x : Math.ceil(x / st - 1e-6) * st; };
  rows.forEach((r) => { r.total = r.exact || whole(r, totalOf(r, factor)); });
  return rows.map(({ name, total, f, pp }) => ({ name, total, ...(fresh ? { pp } : {}), ...(f ? { f } : {}) }));
}
function planStats(d) {
  let kcal = 0; let p = 0; let g = 0;
  for (const r of d.rows) { const f = planRowFood(r); const k = planPer(d, r); g += k; if (f) { kcal += f.n.kcal * k / 100; p += f.n.p * k / 100; } }
  d.kcal = kcal; d.p = p; d.portionG = Math.round(g);
}
function planDish(t, id, cook, cells, units, target, fresh) {
  const portions = cells.length * units;
  const d = { id, key: tplKey(t), name: t.name, tip: t.tip || '', steps: t.steps || null, fixed: !!t.fixed, cook, portions, cells, target, rows: planScale(t, portions, target, fresh) };   // Frisches: jeden Tag gleiche, runde Portion (ganze Eier)
  if (fresh) d.fresh = true;
  planStats(d); d.kcalBase = d.kcal; return d;
}
function makePlan(seed) {
  const P = planPrefs(); const T = targets();
  const sizes = planSizes(P); const units = planUnits({ sizes });
  const all = PLAN_SLOTS.filter((s) => P[s]); const slots = all.filter((s) => s === 'lunch' || s === 'dinner');
  const mon = P.start === 'tomorrow' ? addDays(dayKey(), 1) : nextMonday(); const sunday = addDays(mon, -1);
  const cooks = !slots.length ? [] : P.cookDays === 2 && P.days > 3 ? [0, 3] : [0];
  const share = slots.reduce((a, s) => a + MEAL_SHARE[s], 0) / (slots.length || 1);
  const target = Math.max(150, T.kcal * share);
  const cands = allTpls().filter((t) => planEligible(t, P));
  if (slots.length && !cands.length) return null;
  const rng = planRng(seed); const used = new Set(); const dishes = [];
  const mainOf = (t) => { const m = planMain(t.items.map(([n, g]) => ({ pp: g, food: planFood(n) })).filter((r) => r.food)); return m ? m.food.name : ''; };
  cooks.forEach((cook, gi) => {
    const cells = [];
    for (let d = 1; d <= P.days; d++) if (cooks.filter((c) => c < d).length - 1 === gi) slots.forEach((s) => cells.push({ d, slot: s }));
    if (!cells.length) return;
    const nd = Math.min(P.dishes, cells.length); const picked = [];
    for (let i = 0; i < nd; i++) {
      let pool = cands.filter((t) => !used.has(t.name));
      if (!pool.length) { used.clear(); pool = cands.filter((t) => !picked.includes(t)); }
      if (!pool.length) pool = cands;
      const ws = pool.map((t) => planWeight(t) * (picked.some((q) => mainOf(q) === mainOf(t)) ? 0.3 : 1));
      let x = rng() * ws.reduce((a, b) => a + b, 0); let k = 0;
      while (k < pool.length - 1 && x >= ws[k]) { x -= ws[k]; k++; }
      picked.push(pool[k]); used.add(pool[k].name);
    }
    const sets = picked.map(() => []);
    cells.forEach((c, idx) => sets[(idx + Math.floor(idx / nd)) % nd].push(c));
    picked.forEach((t, i) => {
      if (!sets[i].length) return;
      dishes.push(planDish(t, PLAN_LETTERS[dishes.length], cook, sets[i], units, target));
    });
  });
  for (const slot of all.filter((s) => !slots.includes(s))) {
    const pool = allTpls().filter((t) => planFreshOk(t, slot, P)); if (!pool.length) continue;
    const ws = pool.map(planWeight); let x = rng() * ws.reduce((a, c) => a + c, 0); let k = 0;
    while (k < pool.length - 1 && x >= ws[k]) { x -= ws[k]; k++; }
    dishes.push(planDish(pool[k], PLAN_LETTERS[dishes.length], 0, Array.from({ length: P.days }, (_, i) => ({ d: i + 1, slot })), units, Math.max(80, T.kcal * MEAL_SHARE[slot]), true));
  }
  if (!dishes.length) return null;
  planFit(dishes);
  const plan = { seed, mon, sunday, sig: planSig(P), people: P.people, sizes, slots: all, days: P.days, cooks, tk: P.tk, preg: P.preg, target: Math.round(target), dishes };
  plan.shop = planShopItems(plan);
  return plan;
}
// Einkauf über alle Gerichte: Rest > 25 % einer Packung → Mengen so anpassen, dass ganze Packungen aufgehen (max. 8 % kcal-Änderung je Portion)
function planAgg(dishes) {
  const agg = {};
  for (const d of dishes) for (const r of d.rows) { const f = planRowFood(r); if (!f) continue; const a = agg[f.id] || (agg[f.id] = { name: r.name, food: f, total: 0, uses: [] }); a.total += r.total; a.uses.push({ d, r }); }
  return Object.values(agg);
}
function planFit(dishes) {
  for (const a of planAgg(dishes)) {
    const pack = a.food.pack; if (!pack) continue;
    const packs = Math.max(1, Math.ceil(a.total / pack - 1e-6)); const up = packs * pack; const down = (packs - 1) * pack;
    if (up - a.total <= pack * 0.25 + 1e-6) continue;
    const flex = a.uses.filter((u) => !u.d.fixed && !u.d.boxed && !u.d.fresh); const flexTot = flex.reduce((s, u) => s + u.r.total, 0);
    if (!flex.length || flexTot <= 0) continue;
    for (const goal of (down > 0 && a.total - down < up - a.total ? [down, up] : [up, down])) {
      if (goal <= 0) continue;
      const k = (flexTot + goal - a.total) / flexTot; if (k <= 0) continue;
      const isEgg = !!a.food.portion && /^1 Ei$/.test(a.food.portionName || '');
      const next = flex.map((u) => (isEgg ? Math.max(a.food.portion, Math.round(u.r.total * k / a.food.portion) * a.food.portion) : Math.max(5, Math.round(u.r.total * k / 5) * 5)));
      next[next.indexOf(Math.max(...next))] += goal - a.total - (next.reduce((s, x) => s + x, 0) - flexTot);   // Rundungsdifferenz ausgleichen
      const ok = flex.every((u, i) => {
        const old = u.r.total; u.r.total = next[i]; planStats(u.d); const fine = Math.abs(u.d.kcal - u.d.kcalBase) <= u.d.kcalBase * 0.08; u.r.total = old; planStats(u.d); return fine && next[i] > 0;
      });
      if (ok) { flex.forEach((u, i) => { u.r.total = next[i]; }); flex.forEach((u) => planStats(u.d)); break; }
    }
  }
}
function planPackText(food, packs) {
  const pack = food.pack; const egg = !!food.portion && /^1 Ei$/.test(food.portionName || '');
  const one = egg ? `${Math.round(pack / food.portion)} Eier` : pack >= 1000 ? `${fmt(pack / 1000, pack % 1000 ? 2 : 0)} kg` : `${fmt(pack)} g`;
  return `${packs} × ${one}`;
}
function planShopItems(plan) {
  const items = [];
  for (const a of planAgg(plan.dishes)) {
    const pack = a.food.pack; let amount; let sub = '';
    if (pack) {
      const packs = Math.max(1, Math.ceil(a.total / pack - 1e-6)); const rest = Math.round(packs * pack - a.total);
      amount = planPackText(a.food, packs);
      if (rest > pack * 0.25 + 1e-6) sub = `Rest ca. ${fmt(rest)} g bleibt übrig`;
    } else amount = shopAmount(a.food, a.total);
    const base = planClean(a.name); const isTk = plan.tk && PLAN_TK_RE.test(base) && !/TK|Dose/.test(base); const name = isTk ? `${base} (TK)` : base;
    if (isTk && !pack) amount = `${fmt(Math.ceil(a.total / 50) * 50)} g`;   // TK-Gemüse nach Gewicht, nicht „Stück“
    items.push({ id: uid(), name, amount, sub, cat: shopCat(name), done: false, plan: true });
  }
  return items;
}
// Ein Gericht austauschen: Mengen und Einkauf werden neu gerechnet, schon Gekochtes bleibt, wie es ist
function planSwap(id, key) {
  const plan = S.plan; const t = findTpl(key); if (!plan || !t) return false;
  plan.dishes = plan.dishes.map((d) => {
    const x = d.id === id ? t : d.boxed ? null : findTpl(d.key); if (!x) return d;
    return planDish(x, d.id, d.cook, d.cells, planUnits(plan), d.target || plan.target, d.fresh);
  });
  planFit(plan.dishes); plan.shop = planShopItems(plan); if (plan.applied) plan.dirty = true;
  if (S.shop && S.shop.plan) planToShop();
  return true;
}
function openPlanSwap(id) {
  const plan = S.plan; const d = plan && plan.dishes.find((x) => x.id === id); if (!d) return;
  const P = planPrefs(); const slots = [...new Set(d.cells.map((c) => c.slot))]; const target = d.target || plan.target;
  const inPlan = new Set(plan.dishes.map((x) => x.key));
  const all = [...ownMeals(), ...allTpls()].filter((t) => t.types.some((x) => slots.includes(x)) && !inPlan.has(tplKey(t)));
  const ok = (t) => (d.fresh ? slots.some((x) => (t.own && tplOk(t, null, planStil(P))) || planFreshOk(t, x, P)) : (t.own && tplOk(t, null, planStil(P))) || planEligible(t, { ...P, lunch: slots.includes('lunch'), dinner: slots.includes('dinner') }));
  const li = (t) => { const m = buildMeal(t, target); return `<li><div class="grow"><div class="title" style="white-space:normal">${t.own ? '★ ' : ''}${rateBadge(tplKey(t))}${esc(gdName(t))}</div>
    <div class="sub">${fmt(m.kcal)} kcal · ${fmt(m.p)} g Eiweiß</div></div><button class="sm tint" data-action="plan-swap-to" data-id="${id}" data-k="${esc(tplKey(t))}">Nehmen</button></li>`; };
  const good = rateSort(all.filter(ok)); const rest = rateSort(all.filter((t) => !ok(t)));
  openSheet(`<h2>Statt „${esc(d.name)}“</h2><button class="sm" data-action="plan-open">‹ Zurück zum Plan</button>
    ${good.length ? `<ul class="list">${good.map(li).join('')}</ul>` : '<div class="empty small">Nichts, was zu deinen Vorlieben passt.</div>'}
    ${rest.length ? `<details class="stock-box"><summary>Passt nicht ganz zu deinen Vorlieben (${rest.length})</summary><ul class="list">${rest.map(li).join('')}</ul></details>` : ''}`);
}
function planToShop() {
  const plan = S.plan; if (!plan) return;
  const old = (S.shop && S.shop.items) || []; const done = new Set(old.filter((x) => x.done && x.plan).map((x) => x.name));
  const last = addDays(plan.sunday, plan.days);
  S.shop = { from: plan.sunday, to: last, plan: true, items: [...plan.shop.map((x) => ({ ...x, id: uid(), done: done.has(x.name) })), ...old.filter((x) => x.manual && !x.done)] };
}
function planCellInfo(plan, c, dish) { const age = c.d - dish.cook; return { age, frozen: age >= 4 }; }
function planStepsHtml(d) {
  if (d.steps && d.steps.length) return `<ol class="small" style="margin:6px 0 0;padding-left:20px">${d.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
  return d.tip ? `<p class="small muted" style="margin:6px 0 0">${esc(d.tip)}</p>` : '';
}
function planDishHtml(plan, d) {
  const others = (plan.sizes || []).slice(1).map((x, i) => [i + 2, x]).filter(([, x]) => x !== 1);
  const otherTxt = others.map(([n, x]) => ` · Person ${n}: ${fmt(d.kcal * x)} kcal`).join('');
  const swap = d.boxed ? '' : `<button class="sm" data-action="plan-swap" data-id="${d.id}">Anderes Gericht</button>`;
  if (d.fresh) return `<div class="mr-card"><b>${d.id} · ${rateBadge(d.key)}${esc(d.name)}</b>
    <div class="small muted" style="margin:2px 0 6px">${SLOT_LABEL[d.cells[0].slot]} · jeden Tag frisch · ${fmt(d.kcal)} kcal · <b class="good">${fmt(d.p)} g Eiweiß</b> pro Portion${otherTxt}</div>
    <ul class="mr-items">${d.rows.map((r) => `<li><span>${esc(planClean(r.name))}</span><span class="num muted">${amountText(planRowFood(r) || r, Math.round(planPer(d, r)))}</span></li>`).join('')}</ul>
    <div class="btns" style="margin-top:8px">${swap}</div></div>`;
  const boxes = d.cells.length * plan.people; const frozen = d.cells.filter((c) => planCellInfo(plan, c, d).frozen).length * plan.people;
  const cookTxt = `${fmtDay(addDays(plan.sunday, d.cook))}`;
  const rows = d.rows.map((r) => { const f = planRowFood(r); const egg = f && f.portion && /^1 Ei$/.test(f.portionName || '');
    return `<li><span>${esc(planClean(r.name))}</span><span class="num muted">${egg ? `${fmt(r.total / f.portion)} Eier` : amountText(f || r, r.total)}</span></li>`; }).join('');
  const weigh = !d.rows.some((r) => isPortionFood(planRowFood(r)));
  return `<div class="mr-card"><div class="row between"><b>${d.id} · ${rateBadge(d.key)}${esc(d.name)}</b><span class="muted small">Kochen: ${esc(cookTxt)}</span></div>
    <div class="small muted" style="margin:2px 0 6px">${boxes} Boxen · ${fmt(d.kcal)} kcal · <b class="good">${fmt(d.p)} g Eiweiß</b> ${others.length ? 'in deiner Box' : 'pro Box'}${otherTxt}${d.fixed ? ' · feste Portion' : ''}</div>
    <ul class="mr-items">${rows}</ul>
    <p class="small" style="margin:6px 0 0">${others.length ? `Nach dem Kochen alles zusammen wiegen und durch <b>${fmt(d.portions, 2).replace(/,?0+$/, '')}</b> teilen = <b>eine Box für dich</b>${weigh ? ` (ca. ${fmt(d.portionG)} g Rohgewicht)` : ''}. ${others.map(([n, x]) => `In die Boxen von Person ${n} kommt das <b>${sizeText(x)}</b>${weigh ? ` (ca. ${fmt(Math.round(d.portionG * x))} g)` : ''}.`).join(' ')} Am besten beschriften.`
    : weigh ? `Nach dem Kochen alles zusammen wiegen und durch <b>${d.portions}</b> teilen – das sind ca. <b>${fmt(d.portionG)} g</b> pro Box (Rohgewicht der Zutaten).` : `Auf ${d.portions} Boxen aufteilen.`} ${frozen ? `${boxes - frozen} Boxen kommen in den Kühlschrank, ${frozen} in die Truhe.` : 'Alle Boxen kommen in den Kühlschrank.'}</p>
    ${planStepsHtml(d)}
    <div class="btns" style="margin-top:8px">${swap}${d.boxed ? '<span class="small good">✓ Boxen eingelagert</span>' : `<button class="sm" data-action="box-cooked" data-id="${d.id}">Gekocht → ${boxes} Boxen einlagern</button>`}</div></div>`;
}
function planTableHtml(plan) {
  const byCell = {}; plan.dishes.forEach((d) => d.cells.forEach((c) => { byCell[c.d + c.slot] = { d, c }; }));
  const wd = (d) => { const x = keyToDate(addDays(plan.sunday, d)); return plan.slots.length > 2 ? `${FMT_LONG.format(x).slice(0, 2)} ${x.getDate()}.` : FMT_LONG.format(x); };
  let anyFrozen = false;
  const cell = (day, slot) => {
    const x = byCell[day + slot]; if (!x) return '<div class="small muted">–</div>';
    const fr = !x.d.fresh && planCellInfo(plan, x.c, x.d).frozen; if (fr) anyFrozen = true;
    return `<div><b>${x.d.id}</b>${fr ? ' <span class="small muted">TK</span>' : ''}</div>`;
  };
  const rows = [`<div></div>${plan.slots.map((s) => `<div class="small muted">${SLOT_LABEL[s]}</div>`).join('')}`];
  if (plan.cooks.includes(0)) rows.push(`<div class="small">${wd(0)}</div>${plan.slots.map((s) => `<div class="small muted">${s === 'lunch' || s === 'dinner' ? 'kochen' : ''}</div>`).join('')}`);
  for (let d = 1; d <= plan.days; d++) rows.push(`<div class="small">${wd(d)}${plan.cooks.includes(d) ? ' <span class="muted">kochen</span>' : ''}</div>${plan.slots.map((s) => cell(d, s)).join('')}`);
  return `<div class="prep-slot"><div style="display:grid;grid-template-columns:auto repeat(${plan.slots.length},1fr);gap:4px 10px;align-items:center">${rows.join('')}</div></div>
    ${plan.cooks.length ? `<p class="small muted" style="margin:0 0 6px">Kühlschrank: Tag 1–3 nach dem Kochen${anyFrozen ? ' · TK = Truhe ab Tag 4 – am Vorabend in den Kühlschrank zum Auftauen' : ''}.</p>` : ''}`;
}
function openPlanner() {
  const P = planPrefs(); const plan = S.plan; const stale = plan && plan.sig !== planSig(P);
  const chip = (k, v, label, on) => `<button class="chip ${on ? 'on' : ''}" data-action="plan-pref" data-k="${k}" data-v="${v}">${label}</button>`;
  const ing = planIngredients(); const wdOf = (n) => FMT_LONG.format(keyToDate(addDays(P.start === 'tomorrow' ? dayKey() : addDays(nextMonday(), -1), n))).slice(0, 2);
  const prefs = `<details class="stock-box" ${planOpenPrefs ? 'open' : ''} data-plan-prefs><summary>Vorlieben</summary>
    <label>Ab wann</label><div class="chips">${chip('start', 'tomorrow', 'ab morgen', P.start === 'tomorrow')}${chip('start', 'mon', 'ab Montag', P.start !== 'tomorrow')}</div>
    <label>Tage</label><div class="chips">${[3, 4, 5, 6, 7].map((n) => chip('days', n, n, P.days === n)).join('')}</div>
    <label>Mahlzeiten</label><div class="chips">${chip('breakfast', P.breakfast ? 0 : 1, 'Frühstück', P.breakfast)}${chip('lunch', P.lunch ? 0 : 1, 'Mittag', P.lunch)}${chip('dinner', P.dinner ? 0 : 1, 'Abend', P.dinner)}${chip('snack', P.snack ? 0 : 1, 'Snack', P.snack)}</div>
    <p class="small muted" style="margin:4px 0 0">Mittag & Abend werden vorgekocht, Frühstück & Snack jeden Tag frisch.</p>
    <label>Personen</label><div class="chips">${[1, 2, 3, 4].map((n) => chip('people', n, n, P.people === n)).join('')}</div>${P.people > 1 ? '<p class="small muted" style="margin:4px 0 0">Einkauf und Boxen für alle – eingetragen wird nur deine Portion.</p>' : ''}
    ${P.sizes.slice(0, P.people - 1).map((v, i) => `<label>Portion von Person ${i + 2} <span class="muted small">(im Verhältnis zu deiner)</span></label><div class="chips">${[0.75, 1, 1.25, 1.5, 1.75].map((x) => `<button class="chip ${v === x ? 'on' : ''}" data-action="plan-size" data-i="${i}" data-v="${x}">${x === 1 ? 'gleich' : `${fmt(x * 100)} %`}</button>`).join('')}</div>`).join('')}
    ${P.people > 1 && P.preg ? '<p class="small muted" style="margin:4px 0 0">In der Schwangerschaft nicht abnehmen: Rechnet deine Portion mit Defizit, darf ihre größer sein – nach Hunger, im Zweifel Ärztin oder Hebamme fragen.</p>' : ''}
    <label>Kochtage</label><div class="chips">${[[1, `1 (${wdOf(0)})`], [2, `2 (${wdOf(0)} + ${wdOf(3)})`]].map(([n, l]) => chip('cookDays', n, l, P.cookDays === n)).join('')}</div>
    <label>Gerichte pro Kochtag</label><div class="chips">${[1, 2, 3, 4].map((n) => chip('dishes', n, n, P.dishes === n)).join('')}</div>
    <div class="chips" style="margin-top:12px">${chip('tk', P.tk ? 0 : 1, 'Nur TK-Gemüse', P.tk)}${chip('preg', P.preg ? 0 : 1, 'Schwangerschaft im Haushalt', P.preg)}</div>
    <label>Mag ich nicht <span class="muted small">(${P.dislike.length} gewählt)</span></label>
    ${ing.length > 12 ? '<input type="search" data-bind="plan-q" placeholder="Zutat suchen …" autocomplete="off">' : ''}
    <div class="chips" id="plan-dis" style="max-height:170px;overflow:auto">${ing.map((n) => `<button class="chip ${P.dislike.includes(n) ? 'on' : ''}" data-action="plan-dis" data-v="${esc(n)}" data-q="${esc(planClean(n).toLowerCase())}">${esc(planClean(n))}</button>`).join('')}</div>
  </details>`;
  let res = stilLow(dietStyle()) && planStil(P) === 'bal' ? `<p class="small muted">Im Haushalt ist eine Schwangerschaft eingestellt. Der gemeinsame Plan bleibt deshalb ausgewogen, „${stilName(dietStyle())}“ gilt nur für deine eigenen Vorschläge.</p>` : '';
  if (plan) {
    const sum = (f) => plan.dishes.reduce((a, d) => a + d[f] * d.cells.length, 0) / plan.days; const T = targets(S.profile, currentWeight(), null); const dayKcal = sum('kcal');
    res += `<h3 style="margin:14px 0 4px">Plan ab ${fmtDay(addDays(plan.sunday, 1)).replace(/^[HM](?=eute|orgen)/, (c) => c.toLowerCase())}</h3>
      ${stale ? '<div class="hint">Vorlieben geändert – oben auf „Plan erstellen“ tippen, damit der Plan dazu passt.</div>' : ''}
      ${planTableHtml(plan)}
      <div class="small muted" style="margin-bottom:6px">${plan.dishes.map((d) => `<b>${d.id}</b> = ${esc(d.name)}`).join(' · ')}</div>
      <div class="hint" style="margin:6px 0">Pro Tag geplant: ca. <b>${fmt(dayKcal)}</b> von ${fmt(T.kcal)} kcal · <b>${fmt(sum('p'))} g</b> von ${T.protein} g Eiweiß${T.kcal - dayKcal > 150 ? ` – ${fmt(T.kcal - dayKcal)} kcal bleiben frei` : ''}.</div>
      ${plan.dirty ? '<div class="hint">Du hast ein Gericht getauscht – tippe auf „Woche aktualisieren“, damit es auch im Tagebuch passt.</div>' : ''}
      <div class="btns" style="margin:10px 0"><button class="sm" data-action="plan-shop">Einkaufsliste</button><button class="sm primary" data-action="plan-apply">${plan.applied ? 'Woche aktualisieren' : 'In die Woche eintragen'}</button></div>
      ${plan.cooks.length ? `<h3 style="margin:14px 0 2px">Kochen am ${fmtDay(plan.sunday)}${plan.cooks.length > 1 ? ` und ${fmtDay(addDays(plan.sunday, plan.cooks[1]))}` : ''}</h3>` : '<h3 style="margin:14px 0 2px">Gerichte</h3>'}
      ${plan.dishes.map((d) => planDishHtml(plan, d)).join('')}
      ${plan.preg ? `<div class="hint"><b>Schwangerschaft:</b> Fleisch und Fisch immer ganz durchgaren · TK-Beeren für sie kurz erhitzen · Boxen höchstens 3 Tage im Kühlschrank, alles andere einfrieren · Boxen dampfend heiß aufwärmen · Aufschnitt nur frisch kaufen und nicht lagern.</div>` : ''}`;
  }
  openSheet(`<h2>Wochenplaner</h2>
    <p class="small muted">Sucht passende Gerichte, du tauschst aus, was dir nicht passt. Rechnet auf ganze Packungen und macht Wochentabelle, Kochanleitung und Einkaufsliste.</p>
    ${prefs}
    <div class="btns"><button class="primary" data-action="plan-make" data-v="new">${plan ? 'Plan neu erstellen' : 'Plan automatisch erstellen'}</button>${plan ? '<button data-action="plan-make" data-v="mix">Neu mischen</button>' : ''}</div>
    ${res}`);
}
function planRefresh() { const st = $('#sheet').scrollTop; openPlanner(); $('#sheet').scrollTop = st; }
Object.assign(actions, {
  'plan-open': () => { if (S.plan && planEnd(S.plan) < dayKey()) { S.plan = null; save(); } planOpenPrefs = !S.plan; openPlanner(); },
  'plan-swap': (el) => openPlanSwap(el.dataset.id),
  'plan-swap-to': (el) => { if (!planSwap(el.dataset.id, el.dataset.k)) return; save(); planOpenPrefs = false; openPlanner(); toast('Getauscht – Mengen und Einkauf neu gerechnet'); },
  'plan-pref': (el) => {
    const p = planPrefs(); const k = el.dataset.k; const v = Number(el.dataset.v);
    if (PLAN_SLOTS.includes(k)) { if (!v && !PLAN_SLOTS.some((x) => x !== k && p[x])) return toast('Mindestens eine Mahlzeit'); p[k] = !!v; }
    else if (k === 'start') p.start = el.dataset.v;
    else if (k === 'tk' || k === 'preg') p[k] = !!v;
    else p[k] = v;
    save(); planOpenPrefs = true; planRefresh();
  },
  'plan-size': (el) => { const p = planPrefs(); p.sizes[Number(el.dataset.i)] = Number(el.dataset.v); save(); planOpenPrefs = true; planRefresh(); },
  'plan-dis': (el) => {
    const p = planPrefs(); const n = el.dataset.v; const i = p.dislike.indexOf(n);
    if (i >= 0) p.dislike.splice(i, 1); else p.dislike.push(n);
    save(); planOpenPrefs = true; const q = $('[data-bind="plan-q"]'); const qv = q ? q.value : ''; planRefresh();
    const q2 = $('[data-bind="plan-q"]'); if (q2 && qv) { q2.value = qv; q2.dispatchEvent(new Event('input', { bubbles: true })); }
  },
  'plan-make': (el) => {
    const base = dayNum(nextMonday()) % 997; const seed = S.plan ? S.plan.seed + (el.dataset.v === 'mix' ? 1 : 0) : base;
    const plan = makePlan(seed);
    if (!plan) return toast('Keine passenden Gerichte – „Mag ich nicht“ lockern');
    S.plan = plan; save(); planOpenPrefs = false; openPlanner(); toast('Plan erstellt');
  },
  'plan-shop': () => { planToShop(); save(); render(); openShop(); },
  'plan-apply': () => {
    const plan = S.plan; if (!plan) return; let n = 0; let skip = 0;
    if (addDays(plan.sunday, plan.days) < dayKey()) return toast('Dieser Plan ist abgelaufen – oben „Plan neu erstellen“');
    const span = plan.dishes.flatMap((d) => d.cells.map((c) => addDays(plan.sunday, c.d))).filter((k) => k >= dayKey()).sort();
    if (span.length) for (let k = span[0]; k <= span[span.length - 1]; k = addDays(k, 1)) if (S.diary[k]) S.diary[k] = dayEntries(k).filter((e) => !(e.planned && e.prep && !e.box));
    for (const d of plan.dishes) for (const c of d.cells) {
      const k = addDays(plan.sunday, c.d);
      if (k < dayKey()) continue;   // vergangene Tage nicht nachträglich als gegessen eintragen
      const there = dayEntries(k).filter((e) => e.meal === c.slot);
      if (there.length && !there.every((e) => e.planned && e.prep)) { skip++; continue; }   // Gegessenes und selbst Geplantes bleibt, ein alter Wochenplan wird ersetzt
      if (there.length) S.diary[k] = dayEntries(k).filter((e) => e.meal !== c.slot);
      for (const r of d.rows) {
        const f = planRowFood(r); if (!f) continue; const grams = Math.max(1, Math.round(planPer(d, r)));
        addEntry(k, { id: uid(), foodId: f.id, name: f.name, brand: f.brand, n: f.n, portion: f.portion, portionName: f.portionName, ...(f.pp ? { pp: true } : {}), grams, meal: c.slot, treat: isTreatFood(f), prep: true, tpl: d.key, ...macrosFor(f.n, grams) });
        if (k === dayKey()) dayEntries(k).at(-1).planned = true;   // heute: erst nach dem Bestätigen gegessen
      }
      n++;
    }
    plan.applied = true; delete plan.dirty; delete S.prep;
    S.planHistory = plan.dishes.map((d) => d.name);
    planToShop(); save(); render();
    toast(`${n} Mahlzeiten eingetragen${skip ? ` (${skip} schon belegt)` : ''}`); openShop();
  },
});

// ---------------------------------------------------------------- Boxen-Vorrat
// S.boxes: je Kochgang ein Eintrag. Kühlschrank 3 Tage ab Kochen, aufgetaute Boxen bis zum nächsten Tag.
const BOX_DAYS = 3;
const boxTotal = (b) => (b.fridge || 0) + (b.thawed || 0) + (b.frozen || 0);
const boxList = () => (S.boxes || []).filter((b) => boxTotal(b) > 0);
const boxWord = (n) => `${n} ${n === 1 ? 'Box' : 'Boxen'}`;
const fridgeDue = (b) => addDays(b.made, BOX_DAYS); const thawDue = (b) => addDays(b.thawDate || dayKey(), 1);
function boxAdd(key, name, rows, o) {
  const b = { id: uid(), key, name, made: o.made, fridge: o.fridge, frozen: o.frozen, thawed: 0, per: o.per || 1, rows };
  // aufgebrauchte Boxen, die älter als 2 Monate sind, nicht ewig mitschleppen
  S.boxes = [...(S.boxes || []).filter((x) => boxTotal(x) > 0 || daysBetween(x.made, dayKey()) < 60), b]; return b;
}
function boxMacros(b) { return b.rows.reduce((t, r) => { const m = macrosFor(r.n, r.g); return { kcal: t.kcal + m.kcal, p: t.p + m.p }; }, { kcal: 0, p: 0 }); }
const boxRow = (f, g) => ({ foodId: f.id, name: f.name, brand: f.brand, n: f.n, portion: f.portion, portionName: f.portionName, ...(f.pp ? { pp: true } : {}), g });
// nimmt n Boxen heraus: was zuerst abläuft zuerst, Truhe zuletzt
function boxTake(b, n) {
  const got = { fridge: 0, thawed: 0, frozen: 0 }; const order = b.thawed && thawDue(b) <= fridgeDue(b) ? ['thawed', 'fridge', 'frozen'] : ['fridge', 'thawed', 'frozen'];
  for (const k of order) { const x = Math.min(n, b[k] || 0); b[k] = (b[k] || 0) - x; got[k] = x; n -= x; }
  return got;
}
const boxLeft = (b) => (boxTotal(b) ? `noch ${boxWord(boxTotal(b))}` : 'letzte Box weg');
// Geplantes aus dem Wochenplan bestätigt → passende Box abziehen (einmal pro Mahlzeit)
function boxLink(k, ids) {
  let txt = ''; const es = dayEntries(k); const seen = new Set();
  for (const e of es) {
    if (!ids.includes(e.id) || !e.prep || !e.tpl || seen.has(e.meal + e.tpl)) continue; seen.add(e.meal + e.tpl);
    const group = es.filter((x) => x.prep && x.meal === e.meal && x.tpl === e.tpl); if (group.some((x) => x.box)) continue;
    const b = boxList().filter((x) => x.key === e.tpl && x.made <= k).sort((x, y) => ((y.fridge || y.thawed ? 1 : 0) - (x.fridge || x.thawed ? 1 : 0)) || x.made.localeCompare(y.made))[0]; if (!b) continue;
    const got = boxTake(b, b.per || 1); group.forEach((x) => { x.box = b.id; });
    b.last = { k, ids: group.map((x) => x.id), got, planned: true }; txt = `${b.name}: ${boxLeft(b)}`;
  }
  return txt;
}
function boxEat(b, k, meal, strict) {
  const m = boxMacros(b); const pl = plannedOf(k).filter((e) => e.prep && e.tpl === b.key && (!strict || e.meal === meal));
  if (pl.length && k <= dayKey()) {   // steht schon im Plan → bestätigen statt doppelt eintragen
    const slot = pl.some((e) => e.meal === meal) ? meal : pl[0].meal; const g = pl.filter((e) => e.meal === slot);
    g.forEach((e) => { delete e.planned; e.box = b.id; }); b.last = { k, ids: g.map((e) => e.id), got: boxTake(b, b.per || 1), planned: true }; return m;
  }
  const ids = b.rows.map((r) => { const { g, foodId, pp, ...f } = r; const e = { id: uid(), foodId, ...f, grams: g, meal, treat: isTreatFood({ ...f, id: foodId }), prep: true, tpl: b.key, box: b.id, ...macrosFor(r.n, g) }; addEntry(k, e); return e.id; });
  b.last = { k, ids, got: boxTake(b, b.per || 1) }; return m;
}
// Was heute zu tun ist: Abgelaufenes, heute aufbrauchen, für morgen auftauen
function boxHints() {
  const t = dayKey(); const tm = addDays(t, 1); const out = []; const list = boxList();
  for (const b of list) {
    const n = esc(b.name); const old = (b.fridge && fridgeDue(b) < t ? b.fridge : 0) + (b.thawed && thawDue(b) < t ? b.thawed : 0);
    const now = (b.fridge && fridgeDue(b) === t ? b.fridge : 0) + (b.thawed && thawDue(b) === t ? b.thawed : 0);
    if (old) out.push(`<b>${n}</b>: ${boxWord(old)} zu lange im Kühlschrank – lieber nicht mehr essen. <button class="sm" data-action="box-drop" data-id="${b.id}">Entsorgt</button>`);
    if (now) out.push(`<b>${n}</b>: ${boxWord(now)} heute aufbrauchen.`);
    if (b.frozen && daysBetween(b.made, t) > 90) out.push(`<b>${n}</b>: seit über 3 Monaten in der Truhe – bald aufbrauchen.`);
  }
  const need = (k) => { const o = {}; const seen = new Set(); for (const e of plannedOf(k)) if (e.prep && e.tpl && !seen.has(e.meal + e.tpl)) { seen.add(e.meal + e.tpl); o[e.tpl] = (o[e.tpl] || 0) + 1; } return o; };
  const today = need(t);
  for (const [key, c] of Object.entries(need(tm))) {
    const bs = list.filter((b) => b.key === key); const fz = bs.find((b) => b.frozen); if (!fz) continue;
    const per = fz.per || 1; const ready = bs.reduce((a, b) => a + (fridgeDue(b) >= tm ? b.fridge || 0 : 0) + (b.thawed && thawDue(b) >= tm ? b.thawed : 0), 0);
    const old = bs.reduce((a, b) => a + (fridgeDue(b) === t ? b.fridge || 0 : 0) + (b.thawed && thawDue(b) === t ? b.thawed : 0), 0);   // heute Fälliges deckt den heutigen Bedarf zuerst
    const miss = Math.min(fz.frozen, c * per - Math.max(0, ready - Math.max(0, (today[key] || 0) * per - old)));
    if (miss > 0) out.push(`Für morgen: ${boxWord(miss)} <b>${esc(fz.name)}</b> aus der Truhe in den Kühlschrank. <button class="sm" data-action="box-thaw" data-id="${fz.id}" data-n="${miss}">Erledigt ✓</button>`);
  }
  return out;
}
function boxWhere(b) {
  return [b.fridge ? `${b.fridge} im Kühlschrank (bis ${fmtDay(fridgeDue(b)).replace(/^[HMG](?=eute|orgen|estern)/, (c) => c.toLowerCase())})` : '', b.thawed ? `${b.thawed} aufgetaut (bis ${fmtDay(thawDue(b)).replace(/^[HMG](?=eute|orgen|estern)/, (c) => c.toLowerCase())})` : '', b.frozen ? `${b.frozen} in der Truhe` : ''].filter(Boolean).join(' · ');
}
const boxEatLabel = (b) => (Math.min(b.per || 1, boxTotal(b)) > 1 ? `Essen (${Math.min(b.per, boxTotal(b))})` : 'Essen');
function boxCard() {
  const list = boxList(); if (!list.length) return '';
  return `<div class="card" id="box-card"><h2 style="margin:0">Boxen daheim</h2>
    ${boxHints().map((h) => `<div class="hint">${h}</div>`).join('')}
    <ul class="list">${list.map((b) => { const m = boxMacros(b); return `<li><div class="grow tap" data-action="box-open" data-id="${b.id}"><div class="title" style="white-space:normal">${esc(b.name)} <span class="muted">›</span></div>
      <div class="sub" style="white-space:normal">${boxWhere(b)}<br>${fmt(m.kcal)} kcal · ${fmt(m.p)} g Eiweiß</div></div>
      <button class="sm primary" data-action="box-eat" data-id="${b.id}">${boxEatLabel(b)}</button></li>`; }).join('')}</ul></div>`;
}
function boxSheetHtml() {
  const list = foodDate <= dayKey() ? boxList().filter((b) => b.made <= foodDate) : []; if (!list.length || addMeal === 'breakfast') return '';
  return `<p class="muted small" style="margin:12px 0 0">Boxen daheim</p><ul class="list">${list.map((b) => { const m = boxMacros(b); return `<li><div class="grow"><div class="title" style="white-space:normal">${esc(b.name)}</div>
    <div class="sub">noch ${boxTotal(b)} · ${fmt(m.kcal)} kcal · ${fmt(m.p)} g E</div></div><button type="button" class="sm tint" data-action="box-eat-sheet" data-id="${b.id}">${boxEatLabel(b)}</button></li>`; }).join('')}</ul>`;
}
function openBox(id) {
  const b = (S.boxes || []).find((x) => x.id === id); if (!b) return closeSheet();
  const step = (k, l) => `<div class="row between" style="margin:8px 0"><span>${l}</span><div class="row"><button class="sm" data-action="box-step" data-id="${id}" data-k="${k}" data-d="-1" ${b[k] ? '' : 'disabled'} aria-label="weniger">−</button><b class="num" style="min-width:26px;text-align:center">${b[k] || 0}</b><button class="sm" data-action="box-step" data-id="${id}" data-k="${k}" data-d="1" aria-label="mehr">+</button></div></div>`;
  openSheet(`<h2>${esc(b.name)}</h2><p class="small muted">Gekocht ${fmtDay(b.made)}</p>
    ${step('fridge', 'Kühlschrank')}${b.thawed ? step('thawed', 'Aufgetaut') : ''}${step('frozen', 'Truhe')}
    ${b.frozen ? `<button class="block sm" data-action="box-thaw" data-id="${id}" data-n="1" data-open="1">1 Box auftauen (Truhe → Kühlschrank)</button>` : ''}
    <label>Boxen pro Mahlzeit</label><div class="chips">${[1, 2, 3, 4].map((n) => `<button class="chip ${(b.per || 1) === n ? 'on' : ''}" data-action="box-per" data-id="${id}" data-v="${n}">${n}</button>`).join('')}</div>
    <p class="small muted" style="margin:4px 0 0">Esst ihr gemeinsam, werden so viele Boxen abgezogen. Eingetragen wird immer nur deine.</p>
    ${boxTotal(b) ? `<label>Heute gegessen als</label><div class="chips">${PLAN_SLOTS.map((m) => `<button class="chip" data-action="box-eat" data-id="${id}" data-meal="${m}">${SLOT_LABEL[m]}</button>`).join('')}</div>` : ''}
    ${sauceOpen(b) ? `<button class="block" style="margin-top:12px" data-action="sauce-open" data-id="${id}">Sauce dazu</button>` : ''}
    <div class="btns" style="margin-top:14px">${b.last ? `<button class="sm" data-action="box-undo" data-id="${id}">Letztes Essen zurücknehmen</button>` : ''}<button class="sm ghost" data-action="box-del" data-id="${id}">Löschen</button></div>`);
}
function openBoxNew(key) {
  const opt = (t) => `<option value="${esc(tplKey(t))}" ${tplKey(t) === key ? 'selected' : ''}>${esc(t.name)}</option>`;
  const T = allTpls(); const warm = (t) => t.types.some((x) => x === 'lunch' || x === 'dinner'); const own = ownMeals();
  openSheet(`<h2>Boxen eintragen</h2><p class="small muted">Vorgekocht? Trag ein, wie viele Boxen du hast. Dann reicht zum Eintragen ein Tipp auf „Essen“.</p>
    <form data-form="box-new"><label>Gericht</label><select name="key">${key && !T.some((t) => tplKey(t) === key && (t.fixed || warm(t))) && !own.some((t) => tplKey(t) === key) && findTpl(key) ? opt(findTpl(key)) : ''}
      <optgroup label="Mein Essensplan">${T.filter((t) => t.fixed).map(opt).join('')}</optgroup>${own.length ? `<optgroup label="Meine Mahlzeiten">${own.map(opt).join('')}</optgroup>` : ''}
      <optgroup label="Rezepte">${T.filter((t) => !t.fixed && warm(t)).map(opt).join('')}</optgroup></select>
      <div class="grid2"><div><label>Im Kühlschrank</label><input name="fridge" inputmode="numeric" placeholder="z. B. 3"></div><div><label>In der Truhe</label><input name="frozen" inputmode="numeric" placeholder="z. B. 5"></div></div>
      <div class="grid2"><div><label>Gekocht am</label><input type="date" name="made" value="${dayKey()}" max="${dayKey()}"></div><div><label>Boxen pro Mahlzeit</label><select name="per">${[1, 2, 3, 4].map((n) => `<option>${n}</option>`).join('')}</select></div></div>
      <button class="primary block" style="margin-top:12px">Einlagern</button></form>`);
}
const boxById = (el) => (S.boxes || []).find((b) => b.id === el.dataset.id);
Object.assign(actions, {
  'box-new': (el) => openBoxNew(el.dataset.k),
  'box-open': (el) => openBox(el.dataset.id),
  'box-eat': (el) => { const b = boxById(el); if (!b || !boxTotal(b)) return; const m = boxEat(b, dayKey(), el.dataset.meal || mealNow(), !!el.dataset.meal); save(); closeSheet(); render(); if ((S.saucenNo || 0) < 3) openSaucen(b); toast(`${fmt(m.kcal)} kcal eingetragen · ${boxLeft(b)}`); },
  'box-eat-sheet': (el) => { const b = boxById(el); if (!b || !boxTotal(b)) return; const m = boxEat(b, foodDate, addMeal, true); entryAdded({ name: b.name, grams: 0, kcal: m.kcal, p: m.p }, foodDate); },
  'box-thaw': (el) => {
    const b = boxById(el); if (!b) return; const n = Math.min(Number(el.dataset.n) || 1, b.frozen || 0); if (!n) return;
    b.frozen -= n; if (!b.thawed) b.thawDate = dayKey(); b.thawed = (b.thawed || 0) + n; save(); render(); if (el.dataset.open) openBox(b.id); toast(`${boxWord(n)} zum Auftauen – morgen essen`);
  },
  'box-drop': (el) => { const b = boxById(el); if (!b) return; if (b.fridge && fridgeDue(b) < dayKey()) b.fridge = 0; if (b.thawed && thawDue(b) < dayKey()) b.thawed = 0; save(); render(); toast('Aus dem Vorrat genommen'); },
  'box-step': (el) => { const b = boxById(el); if (!b) return; const k = el.dataset.k; b[k] = Math.max(0, (b[k] || 0) + Number(el.dataset.d)); save(); render(); openBox(b.id); },
  'box-per': (el) => { const b = boxById(el); if (!b) return; b.per = Number(el.dataset.v); save(); render(); openBox(b.id); },
  'box-undo': (el) => {
    const b = boxById(el); const l = b && b.last; if (!l) return;
    if (l.sauce && S.diary[l.k]) S.diary[l.k] = dayEntries(l.k).filter((e) => !l.sauce.includes(e.id));
    if (l.planned) dayEntries(l.k).forEach((e) => { if (l.ids.includes(e.id)) { e.planned = true; delete e.box; } });
    else if (S.diary[l.k]) S.diary[l.k] = dayEntries(l.k).filter((e) => !l.ids.includes(e.id));
    for (const k of Object.keys(l.got)) b[k] = (b[k] || 0) + l.got[k];
    delete b.last; save(); render(); openBox(b.id); toast('Zurückgenommen');
  },
  'box-del': (el) => { if (!confirm('Diese Boxen aus dem Vorrat löschen? Gegessenes bleibt eingetragen.')) return; S.boxes = S.boxes.filter((b) => b.id !== el.dataset.id); save(); closeSheet(); render(); },
  'box-cooked': (el) => {
    const plan = S.plan; const d = plan && plan.dishes.find((x) => x.id === el.dataset.id); if (!d || d.boxed) return;
    const cook = addDays(plan.sunday, d.cook); const frozen = d.cells.filter((c) => planCellInfo(plan, c, d).frozen).length * plan.people;
    const rows = d.rows.map((r) => { const f = planRowFood(r); return f && boxRow(f, Math.max(1, Math.round(planPer(d, r)))); }).filter(Boolean);
    boxAdd(d.key, d.name, rows, { made: cook <= dayKey() ? cook : dayKey(), fridge: d.cells.length * plan.people - frozen, frozen, per: plan.people });
    d.boxed = true; save(); render(); planRefresh(); toast(`${boxWord(d.cells.length * plan.people)} eingelagert`);
  },
});
forms['box-new'] = (fd) => {
  const t = findTpl(fd.get('key')); const n = (k) => Math.min(99, Math.max(0, Math.round(num(fd.get(k)) || 0))); const fridge = n('fridge'); const frozen = n('frozen');
  if (!t) return toast('Bitte ein Gericht wählen'); if (!fridge && !frozen) return toast('Wie viele Boxen hast du?');
  const made = String(fd.get('made') || dayKey());
  boxAdd(tplKey(t), t.name, gdRows(t, 1).rows.map((r) => boxRow(r.food, r.grams)), { made: made > dayKey() ? dayKey() : made, fridge, frozen, per: n('per') || 1 });
  save(); closeSheet(); render(); toast(`${boxWord(fridge + frozen)} eingelagert`);
};

// ---------------------------------------------------------------- Yazio-Portionen in Gramm umrechnen
// Yazio exportiert nur Werte pro Portion. Einmal „1 Portion = x g“ angeben → überall Gramm, auch rückwirkend.
let portionLimit = 20; let barcodeHook = null;
function portionFoods() {
  const use = {};
  for (const es of Object.values(S.diary)) for (const e of es) if (e.foodId) use[e.foodId] = (use[e.foodId] || 0) + 1;
  return Object.values(S.foods).filter(isYazioPortion).map((f) => ({ f, n: use[f.id] || 0 })).sort((a, b) => b.n - a.n);
}
function portionGuess(f) {
  const ok = (x) => x.n && x.n.kcal > 20 && x.brand !== 'aus Yazio' && !x.incomplete;
  const words = f.name.replace(/\(.*?\)/g, ' ').split(/[^A-Za-zÄÖÜäöüß]+/).filter((w) => w.length >= 4 && !/^(bio|clever|stk|mit|und|frisch)$/i.test(w)).sort((a, b) => b.length - a.length);
  let hit = localMatches(f.name.replace(/\(.*?\)/g, ' ')).find(ok);
  for (const w of words) { if (hit) break; hit = localMatches(w).find(ok); }
  if (!hit || !f.n.kcal) return null;
  const g = Math.round(f.n.kcal * 100 / hit.n.kcal / 5) * 5;
  return g >= 5 && g <= 1500 ? { g, from: hit.name } : null;
}
function convertPortion(id, G, extra = {}) {
  const f = S.foods[id]; if (!f || !isYazioPortion(f) || !(G > 0)) return false;
  const k = 100 / G; const r1 = (x) => Math.round(x * k * 10) / 10;
  f.n = { ...f.n, kcal: Math.round(f.n.kcal * k), p: r1(f.n.p), c: r1(f.n.c), f: r1(f.n.f) };
  f.portion = G; f.portionName = '1 Portion'; f.gpp = G; Object.assign(f, extra);
  for (const es of Object.values(S.diary)) for (const e of es) {
    if (e.foodId !== id) continue;
    e.grams = Math.round(e.grams * G / 100); e.n = f.n; e.portion = G; e.portionName = f.portionName;
  }
  ownMealsCache = null;
  if (S.shop && S.shop.from && !S.shop.plan) {   // Einkaufsliste neu rechnen, Abgehaktes bleibt abgehakt
    const done = new Set(S.shop.items.filter((x) => x.done).map((x) => x.name));
    buildShop(S.shop.from, S.shop.to); S.shop.items.forEach((x) => { if (done.has(x.name)) x.done = true; });
  }
  save(); return true;
}
function openPortions() {
  const all = portionFoods(); const list = all.slice(0, portionLimit);
  openSheet(`<h2>Portionen in Gramm</h2>
    <p class="small muted">Yazio hat nur „1 Portion“ exportiert. Gib einmal an, wie viel Gramm deine übliche Portion hat – oder scanne die Packung, dann rechnet Ideal es selbst aus. Gilt auch rückwirkend für dein Tagebuch.</p>
    ${list.length ? `<ul class="list portions">${list.map(({ f, n }) => { const gs = portionGuess(f); return `<li><div class="grow"><div class="title">${esc(f.name)}</div>
        <div class="sub">1 Port. = ${fmt(f.n.kcal)} kcal · ${fmt(f.n.p)} g E · ${n}× gegessen${gs ? `<br>Vorschlag ≈ <b>${gs.g} g</b> (wie ${esc(gs.from)})` : ''}</div></div>
        <input class="pg" data-id="${esc(f.id)}" inputmode="numeric" placeholder="${gs ? gs.g : 'g'}" aria-label="Gramm pro Portion">
        <button class="sm primary" data-action="portion-set" data-id="${esc(f.id)}" aria-label="Übernehmen">✓</button>
        <button class="sm" data-action="portion-scan" data-id="${esc(f.id)}" aria-label="Packung scannen">Scannen</button></li>`; }).join('')}</ul>
      ${all.length > list.length ? `<button class="block sm" data-action="portion-more">${all.length - list.length} weitere anzeigen</button>` : ''}`
      : '<div class="empty small">Alles in Gramm ✓</div>'}`);
}
function portionHint() {
  const n = portionFoods().length;
  return n ? `<button class="sm" data-action="portions-open">${n} Yazio-Portionen in Gramm umrechnen</button>` : '';
}
Object.assign(actions, {
  'portions-open': () => { portionLimit = 20; openPortions(); },
  'portion-more': () => { portionLimit += 30; openPortions(); },
  'portion-set': (el) => {
    const inp = document.querySelector(`input.pg[data-id="${CSS.escape(el.dataset.id)}"]`);
    const g = num(inp && (inp.value || inp.placeholder));
    if (!(g >= 5 && g <= 2000)) return toast('Bitte Gramm eingeben (5–2000)');
    const name = S.foods[el.dataset.id].name;
    if (convertPortion(el.dataset.id, g)) { toast(`${name}: 1 Portion = ${fmt(g)} g ✓`); openPortions(); render(); }
  },
  'portion-scan': (el) => {
    const id = el.dataset.id;
    barcodeHook = async (code) => {
      try {
        if (!OFFAT) await loadOffAt();
        const p = (OFFAT_BY_CODE && OFFAT_BY_CODE[code]) || await offBarcode(code);
        const f = S.foods[id];
        if (!p || !p.n || !(p.n.kcal > 0)) { toast('Produkt nicht gefunden – Gramm bitte eintippen'); return openPortions(); }
        const g = Math.round(f.n.kcal * 100 / p.n.kcal);
        if (!(g >= 5 && g <= 2000)) { toast('Passt nicht zusammen – Gramm bitte eintippen'); return openPortions(); }
        convertPortion(id, g, { code }); toast(`${f.name}: 1 Portion ≈ ${fmt(g)} g (laut Packung) ✓`); openPortions(); render();
      } catch (e) { toast('Keine Verbindung – Gramm bitte eintippen'); openPortions(); }
    };
    openScanner();
  },
});

// ---------------------------------------------------------------- Gerichte bewerten
// Nach dem Essen kurz bewerten → „Extrem gut“/„Gut“ kommen bei Empfehlung & Meal-Prep zuerst, „Nicht meins“ nie wieder.
const TASTE = [[-1, 'Nicht meins'], [0, 'Geht so'], [1, 'Gut'], [2, 'Extrem gut']];
function ratingOf(key) { const r = (S.ratings || {})[key]; return r ? r.v : null; }
function rateBadge(key) { const v = ratingOf(key); return v === 2 ? '<span class="tag">extrem gut</span> ' : v === 1 ? '<span class="tag">gut</span> ' : ''; }
function rateBonus(key) { return { 2: 8, 1: 4, 0: -3 }[ratingOf(key)] || 0; }
function rateSort(list) {
  const rank = (t) => ({ 2: 0, 1: 1, 0: 3 }[ratingOf(tplKey(t))] ?? 2);
  return list.filter((t) => ratingOf(tplKey(t)) !== -1).map((t, i) => [t, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0]);
}
function rateTodo() {
  const days = [dayKey(), addDays(dayKey(), -1)]; const skip = S.rateSkip || {};
  for (const k of days) for (const e of dayEntries(k)) {
    if (!e.tpl || e.planned) continue;
    const r = (S.ratings || {})[e.tpl];
    if ((r && daysBetween(r.date, k) < 21) || (skip[e.tpl] && skip[e.tpl] >= k)) continue;
    return { key: e.tpl, k, name: (findTpl(e.tpl) || { name: e.tpl.slice(2) }).name };
  }
  return null;
}
function rateCard() {
  const t = rateTodo(); if (!t) return '';
  return `<div class="card rate-card"><div class="row between"><b>Wie hat's geschmeckt?</b><button class="ghost sm" data-action="rate-skip" data-key="${esc(t.key)}" aria-label="Später">✕</button></div>
    <p class="small" style="margin:4px 0 8px">${esc(t.name)} <span class="muted">· ${t.k === dayKey() ? 'heute' : 'gestern'}</span></p>
    <div class="rate-row">${TASTE.map(([v, l]) => `<button data-action="rate" data-key="${esc(t.key)}" data-v="${v}">${l}</button>`).join('')}</div></div>`;
}
Object.assign(actions, {
  'rate': (el) => {
    S.ratings = S.ratings || {}; const v = Number(el.dataset.v);
    S.ratings[el.dataset.key] = { v, date: dayKey() }; save(); render();
    toast(v === 2 ? 'Kommt beim Meal-Prep jetzt zuerst' : v === 1 ? 'Gemerkt' : v === 0 ? 'Gemerkt – kommt seltener' : 'Wird nicht mehr vorgeschlagen');
  },
  'rate-skip': (el) => { S.rateSkip = S.rateSkip || {}; S.rateSkip[el.dataset.key] = dayKey(); save(); render(); },
});

// ---------------------------------------------------------------- Blutwerte: Dosis nach eigenem Laborwert statt nach Durchschnitt
// Einheiten: erste ist die gespeicherte; [Name, Faktor zur Umrechnung in die gespeicherte]
const LAB_DEFS = [
  { k: 'vitd', name: 'Vitamin D (25-OH-D)', units: [['ng/ml', 1], ['nmol/l', 0.4]], supp: ['vitd', 'd3k2'],
    rate: (v) => (v < 20 ? ['bad', 'Mangel'] : v < 30 ? ['warn', 'niedrig'] : v <= 60 ? ['good', 'gut'] : v <= 100 ? ['warn', 'hoch – kein Zusatznutzen'] : ['bad', 'zu hoch']) },
  { k: 'ferritin', name: 'Ferritin (Eisenspeicher)', units: [['ng/ml', 1], ['µg/l', 1]], supp: ['iron'],
    rate: (v, f) => (v < 30 ? ['bad', 'Mangel'] : v <= (f ? 200 : 300) ? ['good', 'gut'] : ['warn', 'erhöht']) },
  { k: 'b12', name: 'Vitamin B12', units: [['pg/ml', 1], ['pmol/l', 1.355]], supp: ['b12', 'vitb', 'multi'],
    rate: (v) => (v < 200 ? ['bad', 'Mangel'] : v < 300 ? ['warn', 'Graubereich – Holo-TC messen'] : ['good', 'gut']) },
  { k: 'copper', name: 'Kupfer', units: [['µg/dl', 1], ['µmol/l', 6.35]], supp: [],
    rate: (v) => (v < 70 ? ['bad', 'niedrig'] : v <= 155 ? ['good', 'gut'] : ['warn', 'erhöht']) },
  { k: 'zinc', name: 'Zink', units: [['µg/dl', 1], ['µmol/l', 6.54]], supp: ['zinc'],
    rate: (v) => (v < 70 ? ['bad', 'niedrig'] : v <= 150 ? ['good', 'gut'] : ['warn', 'erhöht']) },
];
function labLatest(key) { return (S.labs || []).filter((l) => l.vals && l.vals[key] != null).sort((a, b) => b.date.localeCompare(a.date))[0] || null; }
const suppTaking = (keys) => activeSupps().filter((h) => !h.need && keys.includes(suppKey(h)));
const avgDose = (h) => (parseDose(h.dose, suppKey(h)) || 0) * suppShare(h);
// Empfehlungen aus Blutwert + was du nimmst
function labAdvice() {
  const out = []; const female = S.profile && S.profile.sex === 'f';
  for (const d of LAB_DEFS) {
    const l = labLatest(d.k); const taking = suppTaking(d.supp);
    const age = l ? daysBetween(l.date, dayKey()) : null;
    if (l) {
      const v = l.vals[d.k]; const [lv, txt] = d.rate(v, female);
      let tip = '';
      if (d.k === 'vitd') tip = v > 100 ? (taking.length ? 'Vitamin D pausieren und in 3 Monaten neu messen.' : 'Mit Arzt/Ärztin abklären.') : v > 60 && taking.length ? 'Dosis ruhig senken, z. B. „Jeden 2. Tag“.' : v < 30 ? (taking.length ? 'Dosis passt nicht – etwas erhöhen (z. B. 2.000 IE) und in 3 Monaten neu messen.' : 'Vitamin D3 (1.000–2.000 IE) wäre sinnvoll.') : taking.length ? 'Deine Dosis passt – so lassen.' : '';
      if (d.k === 'ferritin') tip = v < 30 ? 'Eisen nach Rücksprache mit dem Arzt.' : taking.length && v > 100 ? 'Kein Mangel – Eisen-Supplement weglassen.' : '';
      if (d.k === 'b12') tip = v < 300 && !taking.length ? 'B12-Supplement sinnvoll.' : '';
      if (d.k === 'copper') tip = v < 70 && suppTaking(['zinc']).length ? 'Zink reduzieren (z. B. jeden 2.–3. Tag) – Zink senkt Kupfer.' : '';
      if (d.k === 'zinc') tip = v > 120 && taking.length ? 'Genug Zink – Supplement seltener nehmen.' : v < 70 && !taking.length ? 'Zink (10–15 mg) oder mehr Fleisch, Käse, Nüsse.' : '';
      out.push({ k: d.k, name: d.name, v, date: l.date, lv, txt, tip, act: lv !== 'good' && !!tip, age });
    }
  }
  return out;
}
// Wann wieder messen? Nur für das, was du nimmst
function labDue() {
  const due = [];
  const add = (k, why, months) => { const l = labLatest(k); const def = LAB_DEFS.find((d) => d.k === k);
    if (!l) due.push({ k, name: def.name, why, first: true }); else if (daysBetween(l.date, dayKey()) > months * 30.5) due.push({ k, name: def.name, why, first: false, last: l.date }); };
  const vd = suppTaking(['vitd', 'd3k2']); if (vd.some((h) => avgDose(h) > 50)) add('vitd', 'Vitamin D über 2.000 IE', 6);
  const zn = suppTaking(['zinc']); if (zn.some((h) => avgDose(h) >= 15)) add('copper', `Zink ${fmt(avgDose(zn[0]), 0)} mg/Tag senkt Kupfer`, 6);
  if (suppTaking(['iron']).length) add('ferritin', 'du nimmst Eisen', 3);
  const c = (S.settings && S.settings.supp) || {}; if (c.diet === 'vegan') add('b12', 'vegan', 12);
  return due;
}
function labHints() {
  const adv = labAdvice().filter((a) => a.act); const due = labDue();
  if (!adv.length && !due.length) return '';
  return `<div class="lab-hints">${adv.map((a) => `<div class="hint ${a.lv === 'bad' ? 'strong supp-conflict' : ''}"><b>${esc(a.name)} ${fmt(a.v, a.v < 10 ? 1 : 0)}</b> (${a.txt}): ${esc(a.tip)}</div>`).join('')}
    ${due.length ? `<button class="ghost sm lab-due" data-action="labs-open">Blutwert ${due.map((d) => esc(d.name.split(' (')[0])).join(', ')} ${due.some((d) => d.first) ? 'messen lassen' : 'wieder fällig'}</button>` : ''}</div>`;
}
function openLabs() {
  const adv = labAdvice(); const due = labDue();
  const hist = [...(S.labs || [])].sort((a, b) => b.date.localeCompare(a.date));
  openSheet(`<h2>Blutwerte</h2>
    <p class="small muted">Trag deine Laborwerte ein (steht am Befund). Die App bewertet dann deine Supplement-Dosis nach <b>deinem</b> Wert statt nach Durchschnittswerten.</p>
    ${adv.length ? `<ul class="list">${adv.map((a) => `<li><div class="grow"><div class="title">${esc(a.name)}</div><div class="sub">${fmtDay(a.date)}${a.tip ? ' · ' + esc(a.tip) : ''}</div></div>
      <span class="num ${a.lv === 'good' ? 'good' : 'warn'}">${fmt(a.v, a.v < 10 ? 1 : 0)} <small>${a.txt}</small></span></li>`).join('')}</ul>` : ''}
    ${due.length ? `<div class="hint">${due.map((d) => `<b>${esc(d.name)}</b> ${d.first ? 'einmal messen' : `wieder messen (zuletzt ${fmtDay(d.last)})`} – ${esc(d.why)}`).join('<br>')}</div>` : ''}
    <form data-form="labs" class="labs-form"><label>Datum der Blutabnahme<input type="date" name="date" value="${dayKey()}" max="${dayKey()}"></label>
      ${LAB_DEFS.map((d) => `<div class="lab-row"><label>${esc(d.name)}<input name="${d.k}" inputmode="decimal" placeholder="–"></label>
        <select name="${d.k}_u" aria-label="Einheit">${d.units.map(([u], i) => `<option value="${i}">${u}</option>`).join('')}</select></div>`).join('')}
      <button class="primary block">Speichern</button></form>
    ${hist.length ? `<h3 class="supp-slot">Verlauf</h3><ul class="list">${hist.map((l) => `<li><div class="grow"><div class="title">${fmtDay(l.date)}</div>
      <div class="sub">${LAB_DEFS.filter((d) => l.vals[d.k] != null).map((d) => `${esc(d.name.split(' (')[0])} ${fmt(l.vals[d.k], 0)} ${d.units[0][0]}`).join(' · ')}</div></div>
      <button class="ghost sm" data-action="lab-del" data-date="${l.date}" aria-label="Löschen">✕</button></li>`).join('')}</ul>` : ''}
    <p class="small muted">Richtwerte aus aktueller Studienlage; ersetzt keine ärztliche Beratung.</p>`);
}

// ---------------------------------------------------------------- Vorrat & Kosten
// h.stock = Stück am h.stockDate (ab da wird mitgezählt), h.per = Stück pro Einnahme, h.pack = Stück pro Packung, h.price = € pro Packung
function stockLeft(h) {
  if (!(h.stock >= 0) || !h.stockDate) return null;
  let used = 0; for (let k = h.stockDate; k <= dayKey(); k = addDays(k, 1)) if (habitDone(h, k)) used += h.per || 1;
  return Math.max(0, h.stock - used);
}
function stockInfo(h) {
  const left = stockLeft(h); if (left == null) return null;
  const perDay = (h.per || 1) * suppShare(h);
  const days = perDay ? Math.floor(left / perDay) : null;
  return { left, days, until: days != null ? addDays(dayKey(), days) : null, low: days != null ? days <= 7 : left <= 3 };
}
function suppCostMonth() {
  let sum = 0; let n = 0;
  for (const h of activeSupps()) { if (!h.price || !h.pack) continue; sum += (h.price / h.pack) * (h.per || 1) * (h.need ? 0 : suppShare(h)) * 30.4; n++; }
  return n ? sum : null;
}
function stockHints() {
  const low = activeSupps().map((h) => [h, stockInfo(h)]).filter(([, s]) => s && s.low);
  return low.map(([h, s]) => `<div class="hint stock-low"><b>${esc(h.name)}</b>: ${s.left ? `noch ${fmt(s.left, s.left % 1 ? 1 : 0)} Stück${s.days != null ? ` (${s.days < 1 ? 'reicht nicht mehr für morgen' : `~${s.days} ${s.days === 1 ? 'Tag' : 'Tage'}`})` : ''}` : 'aufgebraucht'} – nachkaufen
    <button class="sm" data-action="stock-refill" data-id="${h.id}">✓ Nachgekauft${h.pack ? ` (+${fmt(h.pack)})` : ''}</button></div>`).join('');
}

// ---------------------------------------------------------------- Eiweiß pro Mahlzeit (Muskelerhalt: ~0,4 g/kg pro Mahlzeit, 3–4 Mahlzeiten)
function proteinPerMeal() {
  const T = targets(); return Math.min(45, Math.max(25, Math.round(0.4 * T.ref / 5) * 5));
}
function mealProteinStats(k) {
  const goal = proteinPerMeal(); const es = dayEntries(k).filter((e) => !e.planned);
  const main = ['breakfast', 'lunch', 'dinner'].map((m) => ({ m, p: es.filter((e) => e.meal === m).reduce((a, e) => a + (e.p || 0), 0), n: es.filter((e) => e.meal === m).length }));
  const logged = main.filter((x) => x.n); return { goal, main, hit: logged.filter((x) => x.p >= goal).length, n: logged.length };
}
const PROTEIN_ADDS = [['Skyr 250 g', 28], ['Magerquark 250 g', 30], ['2 Eier', 13], ['Hüttenkäse 200 g', 24], ['Proteinshake', 25], ['Hühnerbrust 150 g', 35], ['Thunfisch (Dose)', 25]];
function mealProteinLine(id, es, k) {
  if (!['breakfast', 'lunch', 'dinner'].includes(id) || !es.length || k > dayKey()) return '';
  const p = es.filter((e) => !e.planned).reduce((a, e) => a + (e.p || 0), 0); const goal = proteinPerMeal();
  if (p >= goal) return `<div class="small good meal-p">${fmt(p)} g Eiweiß – reicht für die Muskeln ✓</div>`;
  const miss = goal - p; const add = PROTEIN_ADDS.find(([, g]) => g >= miss) || PROTEIN_ADDS[5];
  return `<div class="small muted meal-p">${fmt(p)} g Eiweiß – für die Muskeln ${goal} g pro Mahlzeit. Z. B. + ${add[0]} (${add[1]} g)</div>`;
}

// ---------------------------------------------------------------- Abnehm-Tempo-Check (über ~1 %/Woche geht mehr Muskel verloren)
function tempoCheck() {
  if (!S.profile) return null;
  const wc = weeklyChange(); if (!wc || wc.days < 13) return null;
  const kg = currentWeight(); const pct = (-wc.perWeek / kg) * 100; const target = S.profile.rate;
  const T = targets(); const days = Array.from({ length: 14 }, (_, i) => addDays(dayKey(), -1 - i)).filter(fullDay);
  const pHit = days.length ? days.filter((k) => dayTotals(k).p >= T.protein * 0.9).length / days.length : null;
  const train = S.workouts.filter((w) => w.date >= addDays(dayKey(), -14)).length;
  if (pct > Math.max(1.0, target + 0.4)) {
    const add = Math.min(400, Math.max(100, Math.round(((pct - target) / 100) * kg * 7700 / 7 / 50) * 50));
    return { level: 'fast', pct, target, add, pHit, train };
  }
  if (pct < -0.1 && target > 0) return { level: 'gain', pct, target, pHit, train };
  return { level: 'ok', pct, target, pHit, train };
}
function tempoBanner() {
  if (dietBreakOn(dayKey()) || pauseOn(dayKey()) || noDeficit() || S.estFrom > dayKey()) return '';
  const t = tempoCheck(); if (!t || t.level !== 'fast') return '';
  if (S.tempoSkip && daysBetween(S.tempoSkip, dayKey()) < 7) return '';
  const extra = [t.pHit != null && t.pHit < 0.7 ? `Eiweiß nur an ${Math.round(t.pHit * 100)} % der Tage erreicht – gerade jetzt wichtig.` : '',
    !t.train ? 'Krafttraining (2–3×/Woche) schützt die Muskeln zusätzlich.' : ''].filter(Boolean).join(' ');
  return `<div class="card tempo-card"><div class="row between"><b>Etwas zu schnell</b><button class="ghost sm" data-action="tempo-skip" aria-label="Ausblenden">✕</button></div>
    <p class="small" style="margin:4px 0 8px">Du verlierst <b>${fmt(t.pct, 1)} % pro Woche</b> (geplant ${fmt(t.target, 2)} %). Über ~1 % geht laut Studien deutlich mehr Muskel mit. ${esc(extra)}</p>
    <button class="primary sm" data-action="tempo-accept" data-add="${t.add}">+${t.add} kcal pro Tag übernehmen</button></div>`;
}

// ---------------------------------------------------------------- Supplemente in der Wochenkarte
function suppWeekLine(from, to) {
  const days = []; for (let k = from; k <= to && k <= dayKey(); k = addDays(k, 1)) days.push(k);
  // erst ab dem ersten Abhaken zählen (sonst zählt ein neues Supplement rückwirkend als vergessen)
  const first = (h) => Object.keys(S.habitLog).filter((k) => S.habitLog[k] && S.habitLog[k][h.id]).sort()[0];
  const rows = activeSupps().filter((h) => !h.need).map((h) => { const f = first(h); const due = f ? days.filter((k) => k >= f && suppDue(h, k) && (k < dayKey() || habitDone(h, k))) : [];   // heute zählt erst, wenn abgehakt
    return [h, due.filter((k) => habitDone(h, k)).length, due.length]; }).filter(([, , n]) => n);
  if (!rows.length) return '';
  const all = rows.reduce((a, r) => a + r[1], 0); const tot = rows.reduce((a, r) => a + r[2], 0);
  return `<div class="supp-week small"><b>Supplemente ${Math.round((all / tot) * 100)} %</b> · ${rows.map(([h, d, n]) => `<span class="${d < n ? 'warn' : ''}">${esc(h.name)} ${d}/${n}</span>`).join(' · ')}</div>`;
}

Object.assign(actions, {
  'labs-open': () => openLabs(),
  'lab-del': (el) => { if (!confirm('Befund löschen?')) return; S.labs = (S.labs || []).filter((l) => l.date !== el.dataset.date); save(); openLabs(); render(); },
  'stock-refill': (el) => {
    const h = S.habits.find((x) => x.id === el.dataset.id); if (!h) return;
    const left = stockLeft(h) || 0; h.stock = left + (h.pack || 0); h.stockDate = habitDone(h, dayKey()) ? addDays(dayKey(), 1) : dayKey();
    save(); render(); toast(`${h.name}: jetzt ${fmt(h.stock)} Stück`);
  },
  'hold-start': () => { startHold(S.profile.goalWeight || currentWeight()); save(); render(); toast(`Ab jetzt halten: ${fmt(targets().kcal)} kcal am Tag`); },
  'hold-adj': (el) => { S.profile.holdAdj = Number(el.dataset.v) || 0; save(); render(); toast(`Neues Ziel: ${fmt(targets().kcal)} kcal`); },
  'hold-ok': () => { S.profile.holdKg = r1(currentWeight()); S.profile.holdSkip = dayKey(); save(); render(); toast(`Ideal hält jetzt ${fmt(S.profile.holdKg, 1)} kg`); },
  'tempo-skip': () => { S.tempoSkip = dayKey(); save(); render(); },
  'tempo-accept': (el) => {
    const add = Number(el.dataset.add) || 0; const p = S.profile; const T = targets(p, currentWeight(), null); S.tempoSkip = dayKey();
    // kein festes Ziel setzen, sonst passt es sich beim Abnehmen nicht mehr an: der gelernte Verbrauch steigt
    if (p.kcalOverride) p.kcalOverride += add;
    else { for (let x = add; x <= add + 600; x += 10) { p.tdeeFactor = Math.min(1.4, (T.tdee + x) / T.formulaTdee); if (targets(p, currentWeight(), null).kcal >= T.kcal + add) break; } }
    save(); render(); toast(`Neues Ziel: ${fmt(targets().kcal)} kcal – deine Muskeln danken es dir`);
  },
});
Object.assign(forms, {
  labs(fd) {
    const date = fd.get('date') || dayKey(); const vals = {};
    for (const d of LAB_DEFS) { const v = num(fd.get(d.k)); if (v > 0) vals[d.k] = Math.round(v * d.units[Number(fd.get(d.k + '_u')) || 0][1] * 10) / 10; }
    if (!Object.keys(vals).length) return toast('Bitte mindestens einen Wert eingeben');
    const ex = (S.labs || []).find((l) => l.date === date);
    if (ex) Object.assign(ex.vals, vals); else S.labs = [...(S.labs || []), { date, vals }];
    save(); openLabs(); render(); toast('Blutwerte gespeichert');
  },
});

let lastDay = dayKey();
// Neuer Tag: „Heute“ springt weiter. Ein offener Dialog von gestern wird zuerst fertig gemacht
function newDay() {
  if (dayKey() === lastDay || !$('#sheet-backdrop').hidden) return;
  if (foodDate === lastDay) foodDate = dayKey();
  lastDay = dayKey(); checkGoal(); render();
}
setInterval(() => { if (!document.hidden && !['INPUT', 'TEXTAREA', 'SELECT'].includes((document.activeElement || {}).tagName)) newDay(); }, 30000);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet-backdrop').hidden) { if (!sheetDirty || confirm('Eingaben verwerfen?')) closeSheet(); } });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { krPause(); return mobPause(); }   // Handy weggelegt: der Ablauf wartet
  tickTimer(); nextQuote(); keepAwake((!!S.active || mobRun() || krOn()) && view === 'training');
  if (dayKey() !== lastDay) { if (!sheetDirty) closeSheet(); newDay(); }
  let waiting = 0; try { waiting = Number(localStorage.getItem('ideal-await-steps') || 0); } catch (e) { /* egal */ }
  if (waiting && Date.now() - waiting < 5 * 60 * 1000) {
    const h = S.habits.find((x) => x.id === 'steps');
    if (h) { openHabitNumber(h, dayKey()); return; }
  }
  if (view === 'today') render();
});

// Sheet nach unten wischen zum Schließen (wie bei iOS)
(() => {
  let y0 = null; let dy = 0;
  const sheet = () => $('#sheet');
  document.addEventListener('touchstart', (e) => {
    const s = sheet(); if ($('#sheet-backdrop').hidden || !s.contains(e.target)) return;
    if (s.scrollTop > 0 && !e.target.closest('.sheet-top')) return;
    if (e.target.closest('input, select, textarea, video')) return;
    y0 = e.touches[0].clientY; dy = 0; s.style.transition = 'none';
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 0) sheet().style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (y0 === null) return;
    const s = sheet(); s.style.transition = 'transform .2s ease-out';
    if (dy > 110 && sheetDirty && !confirm('Eingaben verwerfen?')) dy = 0;
    if (dy > 110) { s.style.transform = 'translateY(100%)'; setTimeout(() => { s.style.transform = ''; s.style.transition = ''; closeSheet(); }, 180); }
    else s.style.transform = '';
    y0 = null;
  });
})();

// ---------------------------------------------------------------- Start
melder = Melder.create({ merker: 'ideal-melder-v1', termine: remindList });
try { abgleich = Abgleich.create({ daten: () => S, melde: abgleichZeigen }); abgleich.runde(); } catch (e) { /* ohne Abgleich läuft die App wie gewohnt */ }
Object.assign(actions, MOB_ACTIONS, KR_ACTIONS, STIL_ACTIONS, KU_ACTIONS, ZW_ACTIONS, COACH_ACTIONS); Object.assign(forms, STIL_FORMS);
if (S.mobAct && S.mobAct.end) mobPause();
if (S.krAct && S.krAct.since) { S.krAct.since = Math.max(S.krAct.since, Date.now() - 1000); krPause(); }
checkGoal(); render(); kpLoop(); kiWaitLoad(); saveBar();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
