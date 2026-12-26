// Wie willst du essen? Verteilung (ausgewogen, mediterran, weniger Kohlenhydrate, Keto) und Küche (alles, vegetarisch, vegan).
// Die Kalorien kommen immer aus targets(), der Stil verteilt sie nur um und filtert die Vorschläge.
const STILE = [
  ['bal', 'Ausgewogen', 'Viel Eiweiß, der Rest frei verteilt'],
  ['med', 'Mediterran', 'Mehr Olivenöl, Nüsse, Fisch und Hülsenfrüchte'],
  ['lc', 'Weniger Kohlenhydrate', 'Höchstens 130 g am Tag, dafür mehr Fett'],
  ['keto', 'Keto', 'Höchstens 30 g am Tag, sehr streng'],
];
const KUECHE = [['mixed', 'Alles'], ['veg', 'Vegetarisch'], ['vegan', 'Vegan']];
const stilName = (id) => (STILE.find((x) => x[0] === id) || STILE[0])[1];
const kueche = () => ((S.settings || {}).supp || {}).diet || 'mixed';   // dieselbe Angabe wie bei den Supplementen
const stilLow = (id) => id === 'lc' || id === 'keto';
const babyPhase = (p = S.profile) => !!p && p.sex === 'f' && ['kw', 'preg', 'still'].includes(((S.settings || {}).supp || {}).phase);
const profilBmi = (p = S.profile) => currentWeight() / (p.height / 100) ** 2;
// Was gerade wirklich gilt: in Kinderwunsch, Schwangerschaft und Stillzeit nie kohlenhydratarm, Keto nicht unter 18 oder bei BMI unter 20
function dietStyle(p = S.profile) {
  const id = ((S.settings || {}).stil || {}).id || 'bal';
  if (stilLow(id) && babyPhase(p)) return 'bal';
  if (id === 'keto' && p && (p.age < 18 || profilBmi(p) < 20)) return 'bal';
  return id;
}
// Eiweiß, Kohlenhydrate und Fett in Gramm; ref = Referenzgewicht
function stilMakros(style, kcal, ref, proteinOwn) {
  const protein = proteinOwn || Math.round((style === 'keto' ? 1.8 : 2) * ref); const minFat = Math.round(0.8 * ref);
  const rest = (fat) => Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  if (stilLow(style)) {
    const carbs = style === 'keto' ? 30 : Math.min(130, Math.round(kcal * 0.25 / 4)); const fat = Math.max(0, Math.round((kcal - protein * 4 - carbs * 4) / 9));
    return style === 'lc' && fat < minFat ? { protein, fat: minFat, carbs: Math.min(carbs, rest(minFat)) } : { protein, fat, carbs };
  }
  const fat = style === 'med' ? Math.max(minFat, Math.round(kcal * 0.35 / 9)) : minFat;
  return { protein, fat, carbs: rest(fat) };
}

// ---- Passt ein Lebensmittel oder Gericht?
const FLEISCH_RE = /hühner|huhn|hendl|\bhuhn|pute|\bente|gans\b|rind|schwein|kalb|lamm|faschiert|fleisch|steak|schnitzel|cordon|gulasch|sbraten|rostbraten|stelze|tafelspitz|speck|schinken|prosciutto|würst|wurst|salami|leberk|leberkn|krainer|frankfurter|bosna|kebab|bolognese|lasagne|burger|gröstl|bauernschmaus|brettljause|fisch|lachs|forelle|kabeljau|dorsch|zander|garnelen|shrimp|sardine|sardelle|thunfisch|makrele|hering|sushi|gelatine|gummi|marshmallow|lakritz/i;
const TIER_RE = /\bei\b|\beier|eiklar|omelett|milch|topfen|quark|skyr|joghurt|käse|feta|gouda|emmentaler|mozzarella|parmesan|rahm|obers|crème|butter|whey|casein|protein(?:pudding|riegel)|cremefine|liptauer|halloumi|honig|mayonnaise|pesto|palatschinken|kuchen|torte|schmarrn|strudel|golatsche|croissant|krapfen|eis\b|schoko|melange|cappuccino/i;
const istVegName = (n) => /vegan|vegetar|veggie|pflanzlich/i.test(n) || !FLEISCH_RE.test(n.replace(/palatschinken/gi, 'crêpe').replace(/leberkäse-?freie/gi, ''));
const istVeganName = (n) => /vegan|pflanzlich/i.test(n) || (istVegName(n) && !TIER_RE.test(n.replace(/kokosmilch|erdnussbutter|erdnussmus|mandelmilch|hafermilch|sojamilch|sojajoghurt|zartbitterschokolade/gi, '')));
const kuecheOk = (n) => (kueche() === 'vegan' ? istVeganName(n) : kueche() === 'veg' ? istVegName(n) : true);
// Höchstmengen pro Mahlzeit: weniger Kohlenhydrate 45 g und 30 % der kcal, Keto 12 g; Snacks deutlich weniger
function tplOk(t, target, style = dietStyle()) {
  if (kueche() !== 'mixed' && !t.items.every((i) => kuecheOk(t.own ? i[0].name : i[0]))) return false;
  if (style !== 'keto' && (t.diet || []).includes('keto')) return false;   // z. B. gemeinsamer Plan mit einer schwangeren Person
  if (!stilLow(style)) return true;
  if (style === 'keto' && !t.own && !(t.diet || []).includes('keto')) return false;
  const rows = target ? buildMeal(t, target).rows : gdRows(t, 1).rows; const kcal = rows.reduce((a, r) => a + r.m.kcal, 0); const c = rows.reduce((a, r) => a + r.m.c, 0);
  const snack = t.types.length === 1 && t.types[0] === 'snack';
  return style === 'keto' ? c <= (snack ? 6 : 12) : c <= (snack ? 20 : 45) && c * 4 <= kcal * 0.3;
}
const foodOk = (f, g, style = dietStyle()) => kuecheOk(f.name) && (!stilLow(style) || f.n.c * g / 100 <= (style === 'keto' ? 6 : 20));
const allTpls = () => (dietStyle() === 'keto' ? [...(window.MEAL_TEMPLATES || []), ...(window.KETO_TEMPLATES || [])] : window.MEAL_TEMPLATES || []);
const stilAktiv = () => stilLow(dietStyle()) || kueche() !== 'mixed';
const stilText = () => [dietStyle() === 'bal' ? '' : stilName(dietStyle()), kueche() === 'mixed' ? '' : KUECHE.find((x) => x[0] === kueche())[1]].filter(Boolean).join(', ') || 'Ausgewogen';
// Wochenplaner: Weniger Kohlenhydrate und Keto nie automatisch für eine schwangere Person mitplanen
const planStil = (P) => (stilLow(dietStyle()) && P.preg && P.people > 1 ? 'bal' : dietStyle());

// ---- Auswahl und Sicherheitsfragen
const STIL_STOPP = {
  sglt2: 'Mit diesen Diabetes-Tabletten kann bei wenig Kohlenhydraten das Blut übersäuern, auch wenn der Zucker normal ist. Bitte nie selbst absetzen, das entscheidet deine Ärztin oder dein Arzt.',
  typ1: 'Bei Typ-1-Diabetes gehört Keto in die Hände deiner Diabetes-Ambulanz.',
  fett: 'Mit diesen Erkrankungen kann der Körper Fett oder Ketone nicht richtig verarbeiten. Keto wäre gefährlich.',
  ess: 'Strenge Essregeln können alten Druck wieder wecken. Wenn dich das Essen belastet, hilft ein Gespräch mit deiner Hausärztin, deinem Hausarzt oder einer Beratungsstelle.',
  baby: 'In Schwangerschaft, Stillzeit und bei Kinderwunsch brauchst du genug Kohlenhydrate und Folsäure.',
};
const STIL_FRAGEN = {
  stopp: [['baby', 'Schwanger, stillend oder Kinderwunsch', 'f'], ['sglt2', 'Diabetes-Tabletten, die auf „-gliflozin“ enden, zum Beispiel Forxiga oder Jardiance'], ['typ1', 'Typ-1-Diabetes', 'keto'], ['fett', 'Angeborene Störung im Fettstoffwechsel, Carnitin-Mangel oder Porphyrie', 'keto'], ['ess', 'Essstörung, jetzt oder früher']],
  arzt: [['insulin', 'Insulin oder Tabletten wie Gliclazid und Glimepirid'], ['druck', 'Blutdruckmittel oder Entwässerungstabletten', 'keto'], ['organ', 'Krankheit an Niere, Leber, Bauchspeicheldrüse, Galle oder Herz', 'keto'], ['chol', 'Sehr hohes Cholesterin in der Familie', 'keto']],
};
const stilFragen = (id, art) => STIL_FRAGEN[art].filter((q) => !q[2] || (q[2] === 'f' ? S.profile.sex === 'f' : q[2] === id));
function stilPage() {
  const cur = dietStyle(); const T = targets(); const own = (S.settings.stil || {}).id; const low = stilLow(cur); const st = S.settings.stil || {};
  const block = (id) => (stilLow(id) && babyPhase() ? 'Nicht bei Kinderwunsch, in Schwangerschaft und Stillzeit' : id === 'keto' && S.profile.age < 18 ? 'Erst ab 18' : id === 'keto' && profilBmi() < 20 ? 'Dafür bist du schon zu schlank' : '');
  return `<h2>Wie willst du essen?</h2><p class="small muted">Deine Kalorien bleiben gleich. Es ändern sich nur die Verteilung und die Vorschläge.</p>
    <ul class="rows">${STILE.map(([id, l, sub]) => (block(id) ? `<li><span class="rowb"><span class="grow"><span class="rt muted">${l}</span><span class="rs">${block(id)}</span></span></span></li>`
    : rowBtn({ act: 'stil', data: `data-v="${id}" aria-pressed="${cur === id}"`, label: l, sub, val: cur === id ? '<b class="rv">✓</b>' : '' }))).join('')}</ul>
    ${own && own !== cur ? `<p class="small">„${stilName(own)}“ ruht gerade. Ideal rechnet ausgewogen.</p>` : ''}
    <h3 class="mob-h">Fleisch und Fisch</h3><div class="chips">${KUECHE.map(([id, l]) => `<button class="chip ${kueche() === id ? 'on' : ''}" data-action="kueche" data-v="${id}" aria-pressed="${kueche() === id}">${l}</button>`).join('')}</div>
    ${kueche() === 'vegan' ? '<p class="small muted">Vegane Rezepte gibt es erst wenige, fürs Frühstück noch keines. Deine eigenen Mahlzeiten schlägt Ideal vor, sobald du sie öfter isst.</p>' : kueche() === 'veg' && low ? `<p class="small muted">Für „${stilName(cur)}“ ohne Fleisch gibt es erst wenige Hauptgerichte, der Wochenplan wiederholt sich da schnell.</p>` : ''}
    <p class="small" style="margin-top:14px">Dein Tag: <b>${fmt(T.kcal)} kcal</b>, <b>${T.protein} g Eiweiß</b>, ${low ? `höchstens <b>${T.carbs} g Kohlenhydrate</b>. Bis zu ${T.fat} g Fett sind Spielraum, kein Muss.` : `rund ${T.carbs} g Kohlenhydrate und ${T.fat} g Fett.`}</p>
    ${low ? `<p class="small">Zähl die Kohlenhydrate so, wie sie am Etikett stehen. Ballaststoffe sind dort schon abgezogen.</p>` : ''}
    ${low && st.ok && daysBetween(st.ok, dayKey()) > 180 ? `<p class="small">Deine Sicherheitsfragen sind über ein halbes Jahr alt.</p><button class="block" data-action="stil-neu">Neu beantworten</button>` : ''}
    ${cur === 'keto' ? `<div class="hint"><b>Sofort aufhören</b> und ärztlich abklären bei Übelkeit, Erbrechen, Bauchweh, schneller Atmung, starker Schwäche oder Verwirrtheit. Iss wieder Kohlenhydrate. Im Notfall 144, bei Unsicherheit 1450.</div>
      <details open><summary>Die ersten Wochen</summary><p class="small muted">Kopfweh und Müdigkeit kommen oft nach 2 bis 3 Tagen und vergehen meist in 2 bis 4 Wochen. Am Anfang gehen 1 bis 3 kg Wasser weg, das ist kein Fett. Lass nach 8 bis 12 Wochen das Cholesterin messen, vor allem wenn du schlank bist: Bei Schlanken steigt das LDL unter Keto oft deutlich.</p></details>` : ''}
    <details><summary>Was bringt am meisten?</summary><p class="small muted">Beim Abnehmen zählen die Kalorien und dass du dabei bleibst. In großen Vergleichen nahmen Leute mit wenig Kohlenhydraten nach einem Jahr kaum mehr ab als mit ausgewogenem Essen. Keto ist strenger, bringt auf Dauer aber kaum mehr und ist für den Muskelaufbau nicht die erste Wahl. Fürs Herz ist mediterranes Essen am besten belegt.</p></details>`;
}
let stilWahl = null;
function stilSafety(id) {
  stilWahl = id; const box = ([k, l], art) => `<label class="row stil-q"><input type="checkbox" name="${art}" value="${k}"> <span>${l}</span></label>`;
  openSheet(`<h2>Kurz zur Sicherheit</h2><p class="small">Trifft davon etwas auf dich zu? Deine Antworten werden nicht gespeichert, nur dass du gefragt wurdest.</p>
    <form data-form="stil-safe">${stilFragen(id, 'stopp').map((q) => box(q, 'stopp')).join('')}${stilFragen(id, 'arzt').map((q) => box(q, 'arzt')).join('')}
    ${id === 'lc' ? '<p class="small muted">Nimmst du Blutdruckmittel? Dann miss am Anfang öfter, der Blutdruck kann sinken.</p>' : ''}
    <button class="primary block" style="margin-top:14px">Weiter</button><button type="button" class="ghost block" data-action="pf" data-id="stil">Zurück</button></form>`);
}
function stilSet(id, extra) {
  const old = S.settings.stil; const from = dietStyle(); const est = S.estFrom;
  S.settings.stil = { id, since: dayKey(), ...extra };
  const to = dietStyle();
  if (from !== to && (stilLow(from) || stilLow(to))) S.estFrom = addDays(dayKey(), 21);   // Wasser verschiebt sich: drei Wochen keinen Verbrauch daraus schätzen
  save(); render(); openSheet(stilPage());
  toast(`${stilName(to)} gewählt`, () => { S.settings.stil = old; S.estFrom = est; closeSheet(); });
}
const STIL_ACTIONS = {
  stil: (el) => { const id = el.dataset.v; if (id === dietStyle()) return; if (stilLow(id)) return stilSafety(id); stilSet(id); },
  'stil-neu': () => stilSafety(dietStyle()),
  'stil-med': () => stilSet('med'),
  kueche: (el) => { S.settings.supp = { ...(S.settings.supp || {}), diet: el.dataset.v }; save(); render(); openSheet(stilPage()); },
};
const STIL_FORMS = {
  'stil-safe'(fd) {
    const id = stilWahl; if (!stilLow(id) || babyPhase()) return;
    const stopp = fd.getAll('stopp'); const arzt = fd.getAll('arzt');
    if (stopp.length) {
      if (stilLow(dietStyle())) { S.settings.stil = { id: 'bal', since: dayKey() }; S.estFrom = addDays(dayKey(), 21); save(); render(); }
      return openSheet(`<h2>${stilName(id)} ist für dich nicht geeignet</h2>${stopp.map((k) => `<p>${STIL_STOPP[k]}</p>`).join('')}<p>Ausgewogen und mediterran funktionieren zum Abnehmen genauso gut.</p>
        <button class="primary block" data-action="stil-med">Mediterran nehmen</button><button class="block" data-action="pf" data-id="stil">Zurück</button>`);
    }
    if (arzt.length && !fd.get('doc')) {
      return openSheet(`<h2>Zuerst ärztlich besprechen</h2><p>${arzt.includes('insulin') ? 'Mit weniger Kohlenhydraten kann der Zucker zu tief fallen, oft muss die Dosis schon vorher sinken. ' : ''}${arzt.includes('druck') ? 'Der Blutdruck kann sinken, dann sind die Tabletten zu stark. ' : ''}${arzt.some((x) => x === 'organ' || x === 'chol') ? 'Mit deiner Vorgeschichte kann Keto belasten, statt zu helfen. ' : ''}Ändere Medikamente nie selbst.</p>
        <form data-form="stil-safe"><label class="row stil-q"><input type="checkbox" name="doc" value="1" required> <span>Ich habe das mit meiner Ärztin oder meinem Arzt besprochen</span></label><input type="hidden" name="arzt" value="1">
        <button class="primary block" style="margin-top:14px">${stilName(id)} starten</button><button type="button" class="block" data-action="pf" data-id="stil">Zurück</button></form>`);
    }
    stilSet(id, { ok: dayKey(), ...(arzt.length ? { doc: dayKey() } : {}) });
  },
};

// ---------------------------------------------------------------- War das alles?
// Tage ab 800 kcal gelten als vollständig, außer du hast beim Check-in „Nein“ gesagt
const fullDay = (k) => dayTotals(k).kcal >= 800 && (S.dayOk || {})[k] !== 0;
function halfDays() {
  const days = []; for (let i = 1; i <= 21; i++) { const k = addDays(dayKey(), -i); if (S.estFrom && k < S.estFrom) break; if (fullDay(k) && !plannedOf(k).length) days.push(k); }
  if (days.length < 10) return [];
  const kc = days.map((k) => dayTotals(k).kcal).sort((a, b) => a - b); const med = kc[Math.floor(kc.length / 2)];
  const has = (k, m) => dayEntries(k).some((e) => e.meal === m); const usual = ['breakfast', 'lunch', 'dinner'].filter((m) => days.filter((k) => has(k, m)).length >= days.length * 0.8);
  return days.filter((k) => !(k in (S.dayOk || {}))).map((k) => ({ k, kcal: dayTotals(k).kcal, miss: usual.filter((m) => !has(k, m)) })).filter((x) => x.kcal < med * 0.6 || (x.miss.length && x.kcal < med * 0.9)).slice(0, 3);
}
function halfCard(list) {
  return `<div class="card checkin"><h2>War das alles?</h2><p class="small">Bevor Ideal deinen Verbrauch neu schätzt: ${list.length === 1 ? 'Dieser Tag schaut' : 'Diese Tage schauen'} unvollständig aus.</p>
    ${list.map((x) => `<div class="half"><p><b>${fmtDay(x.k)}</b>, ${fmt(x.kcal)} kcal${x.miss.length ? `, ohne ${x.miss.map((m) => (m === 'breakfast' ? 'Frühstück' : m === 'lunch' ? 'Mittagessen' : 'Abendessen')).join(' und ')}` : ''}</p>
    <div class="btns"><button data-action="day-ok" data-k="${x.k}" data-v="1">Ja</button><button data-action="day-ok" data-k="${x.k}" data-v="0">Nein</button><button class="ghost" data-action="day-fill" data-k="${x.k}">Nachtragen</button></div></div>`).join('')}</div>`;
}
Object.assign(STIL_ACTIONS, {
  'day-ok': (el) => { const k = el.dataset.k; S.dayOk = { ...(S.dayOk || {}), [k]: Number(el.dataset.v) }; save(); render(); toast(el.dataset.v === '1' ? 'Gemerkt' : 'Der Tag zählt nicht für deinen Verbrauch', () => { delete S.dayOk[k]; }); },
  'day-fill': (el) => { go('food'); foodDate = el.dataset.k; render(); },
});

// ---------------------------------------------------------------- Einzelne Mahlzeiten von einem anderen Tag übernehmen
let cpFrom = null;
const cpKey = (e) => `${e.meal}|${e.foodId || e.name}|${Math.round(e.grams || e.kcal)}`;
function cpList(meal) {   // nur Gegessenes, schon Eingetragenes nicht verdoppeln
  const have = dayEntries(foodDate).map(cpKey);
  return dayEntries(cpFrom).filter((e) => !e.planned && (!meal || e.meal === meal)).filter((e) => { const i = have.indexOf(cpKey(e)); if (i >= 0) have.splice(i, 1); return i < 0; });
}
function cpSheet() {
  const sum = (l) => fmt(l.reduce((a, e) => a + e.kcal, 0)); const all = cpList(); const any = dayEntries(cpFrom).some((e) => !e.planned);
  return `<h2>Von einem anderen Tag</h2><p class="small muted">Wird für ${foodDate === dayKey() ? 'heute' : fmtDay(foodDate)} ${foodDate > dayKey() ? 'geplant' : 'eingetragen'}.</p>
    <label>Tag</label><input type="date" data-bind="cp-from" value="${cpFrom}" max="${dayKey()}">
    ${all.length ? `<ul class="rows" style="margin-top:10px">${MEALS.map(([id, l]) => { const x = cpList(id); return x.length ? rowBtn({ act: 'cp-take', data: `data-meal="${id}"`, label: l, sub: x.map((e) => esc(e.name)).join(', '), val: `<b class="num">${sum(x)} kcal</b>` }) : ''; }).join('')}</ul>
      <button class="primary block" style="margin-top:12px" data-action="cp-take" data-meal="">Alles übernehmen, ${sum(all)} kcal</button>`
    : `<div class="empty small">${any ? 'Das ist alles schon eingetragen.' : 'An dem Tag ist nichts eingetragen.'}</div>`}`;
}
Object.assign(STIL_ACTIONS, {
  'copy-day': () => { cpFrom = addDays(foodDate, -1); if (cpFrom > dayKey()) cpFrom = dayKey(); openLive(cpSheet); },
  'cp-take': (el) => {
    const l = cpList(el.dataset.meal); if (!l.length) return; const k = foodDate;
    const ids = l.map((e) => { const x = { ...e, id: uid() }; delete x.box; addEntry(k, x); return x.id; });
    save(); closeSheet(); render(); toast(`${fmt(l.reduce((a, e) => a + e.kcal, 0))} kcal ${k > dayKey() ? 'geplant' : 'eingetragen'}`, () => { S.diary[k] = dayEntries(k).filter((e) => !ids.includes(e.id)); });
  },
});
// Eintrag auf einen anderen Tag schieben (Feld „Tag“ beim Bearbeiten)
const dayField = () => `<div><label>Tag</label><input type="date" name="day" value="${foodDate}" min="${addDays(foodDate, -60)}" max="${addDays(dayKey(), 7)}"></div>`;
function moveEntry(entry, k, to) {
  if (!to || to === k || to > addDays(dayKey(), 7)) return false;
  S.diary[k] = dayEntries(k).filter((x) => x.id !== entry.id); const was = entry.planned; addEntry(to, entry);
  save(); closeSheet(); render(); toast(`Verschoben auf ${fmtDay(to)}`, () => { S.diary[to] = dayEntries(to).filter((x) => x.id !== entry.id); if (was) entry.planned = true; else delete entry.planned; S.diary[k] = [...dayEntries(k), entry]; });
  return true;
}
