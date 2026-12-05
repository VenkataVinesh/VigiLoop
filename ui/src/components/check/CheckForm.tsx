"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AudioLines, CircleAlert, ImageUp, Lock, Mail, MessageCircle, MessageSquareText, Phone, X, type LucideIcon } from "lucide-react";
import { apiMode } from "@/lib/api/client";
import type { AudioTranscript, ScreenshotOcr, SubmissionType } from "@/lib/api/types";
import { DEMO_EXAMPLES, type DemoExample } from "@/lib/demo/examples";
import { renderSyntheticScreenshot } from "@/lib/demo/syntheticScreenshot";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { cx } from "../ui";
import { type AudioState, useAudioTranscript } from "./useAudioTranscript";
import { LOW_CONFIDENCE, useScreenshotOcr } from "./useScreenshotOcr";

/** Field 1: where the message came from. Field 2 is a screenshot of it, or a recording for a phone call. */
export const CHANNELS: { type: SubmissionType; icon: LucideIcon }[] = [
  { type: "sms", icon: MessageSquareText },
  { type: "email", icon: Mail },
  { type: "whatsapp_paste", icon: MessageCircle },
  { type: "call_description", icon: Phone },
];

export interface CheckFormValue {
  type: SubmissionType;
  /** Text read from the screenshot (on this device) or heard in the recording, as checked by the member. */
  content: string;
  hasScreenshot: boolean;
  /** How the screenshot's text was obtained (on-device OCR). */
  ocr?: ScreenshotOcr;
  /** Phone calls: how the recording was turned into text (ElevenLabs). */
  audio?: AudioTranscript;
  /** The original screenshot or recording, in memory only; shared only if the member shares the report. */
  file?: { kind: "screenshot" | "recording"; blob: Blob; name: string };
}

export function CheckForm({ busy, onSubmit }: { busy: boolean; onSubmit: (v: CheckFormValue) => void }) {
  const { t } = useI18n();
  const [type, setType] = useState<SubmissionType>("sms");
  const [content, setContent] = useState("");
  const [error, setError] = useState(false);
  const [dragging, setDragging] = useState(false);
  const shot = useScreenshotOcr();
  const audio = useAudioTranscript();
  const isCall = type === "call_description";
  /** Screenshot types only: the member pastes the text instead of adding a screenshot. */
  const [pasteText, setPasteText] = useState(false);
  const pasting = !isCall && pasteText;
  /** Text last filled in from a screenshot, so a new screenshot replaces it. */
  const lastOcrText = useRef("");
  const textId = useId();
  const errId = useId();

  const reading = shot.state.kind === "working" || audio.state.kind === "working";
  const unreadable = shot.state.kind === "noText" || shot.state.kind === "failed";
  const lowConfidence = shot.state.kind === "read" && shot.state.confidence < LOW_CONFIDENCE;

  async function addScreenshot(image: Blob) {
    setError(false);
    const text = await shot.load(image);
    const previous = lastOcrText.current;
    lastOcrText.current = text ?? "";
    // Replace text that came from the previous screenshot; keep anything the member typed.
    setContent((c) => (!c.trim() || c === previous ? (text ?? "") : c));
  }

  /** Switching between a screenshot type and "Phone call" starts the second field again. */
  function changeType(value: SubmissionType) {
    if ((value === "call_description") !== isCall) {
      shot.clear();
      audio.clear();
      lastOcrText.current = "";
      setContent("");
      setError(false);
      setPasteText(false);
    }
    setType(value);
  }

  async function addAudio(file: File) {
    setError(false);
    setContent((await audio.load(file)) ?? "");
  }

  function removeAudio() {
    audio.clear();
    setContent("");
  }

  function togglePasteText() {
    shot.clear();
    lastOcrText.current = "";
    setContent("");
    setError(false);
    setPasteText((v) => !v);
  }

  function removeScreenshot() {
    shot.clear();
    lastOcrText.current = "";
    setContent("");
  }

  function applyExample(ex: DemoExample) {
    setType(CHANNELS.some((c) => c.type === ex.type) ? ex.type : "sms");
    setError(false);
    lastOcrText.current = "";
    if (ex.type === "call_description") {
      // No recording in the demo: a synthetic transcript stands in for what ElevenLabs would return.
      shot.clear();
      audio.demo(ex.content);
      setContent(ex.content);
      return;
    }
    audio.clear();
    setPasteText(false);
    setContent("");
    void renderSyntheticScreenshot(ex.content, ex.asScreenshot?.sender ?? ex.sender ?? "Unknown").then(addScreenshot);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reading) return;
    if (!(isCall ? audio.hasAudio : pasting || shot.hasImage) || !content.trim()) {
      setError(true);
      return;
    }
    const recording = audio.file();
    const image = shot.file();
    onSubmit(
      isCall
        ? {
            type,
            content,
            hasScreenshot: false,
            audio: audio.info(content),
            file: recording ? { kind: "recording", blob: recording, name: recording.name || "recording" } : undefined,
          }
        : pasting
          ? { type, content, hasScreenshot: false }
          : {
              type,
              content,
              hasScreenshot: true,
              ocr: shot.info(content),
              file: image ? { kind: "screenshot", blob: image, name: "screenshot.png" } : undefined,
            },
    );
  }

  return (
    <form
      onSubmit={submit}
      // A pasted image (Ctrl+V / ⌘V) anywhere in the form becomes the screenshot.
      onPaste={(e) => {
        const image = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
        if (!image || isCall) return;
        e.preventDefault();
        setPasteText(false);
        void addScreenshot(image);
      }}
      className="flex flex-col gap-8"
      noValidate
    >
      {/* Field 1 — type */}
      <fieldset>
        <legend className="mb-2.5 text-sm font-bold text-grey-600">{t("field.type")}</legend>
        <div className="grid grid-cols-4 gap-1 rounded-[20px] bg-grey-100 p-1">
          {CHANNELS.map(({ type: value, icon: Icon }) => {
            const selected = value === type;
            return (
              <label
                key={value}
                className={cx(
                  "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl px-1 py-3 text-center text-[13px] font-bold leading-tight transition-all duration-200",
                  "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-light-blue",
                  selected ? "bg-white text-grey-900 shadow-tcs-sm" : "text-grey-600 hover:text-grey-900",
                )}
              >
                <input
                  type="radio"
                  name="submission_type"
                  value={value}
                  checked={selected}
                  onChange={() => changeType(value)}
                  className="sr-only"
                />
                <Icon aria-hidden className={cx("size-5", selected && "text-dark-blue")} strokeWidth={1.75} />
                {t(`type.${value}` as MessageKey)}
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Field 2 — a screenshot, or a recording for a phone call */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-bold text-grey-600">{t(isCall ? "field.audio" : pasting ? "field.text" : "field.screenshot")}</p>
          {!isCall && !shot.hasImage && (
            <button type="button" onClick={togglePasteText} className="text-sm font-bold text-dark-blue hover:underline">
              {t(pasting ? "paste.useScreenshot" : "paste.useText")}
            </button>
          )}
        </div>

        {isCall ? (
          <AudioField
            state={audio.state}
            onFile={addAudio}
            onRemove={removeAudio}
            content={content}
            onContent={(v) => {
              setContent(v);
              setError(false);
            }}
            error={error}
            errId={errId}
            textId={textId}
          />
        ) : pasting ? (
          <textarea
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              setError(false);
            }}
            rows={6}
            autoFocus
            aria-label={t("field.text")}
            aria-describedby={error ? errId : undefined}
            placeholder={t("paste.placeholder")}
            className={cx(
              "w-full rounded-[20px] border bg-grey-100/60 px-5 py-4 text-base font-light text-grey-900 transition-colors placeholder:text-grey-500",
              "focus:border-dark-blue focus:bg-white focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]",
              error ? "border-red" : "border-grey-200",
            )}
          />
        ) : "url" in shot.state ? (
          <div className="relative overflow-hidden rounded-[20px] bg-grey-100 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, never uploaded */}
            <img src={shot.state.url} alt={t("screenshot.alt")} className="mx-auto max-h-80 w-auto rounded-xl shadow-tcs-sm" />
            <button
              type="button"
              onClick={removeScreenshot}
              aria-label={t("screenshot.remove")}
              className="absolute right-4 top-4 inline-flex size-9 items-center justify-center rounded-full bg-white/95 text-grey-900 shadow-tcs-md transition-colors hover:bg-white"
            >
              <X aria-hidden className="size-5" />
            </button>
            {reading && (
              <div aria-live="polite" className="absolute inset-x-0 bottom-0 bg-white/90 px-4 py-2 text-sm font-bold text-dark-blue">
                {t("screenshot.readingShort", { percent: shot.state.kind === "working" ? shot.state.percent : 0 })}
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-grey-200">
                  <div
                    className="h-full bg-dark-blue transition-[width]"
                    style={{ width: `${shot.state.kind === "working" ? shot.state.percent : 0}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const image = e.dataTransfer.files[0];
              if (image) void addScreenshot(image);
            }}
            aria-describedby={error ? errId : undefined}
            className={cx(
              "group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-[20px] border border-dashed px-6 py-12 text-center transition-colors duration-200",
              "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-light-blue",
              dragging
                ? "border-dark-blue bg-bluegrey-1"
                : error
                  ? "border-red bg-danger-bg"
                  : "border-grey-300 bg-grey-100/60 hover:border-grey-400 hover:bg-grey-100",
            )}
          >
            <span className="inline-flex size-14 items-center justify-center rounded-full bg-tcs-yellow text-grey-900 transition-transform duration-200 group-hover:-translate-y-0.5">
              <ImageUp aria-hidden className="size-6" strokeWidth={1.75} />
            </span>
            <span className="font-bold text-grey-900">{t("screenshot.drop")}</span>
            <span className="-mt-2 flex items-center gap-1 text-sm text-grey-600">
              <Lock aria-hidden className="size-3.5" />
              {t("screenshot.dropHint")}
            </span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const image = e.target.files?.[0];
                e.target.value = ""; // allow choosing the same file again
                if (image) void addScreenshot(image);
              }}
            />
          </label>
        )}

        {!isCall && shot.state.kind === "notImage" && (
          <p role="alert" className="text-sm font-bold text-red">
            {t("screenshot.notImage")}
          </p>
        )}

        {/* The recognised text: folded away unless it needs the member's attention. */}
        {!isCall && shot.hasImage && !reading && (
          <details open={unreadable || lowConfidence || undefined} className="text-sm">
            <summary className="cursor-pointer text-grey-600 hover:text-grey-900">{t("screenshot.checkText")}</summary>
            {(unreadable || lowConfidence) && (
              <p className="mt-2 flex items-start gap-1.5 font-bold text-orange-text">
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                {t(unreadable ? "screenshot.typeIt" : "screenshot.lowConfidence")}
              </p>
            )}
            <label htmlFor={textId} className="sr-only">
              {t("screenshot.checkText")}
            </label>
            <textarea
              id={textId}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setError(false);
              }}
              rows={4}
              className="mt-2 w-full rounded-2xl border border-grey-200 bg-white px-4 py-3 text-base font-light text-grey-900 focus:border-dark-blue focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]"
            />
          </details>
        )}

        {error && (
          <p id={errId} role="alert" className="text-sm font-bold text-red">
            {isCall
              ? t(audio.hasAudio ? "audio.typeIt" : "check.emptyAudio")
              : pasting
                ? t("paste.empty")
                : t(shot.hasImage ? "screenshot.typeIt" : "check.empty")}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <button
          type="submit"
          disabled={busy || reading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-dark-blue px-7 py-4 text-lg font-bold text-white shadow-tcs-sm transition-colors duration-200 hover:bg-dark-blue-hover active:translate-y-px disabled:cursor-not-allowed disabled:bg-grey-200 disabled:text-grey-500 disabled:shadow-none"
        >
          {busy
            ? t("check.submitting")
            : reading
              ? t(isCall ? "audio.wait" : "check.waitForScreenshot")
              : t("check.submit")}
        </button>
        {busy && <CheckProgress />}
        {/* With a real backend the text leaves the device, so members must be told before checking. */}
        {apiMode === "backend" && (
          <p className="flex items-center justify-center gap-1.5 text-xs text-grey-600">
            <Lock aria-hidden className="size-3.5 shrink-0" />
            {t("privacy.backend")}
          </p>
        )}
      </div>

      {apiMode === "mock" && (
        <details className="text-center text-sm">
          <summary className="cursor-pointer text-grey-500 hover:text-grey-900">{t("examples.title")}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {DEMO_EXAMPLES.map((ex) => (
              <li key={ex.id}>
                <button
                  type="button"
                  onClick={() => applyExample(ex)}
                  className="w-full rounded-xl px-3 py-2 text-left text-grey-800 transition-colors hover:bg-grey-100"
                >
                  {ex.label}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </form>
  );
}

/** Field 2 for phone calls: a recording, sent to ElevenLabs (via /api/transcribe) to be turned into text. */
function AudioField({
  state,
  onFile,
  onRemove,
  content,
  onContent,
  error,
  errId,
  textId,
}: {
  state: AudioState;
  onFile: (f: File) => void;
  onRemove: () => void;
  content: string;
  onContent: (v: string) => void;
  error: boolean;
  errId: string;
  textId: string;
}) {
  const { t } = useI18n();
  const [dragging, setDragging] = useState(false);
  const failed = state.kind === "failed" || state.kind === "noText";

  return (
    <>
      {state.kind === "empty" || state.kind === "notAudio" ? (
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files[0];
            if (file) onFile(file);
          }}
          aria-describedby={error ? errId : undefined}
          className={cx(
            "group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-[20px] border border-dashed px-6 py-12 text-center transition-colors duration-200",
            "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-light-blue",
            dragging
              ? "border-dark-blue bg-bluegrey-1"
              : error
                ? "border-red bg-danger-bg"
                : "border-grey-300 bg-grey-100/60 hover:border-grey-400 hover:bg-grey-100",
          )}
        >
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-tcs-yellow text-grey-900 transition-transform duration-200 group-hover:-translate-y-0.5">
            <AudioLines aria-hidden className="size-6" strokeWidth={1.75} />
          </span>
          <span className="font-bold text-grey-900">{t("audio.drop")}</span>
          <input
            type="file"
            accept="audio/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // allow choosing the same file again
              if (file) onFile(file);
            }}
          />
        </label>
      ) : (
        <div className="flex items-center gap-3 rounded-[20px] bg-grey-100 px-4 py-3">
          {"url" in state ? (
            <audio controls src={state.url} className="h-10 min-w-0 flex-1" aria-label={state.name} />
          ) : (
            <p className="flex-1 text-sm text-grey-700">{t("audio.demo")}</p>
          )}
          <button
            type="button"
            onClick={onRemove}
            aria-label={t("audio.remove")}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-grey-900 shadow-tcs-sm hover:bg-grey-200"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
      )}

      <p className="flex items-start gap-1.5 text-xs text-grey-600">
        <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        {t("audio.note")}
      </p>

      {state.kind === "notAudio" && (
        <p role="alert" className="text-sm font-bold text-red">
          {t("audio.notAudio")}
        </p>
      )}
      {state.kind === "working" && (
        <p aria-live="polite" className="text-sm font-bold text-dark-blue">
          {t("audio.working")}
        </p>
      )}

      {/* What was heard: folded away unless it needs the member's attention. */}
      {state.kind !== "empty" && state.kind !== "notAudio" && state.kind !== "working" && (
        <details open={failed || undefined} className="text-sm">
          <summary className="cursor-pointer text-grey-600 hover:text-grey-900">{t("audio.checkText")}</summary>
          {failed && (
            <p className="mt-2 flex items-start gap-1.5 font-bold text-orange-text">
              <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t(state.kind === "failed" && state.notConfigured ? "audio.notConfigured" : "audio.typeIt")}
            </p>
          )}
          <label htmlFor={textId} className="sr-only">
            {t("audio.checkText")}
          </label>
          <textarea
            id={textId}
            value={content}
            onChange={(e) => onContent(e.target.value)}
            rows={4}
            className="mt-2 w-full rounded-2xl border border-grey-200 bg-white px-4 py-3 text-base font-light text-grey-900 focus:border-dark-blue focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]"
          />
        </details>
      )}
    </>
  );
}

/**
 * Shown while a check runs. The server reports no progress, so the bar eases towards 90% (fast at first,
 * then slower) and never claims to be done; the result replaces it.
 */
function CheckProgress() {
  const { t } = useI18n();
  const [percent, setPercent] = useState(4);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setPercent(4 + 86 * (1 - Math.exp(-(Date.now() - started) / 3500))), 120);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="flex flex-col items-center gap-2 pt-1" aria-live="polite">
      <div
        role="progressbar"
        aria-label={t("check.submitting")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        className="h-1.5 w-full overflow-hidden rounded-full bg-grey-100"
      >
        <div className="h-full rounded-full bg-dark-blue transition-[width] duration-200 ease-out" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-sm text-grey-600">{t("check.wait")}</p>
    </div>
  );
}
