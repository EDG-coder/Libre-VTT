# Third-party code

LIBRE VTT is AGPL-3.0. It includes the following libraries, which have their own (permissive) licences.

## Editor of the Documents tab — `web/lib/editor-documenti.min.js` (MIT)

Built from `sviluppo/strumenti/editor-documenti/` (`npm install && npm run build`). It bundles:

| Package | Version | Copyright |
|---|---|---|
| Tiptap (`@tiptap/*`) | 3.31.4 | Copyright (c) 2025, Tiptap GmbH |
| ProseMirror (`prosemirror-*`, `orderedmap`, `rope-sequence`, `w3c-keyname`) | see `package-lock.json` | Copyright (C) 2015-2017 by Marijn Haverbeke <marijn@haverbeke.berlin> and others |
| linkifyjs | 4.4.0 | Copyright (c) 2024 Nick Frasser |
| Yjs (`yjs`), `lib0`, `y-protocols`, `y-prosemirror` / `@tiptap/y-tiptap` (shared editing); also `condiviso/yjs-server.js` (Yjs built for the server) | 13.6.33 / 0.2.120 / 1.0.7 / 3.3.1 | Copyright (c) 2019 Kevin Jahns |

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Child mode (image filter) — `web/lib/nsfw/`

Runs entirely on the device; nothing is downloaded after installation.

| File | What | Licence |
|---|---|---|
| `tf.min.js` | TensorFlow.js 4.22.0 (one `Function(...)` call that needs `unsafe-eval` was removed so it runs under our CSP) | Apache-2.0, Copyright 2018-2024 Google LLC |
| `model.json`, `pesi.json` | NSFWJS MobileNetV2 “mid” model (nsfwjs 4.3.0, quantised graph model, ~4.2 MB, ~93% accuracy per the NSFWJS README; `pesi.json` is the binary weights file, named `.json` only so the static server serves it) | MIT, Copyright (c) 2019 Infinite Red, Inc. |


## 3D dice with your own model — `web/lib/dadi-modelli/` (MIT)

Loaded only when a custom 3D dice model is in use.

| Package | Version | Copyright |
|---|---|---|
| three.js (`three.core.js`, `three.module.js`, `GLTFLoader.js`, `DRACOLoader.js`, `BufferGeometryUtils.js`, `SkeletonUtils.js`, `meshopt_decoder.module.js`, `draco/`, and for .obj/.dae files `OBJLoader.js`, `MTLLoader.js`, `ColladaLoader.js`, `collada/`, `TGALoader.js`, `GLTFExporter.js`) | 0.187.0 | Copyright © 2010-2026 three.js authors (the Draco decoder: Google, Apache-2.0) |
| meshoptimizer (`meshopt_simplifier.js`) | 1.3.0 | Copyright (c) 2016-2026 Arseny Kapoulkine |

One local change: in `three.core.js`, `generateUUID()` uses `crypto.getRandomValues` instead of `Math.random`; in `collada/ColladaParser.js`, the parse-error message is always read with `parserErrorToText` (no `textContent` of the error element). The licence texts are in `LICENSE-three` and `LICENSE-meshoptimizer` in the same folder. `analisi.js` and `motore.js` are LIBRE VTT's own.
