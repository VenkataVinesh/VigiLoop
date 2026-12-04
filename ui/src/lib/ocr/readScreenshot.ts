/**
 * Read the text in a screenshot ON THE MEMBER'S DEVICE with Tesseract.js (WebAssembly, Apache-2.0).
 *
 * Privacy: the image is decoded and recognised in this browser; it is never uploaded or stored.
 * Only the recognised text goes into the form, where the member checks and corrects it.
 * Engine and language files are served from our own origin (public/ocr, see scripts/copy-ocr-assets.mjs)
 * and loaded only the first time a screenshot is read. The browser caches the language
 * models (IndexedDB); no member data is cached.
 */
import type { Worker as OcrWorker } from "tesseract.js";

/** English, German, French, Italian: the languages members' messages are expected in. */
const LANGS = ["eng", "deu", "fra", "ita"];
/** Small screenshots are enlarged before reading; Tesseract reads small text poorly. */
const MIN_WIDTH = 1000;
/** Very large photos are reduced, to keep reading fast on phones. */
const MAX_SIDE = 3000;

export type OcrStage = "preparing" | "reading";
export interface OcrProgress {
  stage: OcrStage;
  /** 0–100 */
  percent: number;
}
export interface OcrResult {
  text: string;
  /** Tesseract's mean confidence, 0–100. */
  confidence: number;
}

let workerPromise: Promise<OcrWorker> | null = null;
let onProgress: ((p: OcrProgress) => void) | null = null;

function getWorker(): Promise<OcrWorker> {
  workerPromise ??= (async () => {
    const { createWorker, OEM } = await import("tesseract.js");
    // The worker runs from a blob URL, so asset paths must be absolute.
    const base = new URL("/ocr/", window.location.origin).href;
    // The Italian model asks for an optional "special-words" list that is not shipped; skip it
    // (otherwise Tesseract logs a harmless "failed to load ./ita.special-words").
    const initVars = { user_words_suffix: "" } as unknown as Parameters<typeof createWorker>[3];
    return createWorker(
      LANGS,
      OEM.LSTM_ONLY,
      {
        workerPath: `${base}worker.min.js`,
        corePath: `${base}core`,
        langPath: `${base}lang`,
        logger: (m) => {
          const stage: OcrStage = m.status === "recognizing text" ? "reading" : "preparing";
          onProgress?.({ stage, percent: Math.round((m.progress ?? 0) * 100) });
        },
      },
      initVars,
    );
  })().catch((e) => {
    workerPromise = null; // allow a retry, e.g. after the network comes back
    throw e;
  });
  return workerPromise;
}

/** Decode with the browser (any format it can show: PNG, JPEG, WebP, HEIC on Safari…) and re-encode as PNG at a readable size. */
async function normalise(image: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(image);
  try {
    const { width, height } = bitmap;
    let scale = width < MIN_WIDTH ? Math.min(2, MIN_WIDTH / width) : 1;
    scale = Math.min(scale, MAX_SIDE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode image"))), "image/png"),
    );
  } finally {
    bitmap.close();
  }
}

/**
 * Tidy Tesseract output: trim lines, drop empty runs, keep line breaks, and repair web addresses the
 * reader broke ("hups://" for "https://", or a long link wrapped after "//" or a hyphen).
 * backend/normalize.py applies the same two repairs.
 */
function tidy(text: string): string {
  return text
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\b(h[a-z]{2,5}|ttps?|nttps?)\s?[:;]\s?\/\s?\/[ \t]?/gi, (_, scheme: string) =>
      scheme.toLowerCase() === "http" ? "http://" : "https://",
    )
    .replace(/(https?:\/\/(?:[^\s<>"']*-)?)\n(?=\w)/gi, "$1")
    .trim();
}

export async function readScreenshot(image: Blob, progress?: (p: OcrProgress) => void): Promise<OcrResult> {
  onProgress = progress ?? null;
  try {
    progress?.({ stage: "preparing", percent: 0 });
    const [worker, png] = await Promise.all([getWorker(), normalise(image)]);
    const { data } = await worker.recognize(png);
    return { text: tidy(data.text), confidence: Math.round(data.confidence) };
  } finally {
    onProgress = null;
  }
}
