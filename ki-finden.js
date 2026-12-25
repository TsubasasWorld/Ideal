// Mehrere Speisen auf einem Teller finden. Kästen sind [x, y, Breite, Höhe] in Bildanteilen 0–1.
// blick(kasten, [[k, schritt], …]) → je Eintrag [{ b: Kasten des Fensters, v: Vektor }], jeder neue Kasten kostet einen Durchlauf des Modells.
// dishes: Liste mit v, len, bias, kombi; dishes.bg dasselbe für „kein Essen“.
const KF = { crops: 5, bg: 0.5, start: 0.1, rest: 0.12, like: 0.5, over: 0.3, minBox: 0.22, sure: 0.3, same: 0.6, near: 0.3, latep: 0.4, late: 0.03, lok: 0.3, whole: 0.84, wlike: 0.45, wcrops: 2, pin: 0.8, max: 6, names: 4 };
function kiProb(v, dishes) {
  let len = 0; for (const x of v) len += x * x; len = Math.sqrt(len); let max = -Infinity;
  const all = dishes.length + dishes.bg.length; const s = new Float64Array(all);
  for (let i = 0; i < all; i++) { const d = i < dishes.length ? dishes[i] : dishes.bg[i - dishes.length]; let t = 0; for (let q = 0; q < v.length; q++) t += v[q] * d.v[q]; s[i] = 100 * t / (len * d.len) + d.bias; if (s[i] > max) max = s[i]; }
  let sum = 0; for (let i = 0; i < all; i++) { s[i] = Math.exp(s[i] - max); sum += s[i]; } for (let i = 0; i < all; i++) s[i] /= sum;
  return s;
}
const kfSum = (a) => a.reduce((t, x) => t + x, 0);
const kfMax = (a) => { let m = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[m]) m = i; return m; };
function kfLike(p, r) { let t = 0; let a = 0; let b = 0; for (let i = 0; i < r.length; i++) { t += Math.sqrt(p[i] * r[i]); a += p[i]; b += r[i]; } return t / Math.sqrt(a * b + 1e-12); }   // 1 = gleiche Verteilung
function kfOver(a, b) { const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]); const h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]); return Math.max(w, 0) * Math.max(h, 0) / Math.min(a[2] * a[3], b[2] * b[3]); }
const kfTop = (p) => Array.from(p, (x, i) => [x, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, KF.names).map((x) => x[1]);
const kfMean = (list) => { const o = new Float64Array(list[0].length); for (const p of list) for (let i = 0; i < o.length; i++) o[i] += p[i] / list.length; return o; };

async function kiFind(blick, dishes, step = () => {}) {
  const nL = dishes.length; const all = [0, 0, 1, 1];
  const food = (p) => { const o = p.slice(0, nL); dishes.forEach((d, i) => { if (d.kombi) o[i] = 0; }); return o; };
  const names = (p, al) => al.reduce((t, a) => t + p[a], 0); const bgOf = (p) => kfSum(p.slice(nL));
  const win = (r) => r.map(({ b, v }) => { const p = kiProb(v, dishes); return { b, v, p, f: food(p), bg: bgOf(p) }; });
  const place = (p, b, W, v) => {   // Nadel: Mitte der Fenster, die am besten zur Stelle passen
    const s = food(p); const al = kfTop(s); const a = W.map((w) => kfLike(w.f, s)); const m = Math.max(...a); let t = 0; let x = 0; let y = 0;
    W.forEach((w, i) => { if (a[i] >= KF.pin * m) { t += a[i]; x += a[i] * (w.b[0] + w.b[2] / 2); y += a[i] * (w.b[1] + w.b[3] / 2); } });
    const sum = kfSum(p); return { p: s, al, c: names(s, al) / sum, bg: bgOf(p) / sum, b, v, x: x / t, y: y / t };
  };
  // 1) erster Blick aufs ganze Foto
  const r0 = await blick(all, [[4, 1], [7, 7], [14, 1]]); const W0 = win(r0[0]); const W = W0.filter((w) => w.bg <= KF.bg); if (!W.length) return Object.assign([], { whole: r0[2][0].v });
  const best = (list, i) => list.reduce((m, w) => Math.max(m, w.f[i]), 0); const peak = dishes.map((d, i) => best(W, i));
  // 2) Vorschläge: Speise mit der größten unerklärten Fläche, ähnliche Fenster rundherum, daraus ein Kasten
  let cov = W.map(() => 0); const used = new Set(); let V = [];
  while (V.length < KF.crops) {
    const v = dishes.map((d, i) => (used.has(i) || peak[i] < KF.start ? 0 : W.reduce((t, w, q) => t + w.f[i] * (1 - cov[q]), 0))); const j = kfMax(v); if (v[j] < KF.rest) break;
    used.add(j); const s = kfMax(W.map((w, q) => w.f[j] * (1 - cov[q])));
    const n = W.map((w) => { let t = 0; if (kfOver(w.b, W[s].b) > KF.over) for (let i = 0; i < nL; i++) t += Math.sqrt(w.f[i] * W[s].f[i]); return t; });
    const g = n.map((x) => (x > KF.like ? x : 0)); g[s] = Math.max(g[s], 1e-6); const gs = kfSum(g);
    const e = new Float64Array(W[0].v.length); const m = [0, 0]; const size = [0, 0]; const sp = [0, 0];
    W.forEach((w, q) => { const x = g[q] / gs; if (!x) return; let l = 0; for (const z of w.v) l += z * z; l = Math.sqrt(l); for (let i = 0; i < e.length; i++) e[i] += x * w.v[i] / l; for (const a of [0, 1]) { m[a] += x * (w.b[a] + w.b[a + 2] / 2); size[a] += x * w.b[a + 2]; } });
    W.forEach((w, q) => { for (const a of [0, 1]) sp[a] += g[q] / gs * (w.b[a] + w.b[a + 2] / 2 - m[a]) ** 2; });
    const z = [0, 1].map((a) => Math.min(1, Math.max(KF.minBox, size[a] + 2 * Math.sqrt(sp[a])))); const xy = [0, 1].map((a) => Math.min(1 - z[a], Math.max(0, m[a] - z[a] / 2)));
    const b = [...xy, ...z].map((t) => Math.round(20 * t) / 20); const p1 = kiProb(e, dishes); V.push([b, p1]);
    const al = kfTop(food(p1)); const nm = Math.max(...n);
    cov = cov.map((c, q) => Math.max(Math.min(1, c + 1.5 * names(W[q].f, al)), Math.min(1, 1.2 * n[q] / nm), kfOver(W[q].b, b) > 0.7 ? 1 : 0));
  }
  // 3) Sieht alles nach demselben Gericht aus, steht der Gesamteindruck an erster Stelle
  const pg = kiProb(r0[2][0].v, dishes); const quarter = kfMean(r0[1].map((w) => kiProb(w.v, dishes))); const first = kfMean(W.map((w) => w.p)); for (let i = 0; i < pg.length; i++) pg[i] += quarter[i] + first[i];
  const fg = food(pg); const whole = W.reduce((t, w) => t + kfLike(w.f, fg), 0) / W.length > KF.whole; const out = whole ? [place(pg, all, W0, r0[2][0].v)] : []; if (whole) V = V.slice(0, KF.wcrops);
  // 4) zweiter Blick: je Vorschlag ein enger Ausschnitt
  const R = []; const N = W0.map((w) => ({ ...w, g: 1 / W0.length })); let i = 0;
  for (const [b, p1] of V) {
    step(++i, V.length); const [w14, w7] = await blick(b, [[14, 1], [7, 3]]); const S = win(w7); const p = kiProb(w14[0].v, dishes); const m = kfMean(S.map((w) => w.p)); for (let q = 0; q < p.length; q++) p[q] = 2 * p[q] + m[q] + 0.5 * p1[q];
    R.push(place(p, b, S, w14[0].v)); W0.forEach((w, q) => { if (kfOver(w.b, b) > 0.7) N[q].g *= 1 - KF.lok; }); S.forEach((w) => N.push({ ...w, g: b[2] * b[3] / S.length }));
  }
  // 5) Unsichere weg, gleiche am selben Fleck zusammenlegen
  for (const r of R.filter((x) => x.c >= KF.sure && x.bg <= KF.bg).sort((a, b) => b.c - a.c)) {
    if (whole && (kfLike(r.p, out[0].p) > KF.wlike || out[0].al.includes(r.al[0]))) continue;
    const o = out.slice(whole ? 1 : 0).find((x) => kfLike(r.p, x.p) > KF.same && kfOver(x.b, r.b) > KF.near);
    if (o) { o.p = o.p.map((x, q) => x + r.p[q]); o.al = kfTop(o.p); } else out.push(r);
  }
  // 6) Nachlese: Speisen, die wo klar zu sehen sind, aber noch nirgends genannt werden
  const F = N.filter((w) => w.bg <= KF.bg); const named = new Set(out.flatMap((o) => o.al)); const pk = dishes.map((d, q) => best(F, q)); let cv = F.map((w) => Math.min(1, 1.5 * out.reduce((t, o) => t + names(w.f, o.al), 0)));
  while (out.length < KF.max) {
    const v = dishes.map((d, q) => (named.has(q) || pk[q] < KF.latep ? 0 : F.reduce((t, w, k) => t + w.f[q] * (1 - cv[k]) * w.g, 0))); const j = kfMax(v); if (v[j] < KF.late) break;
    const s = F[kfMax(F.map((w, k) => w.f[j] * (1 - cv[k])))]; const g = F.map((w) => (kfOver(w.b, s.b) > 0.4 ? w.f[j] : 0)); const gs = kfSum(g); const p = new Float64Array(nL); let x = 0; let y = 0;
    F.forEach((w, k) => { const t = g[k] / gs; if (!t) return; for (let q = 0; q < nL; q++) p[q] += t * w.f[q]; x += t * (w.b[0] + w.b[2] / 2); y += t * (w.b[1] + w.b[3] / 2); });
    let al = kfTop(p); if (!al.includes(j)) al = [...al.slice(0, -1), j]; named.add(j); al.forEach((a) => named.add(a)); cv = cv.map((c, k) => Math.min(1, c + 1.5 * names(F[k].f, al)));
    const c = names(p, al); if (c >= KF.sure && !(whole && kfLike(p, out[0].p) > KF.wlike)) out.push({ p, al, c, b: s.b, v: s.v, x, y });
  }
  // 7) Sicheres und zum Gesamteindruck Passendes zuerst
  const head = whole ? out.splice(0, 1) : []; out.sort((a, b) => b.c * kfLike(b.p, fg) - a.c * kfLike(a.p, fg));
  return Object.assign([...head, ...out].slice(0, KF.max).map((o) => ({ al: o.al, x: o.x, y: o.y, c: o.c, p: o.p, v: o.v })), { whole: r0[2][0].v });
}
