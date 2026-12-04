"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { onDataChange } from "@/lib/api/client";
import type { LanguageCode } from "@/lib/api/types";

type LoadState<T> = { status: "loading" } | { status: "ready"; data: T } | { status: "error"; error: unknown };

/** Load data from the API, and reload whenever demo data changes (e.g. a decision in another tab). */
export function useApiData<T>(fetcher: () => Promise<T>) {
  const [state, setState] = useState<LoadState<T>>({ status: "loading" });

  // Only the newest request may answer: switching language quickly must not leave an older reply on screen.
  const latest = useRef(0);

  const reload = useCallback(() => {
    const request = ++latest.current;
    fetcher().then(
      (data) => request === latest.current && setState({ status: "ready", data }),
      (error: unknown) => request === latest.current && setState({ status: "error", error }),
    );
  }, [fetcher]);

  useEffect(() => {
    reload();
    return onDataChange(reload);
  }, [reload]);

  return { state, reload };
}

const LOCALE: Record<LanguageCode, string> = { en: "en-CH", de: "de-CH", fr: "fr-CH", it: "it-CH" };

export function formatDateTime(iso: string, lang: LanguageCode) {
  return new Intl.DateTimeFormat(LOCALE[lang], { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}
