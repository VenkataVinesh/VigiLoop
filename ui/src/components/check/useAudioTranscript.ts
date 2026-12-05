"use client";

import { useEffect, useRef, useState } from "react";
import type { AudioTranscript } from "@/lib/api/types";
import type { TranscribeResponse } from "@/app/api/transcribe/route";

export type AudioState =
  | { kind: "empty" }
  | { kind: "notAudio" }
  | { kind: "working"; url: string; name: string }
  | { kind: "done"; url: string; name: string; text: string; language: string | null; model: string }
  | { kind: "noText"; url: string; name: string; model: string }
  | { kind: "failed"; url: string; name: string; notConfigured: boolean }
  /** Demo only: a synthetic transcript, no recording. */
  | { kind: "demo"; text: string };

/**
 * One recording at a time: play it back locally, and have it turned into text by ElevenLabs through
 * this app's own server route (/api/transcribe), which holds the API key.
 */
export function useAudioTranscript() {
  const [state, setState] = useState<AudioState>({ kind: "empty" });
  const job = useRef(0);
  /** The recording itself, kept in memory only, in case the member later shares it with a report. */
  const recording = useRef<File | null>(null);

  // Release the local playback URL when the recording changes or the form unmounts.
  const url = "url" in state ? state.url : null;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  /** Transcribe `file`; resolves with the text, or null if none (or if replaced meanwhile). */
  async function load(file: File): Promise<string | null> {
    const id = ++job.current;
    if (file.type && !file.type.startsWith("audio/") && !file.type.startsWith("video/")) {
      setState({ kind: "notAudio" });
      return null;
    }
    const u = URL.createObjectURL(file);
    recording.current = file;
    const name = file.name || "recording";
    setState({ kind: "working", url: u, name });
    try {
      const form = new FormData();
      form.set("audio", file);
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      if (job.current !== id) return null;
      if (!res.ok) {
        const code = (await res.json().catch(() => null))?.error?.code;
        setState({ kind: "failed", url: u, name, notConfigured: code === "STT_NOT_CONFIGURED" });
        return null;
      }
      const data = (await res.json()) as TranscribeResponse;
      if (!data.text) {
        setState({ kind: "noText", url: u, name, model: data.model });
        return null;
      }
      setState({ kind: "done", url: u, name, text: data.text, language: data.language_code, model: data.model });
      return data.text;
    } catch {
      if (job.current === id) setState({ kind: "failed", url: u, name, notConfigured: false });
      return null;
    }
  }

  function demo(text: string) {
    recording.current = null;
    job.current++;
    setState({ kind: "demo", text });
  }

  function clear() {
    recording.current = null;
    job.current++;
    setState({ kind: "empty" });
  }

  /** What to tell the engine about how the text was obtained. */
  function info(content: string): AudioTranscript | undefined {
    const edited = (base: string) => content.trim() !== base.trim();
    switch (state.kind) {
      case "done":
        return { engine: "elevenlabs", model: state.model, status: "transcribed", language_code: state.language ?? undefined, edited_by_member: edited(state.text) };
      case "noText":
        return { engine: "elevenlabs", model: state.model, status: "no_text", edited_by_member: !!content.trim() };
      case "failed":
        return { engine: "elevenlabs", model: "unknown", status: "failed", edited_by_member: !!content.trim() };
      case "demo":
        return { engine: "elevenlabs", model: "demo", status: "demo", edited_by_member: edited(state.text) };
      default:
        return undefined;
    }
  }

  const hasAudio = state.kind !== "empty" && state.kind !== "notAudio";
  return { state, load, demo, clear, info, hasAudio, file: () => recording.current };
}
