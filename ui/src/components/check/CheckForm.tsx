"use client";

import { useId, useRef, useState } from "react";
import { CircleAlert, ImageUp, Lock, Mail, MessageCircle, MessageSquareText, Phone, X, type LucideIcon } from "lucide-react";
import { apiMode } from "@/lib/api/client";
import type { ScreenshotOcr, SubmissionType } from "@/lib/api/types";
import { DEMO_EXAMPLES, type DemoExample } from "@/lib/demo/examples";
import { renderSyntheticScreenshot } from "@/lib/demo/syntheticScreenshot";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { Button, cx } from "../ui";
import { LOW_CONFIDENCE, useScreenshotOcr } from "./useScreenshotOcr";

/** Field 1: where the message came from. Field 2 is always a screenshot of it. */
export const CHANNELS: { type: SubmissionType; icon: LucideIcon }[] = [
  { type: "sms", icon: MessageSquareText },
  { type: "email", icon: Mail },
  { type: "whatsapp_paste", icon: MessageCircle },
  { type: "call_description", icon: Phone },
];

export interface CheckFormValue {
  type: SubmissionType;
  /** Text read from the screenshot on this device, as checked (and maybe corrected) by the member. */
  content: string;
  hasScreenshot: boolean;
  /** How the screenshot's text was obtained (on-device OCR). */
  ocr?: ScreenshotOcr;
}

export function CheckForm({ busy, onSubmit }: { busy: boolean; onSubmit: (v: CheckFormValue) => void }) {
  const { t } = useI18n();
  const [type, setType] = useState<SubmissionType>("sms");
  const [content, setContent] = useState("");
  const [error, setError] = useState(false);
  const [dragging, setDragging] = useState(false);
  const shot = useScreenshotOcr();
  /** Text last filled in from a screenshot, so a new screenshot replaces it. */
  const lastOcrText = useRef("");
  const textId = useId();
  const errId = useId();

  const reading = shot.state.kind === "working";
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

  function removeScreenshot() {
    shot.clear();
    lastOcrText.current = "";
    setContent("");
  }

  function applyExample(ex: DemoExample) {
    setType(CHANNELS.some((c) => c.type === ex.type) ? ex.type : "sms");
    setContent("");
    lastOcrText.current = "";
    void renderSyntheticScreenshot(ex.content, ex.asScreenshot?.sender ?? ex.sender ?? "Unknown").then(addScreenshot);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reading) return;
    if (!shot.hasImage || !content.trim()) {
      setError(true);
      return;
    }
    onSubmit({ type, content, hasScreenshot: true, ocr: shot.info(content) });
  }

  return (
    <form
      onSubmit={submit}
      // A pasted image (Ctrl+V / ⌘V) anywhere in the form becomes the screenshot.
      onPaste={(e) => {
        const image = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
        if (!image) return;
        e.preventDefault();
        void addScreenshot(image);
      }}
      className="flex flex-col gap-7"
      noValidate
    >
      {/* Field 1 — type */}
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-grey-700">{t("field.type")}</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CHANNELS.map(({ type: value, icon: Icon }) => {
            const selected = value === type;
            return (
              <label
                key={value}
                className={cx(
                  "flex cursor-pointer items-center justify-center gap-2 rounded-tcs-lg border px-3 py-2.5 font-bold transition-colors",
                  "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-light-blue",
                  selected ? "border-grey-900 bg-grey-900 text-white" : "border-grey-300 bg-white text-grey-800 hover:border-grey-500",
                )}
              >
                <input
                  type="radio"
                  name="submission_type"
                  value={value}
                  checked={selected}
                  onChange={() => setType(value)}
                  className="sr-only"
                />
                <Icon aria-hidden className="size-4" strokeWidth={2} />
                {t(`type.${value}` as MessageKey)}
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Field 2 — screenshot */}
      <div className="flex flex-col gap-2">
        <p className="text-sm font-bold text-grey-700">{t("field.screenshot")}</p>

        {"url" in shot.state ? (
          <div className="relative overflow-hidden rounded-tcs-lg border border-grey-300 bg-grey-100">
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, never uploaded */}
            <img src={shot.state.url} alt={t("screenshot.alt")} className="mx-auto max-h-80 w-auto" />
            <button
              type="button"
              onClick={removeScreenshot}
              aria-label={t("screenshot.remove")}
              className="absolute right-2 top-2 inline-flex size-9 items-center justify-center rounded-full bg-white/90 text-grey-900 shadow-tcs-sm hover:bg-white"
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
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-tcs-lg border-2 border-dashed px-4 py-10 text-center transition-colors",
              "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-light-blue",
              dragging ? "border-dark-blue bg-bluegrey-1" : error ? "border-red bg-danger-bg" : "border-grey-300 hover:border-grey-500",
            )}
          >
            <ImageUp aria-hidden className="size-8 text-grey-600" strokeWidth={1.5} />
            <span className="font-bold text-grey-900">{t("screenshot.drop")}</span>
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

        {shot.state.kind === "notImage" && (
          <p role="alert" className="text-sm font-bold text-red">
            {t("screenshot.notImage")}
          </p>
        )}

        {/* The recognised text: folded away unless it needs the member's attention. */}
        {shot.hasImage && !reading && (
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
              className="mt-2 w-full rounded-tcs-md border border-grey-300 bg-white px-3 py-2 text-base font-light text-grey-900 focus:border-dark-blue focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]"
            />
          </details>
        )}

        {error && (
          <p id={errId} role="alert" className="text-sm font-bold text-red">
            {shot.hasImage ? t("screenshot.typeIt") : t("check.empty")}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg" disabled={busy || reading} className="w-full">
          {busy ? t("check.submitting") : reading ? t("check.waitForScreenshot") : t("check.submit")}
        </Button>
        {/* With a real backend the text leaves the device, so members must be told before checking. */}
        {apiMode === "backend" && (
          <p className="flex items-center justify-center gap-1.5 text-xs text-grey-600">
            <Lock aria-hidden className="size-3.5 shrink-0" />
            {t("privacy.backend")}
          </p>
        )}
      </div>

      {apiMode === "mock" && (
        <details className="text-sm">
          <summary className="cursor-pointer text-grey-600 hover:text-grey-900">{t("examples.title")}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {DEMO_EXAMPLES.map((ex) => (
              <li key={ex.id}>
                <button
                  type="button"
                  onClick={() => applyExample(ex)}
                  className="w-full rounded-tcs-md px-2 py-1.5 text-left text-grey-800 hover:bg-grey-100"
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
