// Speisenerkennung im Hintergrund, vollständig am Gerät. Der „Rumpf“ macht aus einem Bild ein Raster aus 14×14 Feldern,
// der „Kopf“ fasst Felder zu einem Vektor zusammen: alle (k = 14) oder ein Fenster aus k×k Feldern für einzelne Sachen am Teller.
import * as ort from './ki/ort.wasm.min.mjs';
ort.env.wasm.wasmPaths = new URL('./ki/', self.location.href).href;
// Nur ein Kern: Mehrere brauchen am iPhone besondere Seitenrechte und mehr Speicher, das war dort nicht zuverlässig
ort.env.wasm.numThreads = 1;
// Der Rumpf liegt in vier Teilen, damit beim Laden nie das ganze Modell doppelt im Speicher steht
const SIZE = { rumpf1: 24799467, rumpf2: 21833501, rumpf3: 21543666, rumpf4: 21842988, kopf: 8932666 };
const ALL = Object.values(SIZE).reduce((a, b) => a + b, 0);
const KOPF_N = [22109, 28667];   // Stellen in kopf.onnx, an denen die Feldzahl (196) steht
let got = 0; let last = 0;

async function read(name, fresh) {
  const res = await fetch(`ki/${name}.onnx${fresh ? '?neu=' + SIZE[name] : ''}`, fresh ? { cache: 'reload' } : {}); if (!res.ok) throw new Error('Datei ' + res.status);
  const buf = new Uint8Array(SIZE[name]); let n = 0; const rd = res.body.getReader();
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    if (n + value.length > buf.length) { rd.cancel().catch(() => {}); return null; }   // andere Fassung
    buf.set(value, n); n += value.length;
    const pct = Math.min(99, Math.round((got + n) / ALL * 100)); if (pct !== last) { last = pct; self.postMessage({ pct }); }
  }
  return n === buf.length ? buf : null;
}
// Passt die Größe nicht (alte Fassung im Speicher, abgebrochener Download), einmal frisch holen
async function file(name) {
  const buf = await read(name) || await read(name, true); if (!buf) throw new Error('Datei ' + name);
  got += buf.length; return buf;
}
const open = (buf) => ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
let kopf = null; const koepfe = {};
function head(k) {
  if (!koepfe[k]) {
    const b = kopf.slice(); const v = new DataView(b.buffer);
    for (const o of KOPF_N) { if (v.getBigInt64(o, true) !== 196n) throw new Error('Kopf'); v.setBigInt64(o, BigInt(k * k), true); }
    koepfe[k] = open(b);
  }
  return koepfe[k];
}
let rumpf = null;
async function load() { got = 0; const teile = []; for (const k of [1, 2, 3, 4]) teile.push(await open(await file('rumpf' + k))); kopf = await file('kopf'); return teile; }

self.onmessage = async ({ data }) => {
  if (data.warm) { rumpf = rumpf || load(); rumpf.catch(() => {}); return; }
  try {
    rumpf = rumpf || load();
    const body = await rumpf; self.postMessage({ pct: 100 });
    let t0 = new ort.Tensor('float32', data.x, [1, 3, 224, 224]); for (const s of body) t0 = (await s.run({ [s.inputNames[0]]: t0 }))[s.outputNames[0]];
    const h = t0.data; const dim = h.length / 196;
    const out = [];
    for (const [k, step] of data.ks) {
      const pos = []; for (let a = 0; a + k <= 14; a += step) for (let c = 0; c + k <= 14; c += step) pos.push([c, a]);
      const t = new Float32Array(pos.length * k * k * dim); let o = 0;
      for (const [c, a] of pos) for (let y = a; y < a + k; y++) { t.set(h.subarray((y * 14 + c) * dim, (y * 14 + c + k) * dim), o); o += k * dim; }
      const v = (await (await head(k)).run({ last_hidden_state: new ort.Tensor('float32', t, [pos.length, k * k, dim]) })).pooler_output.data;
      out.push(pos.map(([c, a], i) => ({ x: c / 14, y: a / 14, s: k / 14, v: v.slice(i * dim, (i + 1) * dim) })));
    }
    self.postMessage(data.roh ? { id: data.id, out, roh: h } : { id: data.id, out });   // roh: für die Mengen (ki-menge.js)
  } catch (e) { self.postMessage({ id: data.id, err: String(e && e.message || e) }); }
};
