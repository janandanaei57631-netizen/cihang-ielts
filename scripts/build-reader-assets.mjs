import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { cpSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const require = createRequire(import.meta.url);
const pdf = dirname(require.resolve('pdfjs-dist/package.json')), tesseract = dirname(require.resolve('tesseract.js/package.json'));
const core = dirname(require.resolve('tesseract.js-core/package.json', { paths: [tesseract] }));
mkdirSync('public/reader-libs/ocr', { recursive: true });
cpSync(join(pdf, 'legacy/build/pdf.mjs'), 'public/reader-libs/pdf.mjs');
cpSync(join(dirname(require.resolve('jszip/package.json')), 'dist/jszip.min.js'), 'public/reader-libs/jszip.min.js');
cpSync(join(tesseract, 'dist/tesseract.min.js'), 'public/reader-libs/ocr/tesseract.min.js');
writeFileSync('public/reader-vendor.js', "import * as pdfjs from './reader-libs/pdf.mjs'; import './reader-libs/jszip.min.js'; const JSZip=globalThis.JSZip; export {pdfjs,JSZip};\n");
writeFileSync('public/reader-ocr.js', "import './reader-libs/ocr/tesseract.min.js'; const createWorker=globalThis.Tesseract.createWorker; export {createWorker};\n");
cpSync(join(pdf, 'legacy/build/pdf.worker.mjs'), 'public/reader-libs/pdf.worker.mjs');
for (const folder of ['cmaps', 'standard_fonts', 'wasm']) cpSync(join(pdf, folder), join('public/reader-libs', folder), { recursive: true });
cpSync(join(tesseract, 'dist/worker.min.js'), 'public/reader-libs/ocr/worker.min.js');
for (const name of ['tesseract-core.wasm.js', 'tesseract-core-simd.wasm.js', 'tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) { cpSync(join(core, name), join('public/reader-libs/ocr', name)); cpSync(join(core, name.replace('.wasm.js', '.wasm')), join('public/reader-libs/ocr', name.replace('.wasm.js', '.wasm'))); }
if (!existsSync('public/reader-libs/ocr/eng.traineddata.gz')) {
  const r = await fetch('https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/eng.traineddata'); if (!r.ok) throw Error('Unable to download English OCR model');
  writeFileSync('public/reader-libs/ocr/eng.traineddata.gz', gzipSync(Buffer.from(await r.arrayBuffer())));
}
writeFileSync('public/reader-libs/LICENSES.txt', ['PDF.js — Apache-2.0', readFileSync(join(pdf, 'LICENSE'), 'utf8'), 'JSZip — MIT / GPL-3.0', readFileSync(join(dirname(require.resolve('jszip/package.json')), 'LICENSE.markdown'), 'utf8'), 'Tesseract.js and Tesseract.js-core — Apache-2.0', readFileSync(join(tesseract, 'LICENSE.md'), 'utf8'), 'English trained data: https://github.com/tesseract-ocr/tessdata_fast — Apache-2.0'].join('\n\n'));
const forms = {};
for (let n = 0; n < 12; n++) {
  const details = JSON.parse(readFileSync(`public/data/details-${String(n).padStart(2, '0')}.json`, 'utf8'));
  for (const entry of Object.values(details)) for (const m of String(entry['词形变化']).matchAll(/：([a-z]+)\b/g)) {
    const lemma = entry['单词'].toLowerCase(); if (m[1] === lemma) continue;
    forms[m[1]] ??= []; if (!forms[m[1]].includes(lemma)) forms[m[1]].push(lemma);
  }
}
writeFileSync('public/reader-forms.json', JSON.stringify(forms));
console.log('Reader parsers, OCR, and inflection index are ready.');
