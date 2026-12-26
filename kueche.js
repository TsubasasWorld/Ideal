// Was hab ich daheim? und der Kochplan für mehrere Gerichte zugleich. Nutzt die Gerichte aus meals.js und den Essstilen.

// ---------------------------------------------------------------- Was hab ich daheim?
const dhKey = (n) => { const k = n.replace(/\s*\(.*?\)/g, '').split(' / ')[0].trim(); return DH_SAME[k] || k; };
const DH_SAME = { Eiklar: 'Eier', Ei: 'Eier', Vollkornnudeln: 'Nudeln', Vollkornreis: 'Reis', 'Topfen 20 %': 'Topfen', Magertopfen: 'Topfen', 'Skyr natur': 'Joghurt oder Skyr', 'Joghurt 0,1 %': 'Joghurt oder Skyr', 'Griechisches Joghurt 10 %': 'Joghurt oder Skyr', 'Milch 0,5 %': 'Milch', 'Mozzarella light': 'Mozzarella', 'Frischkäse light': 'Frischkäse', 'Kochcreme light': 'Kochcreme oder Obers', 'Sauerrahm 15 %': 'Sauerrahm', 'Rinderfaschiertes 5 %': 'Faschiertes', 'Thunfisch im eigenen Saft': 'Thunfisch', 'Zartbitterschokolade 70 %': 'Zartbitterschokolade', Halloumi: 'Grillkäse', 'Hühnerbrust': 'Hendl', 'Rindersteak': 'Rindfleisch', Kabeljau: 'Weißer Fisch', 'Tofu natur': 'Tofu', Wrap: 'Wraps', Beeren: 'Beeren', Himbeeren: 'Beeren', Heidelbeeren: 'Beeren', Erdbeeren: 'Beeren', Kornspitz: 'Semmel', 'Schweinsschnitzel natur': 'Schweinsschnitzel', Kochschinken: 'Schinken', Putenschinken: 'Schinken', Gouda: 'Käse', 'Oliven schwarz': 'Oliven' };
const DH_BASIS = new Set(['Olivenöl', 'Rapsöl', 'Butter', 'Mehl', 'Zwiebel', 'Senf', 'Honig']);   // wird vorausgesetzt
const DH_GRUPPEN = [['Eiweiß', ['Eier', 'Hendl', 'Faschiertes', 'Putenbrust', 'Rindfleisch', 'Schinken', 'Thunfisch', 'Lachs', 'Tofu', 'Linsen', 'Kichererbsen', 'Kidneybohnen']], ['Beilage', ['Erdäpfel', 'Nudeln', 'Reis', 'Semmel', 'Vollkornbrot', 'Wraps', 'Gnocchi', 'Haferflocken']],
  ['Gemüse', ['Paprika', 'Paradeiser', 'Passierte Tomaten', 'Gurke', 'Karotten', 'Zucchini', 'Brokkoli', 'Champignons', 'Spinat', 'Blattsalat', 'Mais', 'Lauch']], ['Milch und Käse', ['Topfen', 'Joghurt oder Skyr', 'Hüttenkäse', 'Sauerrahm', 'Kochcreme oder Obers', 'Frischkäse', 'Käse', 'Mozzarella', 'Feta', 'Parmesan', 'Milch']]];
let dhShow = 6;
const dhPool = () => allTpls().filter((t) => tplOk(t) && ratingOf(tplKey(t)) !== -1);
const dhNeed = (t) => [...new Set(t.items.map((i) => dhKey(i[0])))].filter((k) => !DH_BASIS.has(k));
function dhRest() { const set = new Set(); dhPool().forEach((t) => dhNeed(t).forEach((k) => set.add(k))); DH_GRUPPEN.forEach(([, l]) => l.forEach((k) => set.delete(k))); return [...set].sort((a, b) => a.localeCompare(b, 'de')); }
function dhFind(have) {
  if (have.length < 2) return []; const h = new Set(have); const T = targets(); const kLeft = Math.max(300, T.kcal - dayTotals(dayKey()).kcal);
  return dhPool().map((t) => { const need = dhNeed(t); const miss = need.filter((k) => !h.has(k)); const type = t.types.includes(mealNow()) ? mealNow() : t.types[0]; return { t, miss, used: need.length - miss.length, type, m: buildMeal(t, mealSlotTarget(type, kLeft)) }; })
    .filter((x) => x.used >= Math.min(2, dhNeed(x.t).length) && x.used > 0 && x.miss.length <= 2)
    .sort((a, b) => a.miss.length - b.miss.length || (b.t.types.includes(mealNow()) - a.t.types.includes(mealNow())) || b.used - a.used || b.m.p / b.m.kcal - a.m.p / a.m.kcal);
}
function dhSheet() {
  const have = S.daheim || []; const l = dhFind(have); const chip = (k) => `<button class="chip ${have.includes(k) ? 'on' : ''}" data-action="dh-tog" data-v="${esc(k)}" aria-pressed="${have.includes(k)}">${esc(k)}</button>`; const rest = dhRest();
  return `<h2>Was hab ich daheim?</h2><p class="small muted">Tipp an, was da ist. Öl, Butter, Mehl, Zwiebel, Senf, Honig und Gewürze setze ich voraus.</p>
    ${DH_GRUPPEN.map(([n, ks]) => `<details class="fold" ${keep(`dh-${n}`)} ${n === 'Eiweiß' && !have.length ? 'open' : ''}><summary>${n}${ks.some((k) => have.includes(k)) ? ` · ${ks.filter((k) => have.includes(k)).length}` : ''}</summary><div class="chips">${ks.map(chip).join('')}</div></details>`).join('')}
    <details class="fold" ${keep('dh-rest')}><summary>Mehr${rest.some((k) => have.includes(k)) ? ` · ${rest.filter((k) => have.includes(k)).length}` : ''}</summary><div class="chips">${rest.map(chip).join('')}</div></details>
    ${have.length ? '<button class="ghost block" data-action="dh-clear">Auswahl leeren</button>' : ''}
    <h3 class="mob-h">${l.length ? `${l.filter((x) => !x.miss.length).length ? 'Das geht sich aus' : 'Fast alles da'}` : 'Gerichte'}</h3>
    ${l.length ? l.slice(0, dhShow).map((x) => `<details class="dh-g" ${keep(`dh-g-${tplKey(x.t)}`)}><summary><span class="grow"><b>${esc(gdName(x.t))}</b><span class="sub">${x.miss.length ? `Es fehlt: ${esc(x.miss.join(', '))}` : 'Alles da'} · ${fmt(x.m.kcal)} kcal · ${fmt(x.m.p)} g Eiweiß</span></span></summary>
      <ul class="mr-items">${x.m.rows.map((r) => `<li><span>${esc(planClean(r.food.name))}</span><span class="num muted">${amountText(r.food, r.grams)}</span></li>`).join('')}</ul>
      ${x.t.steps ? `<ol class="small">${x.t.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : x.t.tip ? `<p class="small">${esc(x.t.tip)}</p>` : ''}
      <div class="btns"><button class="sm tint" data-action="dh-eat" data-k="${esc(tplKey(x.t))}">Eintragen</button>${x.miss.length ? `<button class="sm" data-action="dh-shop" data-k="${esc(tplKey(x.t))}">Fehlendes einkaufen</button>` : ''}</div></details>`).join('') + (l.length > dhShow ? '<button class="block" data-action="dh-more">Mehr zeigen</button>' : '')
      : `<p class="small muted">${have.length < 2 ? 'Ab zwei Zutaten kommen Vorschläge.' : 'Damit geht sich noch nichts aus. Tipp noch etwas an.'}</p>`}`;
}

// ---------------------------------------------------------------- Kochplan
// Aus den Kochschritten: { text, act: Handgriffe in Min., dur: Garzeit in Min. (0 = du stehst dabei), ofen: °C | 0 }
const KP_ESSEN = /beim Essen|zum Essen |frisch dazu essen|Dip essen/i;
const KP_GART = /köcheln|schmoren|backen|dünsten|ziehen lassen|quellen|rösten, dabei|stocken|mitgaren|weich garen|zugedeckt garen|ruhen lassen|vorkochen|hart kochen|kochen|einfrieren|Braten durchgegart|weich dünsten|garen/i;
const KP_DABEI = /anbraten|anrösten|mitbraten|mitrösten|braten, bis (nichts|sie)|je Seite|weich braten|scharf|andünsten|anschwitzen/i;   // da stehst du am Herd
function kpSteps(t) {
  const out = []; const spaeter = []; let temp = 0;
  for (const text of t.steps || []) {
    if (KP_ESSEN.test(text) && !/schneiden, mit|Topfen mit/.test(text) && !/\d+ Min/.test(text)) { spaeter.push(text); continue; }
    const grad = text.match(/(\d{3}) °C/); if (grad) temp = Number(grad[1]);
    const mins = [...text.matchAll(/(\d+)(?:\s*(?:bis|–|-)\s*(\d+))?\s*(Min|Std)/g)].map((m) => Number(m[2] || m[1]) * (m[3] === 'Std' ? 60 : 1)); if (/Zehn Minuten ruhen/.test(text)) mins.push(10);
    let dur = mins.length && !/^Max|Max\. 1 Std/.test(text) ? Math.max(...mins) : 0; let act = /schneiden|würfeln|schälen|formen|schichten|kneten|füllen/i.test(text) ? 8 : /anbraten|braten|rösten/i.test(text) ? 8 : /verrühren|mischen|würzen|abschmecken|abspülen|glatt rühren/i.test(text) ? 3 : 5;
    if (!dur && /(Nudeln|Fleckerl).*kochen/i.test(text)) dur = 10; if (!dur && /Reis.*kochen/i.test(text)) dur = 15; if (!dur && /Erdäpfel.*gar kochen/i.test(text)) dur = 12;
    const gart = dur >= 5 && KP_GART.test(text) && !(KP_DABEI.test(text) && !/köcheln|backen|dünsten|ziehen|einkochen/i.test(text)); const late = text.match(/letzten (\d+) Min/); const prev = out[out.length - 1];
    if (late && prev && prev.dur > Number(late[1])) { prev.dur -= Number(late[1]); prev.text = `${prev.text.replace(/\s*$/, '')} Nach ${prev.dur} Minuten geht es mit dem nächsten Schritt weiter.`; out.push({ text, act: 2, dur: Number(late[1]), ofen: prev.ofen }); continue; }
    out.push(gart ? { text, act: /anbraten|anrösten|durchbraten/i.test(text) ? 8 : Math.min(act, 5), dur, ofen: /backen|im Rohr|°C etwa|rösten, dabei/.test(text) && temp ? temp : 0 } : { text, act: Math.max(act, /je Seite/.test(text) ? dur * 2 : dur), dur: 0, ofen: 0 });
  }
  if (out[0] && out[0].dur && !out[0].ofen && /^(Reis|Nudeln|Fleckerl)/.test(out[0].text) && out.length > 2) {   // Beilage kocht nebenher, gebraucht wird sie erst beim Mischen
    out[0].neben = true; (out.slice(1).find((s) => /misch|unterheben|abfüllen/i.test(s.text)) || out[out.length - 1]).braucht = true; }
  return { steps: out, spaeter };
}
const kpFits = (t) => !!(t && !t.own && t.steps && t.steps.length > 2 && t.types.some((x) => x === 'lunch' || x === 'dinner'));
const kpLeft = (d) => d.steps.slice(d.i).reduce((a, s, n) => a + s.act + s.dur - (n === 0 && d.wait ? s.act : 0), 0);
const kpOfen = (l, d, s) => !s.ofen || l.every((x) => x === d || !x.wait || !x.steps[x.i].ofen || Math.abs(x.steps[x.i].ofen - s.ofen) <= 10);   // zwei Bleche nur bei fast gleicher Temperatur
// Welches Gericht ist als Nächstes dran? Was gerade fertig wurde, dann das mit der längsten Restzeit
function kpNext(l) { return l.filter((d) => d.i < d.steps.length && !d.wait && !(d.nb && d.steps[d.i].braucht) && kpOfen(l, d, d.steps[d.i])).sort((a, b) => (b.hot || 0) - (a.hot || 0) || kpLeft(b) - kpLeft(a))[0] || null; }
// Probelauf für die Vorschau: [{ at, d, s, end }] in Minuten
function kpSim(dishes) {
  const l = dishes.map((d) => ({ ...d, i: 0, wait: 0, hot: 0, nb: 0 })); const out = []; let t = 0;
  for (let n = 0; n < 200; n++) {
    l.forEach((d) => { if (d.wait && d.wait <= t) { d.wait = 0; d.i++; d.hot = 1; } if (d.nb && d.nb <= t) d.nb = 0; });
    const d = kpNext(l); if (!d) { const w = l.flatMap((x) => [x.wait, x.nb]).filter(Boolean); if (!w.length) break; t = Math.min(...w); continue; }
    const s = d.steps[d.i]; const at = t; t += s.act; d.hot = 0; if (s.neben) { d.nb = t + s.dur; d.i++; } else if (s.dur) d.wait = t + s.dur; else d.i++; out.push({ at, d: d.n, s, end: s.dur ? t + s.dur : t });
  }
  return { list: out, min: Math.max(t, ...out.map((x) => x.end), 0) };
}
let kpD = null;   // Auswahl: [{ key, port, id? }]
const kpMake = (x, n) => { const t = findTpl(x.key); const k = kpSteps(t); return { n, key: x.key, id: x.id || null, name: gdName(t).replace(/ \(Box\)$/, ''), port: x.port, steps: k.steps, spaeter: k.spaeter, i: 0, wait: 0 }; };
function kpRows(x) { const d = x.id && S.plan && S.plan.dishes.find((y) => y.id === x.id); return d ? d.rows.map((r) => ({ food: planRowFood(r), g: r.total })).filter((r) => r.food) : gdRows(findTpl(x.key), x.port).rows.map((r) => ({ food: r.food, g: r.grams })); }
function kpPrep(l) {   // Alles herrichten: Zutaten über alle Gerichte zusammengezählt
  const m = {}; l.forEach((x) => kpRows(x).forEach((r) => { const a = m[r.food.id] || (m[r.food.id] = { food: r.food, g: 0 }); a.g += r.g; })); return Object.values(m).sort((a, b) => b.g - a.g);
}
const kpDur = (m) => (m >= 60 ? `${Math.floor(m / 60)} Std.${m % 60 ? ` ${m % 60} Min.` : ''}` : `${m} Min.`);
let kpQ = '';
function kpSheet() {
  const sel = kpD.filter((x) => kpFits(findTpl(x.key))); const ds = sel.map(kpMake); const sim = ds.length ? kpSim(ds) : null; const alone = ds.reduce((a, d) => a + kpSim([d]).min, 0); const q = kpQ.trim().toLowerCase();
  const plan = S.plan ? S.plan.dishes.filter((d) => !d.fresh && !d.boxed && kpFits(findTpl(d.key))) : []; const pool = allTpls().filter((t) => kpFits(t) && t.styles.includes('prep') && tplOk(t) && ratingOf(tplKey(t)) !== -1 && !kpD.some((x) => x.key === tplKey(t)) && (!q || t.name.toLowerCase().includes(q)));
  return `<h2>Kochplan</h2><p class="small muted">Zwei oder drei Gerichte zugleich. Der Plan nutzt die Zeit, in der etwas köchelt oder im Rohr ist.</p>
    ${plan.length && !sel.length ? `<ul class="rows">${rowBtn({ act: 'kp-plan', label: 'Aus dem Wochenplan', sub: plan.filter((d) => d.cook === Math.min(...plan.map((x) => x.cook))).slice(0, 3).map((d) => esc(d.name)).join(', ') })}</ul>` : ''}
    ${sel.length ? `<ul class="list">${sel.map((x, i) => `<li><div class="grow"><div class="title" style="white-space:normal">${esc(ds[i].name)}</div>${x.id ? `<div class="sub">${fmt(x.port, x.port % 1 ? 1 : 0)} Portionen laut Plan</div>` : `<div class="kp-p"><button class="sm" data-action="kp-port" data-i="${i}" data-v="-1" aria-label="weniger Portionen">−</button><span>${x.port} ${x.port === 1 ? 'Portion' : 'Portionen'}</span><button class="sm" data-action="kp-port" data-i="${i}" data-v="1" aria-label="mehr Portionen">+</button></div>`}</div><button class="ghost" data-action="kp-del" data-i="${i}" aria-label="${esc(ds[i].name)} entfernen">✕</button></li>`).join('')}</ul>
      <button class="primary main block" data-action="kp-go">Kochen starten, etwa ${kpDur(Math.ceil(sim.min / 5) * 5)}</button>
      ${ds.length > 1 && alone - sim.min >= 5 ? `<p class="small">Nacheinander wären es etwa ${kpDur(Math.ceil(alone / 5) * 5).replace(/\.$/, '')}.</p>` : ''}
      <details class="fold" ${keep('kp-sim')}><summary>Ablauf ansehen</summary><ol class="kp-l">${sim.list.map((x) => `<li><b class="num">${x.at === 0 ? 'Start' : `+${x.at} Min.`}</b><span><b>${esc(ds[x.d].name)}</b> ${esc(x.s.text)}${x.s.dur ? ` <span class="muted">(${x.s.dur} Min. ohne dich)</span>` : ''}</span></li>`).join('')}</ol></details>
      <details class="fold" ${keep('kp-zut')}><summary>Zutaten herrichten</summary><ul class="mr-items">${kpPrep(sel).map((r) => `<li><span>${esc(planClean(r.food.name))}</span><span class="num muted">${amountText(r.food, Math.round(r.g))}</span></li>`).join('')}</ul></details>` : ''}
    ${sel.length < 3 ? `<h3 class="mob-h">${sel.length ? 'Noch ein Gericht dazu' : 'Gerichte wählen'}</h3><input type="search" data-bind="kp-q" placeholder="Gericht suchen" value="${esc(kpQ)}" autocomplete="off" aria-label="Gericht suchen"><ul class="rows">${pool.slice(0, q ? 12 : 8).map((t) => rowBtn({ act: 'kp-add', data: `data-k="${esc(tplKey(t))}"`, label: esc(gdName(t)), sub: `etwa ${kpDur(Math.ceil(kpSim([kpMake({ key: tplKey(t), port: 1 }, 0)]).min / 5) * 5)}` })).join('') || '<li class="small muted">Nichts gefunden</li>'}</ul>` : ''}`;
}
// ---- Mitkochen. S.cook = { list: [Gericht mit i, wait (Uhrzeit in ms), hot, ring], start }
let kpTick = null;
const kpMin = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function kpLoop() { clearInterval(kpTick); if (S.cook) kpTick = setInterval(kpTickFn, 500); }
function kpTickFn() {
  if (!S.cook) return clearInterval(kpTick); let neu = false;
  for (const d of S.cook.list) for (const [w, r] of [['wait', 'ring'], ['nb', 'nbRing']]) if (d[w] && d[w] <= Date.now() && !d[r]) { d[r] = true; neu = true; }
  if (neu) { mobTone([660, 660, 880]); save(); if (view === 'dishes' && !sheetLive) render(); else toast(`Fertig: ${S.cook.list.filter((d) => d.ring || d.nbRing).map((d) => d.name).join(', ')}`); }
  document.querySelectorAll('[data-kp]').forEach((e) => { const d = S.cook.list[Number(e.dataset.kp)]; const w = d && d[e.dataset.w]; if (w) e.textContent = kpMin(w - Date.now()); });
}
function viewCook() {
  const l = S.cook.list; const uhren = l.flatMap((x) => [x.wait ? { x, w: 'wait', end: x.wait, ring: x.ring, s: x.steps[x.i] } : null, x.nb ? { x, w: 'nb', end: x.nb, ring: x.nbRing, s: x.steps[0] } : null]).filter(Boolean); const ring = uhren.filter((u) => u.ring); const run = uhren.filter((u) => !u.ring); const d = kpNext(l); const s = d && d.steps[d.i]; const all = l.reduce((a, x) => a + x.steps.length, 0); const done = l.reduce((a, x) => a + x.i, 0);
  const uhr = run.sort((a, b) => a.end - b.end).map((u) => `<li><div class="grow"><div class="title">${esc(u.x.name)}</div><div class="sub">${u.s.ofen ? `Rohr, ${u.s.ofen} °C` : u.w === 'nb' ? esc(u.s.text.split(' ')[0]) : 'Köchelt oder zieht'}</div></div><b class="num" data-kp="${u.x.n}" data-w="${u.w}">${kpMin(u.end - Date.now())}</b><button class="sm" data-action="kp-ok" data-n="${u.x.n}" data-w="${u.w}">Fertig</button></li>`).join('');
  const main = ring.length ? `<p class="muted">Zeit um</p><h2 class="kp-h">${esc(ring[0].x.name)}</h2><p class="kp-s">${esc(ring[0].s.text)}</p><button class="primary main block" data-action="kp-ok" data-n="${ring[0].x.n}" data-w="${ring[0].w}">Passt, weiter</button><button class="block" data-action="kp-plus" data-n="${ring[0].x.n}" data-w="${ring[0].w}">Noch 5 Minuten</button>`
    : s ? `<p class="muted">Schritt ${done + 1} von ${all}</p><h2 class="kp-h">${esc(d.name)}</h2><p class="kp-s">${esc(s.text)}</p><button class="primary main block" data-action="kp-done" data-n="${d.n}">${s.dur ? `Uhr starten, ${s.dur} Min.` : 'Erledigt'}</button>`
      : run.length ? '<h2 class="kp-h">Kurz Zeit zum Abwaschen</h2><p class="kp-s">Gerade läuft alles von selbst. Es läutet, wenn du dran bist.</p>' : '';
  return `<header class="top"><h1>Kochplan</h1></header><div class="card kp">${main}</div>
    ${uhr ? `<div class="card"><h2>Läuft gerade</h2><ul class="list">${uhr}</ul></div>` : ''}
    <div class="card"><h2>Gerichte</h2><ul class="list">${l.map((x) => `<li><div class="grow"><div class="title">${esc(x.name)}</div><div class="sub">${x.i >= x.steps.length ? 'Fertig' : `${x.i} von ${x.steps.length} Schritten`}</div></div></li>`).join('')}</ul>
      <details class="fold" ${keep('kp-zut')}><summary>Zutaten</summary>${l.map((x) => `<p class="small" style="margin:10px 0 0"><b>${esc(x.name)}</b></p><ul class="mr-items">${x.rows.map(([n, g]) => `<li><span>${esc(n)}</span><span class="num muted">${esc(g)}</span></li>`).join('')}</ul>`).join('')}</details>
      <button class="ghost block" data-action="kp-stop">Kochen beenden</button></div><p class="small muted">Lass die App offen, dann bleibt das Handy an und es läutet. Zeiten sind Richtwerte: Bei großen Mengen dauert das Anbraten länger.</p>`;
}
function kpFinish() {
  const l = S.cook.list; S.cook = null; clearInterval(kpTick); save(); render(); mobTone([660, 880]); kpEnd = l; openLive(kpEndSheet);
}
let kpEnd = [];
function kpEndSheet() {
  return `<h2>Alles gekocht</h2><p class="small">Boxen binnen einer Stunde in den Kühlschrank, dort halten sie drei Tage. Den Rest gleich in die Truhe.</p>
    <ul class="list">${kpEnd.map((x, i) => `<li><div class="grow"><div class="title" style="white-space:normal">${esc(x.name)}</div>${x.spaeter.length ? `<div class="sub" style="white-space:normal">${esc(x.spaeter.join(' '))}</div>` : ''}</div>${x.boxed ? '<span class="small">eingelagert</span>' : `<button class="sm" data-action="kp-box" data-i="${i}">${x.id ? 'Boxen einlagern' : `${boxWord(x.port)} einlagern`}</button>`}</li>`).join('')}</ul><button class="primary main block" data-action="close-sheet">Fertig</button>`;
}
const kpD8 = (el) => S.cook && S.cook.list[Number(el.dataset.n)];
const kpAfter = () => { save(); if (S.cook.list.every((d) => d.i >= d.steps.length && !d.nb)) kpFinish(); else { render(); window.scrollTo(0, 0); } };
const kpStep = (d) => { S.cook.list.forEach((x) => { x.hot = 0; }); d.wait = 0; d.ring = false; d.i++; d.hot = 1; kpAfter(); };
const KU_ACTIONS = {
  'dh-open': () => { dhShow = 6; openLive(dhSheet); }, 'dh-clear': () => { const old = S.daheim; S.daheim = []; save(); render(); toast('Auswahl geleert', () => { S.daheim = old; }); }, 'dh-more': () => { dhShow += 6; render(); },
  'dh-tog': (el) => { const v = el.dataset.v; const l = S.daheim || []; S.daheim = l.includes(v) ? l.filter((x) => x !== v) : [...l, v]; dhShow = 6; save(); render(); },
  'dh-eat': (el) => { const x = dhFind(S.daheim || []).find((y) => tplKey(y.t) === el.dataset.k); if (!x) return; const k = dayKey(); const old = [...dayEntries(k)]; addMealRec(x.m, k, x.type); closeSheet(); render(); toast(`${gdName(x.t)} eingetragen · ${fmt(x.m.kcal)} kcal`, () => { S.diary[k] = old; }); },
  'dh-shop': (el) => { const x = dhFind(S.daheim || []).find((y) => tplKey(y.t) === el.dataset.k); if (!x) return; S.shop = S.shop || { items: [] }; const have = new Set(S.shop.items.filter((i) => !i.done).map((i) => i.name)); const neu = x.miss.filter((n) => !have.has(n));
    neu.forEach((name) => S.shop.items.push({ id: uid(), name, amount: '', cat: shopCat(name), done: false, manual: true })); save(); toast(neu.length ? `Auf der Einkaufsliste: ${neu.join(', ')}` : 'Steht schon auf der Einkaufsliste'); },
  'kp-open': () => { if (S.cook) { closeSheet(); return go('dishes'); } kpD = []; kpQ = ''; openLive(kpSheet); }, 'kp-add': (el) => { if (kpD.length < 3) kpD.push({ key: el.dataset.k, port: 3 }); kpQ = ''; render(); $('#sheet').scrollTop = 0; }, 'kp-del': (el) => { kpD.splice(Number(el.dataset.i), 1); render(); },
  'kp-port': (el) => { const x = kpD[Number(el.dataset.i)]; if (x) x.port = Math.max(1, Math.min(12, x.port + Number(el.dataset.v))); render(); },
  'kp-plan': () => { const l = S.plan.dishes.filter((d) => !d.fresh && !d.boxed && kpFits(findTpl(d.key))); const c = Math.min(...l.map((d) => d.cook)); kpD = l.filter((d) => d.cook === c).slice(0, 3).map((d) => ({ key: d.key, port: d.portions, id: d.id })); render(); },
  'kp-go': () => { const l = kpD.filter((x) => kpFits(findTpl(x.key))); if (!l.length) return; unlockAudio(); S.cook = { start: Date.now(), list: l.map((x, n) => ({ ...kpMake(x, n), rows: kpRows(x).map((r) => [planClean(r.food.name), amountText(r.food, Math.round(r.g))]) })) }; save(); closeSheet(); go('dishes'); kpLoop(); },
  'kp-done': (el) => { const d = kpD8(el); if (!d || d.wait) return; unlockAudio(); const s = d.steps[d.i]; if (!s) return; if (s.neben) { d.nb = Date.now() + s.dur * 60000; d.i++; kpAfter(); } else if (s.dur) { d.hot = 0; d.wait = Date.now() + s.dur * 60000; kpAfter(); } else kpStep(d); },
  'kp-ok': (el) => { const d = kpD8(el); if (!d) return; if (el.dataset.w === 'nb') { d.nb = 0; d.nbRing = false; kpAfter(); } else if (d.wait) kpStep(d); },
  'kp-plus': (el) => { const d = kpD8(el); const w = el.dataset.w === 'nb' ? 'nb' : 'wait'; if (d && d[w]) { d[w === 'nb' ? 'nbRing' : 'ring'] = false; d[w] = Date.now() + 5 * 60000; kpAfter(); } },
  'kp-stop': () => { if (!confirm('Kochplan beenden? Laufende Uhren hören auf.')) return; S.cook = null; clearInterval(kpTick); save(); render(); },
  'kp-box': (el) => { const x = kpEnd[Number(el.dataset.i)]; if (!x || x.boxed) return; const pd = x.id && S.plan && S.plan.dishes.find((d) => d.id === x.id); x.boxed = true;
    if (pd && !pd.boxed) { const cook = addDays(S.plan.sunday, pd.cook); const frozen = pd.cells.filter((c) => planCellInfo(S.plan, c, pd).frozen).length * S.plan.people; boxAdd(pd.key, pd.name, pd.rows.map((r) => { const f = planRowFood(r); return f && boxRow(f, Math.max(1, Math.round(planPer(pd, r)))); }).filter(Boolean), { made: cook <= dayKey() ? cook : dayKey(), fridge: pd.cells.length * S.plan.people - frozen, frozen, per: S.plan.people }); pd.boxed = true; }
    else { const f = Math.min(3, x.port); boxAdd(x.key, x.name, gdRows(findTpl(x.key), 1).rows.map((r) => boxRow(r.food, Math.round(r.grams))), { made: dayKey(), fridge: f, frozen: x.port - f }); }
    save(); render(); toast('Boxen eingelagert'); },
};
