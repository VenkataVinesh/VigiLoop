"use client";

import { useId, useState } from "react";
import { Check, TriangleAlert, Users } from "lucide-react";
import { dataChanged, rehearse } from "@/lib/api/client";
import type { PersonaAction, Rehearsal as Result } from "@/lib/api/types";
import { useI18n, type MessageKey } from "@/i18n/I18nProvider";
import { useErrorText } from "@/i18n/errorText";
import { Badge, Button, Notice, type Tone } from "./ui";

const ACTIONS: PersonaAction[] = ["comply", "engage", "check", "ignore"];
const ACTION_TONE: Record<PersonaAction, Tone> = { comply: "red", engage: "orange", check: "blue", ignore: "green" };
const PRIORITY_TONE: Record<Result["priority"], Tone> = { high: "red", medium: "orange", low: "green" };

/** Synthetic personas react to a candidate campaign so the analyst can judge it. Publishes nothing. */
export function Rehearsal({
  campaignId,
  draft,
  onUseWording,
}: {
  campaignId: string;
  /** The analyst's own wording, or null when the form still holds the template. */
  draft: { title: string; advice: string } | null;
  onUseWording: (wording: { title: string; advice: string }) => void;
}) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const sampleId = useId();
  const [sample, setSample] = useState("");
  const [lookup, setLookup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<unknown>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      setResult(await rehearse(campaignId, { sample, allow_domain_lookup: lookup, warning: draft }));
      dataChanged(); // the queue order depends on the latest rehearsal
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const action = (a: PersonaAction) => t(`rehearsal.action.${a}` as MessageKey);

  return (
    <div className="flex flex-col gap-3 rounded-tcs-lg border border-grey-200 p-4">
      <h3 className="font-sans text-base font-bold">{t("rehearsal.title")}</h3>
      <p className="text-sm text-grey-700">{t("rehearsal.intro")}</p>

      <label htmlFor={sampleId} className="text-sm font-bold">
        {t("rehearsal.sample")}
      </label>
      <textarea
        id={sampleId}
        value={sample}
        onChange={(e) => setSample(e.target.value)}
        rows={2}
        maxLength={20000}
        className="w-full rounded-tcs-md border border-grey-300 bg-white px-3 py-2 text-base font-light focus:border-dark-blue focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]"
      />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={lookup} onChange={(e) => setLookup(e.target.checked)} className="mt-1 size-4" />
        {t("rehearsal.lookup")}
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" icon={Users} disabled={busy} onClick={run}>
          {t("rehearsal.run")}
        </Button>
        <span aria-live="polite" className="text-sm text-grey-700">
          {busy && t("rehearsal.running")}
        </span>
      </div>
      {error != null && (
        <p role="alert" className="text-sm font-bold text-red">
          {errorText(error)}
        </p>
      )}

      {result && !busy && (
        <div className="flex flex-col gap-4 border-t border-grey-200 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={PRIORITY_TONE[result.priority]}>{t(`rehearsal.priority.${result.priority}` as MessageKey)}</Badge>
            <p className="text-lg font-bold">
              {t("rehearsal.headline", { risk: result.at_risk, total: result.answered })}
            </p>
          </div>
          {result.warning && result.control_at_risk !== null && (
            <p className="text-sm">
              {t("rehearsal.after", { left: result.still_at_risk, control: result.control_at_risk })}
            </p>
          )}
          <p className="text-sm text-grey-600">{t("rehearsal.rule")}</p>

          <ul className="flex flex-wrap gap-2">
            {ACTIONS.map((a) => (
              <li key={a}>
                <Badge tone={ACTION_TONE[a]}>
                  {action(a)}: {result.counts[a]}
                </Badge>
              </li>
            ))}
          </ul>
          <p className="text-sm">
            <span className="font-bold">{t("rehearsal.byAge")} </span>
            {result.age_bands.map((b) => `${b.band}: ${b.at_risk}/${b.answered}`).join(" · ")}
          </p>

          {result.published_overlap.length > 0 && (
            <Notice tone="info" icon={TriangleAlert}>
              {t("rehearsal.overlap", { titles: result.published_overlap.join("; ") })}
            </Notice>
          )}
          {result.address_findings.length > 0 && (
            <ul className="list-disc pl-6 text-sm">
              {result.address_findings.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}

          <div>
            <h4 className="font-sans text-sm font-bold">{t("rehearsal.steps")}</h4>
            <ol className="mt-1 list-decimal pl-6 text-sm text-grey-700">
              {result.steps.map((s) => (
                <li key={s.id}>
                  {t(`rehearsal.step.${s.id}` as MessageKey, { count: s.count ?? s.answered ?? s.remaining ?? 0 })}
                  {s.status !== "done" && ` (${t(`rehearsal.status.${s.status}` as MessageKey)})`}
                </li>
              ))}
            </ol>
          </div>

          {result.warning && (
            <div className="flex flex-col gap-2 rounded-tcs-md bg-beige-1 p-3">
              <p className="text-sm font-bold">{t(`rehearsal.wording.${result.warning.source}` as MessageKey)}</p>
              <p className="font-bold">{result.warning.title}</p>
              <p>{result.warning.advice}</p>
              <div>
                <Button
                  variant="secondary"
                  icon={Check}
                  onClick={() => onUseWording({ title: result.warning!.title, advice: result.warning!.advice })}
                >
                  {t("rehearsal.use")}
                </Button>
              </div>
            </div>
          )}

          <details>
            <summary className="cursor-pointer text-sm font-bold text-dark-blue">
              {t("rehearsal.people", { count: result.personas.length })}
            </summary>
            <ul className="mt-3 flex flex-col gap-3">
              {result.personas.map((p) => (
                <li key={p.id} className="text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={ACTION_TONE[p.action]}>{action(p.action)}</Badge>
                    {p.after_warning && (
                      <span>
                        → <Badge tone={ACTION_TONE[p.after_warning]}>{action(p.after_warning)}</Badge>
                      </span>
                    )}
                    <span className="font-bold">{p.age_band}</span>
                    <span>{p.profile}</span>
                  </div>
                  <p className="text-grey-600">{p.reason}</p>
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}
