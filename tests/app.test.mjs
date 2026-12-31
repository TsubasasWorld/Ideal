// Automatische Tests der wichtigsten Abläufe – Start: `npm test`
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, openApp, closeAll, launch, baseState, ago, today } from './helpers.mjs';

const { devices } = createRequire(import.meta.url)('playwright');
let srv;
before(async () => { srv = await startServer(); });
after(async () => { await closeAll(); srv.server.close(); });

const noErrors = (page) => assert.deepEqual(page.errors, [], 'JavaScript-Fehler: ' + page.errors.join(' | '));
const evalS = (page, fn, arg) => page.evaluate(fn, arg);

// ---------------------------------------------------------------- Start & Profil
test('Erststart: Profil anlegen, Ziele werden berechnet', async () => {
  const p = await openApp(srv.url);
  await p.fill('input[name=age]', '32'); await p.fill('input[name=height]', '180'); await p.fill('input[name=weight]', '92');
  await p.click('form[data-form=profile] button.primary');
  await p.waitForSelector('.ring');
  const T = await evalS(p, () => targets());
  assert.ok(T.kcal > 1800 && T.kcal < 2800, 'kcal-Ziel plausibel: ' + T.kcal);
  assert.equal(T.protein, 184);
  noErrors(p);
});

test('App-Version wird im Profil angezeigt', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=settings]'); await p.click('[data-action=pf][data-id=info]');
  assert.match(await p.textContent('#sheet'), /App-Version \d{4}-\d{2}-\d{2}/);
  noErrors(p);
});

// ---------------------------------------------------------------- Essen
test('Lokale Suche mit österreichischen Begriffen (BLS geladen)', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('text=Essen eintragen');
  await p.waitForFunction(() => typeof BLS !== 'undefined' && BLS && BLS.length > 7000);
  await p.fill('#food-q', 'paradeiser'); await p.waitForTimeout(150);
  const titles = await p.$$eval('#food-results .title', (e) => e.map((x) => x.textContent));
  assert.ok(titles.some((t) => /Tomate/.test(t)), 'Paradeiser findet Tomate: ' + titles.slice(0, 4));
  noErrors(p);
});

test('Lebensmittel hinzufügen, Menge ändern, Summen stimmen', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('text=Essen eintragen'); await p.fill('#food-q', 'skyr'); await p.waitForTimeout(200);
  await p.click('#food-results [data-action=pick-food] >> nth=0');
  await p.fill('#amount-g', '300'); await p.click('text=Hinzufügen');
  const e = await evalS(p, () => dayEntries(dayKey())[0]);
  assert.equal(e.grams, 300); assert.ok(e.kcal > 150 && e.kcal < 250);
  noErrors(p);
});

test('Online-Treffer (simuliert) lässt sich hinzufügen', async () => {
  const hits = [{ code: '9999000011112', product_name: 'Testfaschiertes XY', brands: ['xx:Testhof'], serving_quantity: 200, nutriments: { 'energy-kcal_100g': 141, proteins_100g: 20, carbohydrates_100g: 0, fat_100g: 6 } }];
  const p = await openApp(srv.url, baseState(), { offHits: hits });
  await p.click('text=Essen eintragen'); await p.fill('#food-q', 'testfaschiertes xy'); await p.waitForTimeout(1800);
  await p.click('#food-results li:has-text("Testfaschiertes")');
  await p.fill('#amount-g', '300'); await p.click('text=Hinzufügen');
  const e = await evalS(p, () => dayEntries(dayKey())[0]);
  assert.equal(Math.round(e.kcal), 423);
  noErrors(p);
});

test('Texteingabe erkennt mehrere Lebensmittel', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('text=Essen eintragen'); await p.click('[data-action=text-add]');
  await p.fill('#sheet textarea', '2 Eier, 1 Semmel mit 20 g Butter');
  await p.click('form[data-form=tp-parse] button'); await p.waitForTimeout(1200);
  const names = await p.$$eval('#tp-preview li .title', (e) => e.map((x) => x.textContent));
  assert.ok(names[0].startsWith('Ei'), names.join(','));
  assert.equal(names.length, 3);
  noErrors(p);
});

test('Etikett-Text wird ausgelesen (Parser)', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => window.IdealOCR.parseNutrition('Brennwert 1046 kJ / 250 kcal\nFett 12,5 g\nKohlenhydrate 28 g\nEiweiß 6,4 g'));
  assert.deepEqual([r.kcal, r.f, r.c, r.p], [250, 12.5, 28, 6.4]);
  const y = await evalS(p, () => window.IdealOCR.parseNutrition('288 kcal 2,49 43,29 14,49\nKalorien Kohlenhydrate Eiweiß Fett\n240 Gramm'));
  assert.deepEqual([y.kcal, y.f, y.c, y.p], [120, 6, 1, 18], 'Screenshot-Format mit Umrechnung auf 100 g');
  noErrors(p);
});

test('Favoriten-Leiste: ein Tipp trägt die übliche Menge ein', async () => {
  const diary = {};
  for (const [i, g] of [[1, 150], [2, 170], [3, 150]]) diary[ago(i)] = [{ id: 'f' + i, foodId: 'b:Skyr natur', name: 'Skyr natur', n: { kcal: 63, p: 11, c: 4, f: 0.2 }, grams: g, meal: 'breakfast', kcal: 63 * g / 100, p: 11 * g / 100, c: 4, f: 0 }];
  const p = await openApp(srv.url, baseState({ diary }));
  await p.click('text=Essen eintragen');
  const chip = await p.textContent('.chip.fav');
  assert.match(chip, /Skyr natur.*150 g/);
  await p.click('.chip.fav');
  const e = await evalS(p, () => dayEntries(dayKey())[0]);
  assert.equal(e.grams, 150);
  noErrors(p);
});

test('Morgen vorplanen und am Tag bestätigen', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=food]'); await p.click('[data-action=day][data-d="1"]');
  assert.match(await p.textContent('.daynav'), /Morgen/);
  await p.click('[data-action=add-food][data-meal=lunch]'); await p.fill('#food-q', 'skyr'); await p.waitForTimeout(200);
  await p.click('#food-results [data-action=pick-food] >> nth=0'); await p.click('text=Hinzufügen'); await p.click('[data-action=add-done]');
  const planned = await evalS(p, () => dayEntries(addDays(dayKey(), 1))[0].planned);
  assert.equal(planned, true);
  // Am nächsten Tag: Uhr vorstellen und bestätigen
  await evalS(p, () => { const k = addDays(dayKey(), 1); S.diary[dayKey()] = S.diary[k].map((e) => ({ ...e })); delete S.diary[k]; save(); foodDate = dayKey(); view = 'today'; render(); });
  await p.click('.plan-hint [data-action=plan-confirm]');
  assert.equal(await evalS(p, () => dayEntries(dayKey()).some((e) => e.planned)), false);
  noErrors(p);
});

test('Mehrere Sachen hintereinander eintragen, ohne neu zu starten', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=food]');
  await p.click('[data-action=add-food][data-meal=breakfast]');
  for (const q of ['semmel', 'kochschinken', 'gurke']) {
    await p.fill('#food-q', q); await p.waitForTimeout(250);
    await p.click('#food-results [data-action=pick-food] >> nth=0'); await p.click('text=Hinzufügen');
    await p.waitForSelector('#food-q');                       // wieder im Suchfenster
  }
  assert.match(await p.textContent('.add-basket'), /3 eingetragen/);
  assert.equal(await evalS(p, () => dayEntries(dayKey()).filter((e) => e.meal === 'breakfast').length), 3);
  assert.equal(await p.inputValue('#food-q'), '');
  await p.click('[data-action=add-done]');
  assert.equal(await p.isHidden('#sheet-backdrop'), true);
  // nach dem Schließen startet eine neue, leere Runde
  await p.click('[data-action=add-food][data-meal=lunch]');
  assert.equal(await p.$('.add-basket'), null);
  noErrors(p);
});

test("Neue Listen: McDonald's pro Stück, Gasthaus-Gerichte, Produkte aus Deutschland offline", async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=food]');
  await p.click('[data-action=add-food][data-meal=lunch]');
  // McDonald's: Suche auch ohne Apostroph, Eingabe in Stück
  await p.fill('#food-q', 'mcdonalds big mac'); await p.waitForTimeout(250);
  assert.match(await p.textContent('#food-results [data-action=pick-food] >> nth=0'), /Big Mac/);
  assert.match(await p.textContent('#food-results [data-action=pick-food] >> nth=0'), /\/ Stück/);
  await p.click('#food-results [data-action=pick-food] >> nth=0');
  assert.match(await p.textContent('#sheet'), /Anzahl \(Stück\)/);
  await p.click('[data-action=set-grams][data-g="2"]');
  await p.click('text=Hinzufügen');
  const e = await evalS(p, () => dayEntries(dayKey()).find((x) => /Big Mac/.test(x.name)));
  assert.equal(e.grams, 200); assert.equal(Math.round(e.kcal), 2 * e.n.kcal); assert.equal(e.pp, true);
  // Gasthaus-Gericht mit Portion
  await p.fill('#food-q', 'schweinsbraten knödel'); await p.waitForTimeout(250);
  assert.match(await p.textContent('#food-results [data-action=pick-food] >> nth=0'), /Schweinsbraten/);
  await p.click('[data-action=add-done]');
  assert.match(await p.textContent('#main'), /2 Stk\./);
  // Produkt aus Deutschland per Barcode, ohne Internet
  await evalS(p, () => loadOffAt());
  assert.equal(await evalS(p, () => OFFAT_BY_CODE['9002975301558'] && OFFAT_BY_CODE['9002975301558'].name), 'Haribo Goldbears');
  assert.ok(await evalS(p, () => OFFAT.length > 40000));
  noErrors(p);
});

test('Supplement-Check: Aufräumen entfernt Unnötiges, Vorauswahl Basis/Optional/Nicht nötig', async () => {
  const st = baseState({ suppsV2: false });
  st.profile = { ...st.profile, kw: { start: ago(60) } };
  const p = await openApp(srv.url, st);
  const on = () => evalS(p, () => S.habits.filter((h) => h.active && h.cat === 'Supplemente').map((h) => h.id).sort());
  assert.ok((await on()).includes('carnitin'));
  assert.deepEqual(await evalS(p, () => [S.profile.kw || null, S.kwOld]), [null, { start: ago(60) }]);   // alter Modus ist aus, Daten bleiben
  await evalS(p, () => openSuppGuide());
  const txt = await p.textContent('#supp-guide');
  assert.match(txt, /Basis/); assert.match(txt, /Nicht nötig/); assert.match(txt, /L-Carnitin/);
  assert.match(txt, /5\.000 IE täglich ist hoch/);           // D3+K2-Dosis wird angemerkt
  // Vitamin B und der alte Kinderwunsch-Stack sind „nicht nötig“ → Aufräumen entfernt sie
  await p.click('[data-action=supp-cut]');
  assert.deepEqual((await on()).filter((id) => ['carnitin', 'q10', 'folat', 'selen'].includes(id)), []);
  assert.ok(!(await on()).includes('vitb'));
  // Kreatin hinzufügen
  await p.click('#supp-guide [data-action=supp-toggle][data-id=creatine]');
  assert.ok((await on()).includes('creatine'));
  assert.match(await p.textContent('#supp-guide'), /Kreatin nehme ich/);
  noErrors(p);
});

test("Beste Wahl unterwegs: McDonald's-Kombis und Gasthaus-Gerichte passend zu den restlichen kcal", async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('[data-action=suggest-open]'); await p.click('[data-action=suggest][data-place=mcd]');
  const rows = await p.$$eval('#suggest li .title', (e) => e.map((x) => x.textContent));
  assert.ok(rows.length >= 3, 'Vorschläge: ' + rows);
  assert.ok(!rows.some((r) => /McFlurry|Shake|Latte|Cappuccino/.test(r)), 'keine Desserts/Kaffees: ' + rows);
  await p.click('#suggest [data-action=suggest-add] >> nth=0');
  const es = await evalS(p, () => dayEntries(dayKey()).filter((e) => e.brand === "McDonald's"));
  assert.ok(es.length >= 1 && es.every((e) => e.pp && e.grams % 100 === 0));
  // Gasthaus: echte Gerichte als ganze Portion, passend zum Rest
  assert.ok(await p.$eval('#sheet-backdrop', (e) => e.hidden)); await p.click('[data-action=suggest-open]'); await p.click('[data-action=suggest][data-place=gasthaus]');
  const g = await p.$$eval('#suggest li', (e) => e.map((x) => x.textContent));
  assert.ok(g.length >= 3 && g.every((x) => /\d+ g ·/.test(x)), 'Gasthaus: ' + g.slice(0, 2));
  const left = await evalS(p, () => targets().kcal - dayTotals(dayKey()).kcal);
  const picks = await evalS(p, (k) => gasthausPicks(k).map((x) => x.kcal), left);
  assert.ok(picks.every((k) => k <= left + 120));
  noErrors(p);
});

test('Diät-Pause: Erhaltung statt Defizit, Eiweiß bleibt, Banner, vorzeitig beenden', async () => {
  const p = await openApp(srv.url, baseState());
  const before = await evalS(p, () => targets());
  await p.click('#nav [data-nav=settings]'); await p.click('[data-action=pf][data-id=diaet]');
  await p.click('#diet-break [data-action=break-len][data-d="14"]');
  assert.equal(await p.inputValue('#diet-break input[name=to]'), await evalS(p, () => addDays(dayKey(), 13)));
  await p.click('#diet-break button.block');
  const during = await evalS(p, () => targets());
  assert.equal(during.brk, true);
  assert.equal(during.kcal, Math.round(before.tdee / 10) * 10);
  assert.ok(during.kcal > before.kcal + 300);
  assert.equal(during.protein, before.protein);
  assert.match(await p.textContent('#diet-break'), /läuft/); await p.click('#sheet .close'); assert.match(await p.textContent('[data-action=pf][data-id=diaet]'), /bis /);
  await p.click('#nav [data-nav=today]');
  assert.match(await p.textContent('#main'), /Diät-Pause/);
  await p.click('[data-action=break-end]');
  assert.equal(await evalS(p, () => targets().kcal), before.kcal);
  assert.doesNotMatch(await p.textContent('#main'), /Erhaltung:/);
  noErrors(p);
});

test('Wochenkonto im Essen-Bereich: Extra-Tag einplanen verteilt kcal auf die anderen Tage', async () => {
  const p = await openApp(srv.url, baseState());
  const base = await evalS(p, () => targets().kcal);
  assert.equal(await p.$('#week-account'), null, 'nicht auf dem Dashboard');
  await p.click('#nav [data-nav=food]');
  await p.waitForSelector('#week-account');
  const future = await p.$$eval('#week-account [data-action=week-day]', (e) => e.map((x) => x.dataset.k));
  if (!future.length) return;                                   // Sonntag: keine Tage mehr übrig
  const day = future[future.length - 1];
  await p.click(`#week-account [data-action=week-day][data-k="${day}"]`);
  await p.click('#week-account [data-action=week-plan][data-v="500"]');
  const r = await evalS(p, (d) => {
    const a = weekAccount(); return { extra: targets(S.profile, currentWeight(), d).kcal, today: targets().kcal, sum: a.budget };
  }, day);
  assert.equal(r.extra, base + 500);
  assert.ok(r.today < base, 'heute weniger');
  assert.ok(Math.abs(r.sum - base * 7) <= 40, 'Wochensumme bleibt gleich: ' + r.sum + ' vs ' + base * 7);
  assert.match(await p.textContent('#week-account'), /\+500 kcal/);
  await p.click('[data-action=week-plan-del]');
  assert.equal(await evalS(p, () => targets().kcal), base);
  noErrors(p);
});

test('Wochenplan für 2 Personen: Einkauf doppelt, Tagebuch nur eigene Portion', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => {
    const vorher = JSON.stringify(S);   // beide Pläne vom selben Stand aus, sonst wechselt der Planer die Gerichte ab
    const one = (people) => { S = JSON.parse(vorher); S.planPrefs = { ...planPrefs(), people, start: 'tomorrow', days: 4 }; S.diary = {}; S.plan = makePlan(4); actions['plan-apply']();
      return { shop: S.plan.dishes.reduce((a, d) => a + d.rows.reduce((b, x) => b + x.total, 0), 0), g: dayEntries(addDays(dayKey(), 1)).reduce((a, e) => a + e.kcal, 0), n: S.plan.dishes.reduce((a, d) => a + d.portions, 0) }; };
    return [one(1), one(2)];
  });
  assert.deepEqual(r.map((x) => x.n), [8, 16]);
  assert.ok(r[1].shop > r[0].shop * 1.6 && r[1].shop < r[0].shop * 2.4, JSON.stringify(r));
  assert.ok(Math.abs(r[1].g - r[0].g) < r[0].g * 0.35, JSON.stringify(r));
  noErrors(p);
});

test('Essen eintragen: nachmittags zuerst die fehlende Mahlzeit, im Fenster umstellbar', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => {
    const real = mealNow; const k = dayKey(); const alt = addDays(k, -1); const add = (d, meal) => { S.diary[d] = [...(S.diary[d] || []), { id: uid(), name: 'X', meal, kcal: 100, p: 1, c: 1, f: 1, grams: 100 }]; };
    S.diary = {}; const out = []; mealNow = () => 'snack';
    out.push(mealStart(k)); add(k, 'breakfast'); out.push(mealStart(k)); add(k, 'lunch'); out.push(mealStart(k));
    mealNow = () => 'dinner'; out.push(mealStart(k)); mealNow = () => 'breakfast'; out.push(mealStart(k));
    out.push(mealStart(alt)); add(alt, 'breakfast'); add(alt, 'lunch'); out.push(mealStart(alt)); add(alt, 'dinner'); out.push(mealStart(alt));
    mealNow = real; S.diary = {}; render(); return out;
  });
  assert.deepEqual(r, ['breakfast', 'lunch', 'snack', 'dinner', 'breakfast', 'breakfast', 'dinner', 'snack']);
  await p.click('#nav [data-nav=food]'); await p.click('[data-action=add-food][data-meal=snack]');
  await p.fill('#food-q', 'topfen'); await p.click('#sheet [data-action=add-meal][data-id=breakfast]');
  assert.match(await p.textContent('#sheet h2'), /Frühstück/); assert.equal(await p.inputValue('#food-q'), 'topfen');
  assert.equal(await p.$eval('#sheet .chip.on', (e) => e.dataset.id), 'breakfast');
  assert.equal(await p.$$eval('#sheet [data-action=add-meal]', (l) => new Set(l.map((e) => Math.round(e.getBoundingClientRect().top))).size), 1);   // eine Zeile am iPhone
  await p.waitForTimeout(250); await p.click('#food-results li >> nth=0'); assert.equal(await p.inputValue('#sheet select[name=meal]'), 'breakfast');
  noErrors(p);
});

test('Häufigste: Zutaten aus Gerichten zählen nicht, Schrift sitzt in der Mitte', async () => {
  const p = await openApp(srv.url, baseState());
  const namen = await evalS(p, () => {
    S.diary = {}; const t = MEAL_TEMPLATES.find((x) => x.name === 'Plan: Taco-Nudeln (Box)'); gdMeal = 'lunch'; gdAdd(tplKey(t)); gdAdd(tplKey(t));
    const f = foodByName('Gouda'); [1, 2].forEach(() => addEntry(dayKey(), { id: uid(), foodId: f.id, name: f.name, n: f.n, grams: 20, meal: 'snack', ...macrosFor(f.n, 20) }));
    render(); return favorites().map((x) => x.food.name);
  });
  assert.deepEqual(namen, ['Gouda']);
  await p.click('#nav [data-nav=food]'); await p.click('[data-action=add-food][data-meal=snack]');
  const schief = await p.$eval('#sheet .chip.fav', (e) => { const r = document.createRange(); r.selectNodeContents(e.firstChild); const a = r.getBoundingClientRect(), b = e.getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2); });
  assert.ok(schief < 2, `${schief}`);
  noErrors(p);
});

test('Taco-Nudeln: eine Box mit einem Tipp eintragen, Käse mitgerechnet', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => {
    const t = MEAL_TEMPLATES.find((x) => x.name === 'Plan: Taco-Nudeln (Box)'); gdMeal = 'lunch'; gdAdd(tplKey(t));
    return { n: t.items.length, blatt: gdSheetMeal('lunch').includes('Taco-Nudeln (Box)'), l: dayEntries(dayKey()).map((e) => [e.name, e.kcal, e.p, e.meal]) };
  });
  assert.equal(r.l.length, r.n); assert.ok(r.blatt); assert.ok(r.l.every((x) => x[3] === 'lunch'));
  const kcal = r.l.reduce((a, x) => a + x[1], 0); const e = r.l.reduce((a, x) => a + x[2], 0);
  assert.ok(kcal > 640 && kcal < 670, `${kcal}`); assert.ok(e > 54 && e < 60, `${e}`);
  noErrors(p);
});

test('Schlankes Dashboard + Sonntags-Karte „diese Woche vs. letzte“', async () => {
  const day = (kcal, p) => [{ id: 'x' + kcal + p, name: 'Essen', meal: 'lunch', kcal, p, c: 100, f: 50 }];
  const diary = {}; for (let i = 1; i <= 14; i++) diary[ago(i)] = day(i <= 7 ? 2000 : 2300, i % 2 ? 190 : 120);
  const p = await openApp(srv.url, baseState({ diary, weights: Array.from({ length: 14 }, (_, i) => ({ date: ago(14 - i), kg: 93 - i * 0.1 })) }));
  // ohne Training: kein Morgen-Check, keine Trainingskarte; Details eingeklappt
  assert.equal(await p.$('.mc-row'), null);
  assert.doesNotMatch(await p.textContent('#main'), /Als Nächstes dran/);
  assert.doesNotMatch((await p.$$eval('#main .rows', (e) => e.map((x) => x.textContent))).join(), /Verbrauch|Bilanz/); await p.click('[data-action=weight-open]'); assert.match(await p.textContent('#sheet'), /Pro Woche.*Nächste Etappe.*Verbrauch.*Bilanz/s); await p.click('#sheet .close');
  assert.equal(await p.$('.supp-add'), null);                     // Hinzufügen erst über „Bearbeiten“
  // Wochen-Karte
  const html = await evalS(p, () => weekMiniCard());
  assert.match(html, /Ø kcal/); assert.match(html, /Tage Eiweiß/); assert.match(html, /Gewichtstrend/);
  const c = await evalS(p, () => weekCompare());
  assert.ok(c.now.n >= 1 && c.prev.n >= 5);
  noErrors(p);
});

test('Supplement-Check für alle: Ziel, Ernährung und Lebensphase ändern die Empfehlung', async () => {
  const st = baseState(); st.profile = { ...st.profile, sex: 'f', age: 31 };
  const p = await openApp(srv.url, st);
  const tierOf = (name) => evalS(p, (n) => { const c = suppContext(); const g = SUPP_GUIDE.find((x) => x.name === n); return g.tier(c); }, name);
  await evalS(p, () => openSuppGuide());
  assert.equal(await tierOf('Vitamin B12'), 'skip');
  await p.click('[data-action=sg-set][data-k=diet][data-v=vegan]');
  assert.equal(await tierOf('Vitamin B12'), 'basis');
  assert.match(await p.textContent('#supp-guide'), /Algenöl/);
  await p.click('[data-action=sg-set][data-k=phase][data-v=preg]');
  assert.equal(await tierOf('Folsäure'), 'basis');
  assert.equal(await tierOf('Jod'), 'basis');
  assert.equal(await tierOf('Kreatin'), 'skip');
  await p.click('[data-action=sg-set][data-k=phase][data-v=none]');
  await p.click('[data-action=sg-set][data-k=goal][data-v=build]');
  assert.equal(await tierOf('Kreatin'), 'basis');
  assert.equal(await tierOf('Folsäure'), 'skip');
  // neue Supplemente lassen sich direkt aufnehmen
  await p.click('#supp-guide [data-action=supp-toggle][data-id=b12]');
  assert.ok(await evalS(p, () => S.habits.find((h) => h.id === 'b12').active));
  noErrors(p);
});

test('„Heute“ anpassen: Vorlagen, Reihenfolge, An/Aus/Auto und Zeilen der Tageskarte', async () => {
  const p = await openApp(srv.url, baseState());
  const cards = () => p.$$eval('#main > .card h2, #main > .hero .ring', (e) => e.map((x) => x.textContent.trim().slice(0, 14)));
  await p.click('[data-action=dash-open]');
  await p.waitForSelector('.dash-list');
  // Vorlage Minimal: kein „Was soll ich essen?“, keine Gewohnheiten
  await p.click('[data-action=dash-preset][data-id=minimal]');
  let c = await cards();
  assert.ok(!c.some((x) => /Was soll/.test(x)) && !(await p.$('.suggest-row')) && !(await p.$('.habit-rows')), 'Minimal: ' + c);
  assert.equal(await p.$('.treat-row'), null);                              // Naschen-Zeile aus
  // Training immer zeigen, obwohl noch nie trainiert
  await p.click('.dash-list [data-action=dash-vis][data-id=training][data-v=on]');
  c = await cards();
  assert.ok(c.some((x) => /^Training/.test(x)), 'Training sichtbar: ' + c);
  // Supplemente ganz nach oben
  for (let i = 0; i < 3; i++) { const b = await p.$('.dash-list li[data-id=supps] [data-d="-1"]:not([disabled])'); if (b) await b.click(); }
  assert.equal(await evalS(p, () => dashOrder()[0]), 'supps');
  c = await cards(); assert.match(c[0], /Noch offen/); assert.ok(await p.$eval('#main .supp-fold', (e) => !!(e.compareDocumentPosition(document.querySelector('.ring')) & 4)));
  // Ziel-Zeile ausblenden, Details offen
  await p.click('#sheet label.switch:has(input[data-bind=dash-row][data-id=goal])');
  await p.click('#sheet label.switch:has(input[data-bind=dash-row][data-id=details])');
  assert.doesNotMatch(await p.textContent('#main'), /bis zum Ziel/);
  assert.match(await p.textContent('#main'), /Verbrauch.*Bilanz bisher/s);
  // zurücksetzen
  await p.click('[data-action=dash-reset]');
  assert.equal(await evalS(p, () => dashOrder()[0]), 'quote');
  assert.ok(await p.$('.treat-row'));
  noErrors(p);
});

test('Supplemente nach Einnahmezeit, Hinweise und Warnung bei Zink + Magnesium / Eisen + Kalzium', async () => {
  const p = await openApp(srv.url, baseState());
  await evalS(p, () => { for (const id of ['magnesium', 'iron', 'calcium']) S.habits.find((h) => h.id === id).active = true;
    S.habits.push({ id: 'h-zn', name: 'Zink', dose: '10 mg', type: 'check', cat: 'Supplemente', active: true, custom: true, time: 'bed' });
    S.habits.find((h) => h.id === 'calcium').time = 'morning'; save(); render(); });
  await p.click('.supp-fold > summary'); const txt = await p.textContent('#main');
  assert.match(txt, /Früh/); assert.match(txt, /Vor dem Schlafen/);
  assert.match(txt, /mit etwas Fett/);                                     // Vitamin D: Einnahmehinweis
  const warn = await p.$$eval('.supp-conflict', (e) => e.map((x) => x.textContent));
  assert.ok(warn.some((w) => /Eisen \+ Kalzium|Kalzium \+ Eisen/.test(w)), 'Eisen/Kalzium: ' + warn);
  assert.ok(warn.some((w) => /Zink \+ Magnesium|Magnesium \+ Zink/.test(w)), 'Zink/Magnesium: ' + warn);
  // Ein Tipp trennt sie, bis keine Warnung mehr übrig ist
  for (let i = 0; i < 5 && await p.$('.supp-conflict [data-action=supp-move]'); i++) await p.click('.supp-conflict [data-action=supp-move] >> nth=0');
  assert.equal(await p.$('.supp-conflict'), null);
  assert.equal(await evalS(p, () => suppConflicts().length), 0);
  // Zeit selbst ändern (Bearbeiten-Modus)
  await p.click('[data-action=supp-edit]');
  await p.selectOption('select[data-id=creatine], select.supp-time >> nth=0', 'evening');
  noErrors(p);
});

test('Supplement-Rhythmus: jeden 2. Tag, Wochentage, bei Bedarf; Dosis-Warnung', async () => {
  const p = await openApp(srv.url, baseState());
  await evalS(p, () => { S.habits.push({ id: 'h-zn', name: 'Zink', dose: '25 mg', type: 'check', cat: 'Supplemente', active: true, custom: true }); save(); render(); });
  // 25 mg täglich → Hinweis (Kupfer), 50 mg → Warnung, 5.000 IE Vitamin D täglich → Warnung
  assert.match(await p.textContent('#main'), /Kupfer/);
  assert.equal(await evalS(p, () => doseCheck({ ...S.habits.find((x) => x.id === 'h-zn'), dose: '50 mg' }).level), 'warn');
  assert.equal(await evalS(p, () => doseCheck({ id: 'vitd', name: 'Vitamin D', dose: '5.000 IE' }).level), 'warn');
  assert.equal(await evalS(p, () => doseCheck({ id: 'vitd', name: 'Vitamin D', dose: '1.000 IE' })), null);
  // eigene Grenze hat Vorrang
  assert.equal(await evalS(p, () => doseCheck({ id: 'vitd', name: 'Vitamin D', dose: '5.000 IE', ul: 6000 }).level), 'ok');
  assert.equal(await evalS(p, () => parseDose('5.000 IE', 'vitd')), 125);
  assert.equal(await evalS(p, () => parseDose('1,5 mg', 'zinc')), 1.5);
  // im Sheet auf „Jeden 2. Tag“ ab morgen stellen
  await p.click('.supp-fold > summary'); 
  await p.click('[data-action=supp-edit]');
  await p.click('[data-action=supp-cfg][data-id=h-zn]');
  await p.selectOption('#sheet select[name=rhythm]', '2');
  assert.equal(await p.isVisible('#sheet input[name=start]'), true);
  await p.fill('#sheet input[name=start]', await evalS(p, () => addDays(dayKey(), 1)));
  await p.click('#sheet button.primary');
  const h = await evalS(p, () => S.habits.find((x) => x.id === 'h-zn'));
  assert.equal(h.every, 2);
  assert.equal(await evalS(p, () => doseCheck(S.habits.find((x) => x.id === 'h-zn')).ok), true);   // im Schnitt 12,5 mg
  await p.click('[data-action=supp-edit]');
  const txt = await p.textContent('#main');
  assert.doesNotMatch(txt, /Kupfer senken/);
  assert.match(txt, /Zink · wieder morgen/);
  assert.equal(await evalS(p, () => suppDue(S.habits.find((x) => x.id === 'h-zn'), addDays(dayKey(), 3))), true);
  // Ruhetage brechen die Serie nicht
  await evalS(p, () => { const z = S.habits.find((x) => x.id === 'h-zn'); z.start = addDays(dayKey(), -4);
    for (const d of [-4, -2]) { const k = addDays(dayKey(), d); S.habitLog[k] = { ...(S.habitLog[k] || {}), 'h-zn': true }; } save(); });
  assert.equal(await evalS(p, () => habitStreak(S.habits.find((x) => x.id === 'h-zn'))), 2);
  // bestimmte Wochentage + bei Bedarf
  await evalS(p, () => { const z = S.habits.find((x) => x.id === 'h-zn'); delete z.every; z.days = [(keyToDate(dayKey()).getDay() + 6) % 7]; render(); });
  assert.equal(await evalS(p, () => dueSupps(dayKey()).some((x) => x.id === 'h-zn')), true);
  await evalS(p, () => { const z = S.habits.find((x) => x.id === 'h-zn'); delete z.days; z.need = true; render(); });
  assert.equal(await evalS(p, () => dueSupps(dayKey()).some((x) => x.id === 'h-zn')), false);
  assert.match(await p.textContent('#main'), /bei Bedarf/);
  noErrors(p);
});

test('Blutwerte, Vorrat, Eiweiß pro Mahlzeit, Tempo-Check, Supplemente in der Wochenkarte', async () => {
  const p = await openApp(srv.url, baseState());
  await evalS(p, () => { S.habits.push({ id: 'h-zn', name: 'Zink', dose: '25 mg', type: 'check', cat: 'Supplemente', active: true, custom: true }); save(); render(); });
  // 1. Blutwerte: Kupfer fällig wegen Zink → eintragen in µmol/l, Hinweis verschwindet
  assert.ok(await evalS(p, () => labDue().some((d) => d.k === 'copper')));
  await p.click('.supp-fold > summary'); await p.click('.lab-due');
  await p.fill('#sheet input[name=copper]', '15'); await p.selectOption('#sheet select[name=copper_u]', '1');
  await p.fill('#sheet input[name=vitd]', '120'); await p.selectOption('#sheet select[name=vitd_u]', '1');   // nmol/l → 48 ng/ml
  await p.click('#sheet button.primary');
  const lab = await evalS(p, () => S.labs[0].vals);
  assert.equal(lab.copper, 95.3); assert.equal(lab.vitd, 48);
  assert.equal(await evalS(p, () => labDue().some((d) => d.k === 'copper')), false);
  // Vitamin D 5.000 IE: Blutwert 48 ng/ml passt → keine Warnung mehr
  assert.equal(await evalS(p, () => doseCheck({ id: 'vitd', name: 'Vitamin D', dose: '5.000 IE' }).level), 'ok');
  await evalS(p, () => { S.labs[0].vals.vitd = 110; render(); });
  assert.ok(await evalS(p, () => labAdvice().some((a) => a.k === 'vitd' && a.act)));
  await p.click('#sheet .close');
  // 2. Vorrat: 5 Stück, täglich → Nachkauf-Hinweis, Nachgekauft +120
  await p.click('[data-action=supp-edit]'); await p.click('[data-action=supp-cfg][data-id=h-zn]');
  await p.click('#sheet .stock-box summary'); await p.fill('#sheet input[name=pack]', '120'); await p.fill('#sheet input[name=stock]', '5'); await p.fill('#sheet input[name=price]', '12,90');
  await p.click('#sheet button.primary');
  assert.match(await p.textContent('#main'), /pro Monat/);
  await p.click('[data-action=supp-edit]');
  assert.match(await p.textContent('.stock-low'), /Zink.*noch 5 Stück/);
  await p.click('[data-action=habit][data-id=h-zn]');
  assert.equal(await evalS(p, () => stockLeft(S.habits.find((x) => x.id === 'h-zn'))), 4);
  await p.click('[data-action=stock-refill]');
  assert.equal(await evalS(p, () => stockLeft(S.habits.find((x) => x.id === 'h-zn'))), 124);
  assert.equal(await p.$('.stock-low'), null);
  // 3. Eiweiß pro Mahlzeit
  await evalS(p, () => { S.diary[dayKey()] = [{ id: 'e1', meal: 'breakfast', name: 'Semmel', kcal: 300, p: 8, c: 50, f: 5, grams: 100 },
    { id: 'e2', meal: 'lunch', name: 'Hühnerbrust', kcal: 400, p: 45, c: 10, f: 8, grams: 200 }]; save(); });
  await p.click('[data-nav=food]');
  const ft = await p.textContent('#main');
  assert.match(ft, /8 g Eiweiß – für die Muskeln \d+ g pro Mahlzeit/);
  assert.match(ft, /1 von 2/);
  // 4. Tempo-Check: 3 % in 2 Wochen → Banner, +kcal übernehmen
  await evalS(p, () => { S.weights = Array.from({ length: 40 }, (_, i) => ({ date: addDays(dayKey(), -39 + i), kg: 95 - i * 0.2 })); save(); });
  assert.equal(await evalS(p, () => tempoCheck().level), 'fast');
  await p.click('[data-nav=today]');
  const before = await evalS(p, () => targets().kcal);
  await p.click('[data-action=tempo-accept]');
  assert.ok(await evalS(p, () => targets().kcal) > before);
  assert.equal(await p.$('.tempo-card'), null);
  // 5. Wochenkarte mit Supplementen
  assert.match(await evalS(p, () => suppWeekLine(weekStart(), addDays(weekStart(), 6))), /Zink 1\/1/);
  noErrors(p);
});

test('Sattmacher: Hinweis in der Suche und Erklärung beim Antippen', async () => {
  const p = await openApp(srv.url, baseState());
  await p.evaluate(() => loadBls()); await p.waitForFunction(() => typeof BLS !== 'undefined' && BLS && BLS.length);
  const lv = (q) => evalS(p, (q) => { const x = satiety(localMatches(q)[0]); return x && x.level; }, q);
  assert.equal(await lv('skyr'), 'good'); assert.equal(await lv('brokkoli'), 'good'); assert.equal(await lv('gemüsesuppe'), 'good');
  assert.equal(await lv('orangensaft'), 'bad'); assert.equal(await lv('milchschokolade'), 'bad');
  assert.equal(await lv('cola zero'), null);
  await p.click('text=Essen eintragen'); await p.fill('#food-q', 'skyr'); await p.waitForTimeout(250);
  assert.ok(await p.$('#food-results .sat.good'));
  await p.click('#food-results [data-action=pick-food] >> nth=0');
  assert.match(await p.textContent('#sheet'), /Sattmacher.*viel Eiweiß/);
  noErrors(p);
});

test('Tempo: „Heute“ und „Verlauf“ bleiben mit einem Jahr Daten flott', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => {
    for (let i = 0; i < 365; i++) { const k = addDays(dayKey(), -i);
      S.diary[k] = Array.from({ length: 6 }, (_, j) => ({ id: k + j, meal: MEALS[j % 4][0], name: 'Essen ' + j, kcal: 350, p: 25, c: 30, f: 12, grams: 150 }));
      S.habitLog[k] = Object.fromEntries(S.habits.map((h) => [h.id, true])); S.weights.push({ date: k, kg: 90 - i * 0.03 }); }
    save();
    const a = weightTrend(); const same = a === weightTrend(); S.weights.push({ date: addDays(dayKey(), 1), kg: 80 }); const fresh = a !== weightTrend(); S.weights.pop(); save();
    const t = (v) => { view = v; render(); const x = performance.now(); for (let i = 0; i < 3; i++) render(); return (performance.now() - x) / 3; };
    return { same, fresh, today: t('today'), progress: t('progress'), dst: daysBetween('2026-03-28', '2026-03-30') };
  });
  assert.ok(r.same && r.fresh, 'Gewichtstrend-Zwischenspeicher');
  assert.equal(r.dst, 2);                                       // Sommerzeit-Umstellung zählt richtig
  assert.ok(r.today < 120, 'Heute: ' + r.today + ' ms'); assert.ok(r.progress < 150, 'Verlauf: ' + r.progress + ' ms');
  noErrors(p);
});

test('Wochenplaner: Plan erstellen und eintragen, alter Plan trägt nichts rückwirkend ein', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=food]'); await p.click('[data-action=plan-open]');
  await p.click('[data-action=plan-make][data-v=new]');
  await p.click('[data-action=plan-apply]');
  assert.ok(await evalS(p, () => plannedFromToday().n) > 0);
  assert.ok(await evalS(p, () => S.shop.items.length) > 0);
  // Plan, der vor 3 Tagen begonnen hat: Vergangenes bleibt leer, heute ist „geplant“ und nicht „gegessen“
  const r = await evalS(p, () => { S.diary = {}; S.plan = makePlan(5); S.plan.sunday = addDays(dayKey(), -3); actions['plan-apply']();
    return { past: Object.keys(S.diary).filter((k) => k < dayKey()).length, eaten: dayEntries(dayKey()).filter((e) => !e.planned).length, today: plannedOf(dayKey()).length }; });
  assert.equal(r.past, 0); assert.equal(r.eaten, 0); assert.ok(r.today > 0);
  // ganz abgelaufen → Hinweis statt Einträge
  assert.equal(await evalS(p, () => { S.diary = {}; S.plan.sunday = addDays(dayKey(), -20); actions['plan-apply'](); return Object.keys(S.diary).length; }), 0);
  noErrors(p);
});

test('Gerichte: Reiter und Dialog tragen feste Portionen ein, geplante lassen sich entfernen', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=dishes]');
  await p.click('[data-action=gd-meal][data-v=lunch]'); await p.click('.gd-filter summary'); await p.click('[data-action=gd-port][data-v="2"]');
  await p.click('[data-action=gd-add] >> nth=0');
  assert.ok(await evalS(p, () => dayEntries(dayKey()).filter((e) => e.meal === 'lunch').reduce((a, e) => a + e.kcal, 0)) > 500);
  await p.click('#nav [data-nav=food]'); await p.click('[data-action=add-food][data-meal=dinner]');
  await p.click('[data-action=gd-add-sheet] >> nth=0');
  assert.ok(await evalS(p, () => dayEntries(dayKey()).some((e) => e.meal === 'dinner')));
  const n = await evalS(p, () => { addEntry(addDays(dayKey(), 1), { id: 'pl', meal: 'lunch', name: 'x', kcal: 1, p: 0, c: 0, f: 0 }); const before = dayEntries(dayKey()).length; actions['plan-clear'](); return [plannedFromToday().n, dayEntries(dayKey()).length - before]; });
  assert.deepEqual(n, [0, 0]);                                  // Gegessenes bleibt
  noErrors(p);
});

test('Rechenfehler vom 21.12.: Ziele, Quoten, Mikronährstoffe, Vorrat', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => {
    const out = {}; const sel = S.habits.find((h) => h.id === 'selen'); const y = addDays(dayKey(), -1);
    // Extra-Tag heute verändert weder das dauerhafte Ziel noch die Gewohnheit von gestern
    const base = targets().kcal; const q = { id: 'q', type: 'auto', auto: 'kcal' };
    S.diary[y] = [{ id: 'x', meal: 'lunch', kcal: base, p: 10, c: 0, f: 0, name: 'x' }];
    S.weekPlan = { ws: weekStart(), day: dayKey(), extra: 1500, from: dayKey() };
    out.gestern = habitDone(q, y);
    const el = document.createElement('i'); el.dataset.add = 100; actions['tempo-accept'](el); S.weekPlan = null; out.plus = targets().kcal - base; S.profile.kcalOverride = null;
    // kein Tempo-Hinweis in der Diät-Pause
    S.tempoSkip = null; S.weights = Array.from({ length: 40 }, (_, i) => ({ date: addDays(dayKey(), -39 + i), kg: 95 - i * 0.2 })); save();
    out.vor = !!tempoBanner(); S.dietBreaks = [{ from: dayKey(), to: dayKey() }]; out.pause = !!tempoBanner(); S.dietBreaks = [];
    // eingetragene Dosis zählt, auch bei eigenen Supplementen
    S.habits.push({ id: 'h-zn', name: 'Zink', dose: '25 mg', type: 'check', cat: 'Supplemente', active: true }); sel.dose = '50 µg';
    setHabit(sel, dayKey(), true); setHabit(S.habits.at(-1), dayKey(), true); out.micro = microTotals(dayKey()).supp;
    // jeden 2. Tag lückenlos genommen = 100 %
    S.habits.forEach((h) => { h.active = h === sel; }); sel.every = 2; sel.start = addDays(dayKey(), -28);
    for (let i = 0; i <= 28; i += 2) setHabit(sel, addDays(dayKey(), -i), true);
    const d = document.createElement('div'); d.innerHTML = habitHistory(); out.quote = d.querySelector('.hrow .muted').textContent;
    sel.per = 0.5; sel.stock = 4.5; sel.stockDate = addDays(dayKey(), 1); openSuppCfg('selen'); return out;
  });
  assert.equal(r.gestern, true); assert.equal(r.plus, 100); assert.deepEqual([r.vor, r.pause], [true, false]);
  assert.deepEqual(r.micro, { se: 50, zn: 25 }); assert.match(r.quote, /100 %/);
  // „Wochentage“ ohne Auswahl lässt alles unverändert; halbe Stück bleiben erhalten
  await p.selectOption('#sheet select[name=rhythm]', 'days'); await p.click('#sheet button.primary');
  assert.equal(await evalS(p, () => S.habits.find((h) => h.id === 'selen').every), 2);
  await p.selectOption('#sheet select[name=rhythm]', '2'); await p.click('#sheet button.primary');
  assert.equal(await evalS(p, () => S.habits.find((h) => h.id === 'selen').stock), 4.5);
  noErrors(p);
});

test('Lebensmittel-Index: gleiche Treffer wie die volle Liste, Vitamin-D-Entwarnung hat eine Grenze', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=food]'); await p.click('[data-action=add-food] >> nth=0'); await p.fill('#food-q', 'semmel');
  await p.waitForFunction(() => BLS && OFFAT);
  assert.equal(await evalS(p, () => { const all = allFoods(); let bad = 0;
    for (let i = 0; i < all.length; i += 997) { if (getFood(all[i].id) !== all.find((f) => f.id === all[i].id)) bad++; if (!foodByName(all[i].name)) bad++; }
    return bad; }), 0);
  assert.deepEqual(await evalS(p, () => { S.labs = [{ date: dayKey(), vals: { vitd: 45 } }]; const h = { id: 'vitd', name: 'Vitamin D', active: true };
    return ['5000 IE', '20000 IE'].map((dose) => doseCheck({ ...h, dose }).level); }), ['ok', 'warn']);
  noErrors(p);
});

// ---------------------------------------------------------------- Naschen
test('Nasch-Budget: Süßes wird erkannt und gezählt, Heißhunger-Knopf läuft', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('text=Essen eintragen'); await p.fill('#food-q', 'gummibärchen'); await p.waitForTimeout(250);
  await p.click('#food-results [data-action=pick-food] >> nth=0');
  assert.equal(await p.isChecked('input[name=treat]'), true);
  await p.fill('#amount-g', '44'); await p.click('text=Hinzufügen');
  await p.click('[data-action=add-done]');      // Nasch-Frage kommt erst nach „Fertig“
  await p.click('[data-action=trigger][data-id=tv]');
  assert.ok(await evalS(p, () => treatKcal(dayKey())) > 100);
  await p.click('[data-action=treat-open]'); await p.click('#sheet [data-action=sos]');
  await p.waitForFunction(() => /\d:\d\d/.test(document.querySelector('#sos-left')?.textContent || ''));
  await p.click('[data-action=sos-done][data-outcome=resisted]');
  assert.equal(await evalS(p, () => S.cravings.filter((c) => c.outcome === 'resisted').length), 1);
  noErrors(p);
});

// ---------------------------------------------------------------- Gewohnheiten & Supplemente
test('Supplemente abhaken, hinzufügen, entfernen; Serien zählen', async () => {
  const p = await openApp(srv.url, baseState({ habitLog: { [ago(1)]: { selen: true }, [ago(2)]: { selen: true } } }));
  assert.equal(await p.isVisible('.supps'), false); await p.click('.supp-fold > summary'); await p.click('.supps li:has-text("Selen") .title');
  assert.equal(await evalS(p, () => habitStreak(S.habits.find((h) => h.id === 'selen'))), 3);
  await p.click('[data-action=supp-edit]');
  await p.fill('.supp-add input[name=name]', 'Zink'); await p.click('.supp-add button');
  assert.ok((await p.$$eval('.supps .title', (e) => e.map((x) => x.textContent))).includes('Zink'));
  await p.click('.supps li:has-text("Zink") [data-action=supp-remove]');
  assert.ok(!(await p.$$eval('.supps .title', (e) => e.map((x) => x.textContent))).includes('Zink'));
  noErrors(p);
});

test('Krankheitsmodus unterbricht keine Serie', async () => {
  const p = await openApp(srv.url, baseState({ habitLog: { [ago(3)]: { noalcohol: true }, [ago(4)]: { noalcohol: true } }, pauses: [{ from: ago(2), to: ago(1), type: 'sick' }] }));
  assert.equal(await evalS(p, () => habitStreak(S.habits.find((h) => h.id === 'noalcohol'))), 2);
  noErrors(p);
});

test('Schritte aus der Zwischenablage erhöhen den Verbrauch', async () => {
  const p = await openApp(srv.url, baseState());
  const before = await evalS(p, () => dayExpenditure(dayKey()).kcal);
  await evalS(p, () => navigator.clipboard.writeText('11843'));
  await p.click('.steps-btn'); await p.click('#sheet details summary'); await p.click('#sheet [data-action=steps-paste]');
  await p.waitForFunction(() => stepsOf(dayKey()) > 0);
  assert.equal(await evalS(p, () => stepsOf(dayKey())), 11843);
  assert.ok(await evalS(p, () => dayExpenditure(dayKey()).kcal) > before);
  noErrors(p);
});

// ---------------------------------------------------------------- Training
function workoutHistory() {
  const ex = (name, kg, r) => ({ name, sets: [0, 1, 2].map(() => ({ kg, reps: r, done: true })) });
  return [{ id: 'w1', planId: 'p-a', name: 'A', date: ago(3), duration: 3e6, volume: 3000, exercises: [ex('Kniebeuge', 100, 7), ex('Bankdrücken', 75, 8), ex('Rudern am Kabel', 50, 9)] }];
}

// Training über „Meine Pläne“ starten, wie am Handy
const startPlan = async (p, id = 'p-a') => { await p.click('[data-action=tr-go][data-v=plaene]'); await p.click(`[data-action=tr-plan][data-id="${id}"]`); await p.click('#sheet [data-action=start-workout]'); };
const satzFertig = '#main .primary[data-action=toggle-set]';

test('Training: Steigerungsvorschlag, Rekord, Satz-Anpassung', async () => {
  const p = await openApp(srv.url, baseState({ workouts: workoutHistory() }));
  await p.click('#nav [data-nav=training]'); await startPlan(p);
  const sug = await evalS(p, () => S.active.exercises.find((e) => e.name === 'Bankdrücken').sug);
  assert.equal(sug.kg, 77.5, 'nach 3×8 bei 6–8 → +2,5 kg');
  const bi = await evalS(p, () => S.active.exercises.findIndex((e) => e.name === 'Bankdrücken'));
  await p.click('[data-action=tr-list]'); await p.click(`[data-action=tr-ex][data-ex="${bi}"]`);
  await p.fill(`input[data-ex="${bi}"][data-set="0"][data-field=reps]`, '11');
  await p.click(satzFertig);
  assert.match(await p.textContent('#toast'), /Rekord/);
  assert.equal(await evalS(p, (i) => S.active.exercises[i].sets[1].kg, bi), 80, 'zu leicht → nächster Satz schwerer');
  noErrors(p);
});

test('Training: Supersatz ohne Pause, Drop-Satz, Pause pro Übung, Zeit-Übung', async () => {
  const p = await openApp(srv.url, baseState({ workouts: workoutHistory() }));
  await p.click('#nav [data-nav=training]'); await startPlan(p);
  assert.equal(await evalS(p, () => restFor(S.active.exercises[0])), 150, 'Kniebeuge 2:30 Pause');
  await p.click('[data-action=ex-tools]'); await p.click('[data-action=toggle-ss][data-ex="0"]');
  await p.click(satzFertig);
  assert.equal(await p.$('.tr-pause'), null, 'nach A direkt zu B'); assert.equal(await evalS(p, () => S.active.cur), 1);
  await p.click(satzFertig);
  assert.equal(await p.isVisible('.tr-pause'), true, 'nach B Pause'); assert.equal(await evalS(p, () => S.active.cur), 0, 'danach wieder A'); assert.equal(await p.isVisible('#timer'), false, 'nur eine Uhr');
  await p.click('[data-action=timer-stop]');
  await p.click('[data-action=tr-ex][data-ex="1"]'); await p.click('[data-action=ex-tools]'); await p.click('[data-action=add-drop][data-ex="1"]');
  assert.equal(await evalS(p, () => S.active.exercises[1].sets.at(-1).drop), true);
  const plank = await evalS(p, () => exKind('Plank', '45 s'));
  assert.equal(plank.timed, true);
  noErrors(p);
});

test('Training abschließen: Verlauf, Muskelkarte, relative Kraft', async () => {
  const p = await openApp(srv.url, baseState({ workouts: workoutHistory() }));
  await p.click('#nav [data-nav=training]'); await startPlan(p);
  await p.click(satzFertig); await p.click('[data-action=timer-stop]');
  await p.click('[data-action=finish-workout]');
  assert.equal(await evalS(p, () => S.workouts.length), 2);
  await p.click('[data-action=tr-go][data-v=rueck]'); await p.waitForSelector('svg.body path');
  assert.ok(await p.$$eval('svg.body path', (e) => e.length) > 100, 'Körper-Grafik geladen');
  await p.click('#nav [data-nav=progress]');
  assert.match(await p.textContent('#main'), /× KG/);
  noErrors(p);
});

test('Laufendes Training: Satz für Satz, Pause, ausbessern, Gewicht geht mit, bis zum Ende', async () => {
  const p = await openApp(srv.url, baseState({ workouts: workoutHistory() })); await p.click('#nav [data-nav=training]'); await startPlan(p);
  assert.equal(await p.$$eval('#main .primary', (l) => l.length), 1, 'ein gelber Knopf'); assert.match(await p.textContent('#main'), /Übung 1 von 6.*Kniebeuge.*Satz 1 von 3/s);
  const kg = await evalS(p, () => num(S.active.exercises[0].sets[0].kg)); await p.click('[data-action=tr-step][data-f=kg][data-d="1"]'); await p.click('[data-action=tr-step][data-f=reps][data-d="-1"]'); await p.click(satzFertig);
  assert.deepEqual(await evalS(p, () => S.active.exercises[0].sets.map((s) => num(s.kg))), [kg + 2.5, kg + 2.5, kg + 2.5], 'die nächsten Sätze nehmen das neue Gewicht');
  assert.match(await p.textContent('.tr-pause'), /2:(30|29).*Kniebeuge.*Satz 1.*Dann Satz 2 von 3/s); await p.click('[data-action=timer-add]'); assert.match(await p.textContent('.tr-uhr'), /2:4/);
  // ausbessern, ohne dass die Pause verloren geht
  await p.click('[data-action=tr-edit]'); await p.fill('[data-field=reps]', '5'); await p.click('[data-action=tr-edit-ok]'); assert.equal(await evalS(p, () => num(S.active.exercises[0].sets[0].reps)), 5); assert.ok(await p.$('.tr-pause'));
  // andere Übung ansehen: die Pause läuft im Kopf weiter; am Ende geht es von selbst zum Satz
  await p.click('[data-action=tr-list]'); assert.match(await p.textContent('.tr-hp'), /Pause 2:/); await p.click('[data-action=tr-ex][data-ex="0"]'); assert.match(await p.textContent('#main'), /Satz 2 von 3/);
  await p.click(satzFertig); await evalS(p, () => { timerEnd = Date.now() - 8000; tickTimer(); }); assert.equal(await p.$('.tr-pause'), null); assert.match(await p.textContent('#main'), /Satz 3 von 3/);
  await p.click(satzFertig); assert.match(await p.textContent('#main'), /Kniebeuge fertig.*Wie war’s.*Als Nächstes.*Bankdrücken/s); await p.click('[data-action=set-feel][data-v=good]'); assert.equal(await evalS(p, () => S.active.exercises[0].feel), 'good');
  // Neuladen: gleiche Stelle; Übung überspringen, danach wird sie wieder angeboten
  await p.reload(); await p.click('#nav [data-nav=training]'); assert.match(await p.textContent('#main'), /Kniebeuge fertig/); await p.click('#main .primary'); assert.match(await p.textContent('#main'), /Übung 2 von 6/); await p.click('.tr-nav button:last-child'); assert.match(await p.textContent('#main'), /Übung 3 von 6/);
  let g = 0; while (g++ < 60 && await p.$(satzFertig)) { const vor = await evalS(p, () => S.active.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)); for (const f of await p.$$('#main input[data-bind=set]')) if (!(await f.inputValue())) await f.fill('10'); await p.click(satzFertig); assert.equal(await evalS(p, () => S.active.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)), vor + 1); if (await p.$('.tr-pause')) await p.click('[data-action=timer-stop]'); else if (await p.$('#main .primary[data-action=tr-ex]')) await p.click('#main .primary'); }
  assert.match(await p.textContent('#main'), /Alle Übungen geschafft/); await p.click('#main .primary'); assert.equal(await evalS(p, () => S.workouts.length), 2); assert.equal(await evalS(p, () => S.workouts.at(-1).exercises.length), 6); assert.match(await p.textContent('#coach'), /Für heute fertig/); assert.equal(await evalS(p, () => JSON.stringify(S.workouts).includes('k0')), false); noErrors(p);
});

test('Laufendes Training: freies Training, Mehr, alte Stände, kleines Handy ohne seitliches Rutschen', async () => {
  const p = await openApp(srv.url, baseState({ workouts: workoutHistory() })); await p.setViewportSize({ width: 320, height: 568 }); await p.click('#nav [data-nav=training]');
  const breit = () => p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('#main button, #main input')].filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => b.outerHTML.slice(0, 90))]); const ok = async (w) => assert.deepEqual(await breit(), [true, []], w);
  await ok('Start'); for (const v of ['andere', 'plaene', 'rueck']) { await p.click(`[data-action=tr-go][data-v=${v}]`); await ok(v); await p.click('.tr-sub button'); }
  await p.click('[data-action=tr-go][data-v=andere]'); await p.click('#main [data-action=start-workout][data-id=""]'); assert.match(await p.textContent('#main'), /Such dir die erste Übung aus/); await evalS(p, () => { S.active.exercises.push(newExercise('Klimmzüge', 2, '6–8'), newExercise('Plank', 2, '45 s'), newExercise('Schrägbankdrücken mit Kurzhanteln', 2, '8–10')); save(); render(); }); await ok('Klimmzüge');
  await p.click('[data-action=tr-kg]'); assert.ok(await p.$('[data-field=kg]')); await ok('Zusatzgewicht'); await p.fill('[data-field=reps]', '8'); await p.click('#main .primary'); await ok('Pause');
  await p.click('.tr-pause [data-action=ex-tools]'); await p.click('[data-action=add-set]'); assert.equal(await evalS(p, () => S.active.exercises[0].sets.length), 3); await evalS(p, () => stopTimer()); await p.click('[data-action=ex-tools]'); await p.click('#sheet [data-action=remove-ex]'); assert.equal(await evalS(p, () => S.active.exercises[0].name), 'Plank'); await ok('Plank');
  await p.click('.tr-nav button:last-child'); await ok('langer Name'); await p.click('[data-action=tr-list]'); await ok('Liste');
  // Training, das vor der Umstellung begonnen wurde: ohne gemerkte Übung bei der ersten offenen weitermachen
  await evalS(p, () => { trAll = false; delete S.active.cur; S.active.exercises[0].sets.forEach((s) => { s.reps = 40; s.done = true; }); render(); }); assert.match(await p.textContent('#main'), /Übung 2 von 2/); noErrors(p);
});

// Einheiten einer Übung im Abstand von drei Tagen, danach der Vorschlag für das nächste Training
const vorschlag = (p, name, target, list, opt = {}) => evalS(p, ([n, t, l, o]) => {
  S.workouts = l.map((sets, i) => ({ id: 'v' + i, planId: null, name: 'x', date: addDays(dayKey(), -(l.length - i) * 3 - (o.vor || 0)), duration: 1, volume: 0, ...(o.deload === i ? { deload: true } : {}),
    exercises: [{ name: n, target: t, sets: sets.map(([kg, reps, done = true]) => ({ kg, reps, done })) }] }));
  const e = newExercise(n, 3, t); return { stalled: e.stalled, kg: e.sug.kg, reps: e.sug.reps, next: e.sug.next || null };
}, [name, target, list, opt]);
const x3 = (kg, r) => [[kg, r], [kg, r], [kg, r]];

test('Training: Vorschläge bei vielen Wiederholungen, Körpergewicht, Unterstützung, Pause und Entlastung', async () => {
  const p = await openApp(srv.url, baseState());
  assert.deepEqual(await vorschlag(p, 'Seitheben', '12–15', [12, 13, 14, 15].map((r) => x3(8, r))), { stalled: false, kg: 9, reps: 12, next: null });
  assert.equal((await vorschlag(p, 'Liegestütz', '6–20', [8, 10, 12, 14].map((r) => x3(0, r)))).stalled, false);
  assert.equal((await vorschlag(p, 'Bankdrücken', '6–8', [1, 2, 3, 4].map(() => x3(60, 7)))).stalled, true, 'echter Stillstand wird erkannt');
  assert.equal((await vorschlag(p, 'Bankdrücken', '6–8', [[[60, 8], [60, 8, false], [60, 8, false]]])).kg, 60, 'ein Satz von dreien ist kein Grund für mehr Gewicht');
  assert.equal((await vorschlag(p, 'Klimmzüge assistiert', '6–8', [x3(30, 8)])).kg, 25, 'weniger Unterstützung ist schwerer');
  assert.equal((await vorschlag(p, 'Liegestütz', '6–20', [x3(0, 20), x3(0, 20)])).next, 'Liegestütz mit Füßen erhöht');
  assert.equal((await vorschlag(p, 'Liegestütz', '6–20', [x3(0, 4), x3(0, 5)])).next, 'Liegestütz erhöht');
  assert.equal((await vorschlag(p, 'Bankdrücken', '6–8', [x3(80, 8)], { vor: 20 })).kg, 72.5, 'nach Wochen Pause leichter');
  assert.equal((await vorschlag(p, 'Bankdrücken', '6–8', [x3(80, 7), x3(72.5, 7)], { deload: 1 })).kg, 80, 'nach der Entlastung wieder volles Gewicht');
  noErrors(p);
});

test('Trainingsplan: Fragen, Vorschau, Zuhause mit vorhandenen Gewichten, drei Tage der Reihe nach', async () => {
  const p = await openApp(srv.url, baseState());
  const wahl = (k, v) => p.click(`#sheet [data-action=tp-set][data-k=${k}][data-v="${v}"]`);
  await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=plaene]'); await p.click('[data-action=tp-open]'); assert.equal(await p.$('[data-action=tp-apply]'), null);
  await wahl('place', 'gym'); await wahl('level', 2); await wahl('days', 3); await p.click('#sheet .tp-ex summary'); assert.match(await p.textContent('#sheet .tp-ex[open]'), /Häufiger Fehler/);
  await p.click('[data-action=tp-apply]');
  const folge = await evalS(p, () => { const o = []; for (let i = 0; i < 4; i++) { const n = nextPlan(); o.push(n.name.slice(-1)); S.workouts.push({ id: 'f' + i, planId: n.id, name: n.name, date: dayKey(), duration: 1, volume: 0, exercises: [] }); } S.workouts = []; return o.join(''); });
  assert.equal(folge, 'ABCA');
  await p.click('[data-action=tr-go][data-v=plaene]'); await p.click('[data-action=tp-open]'); await wahl('place', 'home'); await p.click('[data-action=tp-eq][data-v=none]'); await wahl('level', 1); assert.match(await p.textContent('#sheet .hint'), /Rücken/);
  await p.click('[data-action=tp-eq][data-v=kh]'); await p.fill('[data-bind=tp-kg]', '4 / 6 / 10,5'); await p.click('[data-action=tp-apply]');
  const r = await evalS(p, () => ({ prog: S.prog, cfg: S.trainCfg.home.khKg, gym: S.plans.filter((x) => x.prog === 'gym').length, own: S.plans.filter((x) => !x.prog).length, ohne: S.plans.filter((x) => x.prog === 'home').flatMap((x) => x.exercises).filter((e) => !trainCue(e.name)).length }));
  assert.deepEqual(r, { prog: 'home', cfg: [4, 6, 10.5], gym: 3, own: 2, ohne: 0 });
  await p.click('#main [data-action=coach-kraft].primary'); assert.equal(await evalS(p, () => S.active.exercises[0].sets.length), 2, 'Einstieg: ein Satz weniger');
  await p.click(satzFertig); assert.equal(await evalS(p, () => S.active.exercises[0].sets[0].done), false, 'leerer Satz zählt nicht');
  await p.fill('[data-ex="0"][data-set="0"][data-field=kg]', '6'); await p.fill('[data-ex="0"][data-set="0"][data-field=reps]', '12'); await p.click(satzFertig);
  assert.deepEqual(await evalS(p, () => { const s = S.active.exercises[0].sets[1]; return [s.kg, s.reps, kgUp('Goblet Squat (KH)', 6)]; }), ['6', '12', 10.5]);
  await evalS(p, () => swapExercise(0, 'Kniebeuge (Körpergewicht)', false));
  assert.deepEqual(await evalS(p, () => S.active.exercises.slice(0, 2).map((e) => [e.name, e.sets.length])), [['Goblet Squat (KH)', 1], ['Kniebeuge (Körpergewicht)', 1]], 'erledigter Satz bleibt bei der alten Übung');
  noErrors(p);
});

test('Training: in der Schwangerschaft keine fertigen Pläne und keine Steigerung', async () => {
  const p = await openApp(srv.url, baseState({ workouts: workoutHistory(), settings: { restSec: 90, supp: { phase: 'preg' } } }));
  await evalS(p, () => { S.profile.sex = 'f'; save(); go('training'); });
  assert.match(await p.textContent('#main'), /Training in der Schwangerschaft/); assert.equal(await p.$('[data-action=tp-open]'), null);
  assert.equal(await evalS(p, () => suggestNext('Bankdrücken', '6–8').kg), 75);
  assert.equal(await evalS(p, () => { S.plans.push({ id: 'g', prog: 'gym', name: 'G', exercises: [] }); startWorkout('g'); return S.active; }), null);
  noErrors(p);
});

// ---------------------------------------------------------------- Check-in, Kinderwunsch, Module
test('Wochen-Check-in schätzt den echten Verbrauch', async () => {
  const weights = []; const diary = {};
  for (let i = 24; i >= 1; i--) {
    weights.push({ date: ago(i), kg: +(92 - (24 - i) * (0.6 / 7) + Math.sin(i) * 0.3).toFixed(1) });
    diary[ago(i)] = [{ id: 'x' + i, name: 'Tag', meal: 'lunch', kcal: 2150, p: 170, c: 200, f: 70 }];
  }
  const p = await openApp(srv.url, baseState({ weights, diary }));
  const e = await evalS(p, () => energyEstimate());
  assert.equal(e.ready, true);
  assert.ok(Math.abs(e.est - 2810) < 120, 'Schätzung nahe 2.810 kcal: ' + Math.round(e.est));
  assert.ok(await p.$('.checkin'));
  noErrors(p);
});

test('Kinderwunsch-Bereich ist weg, alte Daten bleiben gespeichert', async () => {
  const semen = [{ date: ago(40), conc: 21, vol: 2.8 }];
  const st = baseState({ semen, profile: { ...baseState().profile, kw: { start: ago(30) } } });
  st.settings = { ...st.settings, dash: { order: ['kw', 'day', 'supps'], vis: { kw: 'on' } } };
  const p = await openApp(srv.url, st);
  for (const v of ['today', 'settings']) { await p.click(`#nav [data-nav=${v}]`); assert.doesNotMatch(await p.textContent('#main'), /Spermi|Kinderwunsch/); }
  assert.deepEqual(await evalS(p, () => JSON.parse(JSON.stringify([S.semen, S.kwOld]))), [semen, { start: ago(30) }]);
  noErrors(p);
});

test('Module ausblenden', async () => {
  const p = await openApp(srv.url, baseState());
  assert.equal(await p.$('.card.quote'), null);                // Spruch ist standardmäßig aus, lässt sich einschalten
  await p.click('#nav [data-nav=settings]'); await p.click('[data-action=pf][data-id=mods]'); await p.click('label.switch:has(input[data-id=quote])'); await p.click('#sheet .close');
  await p.click('#nav [data-nav=today]'); assert.ok(await p.$('.card.quote'));
  await p.click('#nav [data-nav=settings]'); await p.click('[data-action=pf][data-id=mods]'); await p.click('label.switch:has(input[data-id=quote])'); await p.click('#sheet .close');
  await p.click('#nav [data-nav=today]');
  assert.equal(await p.$('.card.quote'), null);
  noErrors(p);
});

test('Backup: Export-Inhalt lässt sich wieder laden', async () => {
  const p = await openApp(srv.url, baseState({ diary: { [today()]: [{ id: 'a', name: 'Test', meal: 'lunch', kcal: 500, p: 30, c: 50, f: 10 }] } }));
  const json = await evalS(p, () => JSON.stringify(S));
  await evalS(p, () => { localStorage.clear(); });
  await p.reload(); await p.waitForSelector('#main h1');
  await p.setInputFiles('#import-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(json) }).catch(async () => {
    await p.click('#nav [data-nav=settings]');
    await p.setInputFiles('#import-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(json) });
  });
  await p.waitForFunction(() => S.diary && Object.keys(S.diary).length > 0);
  assert.equal(await evalS(p, () => dayEntries(dayKey())[0].name), 'Test');
  noErrors(p);
});

test('Import (Yazio über Health): fügt nur Fehlendes hinzu', async () => {
  const p = await openApp(srv.url, baseState({ diary: { [ago(2)]: [{ id: 'own', name: 'Meins', meal: 'lunch', kcal: 300, p: 20, c: 30, f: 5 }] }, weights: [{ date: ago(2), kg: 90 }] }));
  const imp = { kind: 'ideal-import', source: 'Test', foods: { 'yz:x': { id: 'yz:x', name: 'Rauchschinken', brand: 'aus Yazio', n: { kcal: 120, p: 18, c: 1, f: 5 }, portion: 100, portionName: '1 Portion' } },
    diary: { [ago(2)]: [{ id: 'y1', name: 'Fremd', meal: 'lunch', kcal: 999, p: 1, c: 1, f: 1 }], [ago(3)]: [{ id: 'y2', name: 'Rauchschinken', foodId: 'yz:x', meal: 'breakfast', kcal: 120, p: 18, c: 1, f: 5 }, { id: 'y3', name: 'Milka Schokolade', meal: 'snack', kcal: 250, p: 3, c: 28, f: 14 }] },
    weights: [{ date: ago(2), kg: 70 }, { date: ago(3), kg: 91 }], steps: { [ago(3)]: 9500 } };
  await p.click('#nav [data-nav=settings]');
  await p.setInputFiles('#import-file', { name: 'i.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(imp)) });
  await p.waitForFunction((k) => dayEntries(k).length === 2, ago(3));
  const r = await p.evaluate(([a, b]) => ({ own: dayEntries(a).map((e) => e.name), w: S.weights.map((w) => w.kg), steps: stepsOf(b), treat: dayEntries(b)[1].treat, food: !!S.foods['yz:x'] }), [ago(2), ago(3)]);
  assert.deepEqual(r.own, ['Meins']);
  assert.deepEqual(r.w, [91, 90]);
  assert.equal(r.steps, 9500);
  assert.equal(r.treat, true);
  assert.equal(r.food, true);
  noErrors(p);
});

test('Deine Muster: Wochenend-Effekt, Kalorienquellen, Eiweiß-Tipp', async () => {
  const diary = {};
  for (let i = 1; i <= 28; i++) {
    const k = ago(i); const wd = (new Date(k + 'T12:00').getDay() + 6) % 7; const we = wd >= 4;
    diary[k] = [{ id: 'a' + i, name: 'Semmel', meal: 'breakfast', kcal: 1200, p: 30, c: 200, f: 20 },
      { id: 'b' + i, name: 'Pizza', meal: 'dinner', kcal: we ? 1300 : 600, p: 20, c: 100, f: 40 }];
  }
  const p = await openApp(srv.url, baseState({ diary }));
  await p.click('#nav [data-nav=progress]');
  await p.click('[data-action=ov-tab][data-v=month]'); await p.click('#patterns summary');
  await p.waitForSelector('#patterns .pat-week');
  const st = await evalS(p, () => { const s = patternStats(30); return { n: s.n, weekend: Math.round(s.weekend), top: s.topKcal[0].name, tips: patternTips(s).join(' ') }; });
  assert.equal(st.n, 28);
  assert.equal(st.weekend, 700);
  assert.equal(st.top, 'Semmel');
  assert.match(st.tips, /Fr–So/);
  assert.match(st.tips, /Eiweißziel/);
  assert.match(st.tips, /Gemüse nur an/);
  noErrors(p);
});

test('Übersicht: Woche, Monat, Jahr in einer Karte, volle Tage und Vergleich', async () => {
  const diary = {}; for (let i = 0; i <= 60; i++) diary[ago(i)] = [{ id: 'a' + i, name: 'Essen', meal: 'lunch', kcal: i === 0 ? 900 : i <= 7 ? 2000 : i <= 14 ? 2200 : 2400, p: 150, c: 200, f: 60 }];
  const p = await openApp(srv.url, baseState({ diary, weights: Array.from({ length: 60 }, (_, i) => ({ date: ago(59 - i), kg: 93 - i * 0.05 })) }));
  await p.click('#nav [data-nav=progress]');
  const txt = await p.textContent('#overview');
  assert.match(txt, /7 erfasst/); assert.match(txt, /Ø kcal2.000-200/);         // heute (900) zählt nicht mit
  assert.doesNotMatch(txt, /Trainings/);                                        // ohne Training keine Trainingszeilen
  await p.click('[data-action=ov-tab][data-v=month]'); assert.match(await p.textContent('#overview'), /30 erfasst.*kg Gewicht.*Was du daraus machen kannst/s);
  await p.click('[data-action=ov-tab][data-v=year]'); assert.ok(await p.$('#overview svg.year')); assert.match(await p.textContent('#overview'), /60 erfasst/);
  await p.click('#nav [data-nav=today]'); await evalS(p, () => actions['report-open']()); assert.equal(await p.$eval('[data-action=ov-tab].on', (e) => e.dataset.v), 'week');
  noErrors(p);
});

test('Gerichte-Reiter: passend zur Mahlzeit, aufklappen, suchen, für morgen planen', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=dishes]'); await p.click('[data-action=gd-meal][data-v=breakfast]');
  const types = () => p.$$eval('#gd-list [data-action=gd-add]', (e) => e.map((x) => MEAL_TEMPLATES.find((t) => 't:' + t.name === x.dataset.k).types.includes('breakfast')));
  assert.ok((await types()).every(Boolean));
  await p.click('.gd-row [data-action=gd-toggle] >> nth=0'); assert.equal(await p.$eval('.gd-row .gd-more', (e) => e.hidden), false);
  await p.click('.gd-filter summary'); await p.click('[data-action=gd-day][data-v="1"]'); await p.click('[data-action=gd-add] >> nth=0');
  assert.deepEqual(await evalS(p, () => [dayEntries(dayKey()).length, plannedOf(addDays(dayKey(), 1)).length > 0]), [0, true]);
  await p.fill('[data-bind=gd-q]', 'chili'); assert.ok((await p.$$eval('.gd-name b', (e) => e.map((x) => x.textContent))).every((n) => /chili/i.test(n)));
  await p.fill('[data-bind=gd-q]', ''); await p.check('[data-bind=gd-all]'); assert.ok(!(await types()).every(Boolean));
  noErrors(p);
});

test('Wochenplan: größere Portion für Person 2 – Einkauf wächst, Tagebuch und eigene Box bleiben', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => {
    const run = (z) => { S.planHistory = []; S.boxes = []; S.diary = {}; S.planPrefs = { ...planPrefs(), people: 2, sizes: [z, 1, 1], start: 'tomorrow', days: 4, breakfast: true, dinner: false, dishes: 1 }; S.plan = makePlan(4);
      planSwap('A', 't:Plan A: Gnocchi-Faschiertes (Box)'); openPlanner(); const txt = document.querySelector('#sheet').textContent; actions['plan-apply'](); const b = document.createElement('i'); b.dataset.id = 'A'; actions['box-cooked'](b);
      const es = dayEntries(addDays(dayKey(), 1)); const d = S.plan.dishes[0]; const fr = S.plan.dishes.find((x) => x.fresh);
      return { total: d.rows.reduce((a, x) => a + x.total, 0), lunch: Math.round(es.filter((e) => e.meal === 'lunch').reduce((a, e) => a + e.kcal, 0)), br: es.filter((e) => e.meal === 'breakfast').map((e) => e.grams).join(), boxes: boxTotal(S.boxes[0]), txt, eggs: fr.rows.filter((x) => /^Ei \(/.test(x.name)).every((x) => x.total % 60 === 0) }; };
    return [run(1), run(1.5)];
  });
  assert.deepEqual(r.map((x) => x.boxes), [8, 8]); assert.equal(r[1].br, r[0].br); assert.ok(r[1].eggs);
  assert.ok(Math.abs(r[1].total / r[0].total - 1.25) < 0.03, r[1].total / r[0].total); assert.ok(Math.abs(r[1].lunch - r[0].lunch) < 15, JSON.stringify(r.map((x) => x.lunch)));
  assert.match(r[1].txt, /Person 2: \d+ kcal/); assert.match(r[1].txt, /1,5-fache/); assert.doesNotMatch(r[0].txt, /Person 2: /);
  noErrors(p);
});

test('Design: Ring steht vor den Hinweisen, Dosis-Grund aufklappen hakt nicht ab', async () => {
  const diary = {}; for (let i = 1; i < 10; i++) diary[ago(i)] = [{ id: 'a' + i, name: 'X', meal: 'lunch', kcal: 2000, p: 1, c: 1, f: 1 }];
  const p = await openApp(srv.url, baseState({ diary })); await p.setViewportSize({ width: 390, height: 844 });
  assert.ok(await p.$('.backup-hint')); assert.ok(await p.$eval('.ring', (e) => e.getBoundingClientRect().bottom < 700));
  assert.ok(await p.$eval('#main [data-action=add-food]', (e) => e.getBoundingClientRect().bottom < 700));
  await evalS(p, () => { const h = S.habits.find((x) => x.id === 'selen'); h.active = true; h.dose = '200 µg'; save(); render(); });
  await p.click('.supp-fold > summary'); await p.click('.supp-warn summary'); assert.match(await p.textContent('.supp-warn[open]'), /Typ-2-Diabetes/);
  assert.equal(await evalS(p, () => habitDone(S.habits.find((x) => x.id === 'selen'), dayKey())), false);
  await p.waitForFunction(() => openDetails.has('dose-selen')); await evalS(p, () => render()); assert.ok(await p.$('.supp-warn[open]'));   // bleibt nach dem Neuzeichnen offen
  assert.equal(await evalS(p, () => fmt(1234567.5, 1)), '1.234.567,5');
  noErrors(p);
});

test('Dialoge: Suche ohne Ablenkung, letzte Menge, Eier stückweise, Süßes bei Heißhunger', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => {
    const hb = foodByName('Hühnerbrust (roh)'); const ei = foodByName('Ei (Größe M)');
    S.diary[addDays(dayKey(), -2)] = [{ id: 'x', foodId: hb.id, name: hb.name, meal: 'lunch', grams: 210, kcal: 231, p: 48, c: 0, f: 3 }]; S.recent = [hb.id, foodByName('Skyr natur').id]; save();
    const texts = (sel) => [...document.querySelectorAll(sel)].map((e) => e.textContent.trim());
    openAmount(hb); const hbG = document.querySelector('#amount-g').value; openAmount(ei); const eggs = texts('#sheet [data-action=set-grams]');
    openSos(); const sos = texts('#sheet .list .title'); closeSheet();
    return { hbG, eggs, sos, erd: shopCat('Erdäpfel (roh oder gekocht)'), dose: shopCat('Kidneybohnen (Dose)') };
  });
  assert.equal(r.hbG, '210'); assert.deepEqual(r.eggs, ['1 Ei (60 g)', '2 Eier', '3 Eier']);
  assert.ok(!r.sos.some((n) => /hühner|tafelspitz|\bei\b/i.test(n)) && r.sos.includes('Skyr natur'), String(r.sos)); assert.equal(r.erd, 'veg'); assert.equal(r.dose, 'pantry');
  await p.click('[data-action=add-food]'); await p.fill('#food-q', 'topfen'); assert.equal(await p.$eval('#add-idle', (e) => e.hidden), true);
  await p.fill('#food-q', ''); assert.equal(await p.$eval('#add-idle', (e) => e.hidden), false);
  // Trainingsplan: neue Zeilenaufteilung speichert alle Felder
  await evalS(p, () => openPlanEditor('p-a')); await p.fill('.plan-row >> nth=1 >> [name=rest]', '99'); await p.fill('.plan-row >> nth=0 >> [name=reps]', '5'); await p.click('#sheet form button.primary');
  assert.deepEqual(await evalS(p, () => { const e = S.plans.find((x) => x.id === 'p-a').exercises; return [e.length, e[0].name, e[0].reps, e[1].rest]; }), [6, 'Kniebeuge', '5', 99]);
  noErrors(p);
});

test('Wochenkonto: vergessene Tage geben keinen falschen Puffer', async () => {
  const p = await openApp(srv.url, baseState());
  const mi = new Date(); mi.setDate(mi.getDate() + ((3 - mi.getDay() + 7) % 7)); mi.setHours(12, 0, 0, 0); await p.clock.setFixedTime(mi);   // immer ein Mittwoch
  const r = await evalS(p, () => { const wed = dayKey(); S.diary = {}; const T = targets().kcal; const [mo, di] = [weekStart(wed), addDays(weekStart(wed), 1)];
    const leer = weekAccount(wed); S.diary[mo] = [{ id: 'a', name: 'x', meal: 'lunch', kcal: T - 300, p: 1, c: 1, f: 1 }]; S.diary[di] = [{ id: 'b', name: 'y', meal: 'snack', kcal: 200, p: 1, c: 1, f: 1 }]; const a = weekAccount(wed); const html = weekAccountCard(wed);
    return { leer: leer.puffer, puffer: a.puffer, missing: a.missing.length, html }; });
  assert.deepEqual([r.leer, r.puffer, r.missing], [0, 300, 1]); assert.match(r.html, /Di nicht vollständig erfasst/);
  noErrors(p);
});

test('Eigene Mahlzeiten: wiederkehrende Kombination wird vorgeschlagen und eingetragen', async () => {
  const sem = { id: 'u:sem', name: 'Kaisersemmel', brand: 'Test', n: { kcal: 280, p: 9, c: 55, f: 2 } };
  const sch = { id: 'u:sch', name: 'Schinken', brand: 'Test', n: { kcal: 120, p: 20, c: 1, f: 4 } };
  const e = (f, g, i) => ({ id: f.id + i, foodId: f.id, name: f.name, brand: f.brand, n: f.n, grams: g, meal: 'breakfast', kcal: f.n.kcal * g / 100, p: f.n.p * g / 100, c: 0, f: 0 });
  const diary = {}; for (let i = 1; i <= 4; i++) diary[ago(i)] = [e(sem, 60, i), e(sch, 50, i)];
  const p = await openApp(srv.url, baseState({ diary, foods: { 'u:sem': sem, 'u:sch': sch } }));
  await p.click('[data-action=suggest-open]'); await p.waitForSelector('.mr-card');
  await p.click('[data-action=mr-type][data-v=breakfast]');
  assert.equal(await p.$eval('[data-action=mr-style].on', (x) => x.dataset.v), 'mine');
  assert.equal(await p.$eval('.mr-card > .row > b', (x) => x.textContent), '★ Kaisersemmel + Schinken');
  assert.match(await p.$eval('.mr-card', (x) => x.textContent), /4× gegessen/);
  const before = await evalS(p, () => dayEntries(foodDate).length);
  await p.click('.mr-card [data-action=mr-add]');
  assert.equal(await evalS(p, () => dayEntries(foodDate).length), before + 2);
  noErrors(p);
});

test('Vorlagen: alle Zutaten sind bekannte Lebensmittel, „Für dich“ hat Vorschläge für jede Mahlzeit', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await p.evaluate(() => {
    const names = new Set(BASIC_FOODS.map((f) => f[0]));
    const missing = MEAL_TEMPLATES.flatMap((t) => t.items.map(([n]) => n)).filter((n) => !names.has(n));
    const fav = ['breakfast', 'lunch', 'dinner', 'snack'].map((m) => MEAL_TEMPLATES.filter((t) => t.styles.includes('fav') && t.types.includes(m)).length);
    return { missing, fav };
  });
  assert.deepEqual(r.missing, []);
  assert.ok(r.fav.every((n) => n >= 3), String(r.fav));
  noErrors(p);
});

test('Wochenplaner: alle Mahlzeiten ab morgen, Gericht tauschen, Einkaufsliste, Abhaken', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=food]');
  assert.equal(await p.$('[data-action=prep-open]'), null);     // nur noch ein Planer
  await p.click('[data-action=plan-open]');
  for (const [k, v] of [['start', 'tomorrow'], ['days', '5'], ['breakfast', '1'], ['snack', '1'], ['dishes', '1']]) await p.click(`[data-action=plan-pref][data-k=${k}][data-v="${v}"]`);
  await p.click('[data-action=plan-make][data-v=new]');
  assert.match(await p.textContent('#sheet'), /jeden Tag frisch/);
  // Gericht A austauschen
  const old = await evalS(p, () => S.plan.dishes[0].name);
  await p.click('[data-action=plan-swap] >> nth=0'); await p.click('[data-action=plan-swap-to] >> nth=0');
  const name = await evalS(p, () => S.plan.dishes[0].name); assert.notEqual(name, old);
  assert.match(await p.textContent('#sheet'), new RegExp(name.slice(0, 12).replace(/[^\wäöüß ]/gi, '.')));
  await p.click('[data-action=plan-apply]');
  await p.waitForSelector('.list.shop');
  const state = () => evalS(p, () => { const ds = [1, 2, 3, 4, 5].map((n) => addDays(dayKey(), n));
    return { all: ds.every((k) => ['breakfast', 'lunch', 'dinner', 'snack'].every((m) => dayEntries(k).some((e) => e.meal === m && e.planned))), same: new Set(ds.map((k) => dayEntries(k).filter((e) => e.meal === 'lunch').map((e) => e.name + e.grams).join())).size,
      lunch: dayEntries(ds[0]).find((e) => e.meal === 'lunch').tpl, n: dayEntries(ds[0]).length, uniq: new Set(dayEntries(ds[0]).map((e) => e.meal + e.name)).size, cats: S.shop.items.map((x) => x.cat) }; });
  const r = await state();
  assert.ok(r.all);
  assert.ok(await evalS(p, () => dayEntries(addDays(dayKey(), 1)).filter((e) => e.portionName === '1 Ei' && e.meal === 'breakfast').every((e) => e.grams % e.portion === 0)));   // ganze Eier assert.equal(r.same, 1); assert.equal(r.n, r.uniq); assert.ok(r.cats.length >= 4 && !r.cats.every((c) => c === 'other'));
  // Abhaken + eigener Eintrag
  await p.click('.list.shop li:first-child');
  assert.equal(await evalS(p, () => S.shop.items.filter((x) => x.done).length), 1);
  await p.fill('form[data-form=shop-add] input', 'Küchenrolle'); await p.click('form[data-form=shop-add] button');
  assert.ok(await evalS(p, () => S.shop.items.some((x) => x.name === 'Küchenrolle' && x.manual)));
  await p.click('[data-action=close-sheet]');
  // nach dem Eintragen tauschen und aktualisieren: ersetzt, nicht doppelt; selbst Eingetragenes bleibt
  await evalS(p, () => { const k = addDays(dayKey(), 2); S.diary[k] = [{ id: 'own', meal: 'lunch', name: 'Selbst', kcal: 1, p: 0, c: 0, f: 0, planned: true }]; });
  await p.click('[data-action=plan-open]'); await p.click('[data-action=plan-swap] >> nth=0'); await p.click('[data-action=plan-swap-to] >> nth=1');
  assert.match(await p.textContent('#sheet'), /Woche aktualisieren/);
  await p.click('[data-action=plan-apply]');
  const q = await state(); assert.notEqual(q.lunch, r.lunch); assert.equal(q.n, q.uniq);
  assert.deepEqual(await evalS(p, () => dayEntries(addDays(dayKey(), 2)).filter((e) => e.meal === 'lunch').map((e) => e.id)), ['own']);
  assert.ok(await evalS(p, () => S.shop.items.some((x) => x.name === 'Küchenrolle')));
  await p.click('[data-action=close-sheet]');
  for (let i = 0; i < 3; i++) await p.click('.daynav [data-d="1"]');
  assert.equal(await evalS(p, () => foodDate), await evalS(p, () => addDays(dayKey(), 3)));
  noErrors(p);
});

test('Wochenplaner: eigene Mahlzeiten mit eigenen Lebensmitteln lassen sich einsetzen', async () => {
  const f = { id: 'own1', name: 'Omas Gulasch', brand: 'Eigenes', n: { kcal: 120, p: 12, c: 5, f: 6 } }; const g = { id: 'own2', name: 'Nockerl', brand: 'Eigenes', n: { kcal: 180, p: 6, c: 32, f: 3 } };
  const diary = {}; for (let i = 1; i <= 4; i++) diary[ago(i)] = [[f, 300], [g, 150]].map(([x, gr], n) => ({ id: `e${i}${n}`, foodId: x.id, name: x.name, brand: x.brand, n: x.n, grams: gr, meal: 'lunch', kcal: x.n.kcal * gr / 100, p: x.n.p * gr / 100, c: 1, f: 1 }));
  const p = await openApp(srv.url, baseState({ foods: { own1: f, own2: g }, diary }));
  const r = await evalS(p, () => { S.planPrefs = { ...planPrefs(), start: 'tomorrow', dinner: false, dishes: 1 }; S.plan = makePlan(1); const o = ownMeals()[0]; planSwap('A', tplKey(o)); openPlanner(); actions['plan-apply']();
    return { shop: S.shop.items.map((x) => x.name), day: dayEntries(addDays(dayKey(), 1)).map((e) => [e.name, e.kcal > 100]) }; });
  assert.deepEqual(r.shop.sort(), ['Nockerl', 'Omas Gulasch']); assert.deepEqual(r.day.sort(), [['Nockerl', true], ['Omas Gulasch', true]]);
  noErrors(p);
});

test('Boxen-Vorrat: eintragen, essen, zurücknehmen, auftauen, Ablauf', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=food]'); await p.click('[data-action=box-new]');
  await p.fill('form[data-form=box-new] input[name=fridge]', '2'); await p.fill('form[data-form=box-new] input[name=frozen]', '3');
  await p.click('form[data-form=box-new] button.primary');
  assert.match(await p.textContent('#box-card'), /2 im Kühlschrank.*3 in der Truhe/s);
  const n = () => evalS(p, () => { const b = S.boxes[0]; return [b.fridge, b.thawed, b.frozen, dayEntries(dayKey()).length > 0]; });
  await p.click('#box-card [data-action=box-eat]'); if (await p.$('[data-action=sauce-no]')) await p.click('[data-action=sauce-no]'); assert.deepEqual(await n(), [1, 0, 3, true]);
  await p.click('#box-card [data-action=box-open]'); await p.click('[data-action=box-undo]'); assert.deepEqual(await n(), [2, 0, 3, false]);
  await p.click('#sheet [data-action=box-thaw]'); assert.deepEqual(await n(), [2, 1, 2, false]);
  await p.click('#sheet [data-action=box-per][data-v="2"]'); await p.click('[data-action=close-sheet]');
  // aus dem Eintragen-Dialog, zu zweit: 2 Boxen weg, nur eine Portion eingetragen
  await p.click('[data-action=add-food][data-meal=dinner]'); await p.click('[data-action=box-eat-sheet]');
  assert.equal(await evalS(p, () => boxTotal(S.boxes[0])), 3);
  assert.ok(await evalS(p, () => { const es = dayEntries(dayKey()); return es.length === S.boxes[0].rows.length && es.every((e) => e.meal === 'dinner'); }));
  await p.click('[data-action=close-sheet]');
  // zu lange im Kühlschrank → Hinweis, „Entsorgt“ leert nur Abgelaufenes
  await evalS(p, () => { const b = S.boxes[0]; Object.assign(b, { made: addDays(dayKey(), -5), fridge: 2, thawed: 1, thawDate: dayKey(), frozen: 2 }); save(); render(); });
  assert.match(await p.textContent('#box-card'), /2 Boxen zu lange im Kühlschrank/);
  await p.click('[data-action=box-drop]'); assert.deepEqual((await n()).slice(0, 3), [0, 1, 2]);
  noErrors(p);
});

test('Boxen aus dem Wochenplan: Bestätigen zieht einmal ab, Essen trägt nichts doppelt ein, Auftau-Hinweis', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => {
    const out = {}; S.planPrefs = { ...planPrefs(), people: 2, dishes: 1, dinner: false, days: 6 }; S.plan = makePlan(2); S.plan.sunday = addDays(dayKey(), -1); actions['plan-apply']();
    const btn = document.createElement('i'); btn.dataset.id = 'A'; actions['box-cooked'](btn); actions['box-cooked'](btn);
    const b = S.boxes[0]; out.n = S.boxes.length; out.start = [b.fridge, b.frozen];
    const cnt = dayEntries(dayKey()).length;
    foodDate = dayKey(); const e = document.createElement('i'); e.dataset.id = dayEntries(dayKey())[0].id; actions['plan-confirm'](e); out.one = boxTotal(b);
    actions['plan-confirm'](document.createElement('i')); out.all = boxTotal(b);
    e.dataset.id = b.id; actions['box-undo'](e); out.undo = [boxTotal(b), plannedOf(dayKey()).length === cnt];
    actions['box-eat'](e); out.eat = [boxTotal(b), dayEntries(dayKey()).length === cnt, plannedOf(dayKey()).length];
    b.fridge = 0; out.thaw = boxHints().join(); actions['box-thaw'](Object.assign(document.createElement('i'), {})); e.dataset.n = 2; actions['box-thaw'](e); out.after = boxHints().join();
    planSwap('A', S.plan.dishes[0].key); return out;
  });
  assert.equal(r.n, 1); assert.deepEqual(r.start, [6, 6]);
  assert.equal(r.one, 10); assert.equal(r.all, 10); assert.deepEqual(r.undo, [12, true]); assert.deepEqual(r.eat, [10, true, 0]);
  assert.match(r.thaw, /Für morgen: 2 Boxen/); assert.doesNotMatch(r.after, /Für morgen/);
  noErrors(p);
});

test('Eintragen-Dialog: Lebensmittel zuerst, Gerichte passend zur Mahlzeit', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('#nav [data-nav=food]'); await p.click('[data-action=add-food][data-meal=breakfast]');
  const fits = await p.$$eval('.gd-sheet [data-action=gd-add-sheet]', (els) => els.map((e) => MEAL_TEMPLATES.find((t) => 't:' + t.name === e.dataset.k).types.includes('breakfast')));
  assert.ok(fits.length > 0 && fits.every(Boolean));
  await p.fill('#food-q', 'semmel'); await p.waitForTimeout(250);
  assert.match(await p.textContent('#food-results li >> nth=0'), /^\s*Semmel/);
  const order = await p.$$eval('#food-results li [data-action], #food-results li[data-action]', (e) => e.slice(0, 7).map((x) => x.dataset.action));
  assert.deepEqual(order.slice(0, 6), [...Array(5).fill('pick-food'), 'gd-add-sheet']);
  // Lebensmittel nach den Gerichten öffnen das richtige
  const six = await p.textContent('#food-results [data-action=pick-food] .title >> nth=6');
  await p.click('#food-results [data-action=pick-food] >> nth=6');
  assert.ok((await p.textContent('#sheet')).includes(six.replace(/ macht (kaum )?satt\s*$/, '').trim()));
  noErrors(p);
});

test('Yazio-Portionen in Gramm: Vorschlag übernehmen rechnet Lebensmittel und Tagebuch um', async () => {
  const yz = { id: 'yz:bauernschinken', name: 'Bauernschinken', brand: 'aus Yazio', n: { kcal: 288, p: 43, c: 1, f: 12 }, unit: 'portion', portion: 100, portionName: '1 Portion' };
  const e = { id: 'e1', foodId: yz.id, name: yz.name, brand: yz.brand, n: yz.n, portion: 100, portionName: '1 Portion', grams: 150, meal: 'breakfast', kcal: 432, p: 64.5, c: 1.5, f: 18 };
  const p = await openApp(srv.url, baseState({ foods: { [yz.id]: yz }, diary: { [ago(1)]: [e] } }));
  await p.click('#nav [data-nav=settings]'); await p.click('[data-action=pf][data-id=daten]');
  await p.click('[data-action=portions-open]');
  await p.waitForSelector('.list.portions input.pg');
  await p.fill('.list.portions input.pg', '120');
  await p.click('[data-action=portion-set]');
  const r = await evalS(p, (k) => ({ f: S.foods['yz:bauernschinken'], e: dayEntries(k)[0], todo: portionFoods().length }), ago(1));
  assert.equal(r.f.n.kcal, 240);                // 288 kcal pro 120 g → 240 kcal / 100 g
  assert.equal(r.f.portion, 120);
  assert.equal(r.e.grams, 180);                 // 1,5 Portionen = 180 g
  assert.equal(Math.round(r.e.kcal), 432);      // kcal bleiben gleich
  assert.equal(r.todo, 0);
  assert.equal(await evalS(p, () => shopAmount(S.foods['yz:bauernschinken'], 600)), '600 g');
  noErrors(p);
});

test('Gerichte bewerten: Karte nach dem Essen, extrem gut zuerst, nicht meins nie wieder', async () => {
  const p = await openApp(srv.url, baseState());
  // Mahlzeit aus der Empfehlung eintragen → Bewertungskarte erscheint
  await p.click('[data-action=suggest-open]'); await p.waitForSelector('.mr-card');
  const name = await p.$eval('.mr-card > .row > b', (x) => x.textContent.replace(/^(★|extrem gut|gut|\s)+/, ''));
  await p.click('.mr-card [data-action=mr-add]');
  await p.waitForSelector('.rate-card');
  assert.match(await p.$eval('.rate-card', (x) => x.textContent), new RegExp(name.slice(0, 10)));
  await p.click('.rate-card [data-action=rate][data-v="2"]');
  assert.equal(await p.$('.rate-card'), null);
  const key = await evalS(p, () => Object.keys(S.ratings)[0]);
  assert.equal(await evalS(p, (k) => ratingOf(k), key), 2);
  // „Extrem gut“ steht beim Tauschen im Wochenplaner vorne, „Nicht meins“ taucht nirgends mehr auf
  const swap = (v) => evalS(p, ([k, v]) => { S.ratings[k] = { v, date: dayKey() }; const slot = findTpl(k).types[0]; S.planPrefs = { ...planPrefs(), dislike: [], tk: false, preg: false, breakfast: slot === 'breakfast', lunch: slot === 'lunch', dinner: slot === 'dinner', snack: slot === 'snack' };
    S.plan = makePlan(1); for (let i = 2; S.plan.dishes.some((d) => d.key === k); i++) S.plan = makePlan(i);
    openPlanSwap(S.plan.dishes[0].id); return [...document.querySelectorAll('[data-action=plan-swap-to]')].map((e) => e.dataset.k).indexOf(k); }, [key, v]);
  const top = await swap(2); assert.ok(top >= 0);
  assert.equal(await swap(-1), -1);
  noErrors(p);
});

test('Backup-Erinnerung: erscheint, „Später“ blendet aus, Export setzt Datum', async () => {
  const diary = {}; for (let i = 1; i <= 8; i++) diary[ago(i)] = [{ id: 'x' + i, name: 'T', meal: 'lunch', kcal: 1500, p: 100, c: 100, f: 50 }];
  const p = await openApp(srv.url, baseState({ diary }));
  await p.waitForSelector('.backup-hint');
  await p.click('[data-action=backup-later]');
  assert.equal(await p.$('.backup-hint'), null);
  await evalS(p, () => { delete S.settings.backupSnooze; render(); });
  await p.waitForSelector('.backup-hint');
  await p.evaluate(() => { navigator.canShare = () => false; });
  await p.click('.backup-hint [data-action=export]');
  await p.waitForFunction(() => S.settings.lastBackup === dayKey());
  assert.equal(await p.$('.backup-hint'), null);
  noErrors(p);
});

// ---------------------------------------------------------------- Mahlzeiten-Empfehlung
test('Mahlzeiten-Empfehlung: Typ & Stil, skaliert, eintragen und für morgen planen', async () => {
  const p = await openApp(srv.url, baseState());
  await p.click('[data-action=suggest-open]'); await p.waitForSelector('.mr-card');
  await p.click('[data-action=mr-type][data-v=lunch]');
  await p.click('[data-action=mr-style][data-v=at]');
  assert.equal(await p.$$eval('.mr-card', (e) => e.length), 1);   // Dashboard: erst ein Vorschlag
  await p.click('[data-action=mr-show]');
  const names = await p.$$eval('.mr-card > .row > b', (e) => e.map((x) => x.textContent));
  assert.equal(names.length, 3);
  const tplOk = await p.evaluate((ns) => ns.every((n) => MEAL_TEMPLATES.find((t) => t.name === n).styles.includes('at')), names);
  assert.ok(tplOk, 'nur österreichische Vorlagen: ' + names);
  const target = await p.evaluate(() => mealSlotTarget('lunch', targets().kcal));
  const kcal = await p.evaluate(() => mrList[0].kcal);
  assert.ok(Math.abs(kcal - target) / target < 0.25, `auf Ziel skaliert: ${Math.round(kcal)} vs ${Math.round(target)}`);
  await p.click('[data-action=mr-add][data-i="0"]');
  assert.ok(await p.evaluate(() => dayEntries(dayKey()).filter((e) => e.meal === 'lunch').length) >= 3);
  await p.click('[data-action=suggest-open]'); await p.click('[data-action=mr-plan][data-i="1"]');
  assert.ok(await p.evaluate(() => dayEntries(addDays(dayKey(), 1)).every((e) => e.planned)));
  await p.click('[data-action=suggest-open]'); 
  const before = await p.evaluate(() => mrList.map((m) => m.tpl.name).join());
  await p.click('[data-action=mr-style][data-v=all]'); await p.click('[data-action=mr-more]');
  assert.ok(await p.$$eval('.mr-card', (e) => e.length) === 3);
  noErrors(p);
});

test('Tellerfoto: Erkennung am Gerät, Menge anpassen, eintragen', async () => {
  const p = await openApp(srv.url, baseState());
  const out = []; p.on('request', (r) => { if (!r.url().startsWith(srv.url) && !/^(blob|data):/.test(r.url())) out.push(r.url()); });
  await p.evaluate(() => { addMeal = 'lunch'; openKi(); });
  await p.setInputFiles('#ki-photo', new URL('../icons/icon-512.png', import.meta.url).pathname);
  await p.waitForFunction(() => /Gefunden|Nicht sicher/.test($('#ki-status').textContent), null, { timeout: 90000 });
  assert.ok(await p.$$eval('#ki-hits button', (e) => e.length) >= 1);
  // Neues Foto im selben Bildelement: es muss wirklich das neue ausgewertet werden
  const px = await p.evaluate(async () => {
    const pic = (c) => { const k = document.createElement('canvas'); k.width = 300; k.height = 200; const g = k.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 300, 200); return k.toDataURL(); };
    const old = kiPic; const wk = kiWorker; const img = new Image(); const seen = []; kiPic = img;
    kiWorker = { addEventListener() {}, removeEventListener() {}, postMessage: (m) => seen.push(Math.round(m.x[0] * 10) / 10) };
    for (const c of ['#000', '#fff']) { img.src = pic(c); await img.decode(); kiRun([0, 0, 1, 1], [[14, 1]]); }
    kiPic = old; kiWorker = wk; return seen;
  });
  assert.deepEqual(px, [-1, 1]);
  // Start scheitert einmal: Die App versucht es selbst noch einmal. Scheitert es immer, steht der Grund dabei.
  const again = await p.evaluate(async () => {
    const W = window.Worker; const old = kiWorker; const out = []; kiWorker = null; let n = 0; let bad = 1;
    window.Worker = class { constructor() { this.l = {}; this.nr = ++n; } addEventListener(t, f) { this.l[t] = f; } removeEventListener() {} terminate() {}
      postMessage(m) { setTimeout(() => (this.nr <= bad ? this.l.error({ message: 'Speicher' }) : this.l.message({ data: { id: m.id, out: [[]] } })), 5); } };
    out.push(await kiRun([0, 0, 1, 1], [[14, 1]]).then((r) => r.length), n);
    kiWorker = null; n = 0; bad = 9; out.push(await kiRun([0, 0, 1, 1], [[14, 1]]).catch((e) => { kiFail(e); return $('#ki-status').textContent.includes('Speicher'); }), n);
    window.Worker = W; kiWorker = old; $('#ki-status').textContent = ''; return out;
  });
  assert.deepEqual(again, [1, 2, true, 2]);
  await p.click('#ki-img', { position: { x: 20, y: 20 } });            // Stelle antippen
  await p.waitForSelector('#ki-mark:not([hidden])'); await p.waitForSelector('#ki-spot button', { timeout: 60000 });
  assert.equal(await p.$$eval('#ki-spot button', (e) => e.length), 5);
  await p.evaluate(() => { kiHits[0] = { ...kiData.find((d) => d.name === 'Kaiserschmarrn'), at: 1, px: 0.5, py: 0.5 }; kiShow(); });
  await p.click('#ki-hits button >> nth=0'); await p.click('#ki-hits button >> nth=0');   // nochmal tippen nimmt es wieder heraus
  assert.equal(await p.evaluate(() => kiRows.length), 0);
  await p.click('#ki-hits button >> nth=0');
  await p.click('[data-action=ki-size][data-x="0.65"]');
  await p.fill('#ki-q', 'reis'); await p.click('#ki-found button >> nth=0');
  await p.fill('[data-bind=ki-g][data-i="1"]', '100');
  await p.click('[data-action=ki-oil]'); await p.click('[data-action=ki-commit]');
  const es = await p.evaluate(() => dayEntries(dayKey()).map((e) => [e.name, e.meal, e.grams, Math.round(e.kcal), e.brand]));
  assert.deepEqual(es, [['Kaiserschmarrn', 'lunch', 163, 408, 'Fotoschätzung'], ['Reis', 'lunch', 100, 130, 'Fotoschätzung'], ['Öl', 'lunch', 12, 106, 'Fotoschätzung']]);
  assert.deepEqual(await p.evaluate(() => [kiPic, kiUrl, !!kiWorker]), [null, null, true]);   // Foto weg, Erkennung bleibt bereit (Safari gibt Speicher beim Neustart nicht verlässlich frei)
  assert.deepEqual(out, [], 'nichts geht nach außen');
  noErrors(p);
});

test('Tellerfoto lernt: bestätigte Speise und Menge stehen beim nächsten Mal vorne', async () => {
  const p = await openApp(srv.url, baseState()); const pic = new URL('../icons/icon-512.png', import.meta.url).pathname;
  const look = async () => {
    await p.evaluate(() => { addMeal = 'lunch'; openKi(); }); await p.setInputFiles('#ki-photo', pic);
    await p.waitForFunction(() => /Gefunden|Nicht sicher/.test($('#ki-status').textContent), null, { timeout: 90000 });
  };
  await look(); assert.equal(await p.evaluate(() => kiHits.some((d) => d.mine)), false);
  await p.fill('#ki-q', 'leberkäse'); await p.click('#ki-found button:text-is("+ Leberkäse") >> nth=0');
  await p.fill('[data-bind=ki-g][data-i="0"]', '180'); await p.click('[data-action=ki-commit]');
  const o = await p.evaluate(() => S.ki['Leberkäse']); assert.deepEqual(o.g, [180]); assert.equal(o.v.length, 1); assert.ok(o.v[0].length < 1100);
  await look(); await p.waitForSelector('#ki-hits button:has-text("★ Leberkäse")');
  await p.click('#ki-hits button:has-text("★ Leberkäse") >> nth=0');
  assert.match(await p.textContent('#ki-preview .sub'), /wie zuletzt/); assert.equal(await p.evaluate(() => kiRows[0].grams), 180);
  await p.click('[data-action=ki-commit]');
  assert.deepEqual(await p.evaluate(() => S.ki['Leberkäse'].g), [180]);   // nur selbst eingestellte Mengen zählen
  // Zwei Speisen an derselben Stelle: Aussehen nicht eindeutig, wird nicht gemerkt. Öl nie. Höchstens 3 je Speise, höchstens 80 Speisen
  const r = await p.evaluate(() => {
    const v = Float32Array.from({ length: 768 }, (_, i) => Math.sin(i)); const n = { kcal: 100, p: 1, c: 1, f: 1 }; const row = (name, o) => ({ name, n, grams: 50, base: 100, ...o });
    kiLearn([row('A', { look: v }), row('B', { look: v }), row('Öl', { own: true })]); const x = [!!S.ki.A, !!S.ki.B, !!S.ki['Öl']];
    for (let i = 0; i < 5; i++) kiLearn([row('C', { look: v, own: true, grams: 100 + i * 10 })]); x.push(S.ki.C.v.length, S.ki.C.g.join(), kiAmount('C'));
    for (let i = 0; i < 90; i++) kiLearn([row('D' + i, { own: true })]); x.push(Object.keys(S.ki).length); return x;
  });
  assert.deepEqual(r, [false, false, false, 3, '120,130,140', 130, 80]);
  await p.evaluate(() => openKi()); await p.click('[data-action=ki-mine]'); const before = await p.$$eval('[data-action=ki-forget]', (e) => e.length);
  await p.click('[data-action=ki-forget] >> nth=0'); assert.equal(await p.$$eval('[data-action=ki-forget]', (e) => e.length), before - 1);
  noErrors(p);
});

test('Tellerfoto: Menge vom Foto, eigene Menge und Schüsseln gehen vor', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await p.evaluate(async () => {
    await kiDishes(); await kiScaleLoad(); openKi(); const out = {};
    const row = (name, o) => { const d = kiData.find((x) => x.name === name); return { name, n: d.n, base: d.portion, grams: d.portion, auto: true, ...o }; };
    const h = new Float32Array(196 * 768); for (let i = 0; i < h.length; i++) h[i] = kiScale.mu[i % 768];           // überall der Durchschnitt
    kiFelder = kiMengeFelder(kiScale, h); kiFelder.plate = 100;
    const g = (cm) => kiMenge(kiScale, kiFelder, [0, 1], cm); const klein = g(21); const gross = g(30);
    out.mehr = gross[0] + gross[1] > klein[0] + klein[1]; out.ok = [...klein, ...gross].every((x) => x > 0 && x < 2000);
    kiRows = [row('Reis'), row('Wiener Schnitzel')]; kiAuto(); out.foto = kiRows.map((x) => x.foto && x.grams % 5 === 0 && x.grams >= x.base * 0.2 - 5 && x.grams <= x.base * 2 + 5);
    kiPreview(); out.text = /Menge vom Foto/.test($('#ki-preview').textContent) && /27 cm/.test($('#ki-preview').textContent);
    kiRows = [row('Reis', { auto: false, last: true, grams: 123 }), row('Tomatensuppe')]; kiAuto(); out.eigen = kiRows.map((x) => [x.grams === 123 || x.grams === Math.round(x.base * 0.65), !!x.foto]);
    kiFelder.plate = 10; kiRows = [row('Reis')]; kiAuto(); out.ohne = [kiRows[0].foto, kiRows[0].grams === kiRows[0].base];   // kein Teller zu sehen
    out.kaputt = (() => { try { kiMengeLaden(new ArrayBuffer(5)); return false; } catch (e) { return true; } })();
    out.platte = [KM_DEEP.test('Käseplatte'), KM_DEEP.test('Reis'), KM_DEEP.test('Gulaschsuppe')]; closeSheet(); return out;
  });
  assert.deepEqual(r, { mehr: true, ok: true, foto: [true, true], text: true, eigen: [[true, false], [true, false]], ohne: [false, true], kaputt: true, platte: [false, false, true] });
  await p.click('#nav [data-nav=settings]'); await p.click('[data-action=pf][data-id=essen]'); await p.selectOption('[data-bind=plate]', '30'); assert.equal(await evalS(p, () => plateCm()), 30);
  noErrors(p);
});

test('Tellerfoto später eintragen: Foto wartet, überlebt Neustart, landet am richtigen Tag', async () => {
  const p = await openApp(srv.url, baseState()); const pic = new URL('../icons/icon-512.png', import.meta.url).pathname;
  await p.click('#nav [data-nav=food]'); assert.equal(await p.$('.ki-wait'), null);
  await p.setInputFiles('#ki-quick', [pic, pic]); await p.waitForSelector('.ki-wait .ph >> nth=1');
  await p.evaluate(async () => { const l = await TellerDB.all(); l.sort((a, b) => a.t - b.t); l[0].date = addDays(dayKey(), -1); l[0].meal = 'snack'; await TellerDB.put(l[0]); });
  await p.reload(); await p.click('#nav [data-nav=food]'); await p.waitForSelector('.ki-wait .ph >> nth=1');
  await p.click('.ki-wait .ph >> nth=0'); await p.waitForSelector('#ki-pic:not([hidden])');
  assert.equal(await p.textContent('#ki-from .chip.on'), 'Snacks'); await p.click('#ki-from .chip[data-id=dinner]');
  assert.equal(await p.isVisible('#ki-later-this'), false);
  await p.waitForFunction(() => /Gefunden|Nicht sicher/.test($('#ki-status').textContent), null, { timeout: 90000 });
  await p.fill('#ki-q', 'reis'); await p.click('#ki-found button >> nth=0'); await p.click('[data-action=ki-commit]');
  await p.waitForFunction(() => document.querySelectorAll('.ki-wait .ph').length === 1);
  assert.deepEqual(await p.evaluate(() => [dayEntries(dayKey()).length, dayEntries(addDays(dayKey(), -1)).map((e) => [e.name, e.meal])]), [0, [['Reis', 'dinner']]]);
  // Schon geöffnetes Foto doch auf später verschieben
  await p.evaluate(() => { addMeal = 'lunch'; openKi(); }); assert.equal(await p.isVisible('#ki-later-this'), false);
  await p.setInputFiles('#ki-photo', pic); await p.waitForSelector('#ki-later-this:not([hidden])'); assert.equal(await p.isVisible('#ki-later-new'), false);
  await p.click('#ki-later-this'); await p.waitForFunction(() => document.querySelectorAll('.ki-wait .ph').length === 2);
  p.on('dialog', (d) => d.accept().catch(() => {}));
  for (const n of [1, 0]) { await p.click('.ki-wait .ph >> nth=0'); await p.click('[data-action=ki-wait-del]'); await p.waitForFunction((x) => document.querySelectorAll('.ki-wait .ph').length === x, n); }
  noErrors(p);
});

test('Wie immer?: häufiges Frühstück mit einem Tipp, Werktag und Wochenende getrennt', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await p.evaluate(() => {
    const e = (name, grams, o = {}) => ({ id: uid(), foodId: 't:' + name, name, n: { kcal: 100, p: 10, c: 5, f: 2 }, grams, meal: 'breakfast', kcal: grams, p: grams / 10, c: grams / 20, f: grams / 50, ...o });
    const mo = '2025-03-10'; const wk = [3, 4, 5, 6, 7]; S.diary = {};   // Montag; davor eine Woche Mo–Fr
    wk.forEach((i, q) => { S.diary[addDays(mo, -i)] = [e('Skyr', [200, 250, 250, 250, 300][q]), e('Beeren', 100), ...(q ? [] : [e('Banane', 120)]), e('Schoko', 50, { treat: true }), e('Box', 300, { box: 1 })]; });
    [1, 2, 8].forEach((i) => { S.diary[addDays(mo, -i)] = [e('Semmel', 60)]; });
    const nm = (u) => u && u.items.map((x) => x.name + x.grams).join(); const out = [nm(usualMeal(mo, 'breakfast')), nm(usualMeal(addDays(mo, 5), 'breakfast')), usualMeal(mo, 'lunch')];
    S.diary = { [addDays(mo, -3)]: [e('A', 100)], [addDays(mo, -4)]: [e('A', 100)] }; out.push(usualMeal(mo, 'breakfast'));   // zweimal ist noch keine Gewohnheit
    S.diary = {}; for (let i = 1; i <= 21; i++) S.diary[addDays(dayKey(), -i)] = [e('Skyr', 250), e('Beeren', 100)];
    save(); render(); return out;
  });
  assert.deepEqual(r, ['Skyr250,Beeren100', 'Semmel60', null, null]);
  await p.click('#nav [data-nav=food]'); const bf = '#main .card:has([data-meal=breakfast]) ';
  assert.equal(await p.$$eval('.usual', (x) => x.length), 1); assert.match(await p.textContent(bf + '.usual'), /Skyr.*Beeren.*350/);
  await p.click(bf + '.usual');
  assert.deepEqual(await p.evaluate(() => dayEntries(dayKey()).map((x) => [x.name, x.meal, x.kcal])), [['Skyr', 'breakfast', 250], ['Beeren', 'breakfast', 100]]);
  assert.equal(await p.$$eval('.usual', (x) => x.length), 0); await p.click('[data-action=usual-undo]');
  assert.equal(await p.evaluate(() => dayEntries(dayKey()).length), 0);
  await p.click(bf + '.add-round'); await p.click('#sheet .usual');            // auch im Eintragen-Dialog
  assert.equal(await p.isVisible('#sheet'), false); assert.equal(await p.evaluate(() => dayEntries(dayKey()).length), 2);
  await p.click('[data-action=day][data-d="1"]'); await p.click(bf + '.usual');   // morgen: nur geplant
  assert.equal(await p.evaluate(() => dayEntries(addDays(dayKey(), 1)).every((x) => x.planned)), true);
  noErrors(p);
});

test('Tellerfoto: Nährwerte der Speisenliste sind plausibel', async () => {
  const p = await openApp(srv.url, baseState());
  const bad = await p.evaluate(async () => (await kiDishes()).filter((d) => { const c = 4 * d.n.p + 4 * d.n.c + 9 * d.n.f; const alk = /Bier|wein$/.test(d.name); return !(d.n.kcal > 0 && d.n.kcal <= 650) || !(d.portion >= 30 && d.portion <= 550) || !(d.len > 0) || (!alk && Math.abs(c - d.n.kcal) > Math.max(20, d.n.kcal * 0.15)); }).map((d) => d.name));
  assert.deepEqual(bad, []);
  noErrors(p);
});

// ---------------------------------------------------------------- Benachrichtigungen

// Benachrichtigungen (melder.js): Push-Dienst und Bote nachgebaut, Verschlüsselung echt ----
async function mitPush(ctx, plaene) {
  await ctx.route(/melder\.js/, async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(/const BOTE = '[^']*'/, "const BOTE = 'https://bote.test'") }); });
  await ctx.route(/^https:\/\/bote\.test/, (r) => { if (r.request().method() === 'POST') plaene.push(r.request().postDataJSON()); return r.fulfill({ json: { ok: 1 }, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); });
  await ctx.addInitScript(() => {
    let sub = null; const pm = { getSubscription: async () => sub, subscribe: async () => {
      const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); const p256 = await crypto.subtle.exportKey('raw', k.publicKey); const auth = crypto.getRandomValues(new Uint8Array(16)).buffer;
      sub = { endpoint: 'https://web.push.apple.com/x', getKey: (n) => (n === 'auth' ? auth : p256), unsubscribe: async () => { sub = null; return true; } }; return sub; } };
    Object.defineProperty(navigator, 'serviceWorker', { value: { ready: Promise.resolve({ pushManager: pm }), register: async () => {}, getRegistration: async () => null } });
    window.PushManager = function () {}; let perm = 'default';
    window.Notification = { get permission() { return perm; }, requestPermission: async () => (perm = 'granted') };
  });
}

test('Benachrichtigungen: einschalten, nur Offenes erinnern, Pause ist ruhig, ausschalten', async () => {
  const plaene = []; const b = await launch(); const ctx = await b.newContext({ ...devices['iPhone 13'], timezoneId: 'Europe/Vienna' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort()); await mitPush(ctx, plaene);
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); await p.clock.install({ time: new Date('2026-12-28T06:00:00+01:00') });   // Montag
  await p.addInitScript((s) => { if (!localStorage.getItem('ideal-v1')) localStorage.setItem('ideal-v1', JSON.stringify(s)); }, { ...baseState(), weights: [{ date: '2026-12-20', kg: 92 }], pauses: [{ type: 'vacation', from: '2026-12-30', to: '2027-01-03' }] });
  await p.goto(srv.url); await p.waitForSelector('#main h1'); await p.evaluate(() => { S.habits.forEach((h) => { if (h.cat === 'Supplemente') h.active = h.id === 'zinc'; }); save(); });
  const warten = async (n) => { for (let i = 0; i < 60 && plaene.length < n; i++) { await p.clock.runFor(500); await new Promise((ok) => setTimeout(ok, 50)); } assert.equal(plaene.length, n); return plaene[n - 1].liste.map((x) => new Date(x.t).toLocaleString('sv-SE', { timeZone: 'Europe/Vienna' }).slice(0, 16)); };
  await p.click('#nav [data-nav=settings]'); await p.click('[data-action=pf][data-id=remind]'); await p.click('[data-action=remind-start]'); let l = await warten(1);
  assert.deepEqual(l.slice(0, 7), ['2026-12-28 08:00', '2026-12-28 17:00', '2026-12-28 20:00', '2026-12-29 08:00', '2026-12-29 20:00', '2027-01-04 08:00', '2027-01-04 17:00']);
  assert.doesNotMatch(JSON.stringify(plaene[0]), /Supplemente|Essen|Training/);
  await p.waitForSelector('[data-action=remind-off]'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'kein seitliches Wackeln');
  await p.evaluate(() => { S.habitLog[dayKey()] = { zinc: true }; save(); }); l = await warten(2); assert.equal(l[0], '2026-12-28 17:00');   // Supplement abgehakt
  await p.click('#remind-card .switch:has([data-id=weigh])'); l = await warten(3); assert.equal(l[0], '2026-12-28 07:00');
  await p.fill('[data-bind=remind-at][data-id=weigh]', '06:30'); await p.dispatchEvent('[data-bind=remind-at][data-id=weigh]', 'change'); l = await warten(4); assert.equal(l[0], '2026-12-28 06:30');
  await p.click('[data-action=remind-off]'); assert.deepEqual(await warten(5), []); await p.waitForSelector('[data-action=remind-start]');
  noErrors(p); await ctx.close();
});

// ---------------------------------------------------------------- Kurze Seiten
test('Heute kurz: ein Hinweis, Vorschlag eintragen, Noch offen abhaken und zurücknehmen, alles erledigt', async () => {
  const diary = {}; for (let i = 1; i < 10; i++) diary[ago(i)] = [{ id: 'a' + i, name: 'X', meal: 'lunch', kcal: 2000, p: 90, c: 1, f: 1 }];
  diary[today()] = [{ id: 'pl', name: 'Skyr', meal: 'breakfast', kcal: 158, p: 27, c: 10, f: 1, planned: true }];
  const p = await openApp(srv.url, baseState({ diary, pauses: [{ from: ago(1), to: today(), type: 'sick' }] }));
  // höchstens ein Hinweis offen, der Rest auf Tipp
  const notes = () => p.$$eval('.notes > :not(.notes-more)', (e) => e.length);
  assert.equal(await notes(), 1); assert.ok(await p.$('.plan-hint')); const mehr = Number((await p.textContent('.notes-more')).match(/noch (\d) Hinweise/)[1]); assert.ok(mehr >= 2);   // je nach Wochentag einer mehr
  await p.click('.notes-more'); assert.equal(await notes(), mehr + 1); assert.ok(await p.$('.backup-hint')); await p.click('.notes-more'); assert.equal(await notes(), 1);
  // Vorschlag landet bei einer Mahlzeit, die noch leer ist
  const top = await evalS(p, () => ({ type: topRec.type, kcal: Math.round(topRec.m.kcal), leer: !dayEntries(dayKey()).some((e) => e.meal === topRec.type) }));
  assert.ok(top.leer); await p.click('[data-action=suggest-top]');
  assert.ok(Math.abs(await evalS(p, (m) => dayEntries(dayKey()).filter((e) => e.meal === m).reduce((x, e) => x + e.kcal, 0), top.type) - top.kcal) < 3);
  // was die App selbst zählt, steht nicht unter „Noch offen“
  const open = () => p.$$eval('.habit-rows [data-action=habit]', (e) => e.map((x) => x.dataset.id));
  let o = await open(); assert.ok(o.includes('noalcohol') && o.includes('water'), String(o)); assert.ok(!o.some((x) => ['steps', 'nosweets'].includes(x)), String(o));
  await p.click('.habit-rows [data-id=noalcohol]'); assert.ok(!(await open()).includes('noalcohol')); assert.match(await p.textContent('#toast'), /erledigt/);
  await p.click('.habit-rows [data-id=water]'); assert.match(await p.textContent('.habit-rows [data-id=water]'), /1 \/ 8/);
  // zurücknehmen über „x von y erledigt“, der Dialog zeichnet sich neu
  await p.click('[data-action=habits-all]'); await p.click('#sheet .habit.done[data-id=noalcohol]'); assert.equal(await p.$('#sheet .habit.done[data-id=noalcohol]'), null);
  await p.click('#sheet .close'); assert.ok((await open()).includes('noalcohol'));
  // alles erledigt
  await evalS(p, () => { S.habitLog[dayKey()] = Object.fromEntries(S.habits.filter((h) => h.type !== 'auto').map((h) => [h.id, h.type === 'check' ? true : h.goal])); save(); render(); });
  assert.deepEqual(await open(), []); assert.match(await p.textContent('.open-sec h2'), /Für heute alles erledigt/);
  // gestern: nachtragen geht weiter
  await p.click('[data-action=day][data-d="-1"]'); await p.click('.habit-rows [data-id=noalcohol]'); assert.equal(await evalS(p, (k) => S.habitLog[k].noalcohol, ago(1)), true);
  noErrors(p);
});

test('Profil als Liste: jede Unterseite öffnet, zurück an dieselbe Stelle, Werte ziehen nach', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=settings]');
  for (const id of await p.$$eval('[data-action=pf]', (e) => e.map((x) => x.dataset.id))) { await p.click(`[data-action=pf][data-id=${id}]`); assert.ok((await p.textContent('#sheet')).trim().length > 60, id); await p.click('#sheet .close'); }
  assert.match(await p.textContent('#main'), /Blutwerte.*Gewohnheiten.*Widget.*Alle Daten löschen/s);
  await p.evaluate(() => window.scrollTo(0, 300)); const y = await p.evaluate(() => scrollY); assert.ok(y > 100);
  await p.click('[data-action=pf][data-id=essen]'); await p.selectOption('[data-bind=snack-budget]', '200'); await p.click('#sheet .close');
  assert.match(await p.textContent('[data-action=pf][data-id=essen]'), /200 kcal/); assert.equal(await p.evaluate(() => scrollY), y);
  await p.click('[data-action=pf][data-id=person]'); await p.fill('#sheet input[name=goalWeight]', '78'); await p.click('#sheet button.main');
  assert.ok(await p.$eval('#sheet-backdrop', (e) => e.hidden)); assert.match(await p.textContent('[data-action=pf][data-id=person]'), /Ziel 78 kg/);
  noErrors(p);
});

test('Verlauf: leere Bereiche nur als Zeile, erstes Foto öffnet den Bereich; Tippflächen mindestens 44', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=progress]');
  assert.match(await p.textContent('#empty-areas'), /Körpermaße.*Fortschrittsfotos.*Kraft.*Naschen-Muster/s); assert.equal(await p.$('#photo-grid'), null);
  await p.click('[data-action=photo-add]'); assert.ok(await p.$('input[name=pose]')); assert.doesNotMatch(await p.textContent('#empty-areas'), /Fortschrittsfotos/);
  await p.setInputFiles('#photo-input', { name: 'f.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
  await p.waitForSelector('#photo-grid .ph'); await p.click('#nav [data-nav=today]'); await p.click('#nav [data-nav=progress]'); await p.waitForSelector('#photo-grid .ph');
  await evalS(p, () => { S.measures.push({ date: dayKey(), waist: 98 }); save(); render(); }); assert.doesNotMatch(await p.textContent('#empty-areas'), /Körpermaße/);
  for (const v of ['today', 'food', 'dishes', 'training', 'progress', 'settings']) { await p.click(`#nav [data-nav=${v}]`);
    const klein = await p.$$eval('#main button, #main summary, #main select, #main a.rowb', (e) => e.filter((x) => x.offsetParent && x.getBoundingClientRect().height < 43.5).map((x) => x.dataset.action || x.className));
    assert.deepEqual(klein, [], v); }
  noErrors(p);
});

// ---------------------------------------------------------------- Halten, Schwangerschaft, verlässliche Daten
const week = (n, kg, step = 0) => Array.from({ length: n }, (_, i) => ({ date: ago(n - 1 - i), kg: +(kg + i * step).toFixed(2) }));
test('Ziel erreicht: Angebot zum Halten, danach kein Defizit mehr und Korrektur nur außerhalb des Rahmens', async () => {
  const b = baseState(); const p = await openApp(srv.url, baseState({ weights: week(20, 79.5), profile: { ...b.profile, goalWeight: 80, rate: 0.5, kcalOverride: null } }));
  assert.match(await p.textContent('.notes'), /80 kg geschafft/);
  const def = await evalS(p, () => targets().deficit); assert.ok(def > 300);
  await p.click('[data-action=hold-start]');
  const r = await evalS(p, () => ({ d: Math.abs(targets().deficit), rate: S.profile.rate, kg: S.profile.holdKg, hint: rateHint(weeklyChange(), targets()), ms: milestones(), fc: goalForecast() }));
  assert.ok(r.d < 10); assert.equal(r.rate, 0); assert.equal(r.kg, 80); assert.match(r.hint, /stabil/); assert.equal(r.fc, null);
  // eine Woche mit 2,5 kg mehr → Angebot, danach wieder zurück
  await evalS(p, () => { S.profile.holdSince = addDays(dayKey(), -40); S.weights = Array.from({ length: 30 }, (_, i) => ({ date: addDays(dayKey(), -29 + i), kg: 82.5 })); save(); render(); });
  const t0 = await evalS(p, () => targets().kcal);
  await p.click('[data-action=hold-adj]'); assert.ok(Math.abs(await evalS(p, () => targets().kcal) - (t0 - 300)) <= 10);
  await evalS(p, () => { S.weights = S.weights.map((w) => ({ ...w, kg: 79.8 })); dataVer++; checkGoal(); });
  assert.equal(await evalS(p, () => S.profile.holdAdj), 0);
  // keine Antwort: nach drei Wochen unter dem Ziel hält Ideal von selbst
  await evalS(p, () => { S.profile.rate = 0.5; S.weights = Array.from({ length: 25 }, (_, i) => ({ date: addDays(dayKey(), -24 + i), kg: 79 })); dataVer++; checkGoal(); });
  assert.equal(await evalS(p, () => S.profile.rate), 0);
  await evalS(p, () => { for (const v of Object.keys(views)) { view = v; render(); } weightSheet(); PF.ziel(); PF.person(); });
  noErrors(p);
});

test('Schwangerschaft und Stillzeit: nie ein Defizit, kein Rat zu weniger Essen; schlanke Personen nur sanft', async () => {
  const b = baseState(); const prof = { ...b.profile, sex: 'f', age: 32, height: 168, weight: 70, goalWeight: 62, rate: 1, kcalOverride: null };
  const p = await openApp(srv.url, baseState({ weights: week(20, 70, 0.05), profile: prof }));
  const r = await evalS(p, () => {
    const o = { vor: targets().deficit }; S.settings.supp = { phase: 'preg' }; o.preg = targets().deficit; S.profile.kcalOverride = 1300; o.fest = targets().deficit; S.profile.kcalOverride = null;
    o.karten = goalCard() + tempoBanner() + checkinCard(); o.hint = rateHint(weeklyChange(), targets()); S.settings.supp.phase = 'still'; o.still = targets().deficit; S.settings.supp.phase = 'none';
    S.profile.height = 190; const T = targets(); o.schlank = T.deficit; o.bmi = T.bmi; o.text = rateHint({ perWeek: 0, days: 14 }, T); return o;
  });
  assert.ok(r.vor > 200); for (const k of ['preg', 'fest', 'still']) assert.ok(Math.abs(r[k]) < 10, k + r[k]);
  assert.equal(r.karten, ''); assert.doesNotMatch(r.hint, /weniger/); assert.ok(r.bmi > 18.5 || r.schlank < 10); assert.ok(r.schlank <= 310); assert.doesNotMatch(r.text, /kcal weniger/);
  noErrors(p);
});

test('Profil speichern behält den gelernten Verbrauch und lehnt unsinnige Zielgewichte ab', async () => {
  const b = baseState(); const p = await openApp(srv.url, baseState({ profile: { ...b.profile, tdeeFactor: 1.12, kcalOverride: null } }));
  const vor = await evalS(p, () => targets().kcal);
  const speichern = (g) => evalS(p, (v) => { openLive(PF.person); const f = document.querySelector('form[data-form=profile]'); f.goalWeight.value = v; forms.profile(new FormData(f), f); return { g: S.profile.goalWeight, f: S.profile.tdeeFactor, k: targets().kcal, t: document.querySelector('#toast').textContent }; }, g);
  const a = await speichern('78'); assert.equal(a.f, 1.12); assert.equal(a.k, vor); assert.equal(a.g, 78);
  const c = await speichern('8'); assert.equal(c.g, 78); assert.match(c.t, /zu niedrig/);
  const d = await speichern('300'); assert.equal(d.g, 78); assert.match(d.t, /über deinem Gewicht/);
  noErrors(p);
});

test('Check-in: in und kurz nach einer Pause keine Rechnung, sonst höchstens 150 kcal auf einmal', async () => {
  const diary = {}; for (let i = 24; i >= 1; i--) diary[ago(i)] = [{ id: 'x' + i, name: 'Tag', meal: 'lunch', kcal: 3400, p: 170, c: 200, f: 70 }];
  const b = baseState(); const p = await openApp(srv.url, baseState({ weights: week(25, 92), diary, profile: { ...b.profile, kcalOverride: null } }));
  const r = await evalS(p, () => { const e = energyEstimate(); const cur = targets().tdee; const o = { roh: e.est, schritt: e.next - cur };
    S.dietBreaks = [{ from: addDays(dayKey(), -16), to: addDays(dayKey(), -3) }]; o.nach = energyEstimate().ready; S.dietBreaks = [{ from: addDays(dayKey(), -5), to: addDays(dayKey(), 5) }]; o.in = energyEstimate().ready; S.dietBreaks = []; return o; });
  assert.ok(r.roh > 3200); assert.ok(r.schritt > 50 && r.schritt <= 150.5, String(r.schritt)); assert.equal(r.nach, false); assert.equal(r.in, false);
  noErrors(p);
});

test('Speicher voll: Warnung bleibt stehen; abgebrochenes Backup zählt nicht; Alles löschen löscht auch Fotos', async () => {
  const p = await openApp(srv.url, baseState());
  await evalS(p, () => { window._set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('QuotaExceeded'); }; save(); toast('Schnitzel eingetragen'); });
  assert.match(await p.textContent('#save-bar'), /Speicher voll/);
  await evalS(p, () => { Storage.prototype.setItem = window._set; save(); }); assert.equal(await p.$('#save-bar'), null);
  const r = await evalS(p, async () => {
    delete S.settings.lastBackup; navigator.canShare = () => true; navigator.share = async () => { throw new DOMException('x', 'AbortError'); };
    await actions.export(); const ab = S.settings.lastBackup || null; navigator.share = async () => {}; await actions.export(); const ok = S.settings.lastBackup === dayKey();
    await PhotoDB.put({ id: 'f1', date: dayKey(), pose: 'Vorne', blob: new Blob(['x']) }); window.confirm = () => true; actions.reset(); await new Promise((x) => setTimeout(x, 300));
    return { ab, ok, fotos: (await PhotoDB.all()).length, supps: S.habits.filter((h) => h.active && h.cat === 'Supplemente').length, profil: S.profile };
  });
  assert.deepEqual(r, { ab: null, ok: true, fotos: 0, supps: 0, profil: null });
  noErrors(p);
});

test('Essen: richtiger Tag, neuer Tag, Rückgängig, Vortag ohne Doppeltes, Stück bleibt Stück', async () => {
  const p = await openApp(srv.url, baseState());
  // „Alle Gerichte“ behält Tag und Mahlzeit
  await evalS(p, () => { foodDate = addDays(dayKey(), -1); view = 'food'; render(); addMeal = 'dinner'; actions['gd-open-tab'](); });
  await p.click('#gd-list [data-action=gd-add]');
  assert.deepEqual(await evalS(p, () => [[...new Set(dayEntries(addDays(dayKey(), -1)).map((e) => e.meal))], dayEntries(dayKey()).length]), [['dinner'], 0]);
  await p.click('#nav [data-nav=dishes]'); assert.equal(await evalS(p, () => gdDay), 0);
  // neuer Tag, während „Essen“ offen ist
  await evalS(p, () => { foodDate = dayKey(); go('food'); lastDay = addDays(dayKey(), -1); foodDate = lastDay; newDay(); }); assert.equal(await evalS(p, () => foodDate === dayKey()), true);
  // Vortag übernehmen: nur Gegessenes, nichts doppelt
  const r = await evalS(p, () => { const cp = () => { actions['copy-day'](); const b = document.querySelector('#sheet button.primary[data-action=cp-take]'); if (b) actions['cp-take'](b); }; const y = addDays(dayKey(), -1); const e = (id, x) => ({ id, meal: 'lunch', name: id, foodId: id, grams: 100, kcal: 300, p: 9, c: 9, f: 9, ...x });
    S.diary[y] = [e('a'), e('b'), e('c', { planned: true })]; S.diary[dayKey()] = []; cp(); const n1 = dayEntries(dayKey()).length; cp(); const n2 = dayEntries(dayKey()).length;
    const o = { n1, n2, gestern: dayTotals(y).kcal }; const id = dayEntries(dayKey())[0].id; const el = document.createElement('i'); el.dataset.id = id; actions['delete-entry'](el); o.weg = dayEntries(dayKey()).length; actions.undo(); o.da = dayEntries(dayKey())[0].id === id; return o; });
  assert.deepEqual(r, { n1: 2, n2: 2, gestern: 600, weg: 1, da: true });
  assert.match(await p.textContent('#main'), /Gestern: 1 Eintrag offen/);
  // Stückware aus den Häufigsten bleibt in Stück
  const pp = await evalS(p, () => { const f = allFoods().find((x) => x.pp); S.diary = {}; for (const i of [1, 2]) S.diary[addDays(dayKey(), -i)] = [{ id: 'q' + i, foodId: f.id, name: f.name, brand: f.brand, n: f.n, portion: 100, pp: true, grams: 200, meal: 'lunch', ...macrosFor(f.n, 200) }]; favoritesHtml(); addFavorite(0); return dayEntries(dayKey())[0].pp; });
  assert.equal(pp, true);
  // Pause löschbar und ohne Serienverlust
  assert.equal(await evalS(p, () => { S.diary = {}; for (let i = 0; i < 12; i++) if (i < 3 || i > 5) S.diary[addDays(dayKey(), -i)] = [{ id: 'z' + i, meal: 'lunch', name: 'x', kcal: 900, p: 1, c: 1, f: 1 }]; S.pauses = [{ from: addDays(dayKey(), -5), to: addDays(dayKey(), -3), type: 'sick' }]; return loggingStreak(); }), 9);
  noErrors(p);
});

test('Suche und Freitext: österreichische Wörter, einfache Lebensmittel, halbe Stücke', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, async () => { await loadBls(); const t = parseFoodText('2 Scheiben Brot mit Käse und 1 Handvoll Mandeln und eine halbe Avocado').map((x) => [x.food && x.food.name, x.grams]);
    const first = (q) => (localMatches(q)[0] || {}).name || ''; return { t, k: first('krügerl'), g: first("g'spritzter"), kn: first('kasnocken'), ei: first('eiernockerl'), pü: first('erdapfelpüree'), ma: first('marillenknödel'), sy: expandWord('marillenknödel') }; });
  assert.deepEqual(r.t, [['Vollkornbrot', 100], ['Gouda', 20], ['Mandeln', 25], ['Avocado', 70]]);
  assert.equal(r.k, 'Bier'); assert.match(r.g, /[Ss]pritz/); assert.equal(r.kn, 'Käsespätzle'); assert.equal(r.ei, 'Eiernockerl'); assert.match(r.pü, /püree/i); assert.doesNotMatch(r.ma, /Aprikose roh/); assert.ok(r.sy.includes('aprikosenknödel'));
  noErrors(p);
});

// ---------------------------------------------------------------- Mobility
test('Mobility-Daten: jeder Verweis stimmt, jede Figur zeichnet, vor dem Training nichts lange gehalten', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => { const bad = []; const E = MB.uebungen; const all = [...MB.ablaeufe.map((a) => [a.id, a.s, a.sek]), ...MB.programme.flatMap((q) => q.wochen.map((w, i) => [q.id + i, w.s, w.sek]))];
    for (const [id, s, sek] of all) { for (const [x, , n] of s) if (!E[x] || !(n > 0)) bad.push(id + x); if (Math.abs(mobTotal(s.map(([i, w, n]) => ({ id: i, wert: w, sets: n }))) - sek) > 1) bad.push('Zeit ' + id); }
    for (const a of MB.ablaeufe.filter((x) => x.gruppe === 'vor')) for (const [x, w, n] of a.s) if (E[x].mass === 'sek' && w * n >= 60) bad.push('lang ' + x);
    for (const [id, u] of Object.entries(E)) { u.tausch.forEach((t) => { if (!E[t]) bad.push('Tausch ' + t); }); if (!MB.bereiche[u.bereich] || !MOB_POS[u.pos] || !u.text || !u.fehler || !u.leichter) bad.push('Feld ' + id); if (u.fig && /NaN|undefined/.test(mobFig(id, 'paar'))) bad.push('Figur ' + id); }
    Object.values(MB.vor).forEach((v) => { if (!mobRoutine(v)) bad.push(v); }); MB.tests.forEach((t) => t.a.forEach((x) => { if (x[2] && !mobRoutine(x[2])) bad.push(x[2]); }));
    return { bad, n: Object.keys(E).length, f: Object.values(E).filter((u) => u.fig).length, a: MB.ablaeufe.length }; });
  assert.deepEqual(r.bad, []); assert.equal(r.n, 100); assert.equal(r.f, 100); assert.equal(r.a, 36); noErrors(p);
});

test('Mobility-Ablauf: starten, Seite wechseln, Pause beim Weglegen, fertig hakt die Gewohnheit ab', async () => {
  const st = baseState(); const p = await openApp(srv.url, st);
  await evalS(p, () => { const h = S.habits.find((x) => x.id === 'stretch'); h.active = true; save(); });
  await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=andere]'); await p.click('#mob-card [data-action=mob-open]'); assert.match(await p.textContent('#sheet'), /Täglich 5.*Etwa 5 Minuten/s);
  await p.click('[data-action=mob-go]'); assert.match(await p.textContent('.mobi'), /1 von 6.*Katze und Kuh.*Bereitmachen/s); assert.equal(await p.isVisible('#nav'), false);
  // Schritt läuft ab und geht von selbst weiter
  await evalS(p, () => { S.mobAct.end = Date.now() - 1; mobTickFn(); }); assert.equal(await p.getAttribute('.mobi', 'data-t'), 'work');
  // Handy weggelegt: pausiert; nach Neuladen weiter an derselben Stelle
  await evalS(p, () => mobPause()); assert.match(await p.textContent('.mobi-btns'), /Weiter/); const step = await evalS(p, () => S.mobAct.step);
  await p.reload(); await p.click('#nav [data-nav=training]'); assert.equal(await evalS(p, () => S.mobAct.step), step); await p.click('[data-action=mob-resume]'); assert.ok(await evalS(p, () => mobRun()));
  // überspringen zählt nicht als gemacht, durchlaufen schon
  await p.click('[data-action=mob-next]'); assert.deepEqual(await evalS(p, () => S.mobAct.ok), {});
  const seen = await evalS(p, () => { const t = []; let g = 0; while (S.mobAct && g++ < 60) { t.push(mobSteps(S.mobAct.list)[S.mobAct.step].t + (document.querySelector('.figur.flip') ? '!' : '')); S.mobAct.end = Date.now() - 1; mobTickFn(); } return t; });
  assert.ok(seen.includes('side!') && seen.includes('work!')); assert.match(await p.textContent('#sheet'), /5 von 6 Übungen/);
  const r = await evalS(p, () => ({ n: S.mobility.length, w: S.workouts.length, h: habitDone(S.habits.find((x) => x.id === 'stretch'), dayKey()), d: S.mobility[0].done }));
  assert.deepEqual(r, { n: 1, w: 0, h: true, d: 5 });
  await p.click('#sheet [data-action=close-sheet].primary'); await p.click('[data-action=tr-go][data-v=rueck]'); assert.match(await p.textContent('#main'), /Beweglichkeit: Täglich 5/);
  noErrors(p);
});

test('Mobility: tauschen, ausblenden, Aufwärmen im Training, 4-Wochen-Programm, Pause in der Schwangerschaft', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => { const o = {}; const c = mobCfg(); const rt = mobRoutine('taeglich-5'); const n0 = mobList(rt).length;
    c.swap = { 'taeglich-5': { 'katze-kuh': 'nadel' } }; o.tausch = mobList(rt)[0].id; c.hide = ['nadel']; const l = mobList(rt); o.weg = !l.some((x) => x.id === 'nadel') && l.length === n0 && new Set(l.map((x) => x.id)).size === l.length; c.hide = []; c.swap = {};
    startWorkout('p-a'); o.warm = mobWarmId(S.active); o.row = mobWarmRow(S.active).includes('Aufwärmen'); S.active.exercises[0].sets[0].done = true; o.row2 = mobWarmRow(S.active); S.active = null;
    c.prog = { id: 'prog-hocke', week: 1, n: 2 }; view = 'training'; mobId = 'prog:prog-hocke'; mobGo(); let g = 0; while (S.mobAct && g++ < 99) { S.mobAct.end = Date.now() - 1; mobTickFn(); } o.frage = document.querySelector('#sheet').textContent.includes('Woche 1 geschafft'); const el = document.createElement('i'); el.dataset.v = '1'; actions['mob-week'](el); o.week = [c.prog.week, c.prog.n]; closeSheet();
    S.profile.sex = 'f'; S.settings.supp = { phase: 'preg' }; render(); o.preg = document.querySelector('#mob-card') === null && mobWarmRow({ exercises: [{ name: 'Kniebeuge', sets: [] }] }) === ''; mobId = 'taeglich-5'; mobGo(); o.kein = !S.mobAct; return o; });
  assert.deepEqual(r, { tausch: 'nadel', weg: true, warm: 'vor-kniebeuge', row: true, row2: '', frage: true, week: [2, 0], preg: true, kein: true });
  noErrors(p);
});

// ---------------------------------------------------------------- Training, zweite Runde
test('Neue Übungen und Pläne: alles bekannt, Muskeln und Art stimmen, jeder Plan lässt sich übernehmen', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => { const bad = [];
    for (const [n, m] of Object.entries(TRAIN.meta)) { if (JSON.stringify(musclesOf(n)) !== JSON.stringify(m.m)) bad.push('Muskel ' + n); const k = exKind(n, '8–12'); for (const f in m.k || {}) if ((f === 'bar' ? isBar(n) : k[f]) !== m.k[f]) bad.push(f + n); if (!trainCue(n) || !trainStd(n)) bad.push('Text ' + n); }
    for (const l of TRAIN.ladders) for (const n of l) if (!Object.values(TRAIN.slots).flat().some((o) => o[0] === n)) bad.push('Leiter ' + n);
    for (const pl of TRAIN.plans) for (const d of TRAIN.gym[pl.id]) for (const [n, s, w, rest] of d.ex) if (!trainCue(n) && !['Bankdrücken'].includes(n) || !(s > 0) || !w || !rest || !Object.keys(musclesOf(n)).length && !(TRAIN.meta[n] || {}).m) bad.push(pl.id + n);
    const out = []; for (const pl of TRAIN.plans) { tpD = { place: pl.place, level: null, days: 3, short: 0, equip: [], none: false, khKg: [], kbKg: [], list: true, tpl: pl.id }; tpD.days = pl.perWeek; openLive(planSheet); if (!document.querySelector('#sheet [data-action=tp-apply]')) bad.push('Vorschau ' + pl.id); actions['tp-apply'](); const q = S.plans.filter((x) => x.prog === pl.place); if (q.length !== TRAIN.gym[pl.id].length || curProg() !== pl.place) bad.push('übernommen ' + pl.id); startWorkout(q[0].id); if (S.active.exercises.length !== q[0].exercises.length) bad.push('Start ' + pl.id); out.push(pl.id); S.active = null; const b = document.createElement('i'); actions['tp-open'](b); if (!document.querySelector('#sheet h2')) bad.push('wieder offen'); closeSheet(); }
    const ss = tpPlans({ place: 'gym', tpl: 'gym-20' })[0].exercises.map((e) => !!e.ss);
    return { bad, n: out.length, ss, swing: musclesOf('Kettlebell-Swing (KB)').Gesäß, neu: Object.keys(TRAIN.meta).length }; });
  assert.deepEqual(r.bad, []); assert.equal(r.n, 13); assert.deepEqual(r.ss.slice(0, 4), [true, false, true, false]); assert.ok(r.swing); assert.equal(r.neu, 68); noErrors(p);
});

const heute = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function kraftStand(drop) {   // 6 Wochen Abnehmen, 6 Einheiten mit drei Übungen
  const st = baseState(); st.weights = []; for (let d = 42; d >= 0; d -= 2) st.weights.push({ date: heute(d), kg: 88 + d * 0.07 });
  st.workouts = [40, 33, 26, 19, 11, 4].map((d, i) => ({ id: 'w' + d, date: heute(d), name: 'x', duration: 1e6, volume: 1, exercises: ['Kniebeuge', 'Bankdrücken', 'Latziehen'].map((name) => ({ name, target: '6–10', sets: [1, 2].map(() => ({ kg: 80 * (i > 3 ? 1 - drop : 1), reps: 8, done: true })) })) }));
  return st;
}
test('Kraft beim Abnehmen: gehalten ist kein Stillstand, echter Rückgang nennt eine Ursache', async () => {
  let p = await openApp(srv.url, kraftStand(0)); await p.click('#nav [data-nav=training]');
  assert.match(await p.textContent('.strength'), /Gewicht −[\d,]+ kg, Kraft gehalten/); assert.equal(await evalS(p, () => isStalled('Kniebeuge', '6–10')), false); assert.doesNotMatch(await p.textContent('#main'), /Entlastungswoche empfohlen/); noErrors(p);
  p = await openApp(srv.url, kraftStand(0.1)); await p.click('#nav [data-nav=training]'); assert.match(await p.textContent('#main'), /Deine Kraft geht zurück/); assert.doesNotMatch(await p.textContent('#main'), /Kraft gehalten/); noErrors(p);
});

test('Volle Woche: vier Übungen, je zwei Sätze, gleiches Gewicht, Wochenziel wird 1', async () => {
  const p = await openApp(srv.url, kraftStand(0)); p.on('dialog', () => {}); await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=plaene]'); await p.click('[data-action=hold-week]');
  const r = await evalS(p, () => ({ hold: S.active.hold, n: S.active.exercises.length, s: S.active.exercises.map((e) => e.sets.length), kg: S.active.exercises.find((e) => e.name === 'Kniebeuge').sets[0], goal: trainGoal() }));
  assert.equal(r.hold, true); assert.equal(r.n, 4); assert.deepEqual(r.s, [2, 2, 2, 2]); assert.equal(r.kg.kg, 80); assert.equal(r.kg.reps, 8); assert.equal(r.goal, 1);
  await evalS(p, () => { S.active.exercises.forEach((e) => e.sets.forEach((s) => { s.done = true; if (!s.reps) s.reps = 8; })); actions['finish-workout'](); }); assert.equal(await evalS(p, () => S.workouts.at(-1).hold), true); noErrors(p);
});

test('Ausdauer: eintragen, harte Minuten doppelt, Ziel wächst nach zwei geschafften Wochen, rückgängig', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]'); await p.click('[data-action=ca-open]'); await p.click('#sheet [data-k=art][data-v=laufen]'); await p.click('#sheet [data-k=min][data-v="20"]'); await p.click('#sheet [data-k=talk][data-v=kaum]'); await p.click('[data-action=ca-save]');
  assert.match(await p.textContent('#main'), /Diese Woche 40 von 60 Min/); assert.match(await p.textContent('#main'), /Laufen/);
  const kcal = await evalS(p, () => targets().kcal); await p.click('#toast button'); assert.equal(await evalS(p, () => S.extra.length), 0); assert.equal(await evalS(p, () => targets().kcal), kcal);
  const g = await evalS(p, () => { const o = []; S.extra = []; o.push(cardioGoal()); for (const w of [21, 14]) S.extra.push({ id: 'a' + w, date: addDays(weekStart(), -w), kind: 'cardio', art: 'rad', name: 'Rad', min: 70, sec: 4200, talk: 'saetze' }); S.extra.push({ id: 'z', date: addDays(weekStart(), -7), kind: 'cardio', art: 'rad', name: 'Rad', min: 10, sec: 600, talk: 'saetze' }); o.push(cardioGoal()); for (let i = 1; i < 40; i++) S.extra.push({ id: 'b' + i, date: addDays(weekStart(), -7 * i), kind: 'cardio', art: 'rad', name: 'Rad', min: 300, sec: 1, talk: 'saetze' }); o.push(cardioGoal()); return o; });
  assert.deepEqual(g, [60, 75, 150]); noErrors(p);
});

test('Abwechslung: alle Einheiten laufen bis zum Ende, Karten kommen je einmal, Probe merkt den Bestwert, in der Schwangerschaft gesperrt', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=andere]'); await p.click('[data-action=kr-list][data-v=kb]'); await p.click('#sheet [data-id=kb-start]'); await p.click('[data-action=kr-go]');
  assert.match(await p.textContent('.mobi'), /Runde 1 von 5.*5× Kreuzheben.*3× Halo je Richtung/s); await p.click('[data-action=kr-next]'); assert.match(await p.textContent('.mobi'), /Pause\s*Dann Runde 2/); await p.click('[data-action=kr-pause]'); assert.equal(await evalS(p, () => krOn()), false);
  await p.reload(); await p.click('#nav [data-nav=training]'); await p.click('[data-action=kr-resume]'); await p.click('[data-action=kr-next]'); assert.match(await p.textContent('.mobi'), /Runde 2 von 5/);
  const r = await evalS(p, () => { const bad = []; S.krAct = null; S.extra = [];
    for (const [id, m] of Object.entries(KR.moves)) { if (!m.text || /NaN|undefined/.test(krFig(id, 'paar')) || (m.mob && !krFig(id, 'A'))) bad.push(id); }
    for (const s of [...KR.sessions, ...KR.proben.map((x) => krFind('probe-' + x.id))]) { krId = s.id; krDeck = 52; if (s.t.some((t) => !KR.moves[t[0]])) bad.push('Übung ' + s.id); openLive(krPreview); krGo(); const deck = S.krAct.deck; if (deck && new Set(deck).size !== 52) bad.push('Stapel'); let g = 0; while (S.krAct && g++ < 200) { if (/undefined|NaN/.test(document.querySelector('.mobi').textContent)) bad.push('Text ' + s.id); if (S.krAct.end) S.krAct.end = 0; S.krAct.since -= 20000; if (S.krAct.end === 0) krStep(); else krStep(); } if (g > 190 || S.extra.at(-1).sid !== s.id) bad.push('Ende ' + s.id); }
    const n = S.extra.length; S.profile.sex = 'f'; S.settings.supp = { phase: 'preg' }; closeSheet(); render(); krId = 'tiere'; krGo(); return { bad, n, preg: !S.krAct && !document.querySelector('[data-action=kr-list]'), best: krBest('plank') > 0, w: S.workouts.length }; });
  assert.deepEqual(r, { bad: [], n: 35, preg: true, best: true, w: 0 }); noErrors(p);
});

// ---------------------------------------------------------------- Essstile, War das alles, Einträge verschieben
test('Essstile: Kalorien bleiben gleich, Verteilung stimmt, Vorschläge und Planer passen dazu', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => { const bad = []; const base = targets().kcal; const out = {};
    for (const id of ['bal', 'med', 'lc', 'keto']) for (const k of ['mixed', 'veg', 'vegan']) { S.settings.stil = { id }; S.settings.supp = { diet: k }; const T = targets(); out[id] = [T.protein, T.carbs, T.fat];
      if (T.kcal !== base) bad.push('kcal ' + id); if (Math.abs(T.protein * 4 + T.carbs * 4 + T.fat * 9 - T.kcal) > 12) bad.push('Summe ' + id);
      for (const type of ['breakfast', 'lunch', 'dinner', 'snack']) for (const st of [null, ...MR_STYLES.map((x) => x[0])]) for (const m of mealRecs(2000, 100, type, st, 1).list) { const c = m.rows.reduce((a, x) => a + x.m.c, 0);
        if (id === 'keto' && c > 12) bad.push('Keto ' + m.tpl.name + c); if (id === 'lc' && c > 45) bad.push('LC ' + m.tpl.name); if (k !== 'mixed' && m.rows.some((x) => FLEISCH_RE.test(x.food.name))) bad.push('Fleisch ' + m.tpl.name); if (id !== 'keto' && (m.tpl.diet || []).includes('keto')) bad.push('Keto falsch'); }
      if (k !== 'vegan') for (const type of ['breakfast', 'lunch', 'dinner', 'snack']) if (mealRecs(2000, 100, type, 'all', 1).list.length < (k === 'veg' && (id === 'lc' || id === 'keto') ? 1 : 3)) bad.push(`wenig ${id} ${k} ${type}`);
      S.planPrefs = { people: 1, preg: false, breakfast: true, snack: true }; const plan = makePlan(3); if (!plan) { if (k !== 'vegan') bad.push('Plan ' + id + k); } else if (id === 'keto' && !plan.dishes.every((d) => findTpl(d.key).diet.includes('keto'))) bad.push('Plan nicht keto');
      suggestHome(900, 60).forEach((x) => { if (k !== 'mixed' && x.food && FLEISCH_RE.test(x.name)) bad.push('Idee ' + x.name); }); gdListHtml(); render(); }
    S.settings.supp = {}; S.settings.stil = { id: 'keto' }; S.planPrefs = { people: 2, preg: true }; out.zwei = makePlan(3).dishes.every((d) => !(findTpl(d.key).diet || []).includes('keto')); openPlanner(); out.info = document.querySelector('#sheet').textContent.includes('bleibt deshalb ausgewogen');
    const lost = [...MEAL_TEMPLATES, ...KETO_TEMPLATES].filter((t) => findTpl(tplKey(t)) !== t || t.items.some((i) => !foodByName(i[0]))).map((t) => t.name); return { bad, out, lost, n: MEAL_TEMPLATES.length }; });
  assert.deepEqual(r.bad, []); assert.deepEqual(r.lost, []); assert.equal(r.out.keto[1], 30); assert.ok(r.out.lc[1] <= 130 && r.out.lc[1] < r.out.bal[1]); assert.ok(r.out.med[2] > r.out.bal[2]); assert.ok(r.out.zwei && r.out.info); noErrors(p);
});

test('Keto: Sicherheitsfragen sperren, Arztfrage braucht Haken, Schätzung pausiert, Schwangerschaft schaltet ab', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=settings]'); await p.click('[data-action=pf][data-id=stil]');
  await p.click('#sheet [data-action=stil][data-v=keto]'); await p.check('#sheet input[value=typ1]'); await p.click('#sheet button.primary'); assert.match(await p.textContent('#sheet'), /nicht geeignet/); assert.equal(await evalS(p, () => dietStyle()), 'bal');
  await p.click('#sheet [data-action=stil-med]'); assert.equal(await evalS(p, () => dietStyle()), 'med'); assert.equal(await evalS(p, () => S.estFrom || ''), '');
  await p.click('#sheet [data-action=stil][data-v=keto]'); await p.check('#sheet input[value=druck]'); await p.click('#sheet button.primary'); assert.match(await p.textContent('#sheet'), /ärztlich besprechen/); await p.click('#sheet button.primary'); assert.equal(await evalS(p, () => dietStyle()), 'med');
  await p.check('#sheet input[name=doc]'); await p.click('#sheet button.primary'); assert.equal(await evalS(p, () => dietStyle()), 'keto'); assert.match(await p.textContent('#sheet'), /Sofort aufhören.*144/s);
  assert.ok(!/druck|typ1/.test(await evalS(p, () => JSON.stringify(S.settings.stil)))); assert.equal(await evalS(p, () => daysBetween(dayKey(), S.estFrom)), 21);
  assert.deepEqual(await evalS(p, () => { const o = []; S.profile.age = 17; o.push(dietStyle()); S.profile.age = 30; S.profile.sex = 'f'; for (const ph of ['kw', 'preg', 'still', 'none']) { S.settings.supp = { phase: ph }; o.push(dietStyle()); } S.settings.supp = { phase: 'preg' }; actions.pf({ dataset: { id: 'stil' } }); o.push(document.querySelectorAll('#sheet [data-action=stil]').length); return o; }), ['bal', 'bal', 'bal', 'bal', 'keto', 2]);
  noErrors(p);
});

test('War das alles: auffälliger Tag wird vor dem Check-in gefragt und zählt nur mit, wenn er stimmt', async () => {
  const st = baseState(); st.weights = []; st.diary = {}; st.checkins = [];
  for (let d = 21; d >= 0; d--) { st.weights.push({ date: heute(d), kg: 90 - (21 - d) * 0.05 }); if (d) st.diary[heute(d)] = (d === 4 ? ['breakfast', 'lunch'] : ['breakfast', 'lunch', 'dinner']).map((meal, i) => ({ id: d + meal, name: 'x', meal, kcal: d === 4 ? 450 : 700, p: 40, c: 60, f: 20 })); }
  const p = await openApp(srv.url, st); assert.match(await p.textContent('.checkin'), /War das alles\?.*900 kcal, ohne Abendessen/s); const a = await evalS(p, () => energyEstimate().avgIn);
  await p.click('.checkin [data-action=day-ok][data-v="0"]'); assert.match(await p.textContent('.checkin'), /Wochen-Check-in/); const b = await evalS(p, () => energyEstimate().avgIn); assert.ok(b > a + 40);
  await p.click('#toast button'); await p.click('.checkin [data-action=day-ok][data-v="1"]'); assert.equal(await evalS(p, () => energyEstimate().avgIn), a); assert.match(await p.textContent('.checkin'), /Wochen-Check-in/); noErrors(p);
});

test('Eine Mahlzeit von gestern übernehmen, Eintrag auf einen anderen Tag schieben, beides rückgängig', async () => {
  const st = baseState(); const e = (id, meal) => ({ id, name: 'Reis ' + id, foodId: 'q' + id, meal, n: { kcal: 100, p: 5, c: 20, f: 1 }, grams: 200, kcal: 200, p: 10, c: 40, f: 2 }); st.diary = { [heute(1)]: [e('a', 'lunch'), e('b', 'dinner')], [heute(0)]: [] };
  const p = await openApp(srv.url, st); await p.click('#nav [data-nav=food]'); await p.click('[data-action=copy-day]'); await p.click('#sheet [data-action=cp-take][data-meal=lunch]');
  assert.deepEqual(await evalS(p, () => dayEntries(dayKey()).map((x) => x.name)), ['Reis a']); await p.click('[data-action=edit-entry]'); await p.fill('#sheet input[name=day]', heute(3)); await p.click('#sheet button.primary');
  assert.deepEqual(await evalS(p, () => [dayEntries(dayKey()).length, dayEntries(addDays(dayKey(), -3)).length]), [0, 1]); await p.click('#toast button'); assert.deepEqual(await evalS(p, () => [dayEntries(dayKey()).length, dayEntries(addDays(dayKey(), -3)).length]), [1, 0]);
  await p.click('[data-action=edit-entry]'); await p.fill('#sheet input[name=day]', heute(-1)); await p.click('#sheet button.primary'); assert.equal(await evalS(p, () => dayEntries(addDays(dayKey(), 1))[0].planned), true); noErrors(p);
});

test('Coach: ein Vorschlag, ganze Woche ohne Unsinn, müde, krank, schwanger, Auswahl', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]');
  assert.equal(await p.$$eval('#main .primary', (l) => l.length), 1, 'ein gelber Knopf'); assert.equal(await p.$$eval('.tr-week span', (l) => l.length), 7); await p.click('[data-action=tr-week]'); assert.equal(await p.$$eval('#sheet .coach-w li', (l) => l.length), 7); await evalS(p, () => closeSheet());
  const r = await evalS(p, () => {
    const o = { bad: [] }; const D0 = Date; const mon = addDays(weekStart(), 7); let cur = mon;
    window.Date = class extends D0 { constructor(...a) { if (a.length) super(...a); else super(`${cur}T12:00:00`); } }; S.workouts = []; S.extra = []; S.mobility = []; S.pauses = []; S.morning = {}; delete S.coach; S.plans.forEach((x) => { delete x.prog; });
    for (const goal of [2, 3, 4, 5, 6]) {   // vier Wochen lang tun, was der Coach sagt
      S.workouts = []; S.extra = []; S.mobility = []; S.profile.trainDays = goal; let row = 0;
      for (let i = 0; i < 28; i++) { cur = addDays(mon, i); const x = coachNow(); const wk = coachWeek(); if (wk.length !== 7 || /undefined|NaN/.test(JSON.stringify([x.title, x.sub, x.why, wk]))) o.bad.push(['text', goal, i]);
        if (x.kind === 'kraft') { S.workouts.push({ id: `${goal}-${i}`, planId: x.plan.id, name: x.title, date: cur, exercises: x.plan.exercises.map((e) => ({ name: e.name, sets: [{ kg: 20, reps: 8, done: true }] })) }); row++; if (coachNow().kind !== 'fertig') o.bad.push(['fertig', goal, i]); } else row = 0;
        if (row > (goal >= 5 ? 4 : 2)) o.bad.push(['reihe', goal, i]);
        if (x.kind === 'mob') S.mobility.push({ id: `m${i}`, date: cur, kind: 'tag' }); if (x.kind === 'spass') S.extra.push({ id: `e${i}`, date: cur, kind: 'kreativ', sid: x.go[1].match(/"(.*)"/)[1], name: x.title, sec: 720 });
        if (x.kind === 'ausdauer') S.extra.push({ id: `c${i}`, date: cur, kind: 'cardio', art: 'gehen', name: 'Gehen', min: 30, talk: 'saetze' }); }
      for (let w = 0; w < 4; w++) { const a = addDays(mon, w * 7); const n = S.workouts.filter((x) => x.date >= a && x.date < addDays(a, 7)).length; if (goal < 4 ? n !== goal : n < 3) o.bad.push(['ziel', goal, w, n]); }
    }
    cur = addDays(mon, 1); S.workouts = []; S.extra = []; S.profile.trainDays = 3; const full = coachNow(); actions['coach-set']({ dataset: { k: 'tired' } }); const x = coachNow(); o.light = [full.light, x.light, x.kind];
    S.pauses = [{ type: 'sick', from: cur, to: cur }]; o.sick = [coachNow().title, coachNow().go || null]; S.pauses = [];
    S.workouts = [{ id: 'alt', planId: S.plans[0].id, name: 'A', date: addDays(cur, -20), exercises: [] }]; delete S.coach; o.back = coachNow().why.includes('20 Tage Pause') && coachNow().light;
    S.plans = []; o.none = coachNow().kind; window.Date = D0; return o;
  });
  assert.deepEqual(r, { bad: [], light: [false, true, 'kraft'], sick: ['Heute Pause', null], back: true, none: 'plan' });
  const q = await openApp(srv.url, baseState()); await q.click('#nav [data-nav=training]'); await q.click('#coach [data-action=tr-adjust]'); await q.click('#sheet [data-action=coach-other]'); await q.click('#sheet [data-action=coach-pick][data-v=spass]');
  assert.match(await q.textContent('#coach'), /Deine Wahl/); await evalS(q, () => { S.extra = [{ id: 'z', date: dayKey(), kind: 'kreativ', sid: 'tiere', name: 'Tiergang', sec: 700 }]; render(); }); assert.match(await q.textContent('#coach'), /Für heute fertig/, 'Auswahl gilt nur, bis sie erledigt ist');
  await evalS(q, () => { S.extra = []; render(); }); await q.click('#coach [data-action=kr-open]'); assert.ok(await q.$('#sheet button.primary')); await evalS(q, () => closeSheet());
  await q.click('#coach [data-action=tr-adjust]'); await q.click('#sheet [data-action=coach-other]'); await q.click('#sheet [data-action=coach-pick][data-v=kraft]'); await q.click('#coach [data-action=tr-adjust]'); await q.click('#sheet [data-k=short]'); assert.equal(await q.getAttribute('#sheet [data-k=short]', 'aria-pressed'), 'true'); await q.click('#sheet .primary'); await q.click('#coach [data-action=coach-kraft]');
  assert.equal(await evalS(q, () => S.active.exercises.length <= 4 && S.active.exercises.every((e) => e.sets.length <= 2)), true);
  assert.equal(await evalS(q, () => { S.active = null; S.profile.sex = 'f'; S.settings.supp = { phase: 'preg' }; render(); return !!document.querySelector('#coach'); }), false, 'schwanger: kein Coach');
  noErrors(p); noErrors(q);
});

test('Eine Box, drei Geschmäcker: Sauce dazu, wechselt durch, zurücknehmen, vegan', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => {
    const o = {}; const rows = [['Hühnerbrust (roh)', 170], ['Erdäpfel (roh oder gekocht)', 250]].map(([n, g]) => boxRow(foodByName(n), g));
    o.miss = SAUCEN.flatMap((s) => s[2]).filter(([n]) => !foodByName(n)); boxAdd('x', 'Hendl mit Erdäpfeln', rows, { made: dayKey(), fridge: 3, frozen: 0 }); const b = S.boxes[0]; const first = saucenFor(b).map((s) => s[0]);
    const n0 = dayEntries(dayKey()).length; actions['box-eat']({ dataset: { id: b.id, meal: 'lunch' } }); o.sheet = document.querySelectorAll('#sheet [data-action=sauce]').length;
    document.querySelector('#sheet [data-action=sauce]').click(); const s = SAUCEN.find((x) => x[0] === first[0]); o.add = dayEntries(dayKey()).length - n0 - rows.length === s[2].length && dayEntries(dayKey()).every((e) => e.kcal >= 0); o.next = saucenFor(b)[0][0] !== first[0]; o.once = sauceOpen(b);
    actions['box-undo']({ dataset: { id: b.id } }); o.undo = [dayEntries(dayKey()).length - n0, boxTotal(b)];
    S.settings.supp = { ...(S.settings.supp || {}), diet: 'vegan' }; o.vegan = saucenFor(b).map((x) => x[0]).filter((x) => ['steirisch', 'balkan', 'griechisch', 'honigsenf', 'italienisch', 'orient', 'erdnuss', 'asia'].includes(x)); o.gulasch = saucenFor({ name: 'Rindsgulasch' }).length; return o;
  });
  assert.deepEqual(r, { miss: [], sheet: 3, add: true, next: true, once: false, undo: [0, 3], vegan: [], gulasch: 0 }); noErrors(p);
});

test('Mir zwickt was: ausweichen, langsam zurück, Warnzeichen, Gewichte bleiben sauber', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]'); await p.click('#coach [data-action=tr-adjust]'); await p.click('#sheet [data-action=zw-open]'); await p.click('#sheet [data-v=schulter]');
  assert.match(await p.textContent('#sheet'), /Trifft etwas davon zu/); await p.click('#sheet [data-action=zw-start]'); assert.match(await p.textContent('#sheet'), /Bankdrücken.*stattdessen/s); await evalS(p, () => closeSheet());
  await p.click('#coach [data-action=coach-kraft]');
  const r = await evalS(p, () => {
    const o = { bad: [] }; o.clean = S.active.exercises.every((e) => !zwBad(ZW.schulter, e.name)); S.active = null;
    for (const id in ZW) for (const set of Object.values(TRAIN.gym)) for (const pl of set) {   // jeder Studioplan bleibt für jede Stelle brauchbar
      S.pain = { id, phase: 1, since: dayKey(), at: dayKey() }; const l = zwPlan((pl.ex || []).map(([name, sets, reps, rest]) => ({ name, sets, reps, rest })), false).list; if (l.some((e) => zwBad(ZW[id], e.name))) o.bad.push([id, pl.name, 'belastet']); if (new Set(l.map((e) => e.name)).size !== l.length) o.bad.push([id, pl.name, 'doppelt']); }
    const k = dayKey(); const w = (d, kg) => ({ id: `w${d}`, date: addDays(k, -d), name: 'x', planId: S.plans[0].id, exercises: [{ name: 'Bankdrücken', target: '6–10', sets: [{ kg, reps: 8, done: true }, { kg, reps: 8, done: true }] }] });
    S.workouts = [w(9, 80), w(6, 80)]; const D = S.plans[0].exercises.find((e) => e.name === 'Bankdrücken') || { name: 'Bankdrücken', sets: 3, reps: '6–10', rest: 120 };
    S.pain = { id: 'schulter', since: addDays(k, -4), at: addDays(k, -4), phase: 1 }; o.ask = zwAsk(); actions['zw-say']({ dataset: { v: 'gut' } }); o.phase = S.pain.phase; o.asked = zwAsk();
    const e = zwPlan([D], false).list[0]; const x = zwExercise(e, e.sets); o.half = x.ease === true && x.sets.every((s) => num(s.kg) >= 35 && num(s.kg) <= 45);
    S.workouts.push({ ...w(0, 40), id: 'leicht', exercises: [{ ...x, sets: x.sets.map((s) => ({ ...s, reps: 8, done: true })) }] }); S.pain = null; o.back = num(newExercise('Bankdrücken', 3, '6–10', 120).sets[0].kg) >= 80;
    S.pain = { id: 'knie', since: addDays(k, -4), at: addDays(k, -3), phase: 2 }; actions['zw-say']({ dataset: { v: 'schlecht' } }); o.worse = S.pain.phase;
    S.pain = { id: 'knie', since: k, at: k, phase: 1, stop: true }; o.stop = [coachNow().title, !!coachNow().go]; o.fun = (() => { S.pain.stop = false; const s = coachFun(false); return !s || zwKr(s); })(); return o;
  });
  assert.deepEqual(r, { bad: [], clean: true, ask: true, phase: 2, asked: false, half: true, back: true, worse: 1, stop: ['Heute Pause', false], fun: true }); noErrors(p);
});

test('Soldatentest: Werte, Plan über 6 Wochen, Coach, Vergleich', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=andere]'); await p.click('[data-action=kr-list][data-v=heer]'); await p.click('#sheet [data-action=so-open]');
  await p.click('#sheet [data-action=so-go]'); assert.match(await p.textContent('.mobi'), /Übung 1 von 4.*Liegestütze/s); assert.equal(await p.isVisible('#nav'), false);
  // Uhr läuft an und von selbst ab, dann erst die Zahl
  await p.click('[data-action=so-ph][data-v=bereit]'); await evalS(p, () => { S.soAct.t -= 6000; soTickFn(); }); assert.equal(await evalS(p, () => S.soAct.ph), 'lauf'); await evalS(p, () => { S.soAct.t -= 121000; soTickFn(); });
  await p.click('[data-action=so-weiter]'); assert.equal(await evalS(p, () => S.soAct.ph), 'wert');   // ohne Zahl geht es nicht weiter
  await p.click('[data-action=so-step][data-d="1"]'); assert.equal(await p.inputValue('[data-bind=so]'), '10'); await p.fill('[data-bind=so]', '20'); await p.click('[data-action=so-weiter]'); assert.match(await p.textContent('.mobi'), /Pause.*Dann Kniebeugen/s);
  // Neuladen mitten im Test: nichts geht verloren
  await p.reload(); await p.click('#nav [data-nav=training]'); await p.click('.mobi .main'); await p.click('[data-action=so-ph][data-v=wert]'); await p.fill('[data-bind=so]', '40'); await p.click('[data-action=so-weiter]'); await p.click('.mobi .main');
  // Unterarmstütz: die gestoppte Zeit wird übernommen
  await p.click('.mobi .main'); await evalS(p, () => { S.soAct.t -= 6000; soTickFn(); S.soAct.t -= 60000; }); await p.click('[data-action=so-stopp]'); assert.equal(await p.inputValue('[data-bind=so]'), '60'); await p.click('[data-action=so-weiter]'); await p.click('.mobi .main');
  assert.equal(await evalS(p, () => (S.tests || []).length), 0); await p.click('[data-action=so-fertig]'); assert.deepEqual(await evalS(p, () => [S.tests.length, S.tests[0].liege, S.tests[0].knie, S.tests[0].stuetz, S.tests[0].gehen, !!S.soAct]), [1, 20, 40, 60, 0, false]);
  // 2 km später nachtragen
  await evalS(p, () => { closeSheet(); actions['so-open'](); }); await p.click('#sheet [data-nur]'); await p.click('[data-action=so-ph][data-v=wert]'); await p.fill('[data-bind=so]', '18,5'); await p.click('[data-action=so-weiter]'); assert.deepEqual(await evalS(p, () => [S.tests.length, S.tests[0].liege, S.tests[0].gehen]), [1, 20, 18.5]);
  await p.click('#sheet [data-action=so-start][data-v=statt]'); assert.match(await p.textContent('#coach'), /Soldatenplan, Woche 1/);
  await p.click('#coach [data-action=kr-open]'); await p.click('#sheet [data-action=kr-go]'); assert.equal(await evalS(p, () => S.krAct.id), 'soldat'); await p.click('[data-action=kr-next]'); await evalS(p, () => { S.krAct = null; render(); });
  const r = await evalS(p, () => {
    const o = { w: [], bad: 0 }; const D0 = Date; const mon = addDays(weekStart(), 7); let cur = mon; window.Date = class extends D0 { constructor(...a) { if (a.length) super(...a); else super(`${cur}T12:00:00`); } };
    S.extra = []; S.workouts = []; S.mobility = []; S.soldat.start = mon; let n = 0;
    for (let i = 0; i < 42; i++) { cur = addDays(mon, i); const x = coachNow(); if (/undefined|NaN/.test(JSON.stringify([x.title, x.sub, x.why, coachWeek()]))) o.bad++; if (x.kind === 'test') { o.test = true; break; } if (x.kind === 'kraft') { const s = soSession(); if (n % 3 === 0) o.w.push(s.runden * s.t[0][1]); n++; S.extra.push({ id: `s${i}`, date: cur, kind: 'kreativ', sid: 'soldat', name: s.name, sec: 900, done: s.runden, total: s.runden }); } else if (x.kind === 'mob') S.mobility.push({ id: `m${i}`, date: cur, kind: 'tag' }); }
    o.n = n; o.end = soEnd(); o.after = soStatt(); window.Date = D0; S.soldat = { ...S.soldat, mode: 'dazu', start: dayKey() }; S.extra = []; o.dazu = soPer(); S.tests.push({ ...S.tests[0], date: addDays(dayKey(), 1), liege: 26 }); openLive(soResult); o.cmp = /\+6 seit/.test(document.querySelector('#sheet').textContent); return o;
  });
  assert.deepEqual(r, { w: [40, 50, 48, 30, 65, 33], bad: 0, n: 18, test: true, end: true, after: false, dazu: 2, cmp: true }); noErrors(p);
});

test('Technik-Check: Video bleibt am Handy, Tempo, Bild für Bild, Hilfslinie', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=rueck]'); await p.click('#main [data-action=tv-open]'); assert.match(await p.textContent('#sheet'), /Darauf schauen.*Nicht so/s);
  const b64 = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 64; c.height = 96; const x = c.getContext('2d'); const st = c.captureStream(25); const m = new MediaRecorder(st, { mimeType: 'video/webm' }); const l = []; m.ondataavailable = (e) => l.push(e.data); m.start(); for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? '#fff' : '#14503A'; x.fillRect(0, 0, 64, 96); await new Promise((r) => setTimeout(r, 50)); } m.stop(); await new Promise((r) => { m.onstop = r; }); const u = new Uint8Array(await new Blob(l).arrayBuffer()); return btoa(String.fromCharCode(...u)); });
  await p.setInputFiles('[data-bind=tv-file]', { name: 'a.webm', mimeType: 'video/webm', buffer: Buffer.from(b64, 'base64') }); await p.waitForFunction(() => { const v = document.querySelector('#tv-box video'); return v && v.readyState >= 1; });
  await p.click('[data-action=tv-rate][data-v="0.25"]'); assert.equal(await p.evaluate(() => document.querySelector('#tv-box video').playbackRate), 0.25); await p.click('[data-action=tv-step][data-v="1"]'); await p.click('[data-action=tv-line]'); assert.equal(await p.evaluate(() => document.querySelector('#tv-box i').hidden), false);
  assert.equal(await evalS(p, () => JSON.stringify(S).includes('blob:')), false); await p.click('[data-action=tv-new]'); assert.ok(await p.$('[data-bind=tv-file]')); noErrors(p);
});

test('Was hab ich daheim: Vorschläge, Fehlendes auf die Liste, eintragen', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=dishes]'); await p.click('[data-action=dh-open]'); await p.click('#sheet [data-v=Eier]'); assert.match(await p.textContent('#sheet'), /Ab zwei Zutaten/);
  const r = await evalS(p, () => { const o = {}; const alle = [...new Set(allTpls().flatMap(dhNeed))]; const inG = DH_GRUPPEN.flatMap(([, l]) => l); o.tot = inG.filter((k) => !alle.includes(k)); S.daheim = ['Eier', 'Paprika', 'Schinken', 'Käse', 'Hendl', 'Reis', 'Brokkoli']; const l = dhFind(S.daheim); o.voll = l.length > 0 && l[0].miss.length === 0; o.ordnung = l.every((x, i) => !i || x.miss.length >= l[i - 1].miss.length); o.max = l.every((x) => x.miss.length <= 2); render(); return o; });
  assert.deepEqual(r, { tot: [], voll: true, ordnung: true, max: true });
  await p.click('#sheet .dh-g summary'); await p.click('#sheet .dh-g[open] [data-action=dh-eat]'); assert.ok(await evalS(p, () => dayEntries(dayKey()).length > 0));
  assert.ok(await evalS(p, () => { const x = dhFind(S.daheim).find((y) => y.miss.length); actions['dh-shop']({ dataset: { k: tplKey(x.t) } }); actions['dh-shop']({ dataset: { k: tplKey(x.t) } }); return S.shop.items.filter((i) => x.miss.includes(i.name)).length === x.miss.length; })); noErrors(p);
});

test('Kochplan: Ablauf, Uhren, zwei Gerichte zugleich, Boxen', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => {
    const o = { bad: [] }; const pool = allTpls().filter((t) => kpFits(t) && t.styles.includes('prep')); o.n = pool.length > 20;
    for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
      const ds = [pool[i], pool[j]].map((t, n) => kpMake({ key: tplKey(t), port: 3 }, n)); const s = kpSim(ds); const one = ds.map((d) => kpSim([{ ...d, n: 0 }]).min);
      if (s.list.length !== ds[0].steps.length + ds[1].steps.length) o.bad.push(['fehlt', ds[0].name, ds[1].name]); if (s.min > one[0] + one[1] || s.min < Math.max(...one)) o.bad.push(['zeit', ds[0].name, ds[1].name]);
      for (const d of [0, 1]) { const l = s.list.filter((x) => x.d === d); if (l.some((x, k) => k && !l[k - 1].s.neben && x.at < l[k - 1].end) || l.some((x) => x.s.braucht && x.at < l[0].end)) o.bad.push(['reihe', ds[d].name]); }
      const hands = s.list.map((x) => [x.at, x.at + x.s.act]); if (hands.some((h, k) => k && h[0] < hands[k - 1][1])) o.bad.push(['zwei Hände', ds[0].name]);
      const ofen = s.list.filter((x) => x.s.ofen); for (const a of ofen) for (const b of ofen) if (a !== b && a.d !== b.d && Math.abs(a.s.ofen - b.s.ofen) > 10 && a.at + a.s.act < b.end && b.at + b.s.act < a.end) o.bad.push(['Rohr', ds[0].name, ds[1].name]);
    } return o;
  });
  assert.deepEqual(r, { bad: [], n: true });
  await p.click('#nav [data-nav=dishes]'); await p.click('[data-action=kp-open]'); await p.click('#sheet [data-action=kp-add]'); await p.click('#sheet [data-action=kp-add]'); await p.click('#sheet [data-action=kp-port][data-v="1"]'); await p.click('#sheet [data-action=kp-go]'); assert.equal(await evalS(p, () => S.cook.list.length), 2);
  for (let i = 0; i < 80 && await evalS(p, () => !!S.cook); i++) { await evalS(p, () => { S.cook.list.forEach((d) => { if (d.wait) d.wait = Date.now() - 1; if (d.nb) d.nb = Date.now() - 1; }); kpTickFn(); }); await p.click('.kp button.primary'); }
  assert.match(await p.textContent('#sheet'), /Alles gekocht/); await p.click('#sheet [data-action=kp-box]'); assert.deepEqual(await evalS(p, () => [boxTotal(S.boxes[0]), S.boxes[0].frozen, S.cook]), [4, 1, null]); noErrors(p);
});

test('Zehn Minuten: Runden zählen, Rekord je Größe, zurücknehmen, Neuladen, absteigend bis null', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=andere]'); await p.click('[data-action=kr-list][data-v=zehn]'); await p.click('#sheet [data-id=zehn-frei]');
  assert.match(await p.textContent('#sheet'), /5× Liegestütz/); await p.click('#sheet [data-action=kr-size][data-v=voll]'); assert.match(await p.textContent('#sheet'), /10× Liegestütz/); await p.click('#sheet [data-action=kr-go]'); await p.click('[data-action=kr-next]');
  const vor = (s) => evalS(p, (n) => { S.krAct.end -= n * 1000; S.krAct.since -= n * 1000; }, s);
  await vor(60); await p.click('[data-action=kr-lap]'); await p.click('[data-action=kr-lap]'); assert.equal(await evalS(p, () => S.krAct.laps.length), 1);   // Doppeltipper
  await vor(60); await p.click('[data-action=kr-lap]'); await p.click('[data-action=kr-pause]'); await p.reload(); await p.click('#nav [data-nav=training]'); await p.click('[data-action=kr-resume]'); assert.match(await p.textContent('.mobi'), /Runde 3/);
  await vor(60); await p.click('[data-action=kr-lap]'); await p.click('[data-action=kr-unlap]'); assert.equal(await evalS(p, () => S.krAct.laps.length), 2); await vor(500); await p.waitForSelector('#sheet h2'); assert.match(await p.textContent('#sheet'), /2 Runden.*Dein erster Wert/s);
  const r = await evalS(p, () => {
    const o = {}; closeSheet(); const lauf = (id, size, n, step) => { S.krSize = { [id]: size }; krId = id; krGo(); krStep(); const t = []; for (let i = 0; i < n && S.krAct; i++) { S.krAct.end -= step * 1000; S.krAct.since -= step * 1000; render(); t.push(document.querySelector('.mobi').textContent); krLap(); } if (S.krAct) { S.krAct.end = 0; krStep(); } const s = document.querySelector('#sheet').textContent; closeSheet(); return [s, t]; };
    const a = lauf('zehn-frei', 'voll', 3, 50); o.neu = /Neuer Rekord, bisher waren es 2/.test(a[0]); o.live = /Du bist voraus/.test(lauf('zehn-frei', 'voll', 2, 20)[1][1]); o.bleibt = krZehn('zehn-frei', 'voll').laps.length;
    o.hinten = /Damals warst du schon bei 2/.test(lauf('zehn-frei', 'voll', 2, 140)[1][0]); o.halb = krZehn('zehn-frei', 'halb');
    const b = lauf('zehn-ab', 'voll', 99, 50); const e = S.extra.at(-1); o.ab = [e.laps.length, e.all, /20× Liegestütz/.test(b[1][0]), /2× Liegestütz.*2× Kniebeuge/.test(b[1][9])]; const c = lauf('zehn-ab', 'voll', 99, 40); o.zeit = /Neuer Rekord/.test(c[0]) && krZehn('zehn-ab', 'voll') === S.extra.at(-1);
    const x = S.extra.length; krId = 'zehn-frei'; krGo(); krStep(); krEnd(); o.kurz = S.extra.length === x; o.coach = [coachFun(true).art !== 'zehn', (S.trainCfg = { home: { level: 2, equip: [] } }, true)]; render(); return o; });
  assert.deepEqual(r, { neu: true, live: true, bleibt: 3, hinten: true, halb: null, ab: [10, true, true, true], zeit: true, kurz: true, coach: [true, true] }); noErrors(p);
});

test('Bewegte Figuren: jede Kraftübung hat eine, im Training bewegt sie sich, Tippen zeigt sie groß mit Erklärung', async () => {
  const p = await openApp(srv.url, baseState()); assert.deepEqual(await evalS(p, () => Object.keys(TRAIN.cues).filter((n) => !kraftFig(n) || /NaN|undefined/.test(mobFig(kraftFig(n), 'AB') + figSvg(kraftFig(n).fig, 0.5)))), []);
  await evalS(p, () => { S.active = { id: 'a', name: 'T', date: dayKey(), start: Date.now(), exercises: [newExercise('Kniebeuge', 2, '6–10', 90), newExercise('Eigene Übung', 2, '6–10', 90)] }; save(); go('training'); });
  const pic = () => p.evaluate(() => document.querySelector('.tr-fig svg').innerHTML); const a = await pic(); await p.waitForTimeout(700); assert.notEqual(a, await pic(), 'bewegt sich');
  await p.click('.tr-fig'); assert.match(await p.textContent('#sheet'), /Häufiger Fehler/); assert.equal(await p.locator('#sheet .figur.lauf').count(), 1); await p.click('#sheet [data-action=close-sheet]');
  await evalS(p, () => { S.active.cur = 1; render(); }); assert.equal(await p.locator('.tr-fig').count(), 0); assert.match(await p.textContent('.tr-goal'), /Ziel 6–10/); await p.waitForTimeout(150); assert.equal(await p.evaluate(() => figRaf), 0, 'steht still, wenn keine Figur da ist'); noErrors(p);
  await p.emulateMedia({ reducedMotion: 'reduce' }); await evalS(p, () => { S.active.cur = 0; render(); }); assert.equal(await p.locator('.figur.lauf').count(), 0); assert.equal(await p.locator('.tr-fig .figur').count(), 1);
});

test('Navy SEALs und Farmers Walk: Spitze und Stange wählbar, Auswahl bleibt, zählt als Bewegung', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=andere]'); await p.click('[data-action=kr-list][data-v=heer]'); await p.click('#sheet [data-id=seal-pyramide]');
  assert.match(await p.textContent('#sheet'), /16× Bauchlage rudern, 32× Liegestütz, 48× Aufsitzen/); await p.click('#sheet [data-bar="1"]'); await p.click('#sheet [data-n="10"]'); assert.match(await p.textContent('#sheet'), /100× Klimmzug, 200× Liegestütz, 300× Aufsitzen/);
  await p.reload(); assert.equal(await evalS(p, () => krFind('seal-pyramide').leiter.join()), '1,2,3,4,5,6,7,8,9,10,9,8,7,6,5,4,3,2,1'); await evalS(p, () => { krId = 'seal-pyramide'; krGo(); }); assert.match(await p.textContent('.mobi'), /Runde 1 von 19.*Stufe 1.*1× Klimmzug.*2× Liegestütz.*3× Aufsitzen/s);
  await evalS(p, () => { S.krAct = null; go('training'); trPage = 'andere'; render(); }); await p.click('[data-action=kr-list][data-v=tragen]'); assert.match(await p.textContent('#sheet'), /Farmers Walk.*Wasserkanister/s); await p.click('#sheet [data-id=farmer]'); await p.click('[data-action=kr-go]'); assert.match(await p.textContent('.mobi'), /Übung 1 von 6.*Farmers Walk/s); assert.equal(await p.locator('.mobi .figur.lauf').count(), 0);
  await p.click('[data-action=kr-next]'); assert.equal(await p.locator('.mobi .figur.lauf').count(), 1); assert.equal(await evalS(p, () => trainName('Farmers Walk')), 'Farmer Carry (KH)'); assert.equal(await evalS(p, () => { S.trainCfg = { place: 'home', home: { equip: [] } }; return (coachFun() || {}).g !== 'tragen'; }), true); noErrors(p);
});

test('Beweglich und stark: neuer Ablauf steht zur Auswahl, läuft bis zum Ende und jede neue Übung bewegt sich', async () => {
  const p = await openApp(srv.url, baseState()); const r = await evalS(p, () => { const rt = mobRoutine('stark-12'); return { min: mobMin(mobList(rt)), neu: ['fuss-abheben', 'taube-druck', 'wirbel-wirbel', 'hand-abheben', 'bein-drueber'].filter((x) => !rt.s.some((y) => y[0] === x) || figSvg(MB.uebungen[x].fig, 0) === figSvg(MB.uebungen[x].fig, 0.6)) }; });
  assert.deepEqual(r, { min: 12, neu: [] }); await evalS(p, () => { mobTab = 'alltag'; go('training'); trPage = 'andere'; render(); });
  await evalS(p, () => { const b = document.createElement('button'); b.dataset.action = 'mob-open'; b.dataset.id = 'stark-12'; actions['mob-open'](b); }); assert.match(await p.textContent('#sheet'), /Beweglich und stark 12.*Wirbel für Wirbel.*Taube mit Druck/s); await p.click('#sheet [data-action=mob-go]'); assert.match(await p.textContent('.mobi'), /Wirbel für Wirbel/);
  assert.equal(await evalS(p, () => { let g = 0; while (S.mobAct && g++ < 80) actions['mob-next'](); return !S.mobAct && g < 80; }), true); noErrors(p);
});

test('Hüftkreise 5 und Starke Hüfte: beide Abläufe laufen bis zum Ende, in der Schwangerschaft kein Vorschlag', async () => {
  const p = await openApp(srv.url, baseState());
  for (const id of ['hueftkreise-5', 'ziel-huefte-stark']) {
    const r = await evalS(p, (id) => { const b = document.createElement('button'); b.dataset.id = id; actions['mob-open'](b); const t = document.getElementById('sheet').textContent; const fehlt = mobList(mobRoutine(id)).filter((x) => !t.includes(MB.uebungen[x.id].name)); const still = mobList(mobRoutine(id)).filter((x) => figSvg(MB.uebungen[x.id].fig, 0) === figSvg(MB.uebungen[x.id].fig, 0.6)); actions['mob-go'](b); let g = 0; while (S.mobAct && g++ < 80) actions['mob-next'](); return { fehlt, still, fertig: !S.mobAct }; }, id);
    assert.deepEqual(r, { fehlt: [], still: [], fertig: true });
  }
  assert.equal(await evalS(p, () => { closeSheet(); S.profile.sex = 'f'; S.settings.supp = { ...(S.settings.supp || {}), phase: 'preg' }; go('training'); return isPreg() && !document.body.textContent.includes('Starke Hüfte'); }), true); noErrors(p);
});

// Nachgebaute Stimme: schreibt mit, was gesagt würde
const stimme = (p) => p.evaluate(() => { window.gesagt = []; const y = { speaking: false, pending: false, getVoices: () => [{ lang: 'en-US', localService: true }, { lang: 'de-DE', localService: true, name: 'Anna' }], speak: (u) => window.gesagt.push(u.text), cancel: () => window.gesagt.push('-') }; Object.defineProperty(window, 'speechSynthesis', { value: y, configurable: true }); window.SpeechSynthesisUtterance = function (t) { this.text = t; }; });
test('Stimme: sagt Übung, Seite und Wechsel an, drei Stufen, stumm bleibt stumm', async () => {
  const p = await openApp(srv.url, baseState()); await stimme(p);
  const r = await evalS(p, () => { const o = {}; const D0 = Date; mobId = 'ziel-huefte-stark'; mobGo(); o.start = [...gesagt]; let g = 0; const jetzt = () => mobSteps(S.mobAct.list)[S.mobAct.step]; while (!(jetzt().t === 'ready' && S.mobAct.list[jetzt().i].id === 'vorne-druck') && g++ < 20) actions['mob-next'](); gesagt.length = 0; mobSet(S.mobAct.step); mobSet(S.mobAct.step + 1);
    const vor = (sec) => { S.mobAct.end = D0.now() + sec * 1000; mobTickFn(); }; vor(20); o.l1 = $('#mob-l').textContent; vor(14.5); vor(13); o.l2 = $('#mob-l').textContent; o.druck = [...gesagt]; gesagt.length = 0; actions['mob-next'](); actions['mob-next'](); o.seite = [...gesagt];
    const k = () => $('[data-action=mob-mute]').textContent; o.k = [k()]; actions['mob-mute'](); o.k.push(k()); gesagt.length = 0; actions['mob-next'](); actions['mob-mute'](); o.k.push(k()); actions['mob-next'](); o.stumm = [...gesagt]; actions['mob-mute'](); o.k.push(k()); o.an = [...gesagt]; gesagt.length = 0; g = 0; while (S.mobAct && g++ < 60) actions['mob-next'](); return o; });
  assert.deepEqual(r.start, ['Katze und Kuh auf den Unterarmen. 6 Wiederholungen.']); assert.deepEqual(r.druck, ['neunzig neunzig vorne drücken und heben. 30 Sekunden je Seite.', 'Erste Seite. Jetzt drücken.', 'jetzt abheben']);
  assert.equal(r.l1, 'Erste Seite, jetzt drücken'); assert.equal(r.l2, 'Erste Seite, jetzt abheben'); assert.deepEqual(r.seite, ['Seite wechseln.', 'Zweite Seite. Jetzt drücken.']); assert.deepEqual(r.k, ['Stimme an', 'Nur Töne', 'Ton ist aus', 'Stimme an']); assert.deepEqual(r.stumm, []); assert.deepEqual(r.an, ['Stimme ist an.']);
  const x = await evalS(p, () => { closeSheet(); gesagt.length = 0; const alle = []; for (const s of KR.sessions) { krId = s.id; krGo(); let g = 0; while (S.krAct && g++ < 6) krStep(); if (S.krAct) { clearInterval(krTick); S.krAct = null; } closeSheet(); } alle.push(...gesagt); return { n: alle.length, bad: alle.filter((t) => !t || /undefined|NaN|null|×|\[object/.test(t)) }; });
  assert.ok(x.n > 60); assert.deepEqual(x.bad, []);
  const en = await evalS(p, () => { window.speechSynthesis.getVoices = () => [{ lang: 'en-US', localService: true }]; gesagt.length = 0; mobId = 'taeglich-5'; mobGo(); const k = $('[data-action=mob-mute]').textContent; S.mobAct = null; clearInterval(mobTick); return [k, gesagt.length]; }); assert.deepEqual(en, ['Ton ist an', 0]); noErrors(p);
});
test('Coach: Beweglichkeit passt zum letzten Training, wechselt ab und schont, was zwickt', async () => {
  const p = await openApp(srv.url, baseState());
  const r = await evalS(p, () => { const o = {}; const g = addDays(dayKey(), -1); const tr = (n, d = g) => { S.workouts = n ? [{ id: 'w', name: 'T', date: d, exercises: n.map((x) => ({ name: x, sets: [{ kg: 20, reps: 8, done: true }] })) }] : []; }; const alt = () => { S.mobility = [1, 2, 3].map((i) => ({ id: `${i}`, rt: 'abend-8', date: addDays(dayKey(), -20 - i), kind: 'tag' })); }; const c = (soft, short) => coachMob(soft, short).rt.id;
    S.mobility = []; delete S.pain; tr(['Kniebeuge']); o.bein = coachMob(); o.bein = [o.bein.rt.id, o.bein.why]; tr(['Bankdrücken']); o.neu = c(); alt(); o.oben = c(); tr(null); o.ohne = c(); S.mobility.push({ id: 'x', rt: 'stark-12', date: g, kind: 'tag' }); o.danach = c(); o.muede = c(true); o.kurz = [c(false, true)]; S.mobility.push({ id: 'y', rt: 'taeglich-5', date: g, kind: 'tag' }); o.kurz.push(c(false, true));
    o.bad = []; for (const id of Object.keys(ZW)) for (const t of [null, ['Kniebeuge'], ['Bankdrücken'], ['Kniebeuge', 'Bankdrücken']]) for (const s of [false, true]) { alt(); S.pain = { id, since: g, at: g, phase: 1 }; tr(t); const x = coachMob(false, s).rt; if (!x || (MOB_MEIDEN[id] || '').split(' ').includes(x.id)) o.bad.push([id, t, s, x && x.id]); }
    delete S.pain; o.fehlt = Object.values(MOB_MEIDEN).join(' ').split(' ').filter((x) => !mobRoutine(x)); return o; });
  assert.deepEqual(r.bein, ['hueftkreise-5', 'Gestern waren die Beine dran, deshalb heute nur locker bewegen.']); assert.equal(r.neu, 'ziel-huefte'); assert.equal(r.oben, 'ziel-huefte-stark'); assert.equal(r.ohne, 'stark-12'); assert.equal(r.danach, 'ziel-huefte-stark'); assert.equal(r.muede, 'abend-8'); assert.deepEqual(r.kurz, ['taeglich-5', 'hueftkreise-5']); assert.deepEqual(r.bad, []); assert.deepEqual(r.fehlt, []); noErrors(p);
});

test('30 Tage: Test, Tagesmenge, Uhr und Runden zählen, ein Tag nur einmal, Auslassen kostet nichts, Ergebnis am Ende', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=andere]'); await p.click('#main [data-action=ch-open]'); await p.click('#sheet [data-id=liegestuetz]'); await p.click('[data-action=ch-start]');
  await p.click('[data-action=ch-zahl]'); assert.equal(await evalS(p, () => S.ch.log.length), 0, 'leeres Feld zählt nicht'); await p.fill('[data-bind=ch-n]', '10'); await p.click('[data-action=ch-zahl]'); assert.match(await p.textContent('#sheet'), /Für heute geschafft.*Tag 2: 3 × 6/s);
  const r = await evalS(p, () => { const o = {}; const weiter = () => { S.ch.log = S.ch.log.map((_, i, l) => addDays(dayKey(), -2 * (l.length - i))); }; const lauf = () => { actions['ch-go'](); o.an = !!S.krAct; while (S.krAct) krStep(); }; const cw = cardioWeek(weekStart());
    actions['ch-fertig'](); o.einmal = S.ch.log.length; weiter(); lauf(); o.zwei = S.ch.log.length; o.schluss = /Tag 2 ist geschafft/.test($('#sheet').textContent); o.coach = coachDone().extra.length; o.cardio = cardioWeek(weekStart()) === cw; closeSheet();
    let g = 0; while (!chEnde() && g++ < 40) { weiter(); if (chIstTest()) { chN = chTag() === 15 ? '13' : '16'; actions['ch-zahl'](); } else actions['ch-fertig'](); } o.alt = [S.chAlt.length, S.chAlt[0].von, S.chAlt[0].bis]; actions['ch-open'](); o.ende = $('#sheet').innerText.replace(/\s+/g, ' ').includes('10 auf 16'); actions['ch-neu'](); o.weg = !S.ch; o.wieder = /Letztes Mal von 10 auf 16/.test($('#sheet').textContent); return o; });
  assert.deepEqual(r, { einmal: 1, an: true, zwei: 2, schluss: true, coach: 0, cardio: true, alt: [1, 10, 16], ende: true, weg: true, wieder: true });
  const h = await evalS(p, () => { const o = {}; chWahl = 'plank'; actions['ch-start'](); actions['ch-test'](); krStep(); S.krAct.since -= 42000; krStep(); o.wert = Math.round(S.ch.tests[1]); closeSheet(); S.ch.log = [addDays(dayKey(), -5)]; actions['ch-go'](); o.sek = krFind(S.krAct.id).an; krStep(); krStep(); const l = S.extra.length; S.krAct.used = 90; krEnd(); o.halb = [S.ch.log.length, S.extra.length - l]; closeSheet(); S.pain = { id: 'schulter', since: dayKey(), at: dayKey(), phase: 1 }; o.zwickt = chZwickt('liegestuetz'); delete S.pain; delete S.ch;
    chWahl = 'beweglich'; actions['ch-start'](); o.mob0 = chLog().length; S.mobility = [{ id: 'm', rt: 'taeglich-5', date: dayKey(), kind: 'tag', sec: 300 }]; o.mob1 = [chLog().length, chHeute()]; o.sheet = !!(actions['ch-open'](), $('#sheet').textContent.includes('Für heute geschafft')); return o; });
  assert.deepEqual(h, { wert: 42, sek: 25, halb: [1, 1], zwickt: 'Schulter', mob0: 0, mob1: [1, true], sheet: true }); noErrors(p);
});

test('Eine Übung und Übung für einen Muskel: passt zu Filtern, Geräten und dem, was zwickt; in der Schwangerschaft weg', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=andere]'); await p.click('[data-action=eu-open]'); assert.equal(await p.locator('#sheet .figur').count() > 0, true); await p.click('[data-action=eu-ok]');
  const r = await evalS(p, () => { const o = { n: S.euN.n, bad: [], wenig: [] }; for (const z of [null, ...Object.keys(ZW)]) for (let f = 0; f < 8; f++) { S.pain = z ? { id: z, since: dayKey(), at: dayKey(), phase: 1 } : null; S.eu = { sitz: !!(f & 1), boden: !!(f & 2), laut: !!(f & 4) }; const l = euPool(); if (l.length < 5) o.wenig.push([z, f]); if (z && l.some((x) => x[0] === 'k' && ZW[z].kr.split(' ').includes(x[1]))) o.bad.push(z); euZieh(); if (/undefined|NaN/.test(euSheet())) o.bad.push(euId); }
    delete S.pain; for (const m of MUSCLES) { muM = m; for (const ort of ['gym', 'home']) { muOrt = ort; if (/undefined|NaN/.test(muSheet())) o.bad.push(m + ort); } if (!muListe(m, 'gym').length || !muDehn(m).length) o.bad.push(m); } S.trainCfg = { home: { equip: ['kh'] } }; o.kh = [muListe('Bizeps', 'home').includes('Bizepscurls (KH)'), muListe('Bizeps', 'home').includes('Bizepscurls (LH)')]; muOrt = null; return o; });
  assert.deepEqual(r, { n: 1, bad: [], wenig: [], kh: [true, false] }); await p.click('#main [data-action=mu-open]'); await p.waitForSelector('#sheet .mu-b path[data-v=Waden]'); await p.click('#sheet .chip[data-v=Bauch]'); assert.match(await p.textContent('#sheet h2'), /Bauch/);
  await p.click('#sheet .tp-ex summary'); await p.click('#sheet .tp-ex[open] [data-action=mu-add]'); assert.equal(await evalS(p, () => S.active.exercises.length === 1 && musclesOf(S.active.exercises[0].name).Bauch === 1), true);
  assert.equal(await evalS(p, () => { S.active = null; S.ch = { id: 'plank', start: dayKey(), tests: {}, log: [] }; S.kbk = { start: dayKey() }; S.profile.sex = 'f'; S.settings.supp = { ...(S.settings.supp || {}), phase: 'preg' }; go('training'); const a = $('#main').innerHTML; trPage = 'rueck'; render(); return !/ch-open|eu-open|kk-open|mu-open/.test(a + $('#main').innerHTML); }), true); noErrors(p);
});

test('Shake: trifft Kalorien und Eiweiß, Küchenmengen, von Hand ändern, eintragen und merken, vegan ohne Milch und Whey', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=dishes]'); await p.click('[data-action=sh-open]'); assert.match(await p.textContent('#sheet'), /Dein Shake.*Milch.*Whey.*Banane/s);
  const r = await evalS(p, () => { const o = {}; const z = (l, k, e) => shRechne(l, k, e); const a = z(['Milch 0,5 %', 'Whey Protein', 'Banane'], 350, 30); o.a = Math.abs(a.kcal - 350) < 25 && a.p >= 30; const b = z(['Milch 0,5 %', 'Whey Protein', 'Banane', 'Haferflocken', 'Erdnussmus'], 700, 40); o.b = Math.abs(b.kcal - 700) < 40 && b.p >= 38 && b.g <= 700; o.schritt = b.rows.every((x) => { const d = shDef(x.name); return x.grams >= d[1] && x.grams <= d[2] && Math.abs((x.grams - d[1]) / d[3] % 1) < 0.01; }); o.fehlt = SH_ALL.filter((x) => !foodByName(x[0])).length; return o; });
  assert.deepEqual(r, { a: true, b: true, schritt: true, fehlt: 0 });
  await p.click('#sheet .chip[data-v="Haferflocken"]'); await p.click('#sheet [data-action=sh-pm][data-n="Haferflocken"][data-v="1"]'); assert.equal(await p.locator('[data-action=sh-auto]').count(), 1); await p.click('[data-action=sh-merk]'); assert.equal(await evalS(p, () => S.meals.at(-1).items.length), 4);
  await p.click('[data-action=sh-ein]'); const e = await evalS(p, () => { const l = dayEntries(dayKey()).slice(-4); return [l.length, l.every((x) => x.kcal > 0 && x.grams > 0 && x.id && x.meal), new Set(l.map((x) => x.id)).size]; }); assert.deepEqual(e, [4, true, 4]);
  assert.equal(await evalS(p, () => { S.settings.kueche = 'vegan'; const v = kueche() === 'vegan'; S.shake = null; actions['sh-open'](); return !v || !/Whey|Magertopfen|Milch|Honig/.test($('#sheet').textContent.replace('Topfen, Skyr', '')); }), true); noErrors(p);
});

test('Wochenplaner: „Von daheim zuerst“ bevorzugt Gerichte mit vorhandenen Zutaten', async () => {
  const p = await openApp(srv.url, baseState()); const r = await evalS(p, () => { S.daheim = ['Hendl', 'Reis', 'Paprika', 'Brokkoli']; const treffer = () => { let n = 0; let g = 0; for (let i = 1; i <= 40; i++) { S.planHistory = []; for (const d of makePlan(i).dishes) { const need = dhNeed(findTpl(d.key)); n += need.filter((x) => S.daheim.includes(x)).length; g += need.length; } } return n / g; }; const P = planPrefs(); P.home = false; const ohne = treffer(); const s0 = planSig(P); planPrefs().home = true; const mit = treffer(); openPlanner(); return { mehr: mit > ohne * 1.3, sig: planSig(planPrefs()) !== s0, text: /Bevorzugt Gerichte mit: Hendl/.test($('#sheet').textContent), ohne, mit }; });
  assert.ok(r.mehr, JSON.stringify(r)); assert.ok(r.sig && r.text); noErrors(p);
});

test('Kettlebell-Kurs: 18 Einheiten laufen durch, zählt nur Geschafftes, schont, was zwickt; neue Abläufe laufen', async () => {
  const p = await openApp(srv.url, baseState()); await p.click('#nav [data-nav=training]'); await p.click('[data-action=tr-go][data-v=andere]'); await p.click('[data-action=kr-list][data-v=kb]'); await p.click('#sheet [data-action=kk-open]'); assert.match(await p.textContent('#sheet'), /12 bis 16 kg/); await p.click('[data-action=kk-start]'); assert.match(await p.textContent('#sheet'), /Woche 1.*Einheit 1 von 18.*Kreuzheben/s);
  const r = await evalS(p, () => { const o = { bad: [], max: 0 }; for (const z of [null, ...Object.keys(ZW)]) { S.pain = z ? { id: z, since: dayKey(), at: dayKey(), phase: 1 } : null; for (let i = 0; i < 18; i++) { const s = kkSession(i); if (s.t.some((x) => !KR.moves[x[0]]) || !(s.min > 0) || (z && s.t.length > 1 && !zwKr(s))) o.bad.push([z, i]); if (!z) o.max = Math.max(o.max, s.min); } } delete S.pain;
    krId = 'kb-kurs'; krGo(); S.krAct.used = 90; krStep(); krEnd(); o.kurz = kkDone(); closeSheet(); for (let i = 0; i < 18; i++) { krId = 'kb-kurs'; krGo(); let g = 0; while (S.krAct && g++ < 60) krStep(); closeSheet(); } o.n = kkDone(); o.ende = kkEnde(); actions['kk-open'](); o.text = /Kurs geschafft/.test($('#sheet').textContent); actions['kk-start'](); o.neu = kkDone();
    for (const id of ['ziel-knie', 'ziel-haltung', 'dehnen-gewicht']) { mobId = id; mobGo(); let g = 0; while (S.mobAct && g++ < 80) actions['mob-next'](); if (S.mobAct) o.bad.push(id); closeSheet(); } o.fig = ['swingstopp', 'ueberzug'].map((x) => figSvg(KR.moves[x].fig, 0) !== figSvg(KR.moves[x].fig, 0.6)); return o; });
  assert.ok(r.max <= 25); delete r.max; assert.deepEqual(r, { bad: [], kurz: 0, n: 18, ende: true, text: true, neu: 0, fig: [true, true] }); noErrors(p);
});

// ---------------------------------------------------------------- Fitbit (Google nachgestellt)
const FCID = '123-abc.apps.googleusercontent.com';
async function fakeGoogle(p, o = {}) {
  const beide = async (re, fn) => { await p.route(re, fn); await p.context().route(re, fn); };   // Seite und neues Fenster
  const log = { auth: [], api: [], revoke: 0 }; const civ = (k) => { const [year, month, day] = k.split('-').map(Number); return { date: { year, month, day } }; };
  const iv = (k, min, h = 8) => ({ startTime: `${k}T${String(h).padStart(2, '0')}:00:00Z`, endTime: new Date(Date.parse(`${k}T${String(h).padStart(2, '0')}:00:00Z`) + min * 60000).toISOString(), civilStartTime: civ(k), civilEndTime: civ(k) });
  const ex = (id, typ, k, min, h, zone, extra = {}) => ({ dataPointName: `users/me/dataTypes/exercise/dataPoints/${id}`, exercise: { exerciseType: typ, interval: iv(k, min, h), activeDuration: `${min * 60}s`, metricsSummary: zone ? { heartRateZoneDurations: zone } : extra } });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }; const T = await evalS(p, () => dayKey()); const vor = (n) => new Date(Date.parse(`${T}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
  await beide(/accounts\.google\.com/, (r) => { const q = new URL(r.request().url()).searchParams; log.auth.push(Object.fromEntries(q)); const sc = (o.scope || q.get('scope')); const h = o.auth || `state=${q.get('state')}&access_token=TOK&token_type=Bearer&expires_in=3599&scope=${encodeURIComponent(sc)}`; r.fulfill({ contentType: 'text/html', body: `<script>location.replace(${JSON.stringify(`${q.get('redirect_uri')}#${h}`)})</script>` }); });
  await beide(/oauth2\.googleapis\.com\/revoke/, (r) => { log.revoke++; r.fulfill({ status: 200, body: '' }); });
  await beide(/health\.googleapis\.com/, (r) => {
    const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors }); const u = new URL(q.url()); log.api.push([q.method(), u.pathname, u.searchParams.get('filter') || '', q.headers().authorization, q.postData()]);
    if (o.status) return r.fulfill({ status: o.status, headers: cors, contentType: 'application/json', body: JSON.stringify({ error: { message: o.msg || 'x' } }) });
    let b = {}; if (/steps\//.test(u.pathname)) b = { rollupDataPoints: [[0, 8432], [1, 10120], [2, 4000]].map(([n, c]) => ({ civilStartTime: civ(vor(n)), steps: { countSum: String(c) } })) };
    if (/sleep\//.test(u.pathname)) b = u.searchParams.get('pageToken') ? { dataPoints: [{ sleep: { interval: iv(T, 40, 13), metadata: { nap: true }, summary: { minutesAsleep: '40' } } }] } : { nextPageToken: 'zwei', dataPoints: [{ sleep: { interval: iv(T, 480, 0), summary: { minutesAsleep: '432' } } }, { sleep: { interval: iv(vor(1), 400, 0), summary: { minutesAsleep: '350' } } }] };
    if (/daily-resting/.test(u.pathname)) b = { dataPoints: Array.from({ length: 20 }, (_, i) => ({ dailyRestingHeartRate: { date: civ(vor(i)).date, beatsPerMinute: String(i < 2 && o.hoch ? 66 : 58 + (i % 2)) } })) };
    if (/exercise\//.test(u.pathname)) b = { dataPoints: [ex('lauf', 'RUNNING', vor(1), 32, 6, { moderateTime: '600s', vigorousTime: '1200s' }), ex('doppelt', 'RUNNING', vor(1), 31, 6), ex('kraft', 'WEIGHTLIFTING', vor(1), 50, 17), ex('bummeln', 'WALKING', T, 45, 7, { lightTime: '2600s' }), ex('flott', 'WALKING', T, 30, 9, { lightTime: '300s', moderateTime: '1500s' }), ex('tennis', 'TENNIS', vor(2), 60, 10), ex('neu"><img src=x>', 'GIBTSNICHT', T, 60, 11)] };
    return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(b) });
  });
  return { log, T, vor };
}
test('Fitbit: verbinden, zurück in die App, Schritte, Schlaf, Ruhepuls und Ausdauer stehen am richtigen Tag, nichts doppelt', async () => {
  const p = await openApp(srv.url, baseState()); const g = await fakeGoogle(p); await p.click('#nav [data-nav=settings]'); await p.click('#main [data-action=fit-open]'); await p.click('[data-action=fit-go]'); assert.match(await p.textContent('#sheet [role=alert]'), /fehlt noch deine Kennung/); assert.equal(g.log.auth.length, 0);
  await p.fill('[data-bind=fit-cid]', FCID); await p.click('[data-action=fit-go]'); await p.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('ideal-v1')).fit.last > 0; } catch (e) { return false; } }); await p.waitForSelector('#main h1');
  const a = g.log.auth[0]; assert.deepEqual([a.client_id, a.response_type, new URL(a.redirect_uri).pathname, a.scope.split(' ').length, a.scope.includes('write')], [FCID, 'token', '/fitbit.html', 3, false]); assert.equal(new URL(p.url()).hash, ''); assert.ok(g.log.api.every((x) => x[3] === 'Bearer TOK')); assert.equal(g.log.api.filter((x) => /sleep/.test(x[1])).length, 2, 'zweite Seite geholt');
  const zustand = () => evalS(p, () => { const t = dayKey(); const v = (n) => addDays(t, -n); const sl = S.habits.find((h) => h.id === 'sleep'); return { steps: [0, 1, 2].map((n) => stepsOf(v(n))), schlaf: [S.fit.schlaf[t], S.fit.schlaf[v(1)]], habit: [!!habitRaw(sl, t), !!habitRaw(sl, v(1))], mo: S.morning[t].sleep, puls: Object.keys(S.fit.puls).length, hoch: fitPulsHoch(), ex: S.extra.map((x) => [daysBetween(x.date, t), x.art, x.name, x.min, x.talk]), tok: /TOK/.test(JSON.stringify(S) + JSON.stringify(localStorage)) }; });
  const soll = { steps: [8432, 10120, 4000], schlaf: [432, 350], habit: [true, false], mo: 3, puls: 20, hoch: false, ex: [[2, 'anderes', 'Tennis', 60, 'kurz'], [1, 'laufen', 'Laufen', 32, 'kaum'], [0, 'gehen', 'Zügig gehen', 25, 'kurz']], tok: false }; assert.deepEqual(await zustand(), soll);
  const n = g.log.auth.length; await p.click('#main .steps-btn'); await p.waitForTimeout(400); assert.equal(g.log.auth.length, n, 'Zugriff gilt noch, kein Umweg über Google'); assert.deepEqual(await zustand(), soll);
  assert.deepEqual(await evalS(p, () => { const o = []; o.push(coachDone().extra.length); const x = S.extra.find((y) => y.art === 'laufen'); actions['ex-del']({ dataset: { id: x.id } }); closeSheet(); return [...o, S.fit.weg.length]; }), [0, 1]);
  await p.click('#main .steps-btn'); await p.waitForTimeout(400); assert.equal((await zustand()).ex.some((x) => x[1] === 'laufen'), true, 'die zweite Meldung zählt, die gelöschte bleibt weg'); assert.equal(await evalS(p, () => S.extra.some((x) => x.fit === 'lauf')), false);
  await evalS(p, () => { actions.morning({ dataset: { id: 'sleep', v: '1' } }); }); await p.click('#main .steps-btn'); await p.waitForTimeout(400); assert.equal((await zustand()).mo, 1, 'eigene Angabe bleibt');
  await evalS(p, () => { sessionStorage.removeItem('ideal-fit-token'); }); await p.click('#main .steps-btn'); await p.waitForTimeout(900); assert.equal(g.log.auth.length, n + 1, 'abgelaufen: einmal kurz zu Google'); assert.equal(g.log.auth.at(-1).prompt, undefined);
  await p.click('#nav [data-nav=settings]'); await p.click('#main [data-action=fit-open]'); assert.match(await p.textContent('#sheet'), /8\.432.*7 Std\. 12 Min\..*Sonst meist 5\d/s); await p.click('[data-action=fit-weg]'); await p.waitForTimeout(200); assert.equal(g.log.revoke, 1); assert.deepEqual(await evalS(p, () => [fitOn(), stepsOf(dayKey())]), [false, 8432]); noErrors(p);
});
test('Fitbit: Abbruch, fremde Antwort, fehlende Häkchen, API aus und kein Netz werden erklärt', async () => {
  const mk = async (o, on) => { const p = await openApp(srv.url, baseState({ fit: { cid: FCID, ...(on ? { an: true, seit: '2026-01-01', last: 1, neu: false } : {}) } })); const g = await fakeGoogle(p, o); return { p, g }; };
  const los = async (p) => { await p.evaluate(() => { actions['fit-go'](); }); await p.waitForSelector('#sheet [role=alert]'); return p.textContent('#sheet [role=alert]'); };
  await Promise.all([
    (async () => { const { p } = await mk({ auth: 'error=access_denied' }); assert.match(await los(p), /abgebrochen/); assert.equal(await evalS(p, () => fitOn()), false); noErrors(p); })(),
    (async () => { const { p, g } = await mk({ auth: 'state=a.fremd&access_token=BOESE&expires_in=3599' }); assert.match(await los(p), /nicht geklappt/); assert.equal(g.log.api.length, 0); assert.equal(await evalS(p, () => sessionStorage.getItem('ideal-fit-token')), null); noErrors(p); })(),
    (async () => { const { p, g } = await mk({ scope: 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly' }); assert.match(await los(p), /Kein Zugriff auf Schlaf und Ruhepuls/); assert.equal(await evalS(p, () => stepsOf(dayKey())), 8432); await p.evaluate(() => { actions['fit-go'](); }); await p.waitForTimeout(900); assert.equal(g.log.auth.at(-1).prompt, 'consent'); noErrors(p); })(),
    (async () => { const { p } = await mk({ status: 403, msg: 'Google Health API has not been used in project 1 before or it is disabled' }); assert.match(await los(p), /noch nicht eingeschaltet/); assert.equal(await evalS(p, () => fitOn()), false); noErrors(p); })(),
    (async () => { const { p } = await mk({ status: 401 }, true); assert.match(await los(p), /abgelaufen/); assert.equal(await evalS(p, () => fitToken()), null); noErrors(p); })(),
    (async () => { const { p } = await mk({}); await p.route(/health\.googleapis\.com/, (r) => r.abort()); assert.match(await los(p), /Keine Verbindung/); noErrors(p); })(),
  ]);
});
test('Fitbit über Safari: im Fenster kopieren, in Ideal einsetzen; hoher Ruhepuls macht das Training leichter', async () => {
  const p = await openApp(srv.url, baseState({ fit: { cid: FCID } })); const g = await fakeGoogle(p, { hoch: true }); await p.evaluate(() => { actions['fit-open'](); }); const [w] = await Promise.all([p.context().waitForEvent('page'), p.click('[data-action=fit-safari]')]);
  await w.waitForSelector('#kopie:not([hidden])'); assert.equal(new URL(w.url()).hash, ''); await w.bringToFront(); await w.click('#kopie'); await w.waitForFunction(() => document.getElementById('kopie').textContent === 'Kopiert'); await w.close(); await p.bringToFront();
  await p.click('[data-action=fit-ein]'); await p.waitForFunction(() => /Zuletzt geholt/.test(document.querySelector('#sheet').textContent)); assert.match(await p.textContent('#sheet'), /seit zwei Tagen höher/);
  const r = await evalS(p, () => { const o = { steps: stepsOf(dayKey()), per: S.fit.per, hoch: fitPulsHoch() }; S.extra = []; actions['tp-open'](); closeSheet(); if (!S.plans.length) S.plans = []; const c = coachNow(); o.kind = c.kind; o.leicht = c.kind !== 'kraft' || (c.light && /Ruhepuls/.test(c.why)); S.profile.sex = 'f'; S.settings.supp = { phase: 'preg' }; o.preg = fitPulsHoch(); return o; });
  assert.deepEqual([r.steps, r.per, r.hoch, r.leicht, r.preg], [8432, 'safari', true, true, false], JSON.stringify(r)); assert.equal(g.log.auth.length, 1);
  await evalS(p, () => { fitWarten = true; openLive(fitSheet); return navigator.clipboard.writeText('IDEAL-FITBIT {"schritte":{"x":5,"2026-01-01":"<b>"},"schlaf":{"2099-01-01":400},"puls":null,"training":[null,{"art":"__proto__","id":1}]}'); }); await p.click('[data-action=fit-ein]'); await p.waitForTimeout(200); assert.equal(await evalS(p, () => JSON.stringify(S).includes('<b>') || !!S.fit.schlaf['2099-01-01']), false); noErrors(p);
});
