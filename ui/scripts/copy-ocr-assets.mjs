#!/usr/bin/env node
/**
 * Copy the on-device text recognition files (Tesseract.js, Apache-2.0; tessdata language models,
 * Apache-2.0, packaged as @tesseract.js-data, MIT) from node_modules into public/ocr/, so screenshots are read entirely in
 * the member's browser from our own server: no CDN, works offline at the venue.
 *
 * Runs on postinstall, predev and prebuild. Skips files that are already up to date.
 * public/ocr/ is generated and git-ignored.
 */
import { copyFile, mkdir, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public/ocr");
const require = createRequire(import.meta.url);
const pkgDir = (name) => path.dirname(require.resolve(`${name}/package.json`));

export const OCR_LANGS = ["eng", "deu", "fra", "ita"];

const files = [
  [path.join(pkgDir("tesseract.js"), "dist/worker.min.js"), "worker.min.js"],
  // LSTM-only engine builds (the worker picks one by the browser's WebAssembly SIMD support).
  ...["lstm", "simd-lstm", "relaxedsimd-lstm"].map((v) => [
    path.join(pkgDir("tesseract.js-core"), `tesseract-core-${v}.wasm.js`),
    `core/tesseract-core-${v}.wasm.js`,
  ]),
  // "best_int": the more accurate models, integer-quantised (smaller and faster than "best").
  ...OCR_LANGS.map((l) => [
    path.join(pkgDir(`@tesseract.js-data/${l}`), `4.0.0_best_int/${l}.traineddata.gz`),
    `lang/${l}.traineddata.gz`,
  ]),
];

let copied = 0;
for (const [from, rel] of files) {
  const to = path.join(OUT, rel);
  const src = await stat(from);
  const dst = await stat(to).catch(() => null);
  if (dst && dst.size === src.size && dst.mtimeMs >= src.mtimeMs) continue;
  await mkdir(path.dirname(to), { recursive: true });
  await copyFile(from, to);
  copied++;
}
console.log(`[ocr] ${copied ? `copied ${copied} file(s) to` : "up to date:"} public/ocr`);
