"use client";

import { useEffect, useState } from "react";
import { CircleCheck, Square, UserRound, Volume2 } from "lucide-react";
import type { LanguageCode } from "@/lib/api/types";
import { useI18n } from "@/i18n/I18nProvider";
import { Button } from "../ui";

const SPEECH_LANG: Record<LanguageCode, string> = { en: "en-GB", de: "de-CH", fr: "fr-CH", it: "it-CH" };

/**
 * Two helps for members who would rather listen, or who want a second opinion:
 * the browser reads the result aloud, or passes the result (never the message) to someone they trust.
 */
export function ResultActions({ verdictLabel, nextAction, reasons }: { verdictLabel: string; nextAction: string; reasons: string[] }) {
  const { t, lang } = useI18n();
  const [speaking, setSpeaking] = useState(false);
  const [asked, setAsked] = useState(false);
  // Only ever rendered after a check, in the browser.
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  function toggleSpeech() {
    window.speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    const u = new SpeechSynthesisUtterance([verdictLabel, nextAction, ...reasons].join(". "));
    u.lang = SPEECH_LANG[lang];
    u.rate = 0.9;
    u.onend = u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  }

  async function askSomeone() {
    const text = t("trust.message", { verdict: verdictLabel, action: nextAction });
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setAsked(true);
      }
    } catch {
      // The member closed the share sheet, or the browser refused the clipboard: nothing was sent.
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {canSpeak && (
          <Button variant="secondary" icon={speaking ? Square : Volume2} onClick={toggleSpeech} className="flex-auto">
            {t(speaking ? "speak.stop" : "speak.start")}
          </Button>
        )}
        <Button variant="secondary" icon={UserRound} onClick={askSomeone} className="flex-auto">
          {t("trust.button")}
        </Button>
      </div>
      {asked && (
        <p role="status" className="flex items-center gap-1.5 text-sm font-bold text-dark-blue">
          <CircleCheck aria-hidden className="size-4" /> {t("trust.copied")}
        </p>
      )}
    </div>
  );
}
