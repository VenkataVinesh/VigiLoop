"use client";

import { useId, useRef, useState } from "react";
import { ImageUp, Link2, Lock, Mail, MessageCircle, MessageSquareText, Phone, X, type LucideIcon } from "lucide-react";
import { apiMode } from "@/lib/api/client";
import type { ScreenshotOcr, SubmissionType } from "@/lib/api/types";
import { DEMO_EXAMPLES, type DemoExample } from "@/lib/demo/examples";
import { renderSyntheticScreenshot } from "@/lib/demo/syntheticScreenshot";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { Button, cx } from "../ui";
import { LOW_CONFIDENCE, useScreenshotOcr } from "./useScreenshotOcr";

const CHANNELS: { type: SubmissionType; icon: LucideIcon }[] = [
  { type: "sms", icon: MessageSquareText },
  { type: "email", icon: Mail },
  { type: "whatsapp_paste", icon: MessageCircle },
  { type: "call_description", icon: Phone },
  { type: "url", icon: Link2 },
];

export interface CheckFormValue {
  type: SubmissionType;
  /** Typed or pasted text, or the text read from the screenshot on this device (maybe corrected). */
  content: string;
  hasScreenshot: boolean;
  /** How the screenshot's text was obtained (on-device OCR). */
  ocr?: ScreenshotOcr;
  allowAi: boolean;
  allowLookup: boolean;
}

const fieldClass =
  "w-full rounded-tcs-md border bg-white px-3 py-2 text-base font-light text-grey-900 focus:border-dark-blue focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]";

export function CheckForm({ busy, onSubmit }: { busy: boolean; onSubmit: (v: CheckFormValue) => void }) {
  const { t } = useI18n();
  const [type, setType] = useState<SubmissionType>("sms");
  const [content, setContent] = useState("");
  const [error, setError] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [allowAi, setAllowAi] = useState(false);
  const [allowLookup, setAllowLookup] = useState(false);
  const shot = useScreenshotOcr();
  /** Text last filled in from a screenshot, so a new screenshot replaces it. */
  const lastOcrText = useRef("");
  const textId = useId();
  const errId = useId();

  const reading = shot.state.kind === "working";
  const unreadable = shot.state.kind === "noText" || shot.state.kind === "failed";
  const lowConfidence = shot.state.kind === "read" && shot.state.confidence < LOW_CONFIDENCE;
  /** A phone call or a bare link has nothing to take a picture of. */
  const allowsScreenshot = type !== "call_description" && type !== "url";

  async function addScreenshot(image: Blob) {
    setError(false);
    const text = await shot.load(image);
    const previous = lastOcrText.current;
    lastOcrText.current = text ?? "";
    // Replace text that came from the previous screenshot; keep anything the member typed.
    setContent((c) => (!c.trim() || c === previous ? (text ?? "") : c));
  }

  function removeScreenshot() {
    const fromShot = lastOcrText.current;
    shot.clear();
    lastOcrText.current = "";
    setContent((c) => (c === fromShot ? "" : c));
  }

  function chooseType(next: SubmissionType) {
    setType(next);
    if ((next === "call_description" || next === "url") && shot.hasImage) removeScreenshot();
  }

  function applyExample(ex: DemoExample) {
    shot.clear();
    lastOcrText.current = "";
    setError(false);
    setType(CHANNELS.some((c) => c.type === ex.type) ? ex.type : "sms");
    if (ex.asScreenshot) {
      setContent("");
      void renderSyntheticScreenshot(ex.content, ex.asScreenshot.sender).then(addScreenshot);
    } else {
      setContent(ex.content);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reading) return;
    if (!content.trim()) {
      setError(true);
      document.getElementById(textId)?.focus();
      return;
    }
    const withShot = shot.hasImage;
    onSubmit({ type, content, hasScreenshot: withShot, ocr: withShot ? shot.info(content) : undefined, allowAi, allowLookup });
  }

  return (
    <form
      onSubmit={submit}
      // A pasted image (Ctrl+V / ⌘V) anywhere in the form becomes the screenshot.
      onPaste={(e) => {
        const image = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
        if (!image || !allowsScreenshot) return;
        e.preventDefault();
        void addScreenshot(image);
      }}
      onDragOver={(e) => {
        if (!allowsScreenshot) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        if (!allowsScreenshot) return;
        e.preventDefault();
        setDragging(false);
        const image = e.dataTransfer.files[0];
        if (image) void addScreenshot(image);
      }}
      className="flex flex-col gap-6"
      noValidate
    >
      <fieldset>
        <legend className="mb-2 font-bold text-grey-800">{t("field.type")}</legend>
        <div className="flex flex-wrap gap-1.5">
          {CHANNELS.map(({ type: value, icon: Icon }) => {
            const selected = value === type;
            return (
              <label
                key={value}
                className={cx(
                  "flex min-h-11 flex-auto cursor-pointer items-center justify-center gap-2 rounded-tcs-lg border px-2.5 py-2 font-bold transition-colors",
                  "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-light-blue",
                  selected ? "border-grey-900 bg-grey-900 text-white" : "border-grey-300 bg-white text-grey-800 hover:border-grey-500",
                )}
              >
                <input
                  type="radio"
                  name="submission_type"
                  value={value}
                  checked={selected}
                  onChange={() => chooseType(value)}
                  className="sr-only"
                />
                <Icon aria-hidden className="size-4" strokeWidth={2} />
                {t(`type.${value}` as MessageKey)}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor={textId} className="font-bold text-grey-800">
          {t(shot.hasImage ? "input.label.screenshot" : (`input.label.${type}` as MessageKey))}
        </label>

        {"url" in shot.state && (
          <div className="relative overflow-hidden rounded-tcs-lg border border-grey-300 bg-grey-100">
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, never uploaded */}
            <img src={shot.state.url} alt={t("screenshot.alt")} className="mx-auto max-h-64 w-auto" />
            <button
              type="button"
              onClick={removeScreenshot}
              aria-label={t("screenshot.remove")}
              className="absolute right-2 top-2 inline-flex size-11 items-center justify-center rounded-full bg-white/90 text-grey-900 shadow-tcs-sm hover:bg-white"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
        )}

        <div aria-live="polite" className="text-sm font-bold">
          {shot.state.kind === "working" && (
            <div className="text-dark-blue">
              {t("screenshot.readingShort", { percent: shot.state.percent })}
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-grey-200">
                <div className="h-full bg-dark-blue transition-[width]" style={{ width: `${shot.state.percent}%` }} />
              </div>
            </div>
          )}
          {(unreadable || lowConfidence) && (
            <p className="text-orange-text">{t(unreadable ? "screenshot.typeIt" : "screenshot.lowConfidence")}</p>
          )}
          {shot.state.kind === "notImage" && <p className="text-red">{t("screenshot.notImage")}</p>}
        </div>

        <textarea
          id={textId}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            setError(false);
          }}
          rows={type === "url" ? 2 : 5}
          aria-invalid={error || undefined}
          aria-describedby={error ? errId : undefined}
          className={cx(fieldClass, error ? "border-red" : dragging ? "border-dark-blue bg-bluegrey-1" : "border-grey-300")}
        />
        {error && (
          <p id={errId} role="alert" className="text-sm font-bold text-red">
            {t("check.empty")}
          </p>
        )}

        {allowsScreenshot && !shot.hasImage && (
          <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-tcs-lg border-2 border-dashed border-grey-300 px-4 py-3 text-center font-bold text-grey-800 hover:border-grey-500 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-light-blue">
            <ImageUp aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
            {t("screenshot.drop")}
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
        {shot.hasImage && <p className="text-xs text-grey-600">{t("screenshot.note")}</p>}
      </div>

      {/* With a real backend the text leaves the device: say so, and ask before anything further. */}
      {apiMode === "backend" && (
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{t("consent.title")}</legend>
          <ConsentBox checked={allowAi} onChange={setAllowAi} label={t("consent.ai")} hint={t("consent.aiHint")} />
          <details>
            <summary className="cursor-pointer py-1.5 text-sm text-grey-700 hover:text-grey-900">{t("consent.title")}</summary>
            <div className="mt-2">
              <ConsentBox checked={allowLookup} onChange={setAllowLookup} label={t("consent.lookup")} hint={t("consent.lookupHint")} />
            </div>
          </details>
        </fieldset>
      )}

      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg" disabled={busy || reading} className="w-full">
          {busy ? t("check.submitting") : reading ? t("check.waitForScreenshot") : t("check.submit")}
        </Button>
        <p className="flex items-start justify-center gap-1.5 text-xs text-grey-600">
          <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {t(apiMode === "mock" ? "privacy.mock" : "privacy.backend")}
        </p>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer py-1.5 text-grey-600 hover:text-grey-900">{t("examples.title")}</summary>
        <p className="mt-2 text-grey-600">{t("examples.hint")}</p>
        <ul className="mt-2 flex flex-col gap-1">
          {DEMO_EXAMPLES.map((ex) => (
            <li key={ex.id}>
              <button
                type="button"
                onClick={() => applyExample(ex)}
                className="w-full rounded-tcs-md px-2 py-2 text-left text-grey-800 hover:bg-grey-100"
              >
                {ex.label}
                {ex.afterApproval && <span className="text-grey-600"> · {t("examples.afterApproval")}</span>}
              </button>
            </li>
          ))}
        </ul>
      </details>
    </form>
  );
}

function ConsentBox({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-tcs-md border border-grey-300 bg-white p-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-5 shrink-0 accent-dark-blue"
      />
      <span>
        <span className="block font-bold">{label}</span>
        <span className="block text-sm text-grey-700">{hint}</span>
      </span>
    </label>
  );
}
