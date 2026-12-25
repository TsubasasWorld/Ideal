// Speisenerkennung im Hintergrund, vollständig am Gerät. Der „Rumpf“ macht aus einem Bild ein Raster aus 14×14 Feldern,
// der „Kopf“ fasst Felder zu einem Vektor zusammen: alle (k = 14) oder ein Fenster aus k×k Feldern für einzelne Sachen am Teller.
import * as ort from './ki/ort.wasm.min.mjs';
ort.env.wasm.wasmPaths = new URL('./ki/', self.location.href).href;
// Zwei Kerne gehen nur, wenn der Browser gemeinsamen Speicher erlaubt (Kopfzeilen kommen aus sw.js); mehr bringen nichts
const CORES = self.crossOriginIsolated && !/eins/.test(self.location.search) ? Math.min(2, navigator.hardwareConcurrency || 1) : 1;
ort.env.wasm.numThreads = CORES;
ort.env.wasm.initTimeout = 15000;
const SIZE = { rumpf: 90015996, kopf: 8932666 };
const KOPF_N = [22109, 28667];   // Stellen in kopf.onnx, an denen die Feldzahl (196) steht
let got = 0; let last = 0;

async function file(name) {
  const res = await fetch(`ki/${name}.onnx`); if (!res.ok) throw new Error('Modell ' + res.status);
  const parts = []; let n = 0; const rd = res.body.getReader();
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    parts.push(value); n += value.length; got += value.length;
    const pct = Math.min(99, Math.round(got / (SIZE.rumpf + SIZE.kopf) * 100)); if (pct !== last) { last = pct; self.postMessage({ pct }); }
  }
  const buf = new Uint8Array(n); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  return buf;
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
async function load() { const r = await file('rumpf'); kopf = await file('kopf'); return open(r); }

self.onmessage = async ({ data }) => {
  if (data.warm) { rumpf = rumpf || load(); rumpf.catch(() => {}); return; }
  try {
    rumpf = rumpf || load();
    const body = await rumpf; self.postMessage({ pct: 100 });
    const h = (await body.run({ pixel_values: new ort.Tensor('float32', data.x, [1, 3, 224, 224]) })).last_hidden_state.data; const dim = h.length / 196;
    const out = [];
    for (const [k, step] of data.ks) {
      const pos = []; for (let a = 0; a + k <= 14; a += step) for (let c = 0; c + k <= 14; c += step) pos.push([c, a]);
      const t = new Float32Array(pos.length * k * k * dim); let o = 0;
      for (const [c, a] of pos) for (let y = a; y < a + k; y++) { t.set(h.subarray((y * 14 + c) * dim, (y * 14 + c + k) * dim), o); o += k * dim; }
      const v = (await (await head(k)).run({ last_hidden_state: new ort.Tensor('float32', t, [pos.length, k * k, dim]) })).pooler_output.data;
      out.push(pos.map(([c, a], i) => ({ x: c / 14, y: a / 14, s: k / 14, v: v.slice(i * dim, (i + 1) * dim) })));
    }
    self.postMessage({ id: data.id, out });
  } catch (e) { rumpf = null; got = 0; self.postMessage({ id: data.id, err: String(e && e.message || e), cores: CORES }); }
};
