"use client";

import { useEffect, useRef, useState } from "react";
import type { ScreenshotOcr } from "@/lib/api/types";
import { type OcrStage, readScreenshot } from "@/lib/ocr/readScreenshot";

export type ShotState =
  | { kind: "empty" }
  | { kind: "notImage" }
  | { kind: "working"; url: string; stage: OcrStage; percent: number }
  | { kind: "read"; url: string; text: string; confidence: number }
  | { kind: "noText"; url: string }
  | { kind: "failed"; url: string };

/** Below this mean confidence, the member is asked to compare the text with the image carefully. */
export const LOW_CONFIDENCE = 75;

/**
 * One screenshot at a time: preview it (local object URL) and read its text on this device.
 * Nothing here leaves the browser.
 */
export function useScreenshotOcr() {
  const [state, setState] = useState<ShotState>({ kind: "empty" });
  const job = useRef(0);
  /** The image itself, kept in memory only, in case the member later shares it with a report. */
  const imageBlob = useRef<Blob | null>(null);

  // Release the local preview when the screenshot changes or the form unmounts.
  const url = "url" in state ? state.url : null;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  /** Read `image`; resolves with the recognised text, or null if none (or if replaced meanwhile). */
  async function load(image: Blob): Promise<string | null> {
    const id = ++job.current;
    if (image.type && !image.type.startsWith("image/")) {
      setState({ kind: "notImage" });
      return null;
    }
    const u = URL.createObjectURL(image);
    imageBlob.current = image;
    setState({ kind: "working", url: u, stage: "preparing", percent: 0 });
    try {
      const r = await readScreenshot(image, (p) => {
        if (job.current === id) setState((s) => (s.kind === "working" && s.url === u ? { ...s, ...p } : s));
      });
      if (job.current !== id) return null;
      if (!r.text) {
        setState({ kind: "noText", url: u });
        return null;
      }
      setState({ kind: "read", url: u, text: r.text, confidence: r.confidence });
      return r.text;
    } catch (e) {
      console.warn("[ocr] reading the screenshot failed", e);
      if (job.current === id) setState({ kind: "failed", url: u });
      return null;
    }
  }

  function clear() {
    imageBlob.current = null;
    job.current++;
    setState({ kind: "empty" });
  }

  /** What to tell the engine about how the text was obtained. */
  function info(content: string): ScreenshotOcr | undefined {
    switch (state.kind) {
      case "read":
        return {
          engine: "tesseract.js",
          status: "read",
          confidence: state.confidence,
          edited_by_member: content.trim() !== state.text.trim(),
        };
      case "noText":
        return { engine: "tesseract.js", status: "no_text", edited_by_member: false };
      case "failed":
        return { engine: "tesseract.js", status: "failed", edited_by_member: false };
      default:
        return undefined;
    }
  }

  return { state, load, clear, info, hasImage: url !== null, file: () => imageBlob.current };
}
