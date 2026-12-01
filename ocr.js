/* Nährwert-Etikett lesen: Texterkennung (Tesseract.js, läuft lokal am Gerät)
   und Auswertung der Nährwerttabelle. */
(function (root) {
  'use strict';

  const OCR_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

  // ---------- Text auswerten
  function toNum(s) { const n = parseFloat(String(s).replace(',', '.')); return Number.isFinite(n) ? n : null; }

  function cleanText(raw) {
    return String(raw || '')
      .toLowerCase()
      .replace(/\r/g, '')
      .replace(/[|¦]/g, ' ')
      .replace(/(\d)\s*[¢€]/g, '$1 g')           // g als ¢ gelesen
      .replace(/(\d)\s*[,·]\s*(\d)/g, '$1.$2') // 12,5 → 12.5
      .replace(/(\d)o\b/g, (m, d) => d + '0')    // häufiger OCR-Fehler: 1o → 10
      .replace(/[ \t]+/g, ' ');
  }

  function findEnergy(lines, text) {
    const energyLines = lines.filter((l) => /brennwert|energie|energy|kcal|kj|k\]/.test(l));
    for (const l of energyLines) {
      // kJ/kcal-Paar finden (z. B. "1046 kJ / 250 kcal" oder "1569/375")
      const nums = (l.match(/\d+(?:\.\d+)?/g) || []).map(Number);
      for (let i = 0; i < nums.length - 1; i++) {
        const r = nums[i] / nums[i + 1];
        if (nums[i + 1] > 0 && r > 4.0 && r < 4.35) return Math.round(nums[i + 1]);
      }
    }
    const kcal = text.match(/(\d+(?:\.\d+)?)\s*k\s*ca[l1i]/);
    if (kcal) return Math.round(toNum(kcal[1]));
    const kj = text.match(/(\d+(?:\.\d+)?)\s*k\s*[j\]]/);
    if (kj) return Math.round(toNum(kj[1]) / 4.184);
    return null;
  }

  // Zahl nach dem Stichwort als Rohtext (für Korrekturen)
  function tokenAfter(str) {
    const m = String(str).match(/<?\s*(\d+(?:\.\d+)?)\s*([gq]?)/);
    return m ? { num: m[1], unit: m[2] } : null;
  }

  // Mögliche Lesarten einer Zahl mit Straf-Punkten.
  // Typischer OCR-Fehler: "g" wird als "9" gelesen (12,5 g → 12,59 · 58 g → 589), Kommas gehen verloren (3,6 g → 36g).
  function candidates(tok) {
    const out = new Map();
    const add = (v, pen) => { v = Math.round(v * 10) / 10; if (v >= 0 && v <= 100 && (!out.has(v) || out.get(v) > pen)) out.set(v, pen); };
    const s = tok.num; const v = parseFloat(s);
    const [, dec = ''] = s.split('.');
    const ends9 = s.length > 1 && s.endsWith('9');
    const strip = parseFloat(s.slice(0, -1).replace(/\.$/, ''));
    if (dec.length >= 2) {                        // 12.59 → 12.5 (g als 9 gelesen)
      add(parseFloat(s.slice(0, s.indexOf('.') + 2)), ends9 ? 0 : 0.5);
      add(v, ends9 ? 2 : 0.3);
    } else if (!dec) {
      if (ends9 && !tok.unit) { add(v, 1); add(strip, 0.6); }          // 589 → 58
      else if (ends9 && s.length >= 3) { add(v, 0.5); add(strip, 0.3); } // 589g → 58
      else add(v, 0);
      if (s.length >= 3 && !ends9) add(strip, 0.7);                       // 584g → 58 (Zeichen zu viel)
      if (s.length >= 2) add(v / 10, 1.5);                              // 36 → 3.6 (Komma verloren)
      if (ends9 && s.length >= 3) add(strip / 10, 2);                    // 529 → 5.2
    } else add(v, 0);
    return [...out].map(([value, pen]) => ({ value, pen }));
  }

  function findMacroToken(lines, include, exclude) {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const m = l.match(include);
      if (!m || exclude.test(l)) continue;
      let tok = tokenAfter(l.slice(m.index + m[0].length));
      if (!tok && lines[i + 1] && !/[a-zäöü]{4,}/.test(lines[i + 1])) tok = tokenAfter(lines[i + 1]);
      if (tok) return tok;
    }
    return null;
  }

  function parseNutrition(raw) {
    const text = cleanText(raw);
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    let kcal = findEnergy(lines, text);
    if (kcal !== null && (kcal < 0 || kcal > 950)) kcal = null;
    const toks = {
      f: findMacroToken(lines, /\b(fett|fat|lipide)\b/, /säur|saur|sauren|davon|gesätt|gesatt|gesitt|saturat|of which/),
      c: findMacroToken(lines, /(kohlenhydrat|kohlehydrat|carbohydrat|glucides)\w*/, /davon|zucker|sugar|of which/),
      p: findMacroToken(lines, /(eiwei\S*|protein\w*)/, /^$/),
    };
    // Spaltenweise gelesener Text (erst alle Bezeichnungen, dann alle Werte): der Reihe nach zuordnen
    if (!toks.f && !toks.c && !toks.p) {
      const isVal = (l) => /^<?\s*\d/.test(l) && !/[a-zäöü]{5,}/.test(l.replace(/kcal|kj/g, ''));
      const labels = lines.filter((l) => !/\d/.test(l) && /[a-zäöü]{3,}/.test(l) && !/^(nährwert|naehrwert|durchschnitt|nutrition)/.test(l));
      const values = lines.filter(isVal);
      if (labels.length && labels.length === values.length) {
        const zipped = labels.map((l, i) => l + ' ' + values[i]);
        toks.f = findMacroToken(zipped, /\b(fett|fat|lipide)\b/, /säur|saur|davon|gesätt|saturat|of which/);
        toks.c = findMacroToken(zipped, /(kohlenhydrat|kohlehydrat|carbohydrat)\w*/, /davon|zucker|sugar|of which/);
        toks.p = findMacroToken(zipped, /(eiwei\S*|protein\w*)/, /^$/);
      }
    }
    const cand = {};
    for (const k of ['f', 'c', 'p']) cand[k] = toks[k] ? candidates(toks[k]) : [];
    const pick = (list) => (list.length ? list.reduce((a, b) => (b.pen < a.pen ? b : a)).value : null);
    const res = { kcal, f: pick(cand.f), c: pick(cand.c), p: pick(cand.p) };

    // Mit der Kalorienprobe (4·E + 4·KH + 9·F ≈ kcal) die wahrscheinlichste Kombination wählen
    if (kcal && cand.f.length && cand.c.length && cand.p.length) {
      let best = null;
      for (const f of cand.f) for (const c of cand.c) for (const p of cand.p) {
        const err = Math.abs(p.value * 4 + c.value * 4 + f.value * 9 - kcal) / Math.max(kcal, 40);
        const score = err + 0.08 * (f.pen + c.pen + p.pen);
        if (!best || score < best.score) best = { score, f: f.value, c: c.value, p: p.value };
      }
      Object.assign(res, { f: best.f, c: best.c, p: best.p });
    }
    res.found = ['kcal', 'f', 'c', 'p'].filter((k) => res[k] !== null).length;
    if (res.found === 4) {
      const calc = res.p * 4 + res.c * 4 + res.f * 9;
      // Ballaststoffe liefern zusätzlich ~2 kcal/g → berechnete Energie darf eher etwas darunter liegen
      res.plausible = calc - res.kcal <= Math.max(15, res.kcal * 0.1) && res.kcal - calc <= Math.max(25, res.kcal * 0.2);
    } else res.plausible = null;
    return res;
  }

  // ---------- Bild vorbereiten & erkennen (nur im Browser)
  function loadOcr() {
    if (root.Tesseract) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = OCR_SRC; s.onload = res;
      s.onerror = () => rej(new Error('Texterkennung konnte nicht geladen werden'));
      document.head.appendChild(s);
    });
  }

  // Bild laden und auf ~2000 px skalieren
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Bild konnte nicht gelesen werden')); };
      img.src = url;
    });
  }

  // Median aus 9 Werten (Sortiernetz nach Paeth)
  function med9(p) {
    const sw = (a, b) => { if (p[a] > p[b]) { const t = p[a]; p[a] = p[b]; p[b] = t; } };
    sw(1, 2); sw(4, 5); sw(7, 8); sw(0, 1); sw(3, 4); sw(6, 7); sw(1, 2); sw(4, 5); sw(7, 8);
    sw(0, 3); sw(5, 8); sw(4, 7); sw(3, 6); sw(1, 4); sw(2, 5); sw(4, 7); sw(4, 2); sw(6, 4); sw(4, 2);
    return p[4];
  }
  function median3(g, w, h) {
    const out = new Float32Array(w * h); const p = new Float32Array(9);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!x || !y || x === w - 1 || y === h - 1) { out[i] = g[i]; continue; }
      p[0] = g[i - w - 1]; p[1] = g[i - w]; p[2] = g[i - w + 1]; p[3] = g[i - 1]; p[4] = g[i];
      p[5] = g[i + 1]; p[6] = g[i + w - 1]; p[7] = g[i + w]; p[8] = g[i + w + 1];
      out[i] = med9(p);
    }
    return out;
  }

  // Schrift finden: dunkler als die Umgebung UND genug lokaler Kontrast
  // (so werden Schatten und einfarbiger Hintergrund weiß statt schwarz)
  function inkMap(g, w, h, minStd, t = 0.10) {
    const W = w + 1; const S = new Float64Array(W * (h + 1)); const Q = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++) {
      let rs = 0; let rq = 0;
      for (let x = 0; x < w; x++) {
        const v = g[y * w + x]; rs += v; rq += v * v;
        S[(y + 1) * W + x + 1] = S[y * W + x + 1] + rs; Q[(y + 1) * W + x + 1] = Q[y * W + x + 1] + rq;
      }
    }
    const r = Math.max(4, Math.floor(w / 20));
    const ink = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r); const y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r); const x1 = Math.min(w, x + r + 1);
        const n = (y1 - y0) * (x1 - x0);
        const sum = S[y1 * W + x1] - S[y0 * W + x1] - S[y1 * W + x0] + S[y0 * W + x0];
        const sq = Q[y1 * W + x1] - Q[y0 * W + x1] - Q[y1 * W + x0] + Q[y0 * W + x0];
        const m = sum / n; const sd = Math.sqrt(Math.max(0, sq / n - m * m));
        ink[y * w + x] = g[y * w + x] < m * (1 - t) && sd > minStd ? 1 : 0;
      }
    }
    return ink;
  }

  // Schräglage schätzen: Winkel, bei dem die Textzeilen am "schärfsten" sind
  function estimateSkew(ink, w, h) {
    const step = Math.max(1, Math.ceil(Math.max(w, h) / 600));
    const xs = []; const ys = [];
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (ink[y * w + x]) { xs.push(x / step); ys.push(y / step); }
    if (xs.length < 50) return 0;
    const H = Math.ceil(Math.hypot(w, h) / step) + 2;
    let best = 0; let bestScore = -1;
    for (let a = -12; a <= 12.001; a += 0.5) {
      const rad = (a * Math.PI) / 180; const sn = Math.sin(rad); const cs = Math.cos(rad);
      const bins = new Float64Array(2 * H);
      for (let i = 0; i < xs.length; i++) bins[Math.round(xs[i] * sn + ys[i] * cs) + H]++;
      let sc = 0; for (let i = 0; i < bins.length; i++) sc += bins[i] * bins[i];
      if (sc > bestScore) { bestScore = sc; best = a; }
    }
    return best;
  }

  function toCanvas(vals, w, h, binary) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); const d = ctx.createImageData(w, h); const px = d.data;
    for (let j = 0, i = 0; j < w * h; j++, i += 4) {
      const v = binary ? (vals[j] ? 0 : 255) : vals[j];
      px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
    return c;
  }

  // Foto → geglättetes, gerade gerücktes Graustufenbild
  async function prepImage(file) {
    const img = await loadImage(file);
    const sc = 2000 / Math.max(img.naturalWidth, img.naturalHeight);
    const w = Math.round(img.naturalWidth * sc); const h = Math.round(img.naturalHeight * sc);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    let g = new Float32Array(w * h);
    for (let i = 0, j = 0; j < w * h; i += 4, j++) g[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    g = median3(g, w, h);
    const angle = estimateSkew(inkMap(g, w, h, 10), w, h);
    if (!angle) return { g, w, h, angle };
    // drehen
    const src = toCanvas(g, w, h, false);
    const sorted = Float32Array.from(g).sort(); const bg = sorted[sorted.length >> 1];
    const r = document.createElement('canvas'); r.width = w; r.height = h;
    const rc = r.getContext('2d');
    rc.fillStyle = `rgb(${bg},${bg},${bg})`; rc.fillRect(0, 0, w, h);
    rc.translate(w / 2, h / 2); rc.rotate((angle * Math.PI) / 180); rc.drawImage(src, -w / 2, -h / 2);
    const rp = rc.getImageData(0, 0, w, h).data; const g2 = new Float32Array(w * h);
    for (let i = 0, j = 0; j < w * h; i += 4, j++) g2[j] = rp[i];
    return { g: g2, w, h, angle };
  }

  let workerP = null; let progressCb = null;
  function getWorker() {
    if (!workerP) {
      workerP = root.Tesseract.createWorker(['deu', 'eng'], 1, {
        logger: (m) => { if (progressCb && m.status === 'recognizing text') progressCb(m.progress); },
      }).catch((e) => { workerP = null; throw e; });
    }
    return workerP;
  }

  async function readLabel(file, onProgress) {
    await loadOcr();
    const worker = await getWorker();
    const { g, w, h } = await prepImage(file);
    const report = (pass) => (p) => onProgress && onProgress((pass + p) / 2);
    // Durchgang 1: strenge Kontrastschwelle
    progressCb = report(0);
    const t1 = (await worker.recognize(toCanvas(inkMap(g, w, h, 15), w, h, true))).data.text;
    let res = parseNutrition(t1); let text = t1;
    // Durchgang 2 nur wenn nötig: lockerere Schwelle, Ergebnisse zusammenführen
    if (res.found < 4 || !res.plausible) {
      progressCb = report(1);
      const t2 = (await worker.recognize(toCanvas(inkMap(g, w, h, 8), w, h, true))).data.text;
      const r2 = parseNutrition(t2);
      if (r2.found === 4 && r2.plausible && !(res.found === 4 && res.plausible)) res = r2;
      else {
        const merged = {};
        for (const k of ['kcal', 'f', 'c', 'p']) merged[k] = res[k] ?? r2[k];
        // Kombination neu prüfen
        const combo = parseNutrition(`energie ${merged.kcal ?? ''} kcal\nfett ${merged.f ?? ''} g\nkohlenhydrate ${merged.c ?? ''} g\neiweiß ${merged.p ?? ''} g`);
        res = combo;
      }
      text = t1 + '\n---\n' + t2;
    }
    progressCb = null;
    if (onProgress) onProgress(1);
    return { text, ...res };
  }

  const api = { parseNutrition, readLabel };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.IdealOCR = api;
})(typeof window !== 'undefined' ? window : globalThis);
