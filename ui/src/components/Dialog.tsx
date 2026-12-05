"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";

/**
 * Modal dialog on the native <dialog> element: focus moves in and back, Esc closes, the page behind is
 * inert. TCS style: white surface, 20px radius, soft large shadow, light dim behind (no frosted glass).
 */
export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      // A click on the dimmed area outside the panel closes it.
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto max-h-[90vh] w-[min(92vw,600px)] overflow-hidden rounded-[20px] bg-white p-0 text-grey-900 shadow-tcs-lg backdrop:bg-grey-900/40 open:animate-[dialog-in_200ms_ease-out]"
    >
      <div className="flex max-h-[90vh] flex-col">
        <header className="flex items-start justify-between gap-4 px-6 pb-2 pt-6">
          <div className="min-w-0">
            <h2 id={titleId} className="font-sans text-xl font-bold">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-sm text-grey-600">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-grey-100 text-grey-700 transition-colors hover:bg-grey-200"
          >
            <X aria-hidden className="size-5" />
          </button>
        </header>
        <div className="overflow-y-auto px-6 pb-6 pt-3">{children}</div>
      </div>
    </dialog>
  );
}
