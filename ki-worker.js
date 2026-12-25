// Speisenerkennung im Hintergrund: Modell einmal laden, danach pro Foto-Ausschnitt ein Vektor. Nichts verlässt das Gerät.
import * as ort from './ki/ort.wasm.min.mjs';
ort.env.wasm.wasmPaths = new URL('./ki/', self.location.href).href;
ort.env.wasm.numThreads = 1;

async function load() {
  const res = await fetch('ki/modell.onnx'); if (!res.ok) throw new Error('Modell ' + res.status);
  const total = Number(res.headers.get('content-length')) || 45400000; const parts = []; let got = 0; let last = 0;
  const rd = res.body.getReader();
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    parts.push(value); got += value.length;
    const pct = Math.min(99, Math.round(got / total * 100)); if (pct !== last) { last = pct; self.postMessage({ pct }); }
  }
  const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  return ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
}
let session = null;
self.onmessage = async ({ data }) => {
  try {
    session = session || load();
    const s = await session; self.postMessage({ pct: 100 });
    const out = await s.run({ pixel_values: new ort.Tensor('float32', data.x, [1, 3, 224, 224]) });
    self.postMessage({ id: data.id, v: out.image_embeds.data });
  } catch (e) { session = null; self.postMessage({ id: data.id, err: String(e && e.message || e) }); }
};
