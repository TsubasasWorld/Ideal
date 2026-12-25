// Menge aus dem Foto schätzen. h: die 196 × 768 Zahlen aus dem ersten Blick aufs ganze Foto (Rumpf in ki-worker.js), kein zweiter Durchlauf.
// Je Feld (14 × 14): wie wahrscheinlich gehört es zum Teller, wie viel Gramm liegen dort, zu welcher Speise. Die Tellergröße gibt den Maßstab.
// Gewichte in data/menge.bin, gelernt an 2.755 gewogenen Tellern (Nutrition5k, CC BY 4.0).
const KM_FORM = [['mu', 768], ['B', 768, 128, 1], ['W', 128, 16], ['u', 16], ['b', 16], ['O', 16], ['o', 1], ['L', 128], ['w', 128], ['wb', 1], ['S', 128, 299], ['s0', 299]];
const KM_SIZE = 145888; const KM_D = 128; const KM_N = 196;
// In Schüssel, Suppenteller oder Glas sieht man die Tiefe nicht, dort bleibt die übliche Portion
const KM_DEEP = /suppe|eintopf|bowl|ramen|^pho|bier|wein$|saft$|kaffee|^tee$|^milch$|^eis$|eisbecher|müsli|joghurt|cappuccino|^latte|smoothie|cocktail|limo|cola/i;

function kiMengeLaden(buf) {
  if (buf.byteLength !== KM_SIZE) throw new Error('Mengen'); const M = {}; let p = 0;
  const floats = (n) => { const a = new Float32Array(buf.slice(p, p + 4 * n)); p += 4 * n; return a; };
  for (const [name, z, s, turn] of KM_FORM) {
    if (!s) { M[name] = floats(z); continue; }
    const scale = floats(s); const i = new Int8Array(buf, p, z * s); p += z * s; const a = new Float32Array(z * s);   // eine Skala je Spalte
    for (let r = 0; r < z; r++) for (let c = 0; c < s; c++) a[turn ? c * z + r : r * s + c] = i[r * s + c] * scale[c];
    M[name] = a;
  }
  return M;
}
// Teil 1, einmal je Foto: Felder verkleinern und Teller suchen
function kiMengeFelder(M, h) {
  const x = new Float32Array(KM_N * KM_D); let plate = 0;
  for (let i = 0; i < KM_N; i++) {
    let e = M.wb[0];
    for (let k = 0; k < KM_D; k++) { let s = 0; for (let j = 0; j < 768; j++) s += (h[i * 768 + j] - M.mu[j]) * M.B[k * 768 + j]; x[i * KM_D + k] = s; e += s * M.w[k]; }
    plate += 1 / (1 + Math.exp(-e));
  }
  return { x, plate };   // plate = Felder, die der Teller einnimmt
}
// Teil 2, bei jeder Änderung der Auswahl: Gramm je Speise. ids = Nummern in data/speisen.json, cm = Durchmesser des Tellers
function kiMenge(M, { x, plate }, ids, cm) {
  const H = M.b.length; const nS = M.s0.length; const a = 1.28 * cm * cm / plate; const la = Math.log(a / 7); const g = ids.map(() => 0);
  for (let i = 0; i < KM_N; i++) {
    let z = M.o[0]; for (let k = 0; k < KM_D; k++) z += x[i * KM_D + k] * M.L[k];
    for (let q = 0; q < H; q++) { let v = M.b[q] + la * M.u[q]; for (let k = 0; k < KM_D; k++) v += x[i * KM_D + k] * M.W[k * H + q]; if (v > 0) z += v * M.O[q]; }
    const r = a * (z > 30 ? z : Math.log1p(Math.exp(z)));
    const s = ids.map((c) => { let v = M.s0[c]; for (let k = 0; k < KM_D; k++) v += x[i * KM_D + k] * M.S[k * nS + c]; return 0.3 * v; });
    const m = Math.max(...s); const e = s.map((v) => Math.exp(v - m)); const sum = e.reduce((p, q) => p + q, 0); e.forEach((v, k) => { g[k] += r * v / sum; });
  }
  return g;
}
