// Mobility: Auswahl, Vorschau, geführter Ablauf mit Figur und Countdown. Daten: mobility.js. Wird vor app.js geladen, läuft erst danach.
const MB = window.MOBI || { uebungen: {}, ablaeufe: [], programme: [], vor: {}, tests: [], bereiche: {} };
const MOB_READY = 10; const MOB_SIDE = 5; const MOB_REST = 10;   // Sekunden: Bereitmachen, Seite wechseln, zwischen zwei Sätzen
const MOB_GROUPS = [['alltag', 'Alltag'], ['sitzen', 'Sitzen'], ['training', 'Training'], ['ziel', 'Ziel'], ['prog', '4 Wochen']];
const MOB_POS = { stehend: 'Im Stehen', sitzend: 'Im Sitzen', kniend: 'Im Knien', vierfuessler: 'Auf allen vieren', rueckenlage: 'Am Rücken', seitenlage: 'Auf der Seite', bauchlage: 'Am Bauch' };

// ---- Figur aus Gelenkpunkten: Hüfte, Schulter, Kopf, Hände, Füße. Knie und Ellbogen werden ausgerechnet, alles ist selbst gezeichnet
const figSvg = (() => {
  const r = (n) => Math.round(n * 10) / 10; const P = (p) => `${r(p[0])} ${r(p[1])}`; const g = (c, d) => `<path class="${c}" d="${d}"/>`;
  const ik = (a, b, l1, l2, s) => {
    let dx = b[0] - a[0]; let dy = b[1] - a[1]; let d = Math.hypot(dx, dy); const m = l1 + l2 - 0.05;
    if (d > m) { b = [a[0] + dx * m / d, a[1] + dy * m / d]; dx = b[0] - a[0]; dy = b[1] - a[1]; d = m; }
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d); const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    return [[a[0] + dx * x / d - s * dy * h / d, a[1] + dy * x / d + s * dx * h / d], b];
  };
  const limb = (a, b, ra, rb) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const t = Math.atan2(b[1] - a[1], b[0] - a[0]); const w = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / d)));
    const q = (c, R, x) => [c[0] + R * Math.cos(x), c[1] + R * Math.sin(x)];
    return `M${P(q(a, ra, t + w))}L${P(q(b, rb, t + w))}A${rb} ${rb} 0 0 0 ${P(q(b, rb, t - w))}L${P(q(a, ra, t - w))}A${ra} ${ra} 0 0 0 ${P(q(a, ra, t + w))}Z`;
  };
  const torso = (h, c, s) => {
    const n = 14; const o = []; const u = []; const m = [(h[0] + s[0]) / 2 + (c[0] || 0), (h[1] + s[1]) / 2 + (c[1] || 0)];
    for (let i = 0; i <= n; i++) {
      const t = i / n; const k = 1 - t; const x = k * k * h[0] + 2 * k * t * m[0] + t * t * s[0]; const y = k * k * h[1] + 2 * k * t * m[1] + t * t * s[1];
      let dx = 2 * k * (m[0] - h[0]) + 2 * t * (s[0] - m[0]); let dy = 2 * k * (m[1] - h[1]) + 2 * t * (s[1] - m[1]); const d = Math.hypot(dx, dy); dx /= d; dy /= d;
      const w = 10.2 - 2.2 * Math.sin(Math.PI * Math.min(1, t * 1.25)) + 0.6 * t; o.push([x - dy * w, y + dx * w]); u.push([x + dy * w, y - dx * w]);
    }
    return `M${P(o[0])}${o.slice(1).map((p) => 'L' + P(p)).join('')}A10.8 10.8 0 0 0 ${P(u[n])}${u.reverse().slice(1).map((p) => 'L' + P(p)).join('')}A10.2 10.2 0 0 0 ${P(o[0])}Z`;
  };
  const leg = (h, b) => { let k; let f = b.fuss; if (b.knie) k = b.knie; else [k, f] = ik(h, f, 40, 39, b.s ?? -1); return limb(h, k, 9.6, 6.6) + limb(k, f, 6.6, 4.2) + limb(f, b.zehe || [f[0] + 13, f[1] + 3], 4.2, 2.8); };
  const arm = (s, a) => { let e; let h = a.hand; if (a.ell) e = a.ell; else [e, h] = ik(s, h, 25, 25, a.s ?? 1); return limb(s, e, 6.2, 4.6) + limb(e, h, 4.6, 3.6) + limb(h, a.finger || [h[0] + (h[0] - e[0]) * 0.2, h[1] + (h[1] - e[1]) * 0.2], 3.8, 2.6); };
  const front = (p) => {
    const [hx, hy] = p.huefte; const [sx, sy] = p.schulter; const n = p.kopf;
    const arme = [[p.armH, -13], [p.armV, 13]].map(([a, d]) => (p.vorn ? g('rand', arm([sx + d, sy + 2], a)) + g('nah', arm([sx + d, sy + 2], a)) : g('fern', arm([sx + d, sy + 2], a)))).join('');   // vorn: Arme vor dem Körper
    return (p.vorn ? '' : arme)
      + g('nah', `M${sx - 13} ${sy - 5}Q${sx} ${sy - 9} ${sx + 13} ${sy - 5}Q${sx + 20} ${sy - 2} ${sx + 17} ${sy + 8}Q${(sx + hx) / 2 + 11} ${(sy + hy) / 2} ${hx + 15} ${hy + 4}Q${hx + 14} ${hy + 13} ${hx} ${hy + 13}Q${hx - 14} ${hy + 13} ${hx - 15} ${hy + 4}Q${(sx + hx) / 2 - 11} ${(sy + hy) / 2} ${sx - 17} ${sy + 8}Q${sx - 20} ${sy - 2} ${sx - 13} ${sy - 5}Z`)
      + g('nah', limb([sx, sy - 3], n, 5.6, 5)) + `<ellipse class="nah" cx="${n[0]}" cy="${n[1]}" rx="9.4" ry="11.2"/>${p.nase ? g('nah', `M${n[0] + 7 * p.nase} ${n[1] - 5}L${n[0] + 13.5 * p.nase} ${n[1] + 2}L${n[0] + 7 * p.nase} ${n[1] + 4}Z`) : ''}`
      + [[p.bein, -8], [p.bein2, 8]].map(([b, d]) => g('rand', leg([hx + d, hy], b)) + g('nah', leg([hx + d, hy], b))).join('') + (p.vorn ? arme : '') + (p.zug ? g('zug', p.zug) : '');
  };
  // Nahaufnahme von Hand, Fuß und Kopf: einzelne Glieder [x1, y1, x2, y2, r1, r2] oder eine fertige Form
  const nah = (p) => (p.form ? g('nah', p.form) : p.glied.map((l) => { const d = limb([l[0], l[1]], [l[2], l[3]], l[4], l[5]); return g('rand duenn', d) + g('nah', d); }).join('')) + (p.zug ? g('zug', p.zug) : '');
  const side = (p) => {
    let o = ''; const n = p.kopf;
    if (p.armH) o += g('fern', arm(p.schulterH || p.schulter, p.armH)); if (p.beinH) o += g('fern', leg(p.huefteH || p.huefte, p.beinH));
    if (p.vorRumpf !== false && p.bein) o += g('nah', leg(p.huefteV || p.huefte, p.bein));
    o += g('nah', torso(p.huefte, p.bogen || [0, 0], p.schulter)) + g('nah', limb(p.schulter, [n[0], n[1]], 5.6, 5)) + `<ellipse class="nah" cx="${n[0]}" cy="${n[1]}" rx="9.4" ry="11.2" transform="rotate(${p.dreh || 0} ${n[0]} ${n[1]})"/>`;
    if (p.zug) o += g('zug', p.zug);
    if (p.arm) o += g('rand', arm(p.schulterV || p.schulter, p.arm)) + g('nah', arm(p.schulterV || p.schulter, p.arm));
    return o;
  };
  // Kettlebell: Griff an der Hand, Kugel in Richtung w (90 = nach unten)
  const bell = (k) => { const w = (k[2] - 90) * Math.PI / 180; const q = (x, y) => P([k[0] + x * Math.cos(w) - y * Math.sin(w), k[1] + x * Math.sin(w) + y * Math.cos(w)]); return `<path class="kbg" d="M${q(-7, 13)}L${q(-7, 1)}L${q(7, 1)}L${q(7, 13)}"/><circle class="kb" cx="${r(k[0] - 18 * Math.sin(w))}" cy="${r(k[1] + 18 * Math.cos(w))}" r="11"/>`; };
  const dots = (a) => (a || []).map((q) => `<circle class="scheibe" cx="${q[0]}" cy="${q[1]}" r="${q[2]}"/>`).join('');
  // Zwischenbild: k = 0 Anfang, 1 Ende. Aufgesetzte Hände und Füße bleiben am Platz, alles andere dreht sich in den Gelenken
  const lp = (a, b, k) => a + (b - a) * k; const l2 = (a, b, k) => [lp(a[0], b[0], k), lp(a[1], b[1], k)]; const sub = (a, b) => [a[0] - b[0], a[1] - b[1]]; const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const ang = (v) => Math.atan2(v[1], v[0]); const len = (v) => Math.hypot(v[0], v[1]); const norm = (x) => Math.atan2(Math.sin(x), Math.cos(x)); const pol = (l, w) => [l * Math.cos(w), l * Math.sin(w)];
  const turn = (a, b, k) => pol(lp(len(a), len(b), k), ang(a) + norm(ang(b) - ang(a)) * k);
  const num2 = (a, b, k) => { const x = String(a).match(/-?\d+(\.\d+)?/g) || []; let i = 0; const y = String(b).match(/-?\d+(\.\d+)?/g) || []; return x.length === y.length ? String(b).replace(/-?\d+(\.\d+)?/g, () => { const v = r(lp(+x[i], +y[i], k)); i++; return v; }) : k < 0.5 ? a : b; };
  const joints = (b, at, leg) => {
    let m = leg ? b.knie : b.ell; let e = leg ? b.fuss : b.hand; if (!m) [m, e] = leg ? ik(at, e, 40, 39, b.s ?? -1) : ik(at, e, 25, 25, b.s ?? 1);
    const z = leg ? b.zehe : b.finger; return { m, e, z: z ? sub(z, e) : leg ? [13, 3] : [(e[0] - m[0]) * 0.2, (e[1] - m[1]) * 0.2] };
  };
  const mid = (fig, k) => {
    if (fig.M) { const l = [fig.A, ...fig.M, fig.B]; const i = Math.min(l.length - 2, Math.floor(k * (l.length - 1))); return mid({ ...fig, M: null, A: l[i], B: l[i + 1] }, k * (l.length - 1) - i); }   // Übungen mit Zwischenschritten
    const A = fig.A; const B = fig.B; if (A.form) return { form: num2(A.form, B.form, k) }; if (A.glied) return { glied: A.glied.map((g1, i) => g1.map((v, j) => lp(v, B.glied[i][j], k))) };
    const p = { front: A.front, vorn: A.vorn || B.vorn, vorRumpf: A.vorRumpf, nase: lp(A.nase || 0, B.nase || 0, k), dreh: lp(A.dreh || 0, B.dreh || 0, k), bogen: l2(A.bogen || [0, 0], B.bogen || [0, 0], k) };
    p.huefte = l2(A.huefte, B.huefte, k); p.schulter = add(p.huefte, turn(sub(A.schulter, A.huefte), sub(B.schulter, B.huefte), k)); p.kopf = add(p.schulter, turn(sub(A.kopf, A.schulter), sub(B.kopf, B.schulter), k));
    for (const [n, o] of [['huefteV', 'huefte'], ['huefteH', 'huefte'], ['schulterV', 'schulter'], ['schulterH', 'schulter']]) if (A[n] || B[n]) p[n] = add(p[o], l2(sub(A[n] || A[o], A[o]), sub(B[n] || B[o], B[o]), k));
    const hands = [];
    for (const [n, leg] of [['beinH', 1], ['bein', 1], ['bein2', 1], ['armH', 0], ['arm', 0], ['armV', 0]]) {
      if (!A[n] && !B[n]) continue;
      const at = (q) => { const o = leg ? 'huefte' : 'schulter'; if (p.front) return leg ? [q.huefte[0] + (n === 'bein' ? -8 : 8), q.huefte[1]] : [q.schulter[0] + (n === 'armH' ? -13 : 13), q.schulter[1] + 2]; return q[o + (n.endsWith('H') ? 'H' : 'V')] || q[o]; };
      const a0 = at(A); const b0 = at(B); const c = at(p); const a = joints(A[n] || B[n], A[n] ? a0 : b0, leg); const b = joints(B[n] || A[n], B[n] ? b0 : a0, leg); const a1 = A[n] ? a0 : b0; const b1 = B[n] ? b0 : a0;
      const u1 = sub(a.m, a1); const u2 = sub(b.m, b1); const v1 = sub(a.e, a.m); const v2 = sub(b.e, b.m); let m; let e = l2(a.e, b.e, k); const fest = len(sub(a.e, b.e)) < 5;
      if ((p.front && (leg || fest)) || (fig.flach && !leg)) m = l2(a.m, b.m, k);
      else if (fest) { const q = (x, y) => x[0] * y[1] - x[1] * y[0]; const s1 = q(sub(a.e, a1), u1); const s2 = q(sub(b.e, b1), u2); [m, e] = ik(c, e, lp(len(u1), len(u2), k), lp(len(v1), len(v2), k), (Math.abs(s1) > Math.abs(s2) ? s1 : s2) < 0 ? -1 : 1); }
      else {
        const w1 = ang(u1); let d = norm(ang(u2) - w1); if (!leg && !p.front && (fig.vorne || Math.abs(d) > 2.4) && Math.abs(norm(w1 + d / 2)) > Math.PI / 2) d -= Math.sign(d) * 2 * Math.PI;   // Arme schwingen vorne vorbei, nicht hinten
        const w = w1 + d * k; const r1a = norm(ang(v1) - w1); m = add(c, pol(lp(len(u1), len(u2), k), w)); e = add(m, pol(lp(len(v1), len(v2), k), w + r1a + norm(norm(ang(v2) - ang(u2)) - r1a) * k));
      }
      const tief = Math.max(a.e[1], b.e[1]); if (leg && !p.front && !fest && !fig.oben && !fig.ohne && tief > 130 && e[1] > tief + 1) { const x = sub(m, c); const y = sub(e, c); [m, e] = ik(c, [e[0], tief], len(x), len(sub(e, m)), y[0] * x[1] - y[1] * x[0] < 0 ? -1 : 1); }   // kein Fuß unter dem Boden
      const z = add(e, len(a.z) && len(b.z) ? turn(a.z, b.z, k) : l2(a.z, b.z, k)); p[n] = leg ? { knie: m, fuss: e, zehe: z } : { ell: m, hand: e, finger: z };
      if (!leg) hands.push([a.e, b.e, e]);
    }
    const mit = (x, y, max) => { const h = hands.map((q) => [len(sub(q[0], x)) + len(sub(q[1], y)), q]).sort((q, w) => q[0] - w[0])[0]; return h && h[0] < max * 2 ? add(h[1][2], l2(sub(x, h[1][0]), sub(y, h[1][1]), k)) : l2(x, y, k); };
    for (const n of ['kb', 'scheibe', 'faust']) if (A[n] || B[n]) { const x = A[n] || B[n]; const y = B[n] || A[n]; p[n] = [...mit(x, y, 40), ...(x[2] === undefined ? [] : [x[2] + norm((y[2] - x[2]) * Math.PI / 180) * 180 / Math.PI * k])]; }
    if (A.kreis || B.kreis) p.kreis = (A.kreis || B.kreis).map((x, i) => { const y = (B.kreis || A.kreis)[i] || x; return [...mit(x, y, 14), x[2]]; });
    if (A.teil) p.teil = num2(A.teil, B.teil || A.teil, k); if (A.hantel || B.hantel) p.hantel = (A.hantel || B.hantel).map((x, i) => [...mit(x, (B.hantel || A.hantel)[i], 30), x[2]]);
    for (const n of ['band', 'stange']) if (A[n] || B[n]) { const pt = (s) => { const z = s.match(/-?\d+(\.\d+)?/g).map(Number); return [[z[0], z[1]], /H/.test(s) ? [z[2], z[1]] : /V/.test(s) ? [z[0], z[2]] : [z[2], z[3]]]; }; const y = (B[n] || A[n]).split('|'); p[n] = (A[n] || B[n]).split('|').map((s, i) => { const x = pt(s); const z = pt(y[i]); return `M${P(mit(x[0], z[0], 14))}L${P(mit(x[1], z[1], 14))}`; }).join(''); }
    return p;
  };
  return (fig, t) => {
    const p = typeof t === 'number' ? mid(fig, t) : fig[t]; const zug = typeof t === 'number' && fig.B.zug && t > 0.6 ? `<path class="zug" opacity="${r((t - 0.6) / 0.4)}" d="${fig.B.zug}"/>` : ''; const b = fig.blick || [0, 0, 180];
    return `<svg class="fig fig-${typeof t === 'number' ? 'm' : t}" viewBox="${b[0]} ${b[1]} ${b[2]} ${r(b[2] * 170 / 180)}" aria-hidden="true">${fig.ding ? g('ding', fig.ding) : ''}${dots(fig.kreis)}${fig.oben ? g('ding matte', 'M14 3H166Q172 3 172 9V151Q172 157 166 157H14Q8 157 8 151V9Q8 3 14 3Z') : fig.ohne ? '' : '<path class="boden" d="M12 153H168"/>'}${p.teil ? g('ding', p.teil) : ''}${p.form || p.glied ? nah(p) : p.front ? front(p) : side(p)}${p.pfeil ? g('pf', p.pfeil) : ''}${p.band ? g('band', p.band.replace(/\|/g, '')) : ''}${p.stange ? g('ding stange', p.stange) : ''}${(p.hantel || []).map((h) => `<circle class="kb" cx="${r(h[0])}" cy="${r(h[1])}" r="${h[2] || 8.5}"/><circle class="loch" cx="${r(h[0])}" cy="${r(h[1])}" r="2.5"/>`).join('')}${dots(p.kreis)}${p.kb ? bell(p.kb) : ''}${p.scheibe ? `<circle class="kb" cx="${p.scheibe[0]}" cy="${p.scheibe[1]}" r="${p.scheibe[2] || 15}"/><circle class="loch" cx="${p.scheibe[0]}" cy="${p.scheibe[1]}" r="4"/>` : ''}${p.faust ? `<circle class="kb" cx="${p.faust[0]}" cy="${p.faust[1]}" r="6"/>` : ''}${zug}</svg>`;
  };
})();
// ---- Bewegte Figuren: eine Schleife zeichnet alle sichtbaren, im Tempo der Übung. Ohne sichtbare Figur steht sie still
const figLive = new Map(); let figRaf = 0; let figLast = 0;
const figWeg = (x) => { x -= Math.floor(x); const e = (y) => (1 - Math.cos(Math.PI * y)) / 2; return x < 0.42 ? e(x / 0.42) : x < 0.52 ? 1 : x < 0.94 ? 1 - e((x - 0.52) / 0.42) : 0; };   // hin, kurz bleiben, zurück
function figZeit(el) {   // im geführten Ablauf zählt die Zeit seit Beginn der Übung, damit eine Bewegung eine Wiederholung ist
  const a = S.mobAct; if (a && a.end && el.closest('.mobi')) { const s = mobSteps(a.list)[a.step]; if (s && s.t === 'work') return s.sec * 1000 - (a.end - Date.now()); }
  return performance.now();
}
function figTick(now) {
  const l = document.querySelectorAll('.figur.lauf'); if (!l.length) { figRaf = 0; figLive.clear(); return; } figRaf = requestAnimationFrame(figTick); if (now - figLast < 30 || document.hidden) return; figLast = now;
  l.forEach((el) => { const f = figLive.get(el.dataset.f); if (!f || el.closest('.mobi[data-t=halt]') || !el.offsetParent) return; el.querySelector('svg').outerHTML = figSvg(f, figWeg(figZeit(el) / (Number(el.dataset.sek) * 1000))); });
}
const figRuhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function figLauf(u, flip) {
  const key = u.key || u.name; figLive.set(key, u.fig); if (!figRaf) figRaf = requestAnimationFrame(figTick); const sek = u.mass === 'wdh' && u.spw ? Math.max(2, u.spw) : u.tempo || 3;
  return `<div class="figur lauf ${flip ? 'flip' : ''}" data-f="${esc(key)}" data-sek="${sek}" role="img" aria-label="Figur: ${esc(u.name)}">${figSvg(u.fig, 0)}${figOben(u)}</div>`;
}
const figOben = (u) => (u.fig.oben ? '<small>Von oben</small>' : '');
function mobFig(id, mode, flip) {   // mode: 'A' Start, 'B' Ende, 'AB' in Bewegung, 'paar' nebeneinander
  const u = typeof id === 'object' ? id : MB.uebungen[id]; if (!u || !u.fig) return '';
  if (mode === 'AB' && !figRuhig()) return figLauf(u, flip); if (mode === 'AB') mode = 'paar'; const both = mode === 'paar';
  return `<div class="figur ${mode} ${flip ? 'flip' : ''}" role="img" aria-label="Figur: ${esc(u.name)}">${both || mode === 'A' ? figSvg(u.fig, 'A') : ''}${both || mode === 'B' ? figSvg(u.fig, 'B') : ''}${figOben(u)}</div>`;
}

// ---- Abläufe: Ausgeblendetes wird ersetzt, eigene Tausche bleiben gemerkt
const mobCfg = () => { S.mob = S.mob || {}; return S.mob; };
const mobHidden = (id) => (mobCfg().hide || []).includes(id);
function mobRoutine(id) {   // auch Programm-Wochen: „prog:<id>“
  if (String(id).startsWith('prog:')) {
    const p = MB.programme.find((x) => x.id === id.slice(5)); if (!p) return null;
    const c = mobCfg().prog; const w = Math.min(p.wochen.length, (c && c.id === p.id && c.week) || 1); const k = p.wochen[w - 1];
    return { id, name: p.name, prog: p, week: w, gruppe: 'prog', wann: `Woche ${w}: ${k.hinweis}`, s: k.s };
  }
  return MB.ablaeufe.find((x) => x.id === id) || null;
}
function mobList(rt) {   // [{ id, wert, sets }] mit Tausch und ohne Ausgeblendetes
  const sw = (mobCfg().swap || {})[rt.id] || {}; const used = new Set(rt.s.map(([id]) => sw[id] || id).filter((x) => !mobHidden(x))); const out = [];
  for (const [id0, wert, sets] of rt.s) {
    let id = sw[id0] || id0;
    if (mobHidden(id)) { id = (MB.uebungen[id].tausch || []).find((x) => MB.uebungen[x] && !mobHidden(x) && !used.has(x)); if (!id) continue; used.add(id); }
    const same = id === id0 || MB.uebungen[id].mass === MB.uebungen[id0].mass;
    out.push({ id, from: id0, wert: same ? wert : MB.uebungen[id].wert, sets });
  }
  return out;
}
const mobSec = (x) => { const u = MB.uebungen[x.id]; return u.mass === 'sek' ? x.wert : x.wert * (u.spw || 4); };
function mobSteps(list) {
  const st = [];
  list.forEach((x, i) => {
    const u = MB.uebungen[x.id]; st.push({ t: 'ready', i, side: 0, sec: MOB_READY });
    for (let n = 0; n < x.sets; n++) {
      if (n) st.push({ t: 'rest', i, side: 0, set: n, sec: MOB_REST });
      st.push({ t: 'work', i, side: 0, set: n, sec: mobSec(x) });
      if (u.seite) { st.push({ t: 'side', i, side: 1, set: n, sec: MOB_SIDE }); st.push({ t: 'work', i, side: 1, set: n, sec: mobSec(x) }); }
    }
  });
  return st;
}
const mobTotal = (list) => mobSteps(list).reduce((a, x) => a + x.sec, 0);
const mobMin = (list) => Math.max(1, Math.round(mobTotal(list) / 60));
const mobAmount = (x) => { const u = MB.uebungen[x.id]; return `${x.sets > 1 ? `${x.sets} × ` : ''}${x.wert}${u.mass === 'sek' ? ' s' : ' Wdh.'}${u.seite ? ' je Seite' : ''}`; };
const mobSessions = (from, to = dayKey()) => (S.mobility || []).filter((m) => m.date >= from && m.date <= to);

// ---- Zeilen im Training
const mobPregRow = () => rowBtn({ act: 'mob-ex-list', label: 'Beweglichkeit', sub: 'In der Schwangerschaft schlägt Ideal keine Abläufe vor. Frag deine Hebamme oder Physiotherapie. Die Übungen kannst du nachlesen.' });
function mobCard() {   // Abschnitt unter „Andere Einheit“
  const c = mobCfg(); const id = c.prog ? `prog:${c.prog.id}` : mobRoutine(c.last) ? c.last : 'taeglich-5'; const rt = mobRoutine(id) || mobRoutine('taeglich-5'); if (!rt) return '';
  const l = mobList(rt); const n = mobSessions(weekStart()).filter((m) => m.kind !== 'vor').length;
  const sub = rt.prog ? `Woche ${rt.week} von ${rt.prog.wochen.length} · ${c.prog.n || 0} von 3 Einheiten · ${mobMin(l)} Min.` : `${mobMin(l)} Min. · ${l.length} Übungen${n ? ` · diese Woche ${n} Mal` : ''}`;
  const after = S.workouts.some((w) => w.date === dayKey()) && !mobSessions(dayKey()).some((m) => m.kind === 'nach'); const cool = mobRoutine('abend-8');
  return `<section id="mob-card"><h2 class="tr-h">Beweglichkeit</h2><ul class="rows">${rowBtn({ act: 'mob-open', data: `data-id="${rt.id}"`, label: esc(rt.name), sub })}${after && cool ? rowBtn({ act: 'mob-open', data: 'data-id="abend-8"', label: 'Ausklang nach dem Training', sub: `Ruhig dehnen · ${mobMin(mobList(cool))} Min.` }) : ''}${rowBtn({ act: 'mob-list', label: 'Alle Abläufe', sub: 'Sitzen, Rücken, Hüfte, vor dem Training, 4-Wochen-Programme' })}</ul></section>`;
}
function mobWarmId(a) {   // passend zur ersten großen Übung des heutigen Trainings
  const keys = Object.keys(MB.vor).sort((x, y) => y.length - x.length);
  for (const e of a.exercises) { const k = keys.find((x) => e.name.startsWith(x)); if (k) return MB.vor[k]; }
  return 'vor-ganz';
}
function mobWarmRow(a) {
  if (isPreg() || !a.exercises.length || a.exercises.some((e) => e.sets.some((s) => s.done)) || (S.mobility || []).some((m) => m.workoutId === a.id)) return '';
  const rt = mobRoutine(mobWarmId(a)); if (!rt) return '';
  return `<ul class="rows">${rowBtn({ cls: 'mob-warm', act: 'mob-open', data: `data-id="${rt.id}"`, label: `Aufwärmen · ${mobMin(mobList(rt))} Min.`, sub: `${esc(rt.name)}, freiwillig` })}</ul>`;
}

// ---- Dialoge
let mobTab = 'alltag'; let mobBer = 'alle'; let mobAsk = null;
function mobListSheet() {
  const c = mobCfg(); const list = MB.ablaeufe.filter((r) => (mobTab === 'training' ? ['vor', 'nach'].includes(r.gruppe) : r.gruppe === mobTab));
  return `<h2>Beweglichkeit</h2>
    <div class="chips">${MOB_GROUPS.map(([id, l]) => `<button class="chip ${mobTab === id ? 'on' : ''}" data-action="mob-tab" data-v="${id}">${l}</button>`).join('')}</div>
    <ul class="rows">${mobTab === 'prog' ? MB.programme.map((p) => rowBtn({ act: 'mob-prog', data: `data-id="${p.id}"`, label: esc(p.name.replace('4 Wochen ', '')), sub: c.prog && c.prog.id === p.id ? `Läuft · Woche ${c.prog.week}` : esc(p.fuer) })).join('')
      : list.map((r) => rowBtn({ act: 'mob-open', data: `data-id="${r.id}"`, label: esc(r.name), sub: esc(r.wann), val: `<span class="muted rv">${mobMin(mobList(r))} Min.</span>` })).join('')}</ul>
    <h3 class="mob-h">Mehr</h3><ul class="rows">${rowBtn({ act: 'mob-check', label: 'Wo bin ich steif?', sub: 'Vier kurze Tests, freiwillig' })}${rowBtn({ act: 'mob-ex-list', label: 'Alle Übungen', sub: `${Object.keys(MB.uebungen).length} Übungen nach Körperstelle` })}${rowBtn({ act: 'mob-arzt', label: 'Wann besser vorher fragen?' })}</ul>`;
}
let mobId = null;
function mobPreview() {
  const rt = mobRoutine(mobId); if (!rt) return ''; const l = mobList(rt); const gear = [...new Set(l.map((x) => MB.uebungen[x.id].geraet).filter(Boolean))]; const gone = rt.s.length - l.length;
  return `<h2>${esc(rt.name)}</h2><p class="muted small">${esc(rt.wann)}. Etwa ${mobMin(l)} Minuten mit allen Wechseln.${gear.length ? ` Dazu brauchst du: ${esc(gear.join(', '))}.` : ''}</p>
    ${l.length ? `<button class="primary main block" data-action="mob-go">Los</button>` : '<div class="hint">Alle Übungen dieses Ablaufs sind ausgeblendet.</div>'}
    <ul class="rows">${l.map((x) => abRow(mobFig(x.id, 'paar'), { act: 'mob-ex', data: `data-id="${x.id}" data-from="${x.from}"`, label: esc(MB.uebungen[x.id].name), sub: mobAmount(x) })).join('')}</ul>
    ${gone ? `<p class="muted small">${gone === 1 ? 'Eine ausgeblendete Übung fehlt' : `${gone} ausgeblendete Übungen fehlen`} hier.</p>` : ''}
    <p class="muted small">Ein Ziehen ist in Ordnung. Bei stechendem Schmerz, Kribbeln, Taubheit oder Schwindel aufhören.</p>`;
}
let mobEx = null;   // { id, from, rt }
function mobExSheet() {
  const u = MB.uebungen[mobEx.id]; const hid = mobHidden(mobEx.id); const rt = mobEx.rt && mobRoutine(mobEx.rt); const inUse = rt ? mobList(rt).map((x) => x.id) : [];
  const sw = rt ? [mobEx.from, ...(MB.uebungen[mobEx.from].tausch || []), ...u.tausch].filter((x, i, a) => MB.uebungen[x] && x !== mobEx.id && a.indexOf(x) === i && !mobHidden(x) && !inUse.includes(x)) : [];
  return `<h2>${esc(u.name)}</h2><p class="muted small">${[MOB_POS[u.pos], u.art === 'statisch' ? 'halten' : u.art === 'kraft' ? 'Kraft über den ganzen Weg' : 'in Bewegung', u.geraet ? esc(u.geraet) : ''].filter(Boolean).join(' · ')}</p>
    ${mobFig(mobEx.id, 'AB')}
    <p>${esc(u.text)}</p><p class="small"><b>Häufiger Fehler:</b> ${esc(u.fehler)}</p><p class="small"><b>Leichter:</b> ${esc(u.leichter)}</p>
    ${sw.length ? `<h3 class="mob-h">Tauschen gegen</h3><ul class="rows">${sw.map((x) => rowBtn({ act: 'mob-swap', data: `data-id="${x}"`, label: esc(MB.uebungen[x].name), sub: MB.uebungen[x].geraet ? esc(MB.uebungen[x].geraet) : '' })).join('')}</ul>` : ''}
    <div class="btns" style="margin-top:14px"><button data-action="mob-hide" data-id="${mobEx.id}">${hid ? 'Wieder zeigen' : 'Nicht mehr zeigen'}</button><button data-action="mob-back">Zurück</button></div>`;
}
function mobExListSheet() {
  const ids = Object.keys(MB.uebungen).filter((id) => mobBer === 'alle' || MB.uebungen[id].bereich === mobBer);
  return `<h2>Alle Übungen</h2><div class="chips">${[['alle', 'Alle'], ...Object.entries(MB.bereiche)].map(([id, l]) => `<button class="chip ${mobBer === id ? 'on' : ''}" data-action="mob-ber" data-v="${id}">${l}</button>`).join('')}</div>
    <ul class="rows">${ids.map((id) => rowBtn({ act: 'mob-ex', data: `data-id="${id}"`, label: esc(MB.uebungen[id].name), sub: `${MOB_POS[MB.uebungen[id].pos]}${mobHidden(id) ? ' · ausgeblendet' : ''}` })).join('')}</ul>`;
}
function mobArztSheet() {
  const l = (a) => `<ul class="small" style="padding-left:18px;margin:6px 0 0">${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  return `<h2>Wann besser vorher fragen?</h2><p class="muted small">Nur zur Orientierung. Diese Liste ersetzt keine Untersuchung.</p>
    <h3 class="mob-h">Sofort Hilfe holen</h3>${l(MB.arzt.sofort)}<h3 class="mob-h">Bald zur Ärztin oder zum Arzt</h3>${l(MB.arzt.bald)}<h3 class="mob-h">Vor dem ersten Mal fragen</h3>${l(MB.arzt.vorher)}`;
}
const mobTestLast = (id, before) => (mobCfg().tests || []).filter((t) => t.id === id && (!before || t.date < before)).pop();
function mobTestHtml(t) {
  const now = (mobCfg().tests || []).find((x) => x.id === t.id && x.date === dayKey()); const old = mobTestLast(t.id, dayKey());
  return `<div class="card"><h2>${esc(t.name)}</h2><p class="small">${esc(t.text)}</p><div class="chips">${t.a.map(([l], i) => `<button class="chip ${now && now.i === i ? 'on' : ''}" data-action="mob-test" data-id="${t.id}" data-v="${i}">${esc(l)}</button>`).join('')}</div>${old ? `<p class="muted small">${fmtDay(old.date)}: ${esc(t.a[old.i][0])}</p>` : ''}</div>`;
}
function mobCheckSheet() {
  const done = MB.tests.map((t) => ({ t, r: (mobCfg().tests || []).find((x) => x.id === t.id && x.date === dayKey()) })).filter((x) => x.r).map((x) => x.t.a[x.r.i]);
  const min = Math.min(...done.map((x) => x[1])); const goals = [...new Set(done.filter((x) => x[1] === min && x[2]).map((x) => x[2]))];
  return `<h2>Wo bin ich steif?</h2><p class="muted small">Eine Orientierung, keine Untersuchung. Vorher nicht dehnen, jeden Test dreimal versuchen, die schwächere Seite zählt. Tut etwas weh, diesen Test auslassen.</p>
    ${MB.tests.map(mobTestHtml).join('')}
    ${done.length ? `<h3 class="mob-h">Dazu passt</h3><ul class="rows">${(goals.length ? goals : ['taeglich-5']).map((id) => { const r = mobRoutine(id); return rowBtn({ act: 'mob-open', data: `data-id="${id}"`, label: esc(r.name), sub: goals.length ? esc(r.wann) : 'Du bist überall gut beweglich. Das reicht zum Erhalten.', val: `<span class="muted rv">${mobMin(mobList(r))} Min.</span>` }); }).join('')}</ul>` : ''}`;
}
let mobProgId = null;
function mobProgSheet() {
  const p = MB.programme.find((x) => x.id === mobProgId); const c = mobCfg().prog; const on = c && c.id === p.id; const t = p.test && MB.tests.find((x) => x.id === p.test);
  return `<h2>${esc(p.name)}</h2><p class="small">${esc(p.fuer)}. Drei Einheiten pro Woche, dazwischen möglichst ein Tag Pause. Nicht direkt vor schwerem Krafttraining.</p>
    <ul class="list">${p.wochen.map((w, i) => `<li><div class="grow"><div class="title">Woche ${i + 1}${on && c.week === i + 1 ? ' · läuft' : ''}</div><div class="sub">${esc(w.hinweis)}</div></div><b class="num">${w.min} Min.</b></li>`).join('')}</ul>
    ${on ? `<button class="primary main block" data-action="mob-open" data-id="prog:${p.id}">Woche ${c.week} starten</button><button class="ghost block" data-action="mob-prog-stop">Programm beenden</button>` : `<button class="primary main block" data-action="mob-prog-start" data-id="${p.id}">Programm beginnen</button>`}
    <h3 class="mob-h">Test am Anfang und am Ende</h3>${t ? mobTestHtml(t) : `<p class="small">${esc(p.testText || '')}</p>`}`;
}

// ---- Der Ablauf selbst. S.mobAct = { id, name, kind, list, step, end | left, start, ok: { Übungsnummer: true } }
let mobTick = null; let mobBeepAt = null;
const mobRun = () => !!(S.mobAct && S.mobAct.end);
function mobTone(freqs) {
  if (mobCfg().mute || !audioCtx) return;
  freqs.forEach((f, i) => { const o = audioCtx.createOscillator(); const v = audioCtx.createGain(); const t = audioCtx.currentTime + i * 0.22; o.frequency.value = f; o.connect(v); v.connect(audioCtx.destination);
    v.gain.setValueAtTime(0.22, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.start(t); o.stop(t + 0.2); });
}
// Ansagen: deutsche Stimme vom Gerät, ohne Internet. Drei Stufen: Stimme und Töne, nur Töne, stumm
const stimmen = () => { try { return window.speechSynthesis ? window.speechSynthesis.getVoices() : []; } catch (e) { return []; } };
const stimmeDe = () => { const l = stimmen().filter((v) => /^de\b/i.test(v.lang) && v.localService !== false); return l.find((v) => /at$/i.test(v.lang)) || l.find((v) => /de$/i.test(v.lang)) || l[0] || null; };
const stimmeDa = () => !!window.speechSynthesis && !!window.SpeechSynthesisUtterance && (!stimmen().length || !!stimmeDe());   // leere Liste: das Gerät lädt sie noch
const tonStufe = () => { const c = mobCfg(); return c.mute ? 'aus' : c.voice === false || !stimmeDa() ? 'ton' : 'stimme'; };
let sagt = null;   // Verweis halten, sonst bricht die Ansage auf manchen Geräten ab
function still() { try { const y = window.speechSynthesis; if (y && (y.speaking || y.pending)) y.cancel(); } catch (e) { /* keine Stimme */ } }
function sprich(text) {
  if (tonStufe() !== 'stimme' || document.hidden) return; still();
  try { const u = new SpeechSynthesisUtterance(text.replace(/90\/90/g, 'neunzig neunzig').replace(/(\d+)\s*×/g, '$1 mal').replace(/\bkg\b/g, 'Kilo').replace(/[()„“]/g, '').replace(/ · /g, ', ')); const v = stimmeDe(); if (v) u.voice = v; u.lang = v ? v.lang : 'de-DE'; sagt = u; window.speechSynthesis.speak(u); } catch (e) { /* keine Stimme */ }
}
stimmen();   // stößt das Laden der Stimmen an
function mobSag(a, s) {   // was zu Beginn eines Schritts gesagt wird
  const x = a.list[s.i]; const u = MB.uebungen[x.id]; const los = u.takt ? `${u.takt[1][0].toUpperCase()}${u.takt[1].slice(1)}.` : 'Los.';
  if (s.t === 'ready') return `${u.name}. ${x.sets > 1 ? `${x.sets} Sätze, ` : ''}${x.wert} ${u.mass === 'sek' ? 'Sekunden' : 'Wiederholungen'}${u.seite ? ' je Seite' : ''}.`;
  if (s.t === 'rest') return `Kurz lockern. Dann Satz ${s.set + 1}.`; if (s.t === 'side') return 'Seite wechseln.';
  return `${u.seite ? `${s.side ? 'Zweite' : 'Erste'} Seite. ` : ''}${los}`;
}
const mobTakt = (u, el) => (u.takt ? u.takt[1 + (Math.floor(el / u.takt[0]) % 2)] : '');   // [Sekunden, erst, dann] im Wechsel
function mobAnsage(a, left) {   // Wechsel und Restzeit während des Haltens, jede nur einmal
  const s = mobSteps(a.list)[a.step]; if (!s || s.t !== 'work' || left <= 3) return; const u = MB.uebungen[a.list[s.i].id]; const el = s.sec - left;
  if (u.takt) { const n = Math.floor(el / u.takt[0]); if (n > mobTeil) { mobTeil = n; const t = mobTakt(u, el); mobTone([520]); sprich(t); } }
  else if (u.mass === 'sek' && s.sec >= 30 && left <= 10 && mobTeil < 1) { mobTeil = 1; sprich('Noch zehn Sekunden.'); }
}
let mobTeil = 0;
function mobGo() {
  const rt = mobRoutine(mobId); if (!rt || isPreg()) return; if (S.soAct) return toast('Zuerst den Soldatentest beenden'); const list = mobList(rt); if (!list.length) return;
  unlockAudio(); const wo = S.active && rt.gruppe === 'vor' ? S.active.id : null;
  S.mobAct = { id: rt.id, name: rt.name, kind: rt.gruppe === 'vor' ? 'vor' : rt.gruppe === 'nach' ? 'nach' : 'tag', list, step: 0, start: Date.now(), used: 0, ok: {}, ...(wo ? { workoutId: wo } : {}) };
  closeSheet(); view = 'training'; mobSet(0); window.scrollTo(0, 0);
}
function mobSet(i) {   // zu Schritt i springen und ihn von vorne laufen lassen
  const a = S.mobAct; const st = mobSteps(a.list);
  if (i >= st.length) { if (Object.keys(a.ok).length) sprich('Geschafft. Gut gemacht.'); else still(); return mobEnd(); }
  const s = st[Math.max(0, i)]; a.step = Math.max(0, i); a.end = Date.now() + s.sec * 1000; delete a.left; mobBeepAt = null; mobTeil = 0;
  mobTone(s.t === 'side' ? [520, 520] : s.t === 'work' ? [660] : [440]); sprich(mobSag(a, s)); save(); render(); mobLoop();
}
function mobLoop() { clearInterval(mobTick); mobTick = setInterval(mobTickFn, 200); }
function mobPause() { const a = S.mobAct; if (!a || !a.end) return; still(); a.left = Math.max(1, Math.ceil((a.end - Date.now()) / 1000)); delete a.end; clearInterval(mobTick); save(); if (view === 'training') render(); }
function mobTickFn() {
  const a = S.mobAct; if (!a || !a.end) return clearInterval(mobTick);
  const left = Math.ceil((a.end - Date.now()) / 1000);
  if (left <= 0) { mobCount(true); return mobSet(a.step + 1); }
  if (left <= 3 && mobBeepAt !== left) { mobBeepAt = left; mobTone([330]); }
  mobAnsage(a, left); mobPaint(left);
}
function mobCount(full) {   // zählt als gemacht, wenn mindestens die Hälfte der Zeit vorbei ist
  const a = S.mobAct; const s = mobSteps(a.list)[a.step]; if (!s) return; const left = a.end ? (a.end - Date.now()) / 1000 : a.left || 0; const did = full ? s.sec : Math.max(0, s.sec - left);
  a.used = (a.used || 0) + did; if (s.t === 'work' && did >= s.sec / 2) a.ok[s.i] = true;
}
const mobClock = (n) => `${Math.floor(n / 60)}:${pad(n % 60)}`;
// Gemeinsamer Rahmen für geführte Abläufe, kurze Einheiten und Soldatentest, gleich gebaut wie das laufende Training
const abBar = (l) => `<div class="tr-prog" aria-hidden="true">${l.map((x) => `<i><b style="width:${Math.round(Math.max(0, Math.min(1, x)) * 100)}%"></b></i>`).join('')}</div>`;
const abHead = (name, line, prog, stop) => `<header class="top tr-run"><div class="row between"><div class="grow"><h1>${esc(name)}</h1><span class="small">${line}</span></div><button data-action="${stop}">Beenden</button></div>${prog.length ? abBar(prog) : ''}</header>`;
const abTon = () => { const t = tonStufe(); return `<button data-action="mob-mute" aria-label="Ton umschalten, jetzt: ${{ stimme: 'Stimme und Töne', ton: 'nur Töne', aus: 'stumm' }[t]}">${{ stimme: 'Stimme an', ton: stimmeDa() ? 'Nur Töne' : 'Ton ist an', aus: 'Ton ist aus' }[t]}</button>`; };
const abNav = (l, r) => `<div class="tr-nav">${l || '<span></span>'}${abTon()}${r || '<span></span>'}</div>`;
const abFig = (html) => (html ? `<div class="ab-fig">${html}</div>` : '');
const abRow = (fig, o) => rowBtn({ ...o, cls: 'ab-r' }).replace('<span class="grow">', () => `${fig || '<span class="ab-km"></span>'}<span class="grow">`);   // Zeile mit kleiner Figur
function mobPaint(left) {
  const a = S.mobAct; const st = mobSteps(a.list); const s = st[a.step]; const u = MB.uebungen[a.list[s.i].id]; const n = $('#mob-n'); if (!n) return;
  const l = $('#mob-l'); if (l && s.t === 'work' && u.takt && a.end) l.textContent = `${u.seite ? `${s.side ? 'Zweite' : 'Erste'} Seite, ` : ''}${mobTakt(u, s.sec - left)}`;
  const reps = s.t === 'work' && u.mass === 'wdh'; n.textContent = reps ? `${a.list[s.i].wert}×` : s.t === 'work' ? mobClock(left) : left;
  $('#mob-t').textContent = reps ? `etwa ${mobClock(left)}` : ''; $('.mobi').classList.toggle('last', left <= 3 && !!a.end);
  $('#mob-rest').textContent = `noch ${Math.max(1, Math.round((left + st.slice(a.step + 1).reduce((x, y) => x + y.sec, 0)) / 60))} Min.`;
  const own = st.filter((x) => x.i === s.i); const all = own.reduce((x, y) => x + y.sec, 0); const done = own.slice(0, own.indexOf(s)).reduce((x, y) => x + y.sec, 0) + s.sec - left; const b = document.querySelectorAll('.mobi .tr-prog b')[s.i]; if (b) b.style.width = `${Math.round((done / all) * 100)}%`;
}
function viewMobi() {
  const a = S.mobAct; const st = mobSteps(a.list); const s = st[a.step]; if (!s) { S.mobAct = null; return views.training(); }
  const x = a.list[s.i]; const u = MB.uebungen[x.id]; const run = !!a.end; const left = run ? Math.max(1, Math.ceil((a.end - Date.now()) / 1000)) : a.left; const next = a.list[s.i + 1]; const nextStep = st[a.step + 1];
  const reps = s.t === 'work' && u.mass === 'wdh';
  const line = !run ? 'Angehalten' : s.t === 'ready' ? 'Bereitmachen' : s.t === 'side' ? 'Seite wechseln' : s.t === 'rest' ? `Kurz lockern, dann Satz ${s.set + 1} von ${x.sets}` : u.seite ? `${s.side ? 'Zweite' : 'Erste'} Seite` : u.mass === 'sek' ? 'Ruhig halten' : 'In deinem Tempo';
  const danach = s.t !== 'work' ? '' : nextStep && nextStep.t === 'side' ? 'Dann Seite wechseln' : nextStep && nextStep.t === 'rest' ? `Dann Satz ${nextStep.set + 1} von ${x.sets}` : next ? `Dann ${esc(MB.uebungen[next.id].name)}` : 'Dann bist du fertig';
  setTimeout(() => { if (S.mobAct && $('#mob-n')) mobPaint(left); }, 0);
  return `<div class="mobi" data-t="${run ? s.t : 'halt'}">${abHead(a.name, `Übung ${s.i + 1} von ${a.list.length} · <span id="mob-rest"></span>`, a.list.map((_, i) => (i < s.i ? 1 : 0)), 'mob-stop')}
    <div class="ab-mid"><h2 class="ab-t">${esc(u.name)}</h2><p class="ab-x">${esc(u.text)}${run ? '' : ` <b>Leichter:</b> ${esc(u.leichter)}`}</p>
      ${abFig(mobFig(x.id, s.t === 'work' && u.mass === 'sek' ? 'B' : 'AB', !!s.side))}
      <p class="ab-l" id="mob-l">${line}</p><b class="num mobi-n" id="mob-n">${reps ? `${x.wert}×` : s.t === 'work' ? mobClock(left) : left}</b><p class="ab-d muted"><span class="num" id="mob-t"></span><span>${danach}</span></p></div>
    <div class="mobi-btns"><button class="${run ? '' : 'primary '}main block" data-action="${run ? 'mob-pause' : 'mob-resume'}">${run ? 'Pause' : 'Weiter'}</button>
      ${abNav(a.step > 0 ? '<button data-action="mob-prev">‹ Zurück</button>' : '', '<button data-action="mob-next">Nächste ›</button>')}</div></div>`;
}
function mobEnd() {
  const a = S.mobAct; clearInterval(mobTick); const n = Object.keys(a.ok).length; S.mobAct = null;
  if (!n) { save(); render(); return toast('Beendet, nichts gespeichert'); }
  const e = { id: uid(), rt: a.id, name: a.name, date: dayKey(new Date(a.start)), sec: Math.round(a.used), kind: a.kind, moves: Object.keys(a.ok).map((i) => a.list[i].id), done: n, total: a.list.length, ...(a.workoutId ? { workoutId: a.workoutId } : {}) };
  S.mobility = [...(S.mobility || []), e]; const c = mobCfg(); if (a.kind === 'tag' && !a.id.startsWith('prog:')) c.last = a.id;
  const half = n >= a.list.length / 2; const h = S.habits.find((x) => x.id === 'stretch'); if (h && half && !habitDone(h, e.date)) setHabit(h, e.date, true);
  mobAsk = { e: e.id, feel: null, week: false };
  if (c.prog && a.id === `prog:${c.prog.id}` && half) { c.prog.n = (c.prog.n || 0) + 1; if (c.prog.n >= 3) mobAsk.week = true; }
  save(); render(); mobTone([660, 660, 880]); openLive(mobDoneSheet);
}
function mobDoneSheet() {
  const e = (S.mobility || []).find((x) => x.id === mobAsk.e); if (!e) return '<h2>Fertig</h2>'; const n = mobSessions(weekStart()).filter((m) => m.kind !== 'vor').length; const min = Math.max(1, Math.round(e.sec / 60));
  const c = mobCfg().prog; const p = c && MB.programme.find((x) => x.id === c.id); const t = p && p.test && MB.tests.find((x) => x.id === p.test);
  return `<h2>${min} ${min === 1 ? 'Minute' : 'Minuten'}</h2><p>${esc(e.name)}: ${e.done} von ${e.total} Übungen.${e.kind === 'vor' ? '' : ` Diese Woche ${n} Mal.`}</p>
    ${mobAsk.week && p ? (c.week < p.wochen.length ? `<h3 class="mob-h">Woche ${c.week} geschafft</h3><p class="small">Ist alles ruhig und ohne Schmerz gegangen? Sonst ist dieselbe Woche noch einmal besser.</p><div class="btns"><button data-action="mob-week" data-v="1">Weiter mit Woche ${c.week + 1}</button><button data-action="mob-week" data-v="0">Noch einmal</button></div>`
      : `<h3 class="mob-h">Programm geschafft</h3><p class="small">Mach jetzt den Test vom Anfang noch einmal. Danach reicht der Ablauf „${esc(mobRoutine(p.danach).name)}“ ein- bis zweimal pro Woche.</p>${t ? mobTestHtml(t) : `<p class="small">${esc(p.testText)}</p>`}<button class="block" data-action="mob-week" data-v="1">Programm abschließen</button>`) : ''}
    <h3 class="mob-h">Wie war es?</h3><div class="chips">${[['leicht', 'Zu leicht'], ['gut', 'Gut'], ['unangenehm', 'Unangenehm']].map(([v, l]) => `<button class="chip ${e.feel === v ? 'on' : ''}" data-action="mob-feel" data-v="${v}">${l}</button>`).join('')}</div>
    ${e.feel === 'unangenehm' ? `<p class="small">Welche Übung soll nicht mehr kommen?</p><div class="chips">${e.moves.map((id) => `<button class="chip ${mobHidden(id) ? 'on' : ''}" data-action="mob-hide" data-id="${id}">${esc(MB.uebungen[id].name)}</button>`).join('')}</div>` : e.feel === 'leicht' ? '<p class="small">Dann nimm beim nächsten Mal einen längeren Ablauf oder ein 4-Wochen-Programm.</p>' : ''}
    <button class="primary main block" style="margin-top:18px" data-action="close-sheet">Fertig</button>`;
}
const mobBackTo = () => openLive(mobEx && mobEx.rt ? mobPreview : mobExListSheet);
const MOB_ACTIONS = {
  'mob-list': () => openLive(mobListSheet), 'mob-tab': (el) => { mobTab = el.dataset.v; render(); }, 'mob-ber': (el) => { mobBer = el.dataset.v; render(); },
  'mob-ex-list': () => openLive(mobExListSheet), 'mob-arzt': () => openLive(mobArztSheet), 'mob-check': () => { if (!isPreg()) openLive(mobCheckSheet); },
  'mob-open': (el) => { if (isPreg()) return toast('In der Schwangerschaft schlägt Ideal keine Abläufe vor'); mobId = el.dataset.id; openLive(mobPreview); },
  'mob-ex': (el) => { const inRt = !!el.dataset.from; mobEx = { id: el.dataset.id, from: el.dataset.from || el.dataset.id, rt: inRt ? mobId : null }; openLive(mobExSheet); },
  'mob-back': () => mobBackTo(),
  'mob-swap': (el) => { const c = mobCfg(); c.swap = c.swap || {}; const m = c.swap[mobEx.rt] = c.swap[mobEx.rt] || {}; if (el.dataset.id === mobEx.from) delete m[mobEx.from]; else m[mobEx.from] = el.dataset.id; save(); mobBackTo(); toast('Getauscht'); },
  'mob-hide': (el) => { const c = mobCfg(); const id = el.dataset.id; const on = mobHidden(id); c.hide = on ? c.hide.filter((x) => x !== id) : [...(c.hide || []), id]; save(); render(); toast(on ? 'Wird wieder gezeigt' : 'Kommt nicht mehr vor'); },
  'mob-go': () => mobGo(),
  'mob-pause': () => mobPause(),
  'mob-resume': () => { const a = S.mobAct; if (!a || a.end) return; unlockAudio(); a.end = Date.now() + (a.left || 1) * 1000; delete a.left; save(); render(); mobLoop(); },
  'mob-next': () => { const a = S.mobAct; if (!a) return; unlockAudio(); mobCount(false); mobSet(a.step + 1); },
  'mob-prev': () => { const a = S.mobAct; if (!a) return; unlockAudio(); const st = mobSteps(a.list); let i = a.step; if (st[i].t !== 'work' && i > 0) i--; while (i > 0 && st[i].t === 'work') i--; mobSet(i); },
  'mob-mute': () => { const c = mobCfg(); const t = tonStufe(); unlockAudio(); still(); if (t === 'stimme') c.voice = false; else if (t === 'ton') c.mute = true; else { c.mute = false; c.voice = true; } save(); render(); sprich('Stimme ist an.'); },
  'mob-stop': () => { const run = mobRun(); mobPause(); if (confirm('Hier aufhören? Was du geschafft hast, wird gespeichert.')) { mobCount(false); mobEnd(); } else if (run) MOB_ACTIONS['mob-resume'](); },
  'mob-feel': (el) => { const e = (S.mobility || []).find((x) => x.id === mobAsk.e); if (e) e.feel = el.dataset.v; save(); render(); },
  'mob-week': (el) => { const c = mobCfg(); const p = c.prog && MB.programme.find((x) => x.id === c.prog.id); if (!p) return; mobAsk.week = false; c.prog.n = 0;
    if (el.dataset.v === '1') { if (c.prog.week < p.wochen.length) c.prog.week++; else { c.last = p.danach; c.prog = null; toast('Programm abgeschlossen'); } } save(); render(); },
  'mob-prog': (el) => { mobProgId = el.dataset.id; openLive(mobProgSheet); },
  'mob-prog-start': (el) => { const c = mobCfg(); if (c.prog && c.prog.id !== el.dataset.id && !confirm('Das laufende Programm beenden und dieses beginnen?')) return; c.prog = { id: el.dataset.id, start: dayKey(), week: 1, n: 0 }; save(); render(); toast('Programm begonnen'); },
  'mob-prog-stop': () => { if (!confirm('Programm beenden? Deine Einträge bleiben.')) return; mobCfg().prog = null; save(); render(); },
  'mob-test': (el) => { const c = mobCfg(); c.tests = [...(c.tests || []).filter((t) => !(t.id === el.dataset.id && t.date === dayKey())), { id: el.dataset.id, date: dayKey(), i: Number(el.dataset.v) }]; save(); render(); },
  'mob-show': (el) => { const e = (S.mobility || []).find((x) => x.id === el.dataset.id); if (!e) return; openSheet(`<h2>${esc(e.name)}</h2><p class="muted small">${fmtDay(e.date)} · ${Math.max(1, Math.round(e.sec / 60))} Min.</p><ul class="list">${e.moves.map((id) => `<li><div class="grow">${esc((MB.uebungen[id] || {}).name || id)}</div></li>`).join('')}</ul><button class="danger block" data-action="mob-del" data-id="${e.id}">Löschen</button>`); },
  'mob-del': (el) => { const old = S.mobility || []; S.mobility = old.filter((x) => x.id !== el.dataset.id); save(); closeSheet(); render(); toast('Gelöscht', () => { S.mobility = old; }); },
};
