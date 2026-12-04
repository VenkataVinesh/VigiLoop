"use client";

import { useId, useRef, useState } from "react";
import {
  CircleAlert,
  CircleCheck,
  ImageIcon,
  Link2,
  Lock,
  Mail,
  MessageCircle,
  MessageSquareText,
  Phone,
  Search,
  ScanText,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import { apiMode } from "@/lib/api/client";
import type { ScreenshotOcr, SubmissionType } from "@/lib/api/types";
import { DEMO_EXAMPLES, type DemoExample } from "@/lib/demo/examples";
import { renderSyntheticScreenshot } from "@/lib/demo/syntheticScreenshot";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { Button, cx } from "../ui";
import { LOW_CONFIDENCE, useScreenshotOcr } from "./useScreenshotOcr";

export const SUBMISSION_TYPES: { type: SubmissionType; icon: LucideIcon }[] = [
  { type: "sms", icon: MessageSquareText },
  { type: "email", icon: Mail },
  { type: "whatsapp_paste", icon: MessageCircle },
  { type: "url", icon: Link2 },
  { type: "screenshot", icon: ImageIcon },
  { type: "call_description", icon: Phone },
];

export interface CheckFormValue {
  type: SubmissionType;
  content: string;
  hasScreenshot: boolean;
  /** How the screenshot's text was obtained (on-device OCR). */
  ocr?: ScreenshotOcr;
  allowAi: boolean;
  allowLookup: boolean;
}

export function CheckForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (v: CheckFormValue) => void;
}) {
  const { t } = useI18n();
  const [type, setType] = useState<SubmissionType>("sms");
  const [content, setContent] = useState("");
  const [showEmptyError, setShowEmptyError] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [allowAi, setAllowAi] = useState(false);
  const [allowLookup, setAllowLookup] = useState(false);
  const shot = useScreenshotOcr();
  /** Text last filled in from a screenshot, so a new screenshot replaces it instead of piling up. */
  const lastOcrText = useRef("");
  const textId = useId();
  const hintId = useId();
  const errId = useId();

  const hintKey: MessageKey =
    type === "url"
      ? "input.hint.url"
      : type === "call_description"
        ? "input.hint.call_description"
        : type === "screenshot"
          ? "input.hint.screenshot"
          : "input.hint.default";
  const reading = shot.state.kind === "working";

  async function addScreenshot(image: Blob) {
    setType("screenshot");
    const text = await shot.load(image);
    if (!text) return;
    const previous = lastOcrText.current;
    lastOcrText.current = text;
    // Fill the box, unless the member already typed something of their own: then add below it.
    setContent((c) => (!c.trim() || c === previous ? text : `${c}\n\n${text}`));
    setShowEmptyError(false);
  }

  function removeScreenshot() {
    shot.clear();
    // Clear the text only if it is still exactly what the screenshot gave (the member did not edit it).
    const previous = lastOcrText.current;
    lastOcrText.current = "";
    setContent((c) => (c === previous ? "" : c));
  }

  function applyExample(ex: DemoExample) {
    setShowEmptyError(false);
    if (ex.asScreenshot) {
      setContent("");
      lastOcrText.current = "";
      void renderSyntheticScreenshot(ex.content, ex.asScreenshot.sender).then(addScreenshot);
      return;
    }
    setType(ex.type);
    setContent(ex.content);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reading) return;
    if (!content.trim()) {
      setShowEmptyError(true);
      return;
    }
    const withShot = type === "screenshot" && shot.hasImage;
    onSubmit({ type, content, hasScreenshot: withShot, ocr: withShot ? shot.info(content) : undefined, allowAi, allowLookup });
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
      className="flex flex-col gap-8"
      noValidate
    >
      {/* Step 1 — submission type */}
      <fieldset>
        <legend className="mb-3 font-slab text-xl font-bold">{t("check.step1")}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {SUBMISSION_TYPES.map(({ type: value, icon: Icon }) => {
            const selected = value === type;
            return (
              <label
                key={value}
                className={cx(
                  "flex cursor-pointer items-center gap-3 rounded-tcs-lg border-2 px-4 py-3 font-bold transition-colors",
                  "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-light-blue",
                  selected ? "border-dark-blue bg-bluegrey-1 text-dark-blue" : "border-grey-200 bg-white hover:border-grey-400",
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
                <span
                  className={cx(
                    "inline-flex size-10 shrink-0 items-center justify-center rounded-full",
                    selected ? "bg-tcs-yellow text-grey-900" : "bg-grey-100 text-grey-700",
                  )}
                >
                  <Icon aria-hidden className="size-5" strokeWidth={1.75} />
                </span>
                {t(`type.${value}` as MessageKey)}
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Step 2 — content */}
      <div className="flex flex-col gap-3">
        <h2 className="font-slab text-xl font-bold">{t("check.step2")}</h2>

        {type === "screenshot" && (
          <div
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
            className={cx(
              "flex flex-col gap-3 rounded-tcs-lg border-2 border-dashed p-4 transition-colors",
              dragging ? "border-dark-blue bg-bluegrey-1" : "border-grey-400 bg-grey-100",
            )}
          >
            {"url" in shot.state ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, never uploaded */}
                <img
                  src={shot.state.url}
                  alt={t("screenshot.alt")}
                  className="max-h-72 w-fit rounded-tcs-md border border-grey-300 bg-white"
                />
                <div className="flex flex-col gap-3">
                  <ScreenshotStatus state={shot.state} />
                  <Button type="button" variant="ghost" icon={X} onClick={removeScreenshot} className="w-fit">
                    {t("screenshot.remove")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-tcs-md border border-dark-blue bg-white px-5 py-2.5 font-bold text-dark-blue hover:bg-bluegrey-1 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-light-blue">
                  <Upload aria-hidden className="size-5" />
                  {t("screenshot.choose")}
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
                <p className="text-sm text-grey-700">{t("screenshot.pasteHint")}</p>
                {shot.state.kind === "notImage" && (
                  <p role="alert" className="text-sm font-bold text-red">
                    {t("screenshot.notImage")}
                  </p>
                )}
              </div>
            )}
            <p className="flex items-center gap-2 text-sm text-grey-700">
              <Lock aria-hidden className="size-4 shrink-0" />
              {t("screenshot.note")}
            </p>
          </div>
        )}

        <label htmlFor={textId} className="font-bold">
          {t(`input.label.${type}` as MessageKey)}
        </label>
        <p id={hintId} className="-mt-2 text-sm text-grey-600">
          {t(hintKey)}
        </p>
        <textarea
          id={textId}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (showEmptyError) setShowEmptyError(false);
          }}
          rows={type === "url" ? 2 : 6}
          aria-describedby={cx(hintId, showEmptyError && errId) || undefined}
          aria-invalid={showEmptyError || undefined}
          className={cx(
            "w-full rounded-tcs-md border bg-white px-4 py-3 text-lg font-light text-grey-900 placeholder:text-grey-500",
            "focus:border-dark-blue focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]",
            showEmptyError ? "border-red" : "border-grey-300",
          )}
        />
        {showEmptyError && (
          <p id={errId} className="text-sm font-bold text-red">
            {t("check.empty")}
          </p>
        )}
      </div>

      {/* Privacy disclosure — always visible before submitting */}
      <div className="flex gap-3 rounded-tcs-md bg-bluegrey-1 p-4">
        <Lock aria-hidden className="mt-1 size-5 shrink-0 text-dark-blue" />
        <div>
          <p className="font-bold">{t("privacy.title")}</p>
          <p className="text-[0.95rem]">{apiMode === "mock" ? t("privacy.mock") : t("privacy.backend")}</p>
        </div>
      </div>

      {apiMode === "backend" && (
        <fieldset className="-mt-3 flex flex-col gap-3">
          <legend className="mb-2 font-bold">{t("consent.title")}</legend>
          <ConsentBox checked={allowAi} onChange={setAllowAi} label={t("consent.ai")} hint={t("consent.aiHint")} />
          <ConsentBox
            checked={allowLookup}
            onChange={setAllowLookup}
            label={t("consent.lookup")}
            hint={t("consent.lookupHint")}
          />
        </fieldset>
      )}

      <div>
        <Button type="submit" size="lg" icon={Search} disabled={busy || reading} className="w-full sm:w-auto">
          {busy ? t("check.submitting") : reading ? t("check.waitForScreenshot") : t("check.submit")}
        </Button>
      </div>

      <details className="rounded-tcs-lg border border-grey-200 bg-beige-1 p-4">
          <summary className="cursor-pointer font-bold">{t("examples.title")}</summary>
          <p className="mt-2 text-sm text-grey-700">{t("examples.hint")}</p>
          <ul className="mt-3 flex flex-col gap-2">
            {DEMO_EXAMPLES.map((ex) => (
              <li key={ex.id}>
                <button
                  type="button"
                  onClick={() => applyExample(ex)}
                  className="w-full rounded-tcs-md border border-grey-300 bg-white px-3 py-2 text-left text-sm hover:border-dark-blue"
                >
                  <span className="font-bold">{ex.label}</span>
                  {ex.afterApproval && <span className="ml-2 text-orange-text">· {t("examples.afterApproval")}</span>}
                </button>
              </li>
            ))}
          </ul>
        </details>
    </form>
  );
}

/** What happened while reading the screenshot. Announced politely to screen readers. */
function ScreenshotStatus({ state }: { state: ReturnType<typeof useScreenshotOcr>["state"] }) {
  const { t } = useI18n();
  let body: React.ReactNode = null;
  if (state.kind === "working") {
    const label =
      state.stage === "reading"
        ? t("screenshot.reading", { percent: state.percent })
        : t("screenshot.preparing", { percent: state.percent });
    body = (
      <div className="flex flex-col gap-2">
        <p className="flex items-center gap-2 font-bold text-dark-blue">
          <ScanText aria-hidden className="size-5 shrink-0 animate-pulse" />
          {label}
        </p>
        <div
          role="progressbar"
          aria-label={t("screenshot.progressLabel")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={state.percent}
          className="h-2 w-56 overflow-hidden rounded-full bg-grey-200"
        >
          <div className="h-full bg-dark-blue transition-[width]" style={{ width: `${state.percent}%` }} />
        </div>
      </div>
    );
  } else if (state.kind === "read") {
    body = (
      <>
        <p className="flex items-start gap-2 font-bold text-dark-blue">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
          {t("screenshot.read")}
        </p>
        {state.confidence < LOW_CONFIDENCE && (
          <p className="flex items-start gap-2 font-bold text-orange-text">
            <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
            {t("screenshot.lowConfidence")}
          </p>
        )}
      </>
    );
  } else if (state.kind === "noText" || state.kind === "failed") {
    body = (
      <p className="flex items-start gap-2 font-bold text-orange-text">
        <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
        {t(state.kind === "noText" ? "screenshot.noText" : "screenshot.failed")}
      </p>
    );
  }
  return (
    <div aria-live="polite" className="flex flex-col gap-2 text-[0.95rem]">
      {body}
    </div>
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
    <label className="flex cursor-pointer items-start gap-3 rounded-tcs-md border border-grey-300 bg-white p-4">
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
