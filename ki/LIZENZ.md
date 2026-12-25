Fotoerkennung (läuft vollständig am Gerät)

- `rumpf.onnx`, `kopf.onnx`: Bildteil von SigLIP 2 (siglip2-base-patch16-224, Google, Apache-Lizenz 2.0, siehe `APACHE-2.0.txt`); Quelle: huggingface.co/google und onnx-community. Geändert: auf 8 Bit verkleinert und in Teile getrennt. Die Speisen-Vektoren in `data/speisen.json` wurden an Beispielfotos nachgelernt, Fotos sind keine enthalten
- `ort*`: ONNX Runtime Web 1.31.1 (Microsoft, MIT-Lizenz)

Für ONNX Runtime Web:

MIT License – Copyright (c) Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

---

`../data/menge.bin` (Mengen aus dem Foto): eigenes kleines Modell, gelernt mit Nutrition5k (Thames u. a., Google Research, 2021), CC BY 4.0. Enthält nur Rechenwerte, keine Bilder.
