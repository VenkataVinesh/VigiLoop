"use client";

import { useI18n, type MessageKey } from "@/i18n/I18nProvider";

export function SortSelect<T extends string>({
  label,
  prefix,
  options,
  value,
  onChange,
}: {
  label: MessageKey;
  /** Message key prefix of the option labels. */
  prefix: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { t } = useI18n();
  return (
    <label className="flex items-center gap-2 text-sm font-bold">
      {t(label)}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="rounded-tcs-md border border-grey-300 bg-white px-3 py-2 font-light focus:border-dark-blue focus:outline-none focus:ring-3 focus:ring-[rgba(32,99,166,0.4)]"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {t(`${prefix}.${option}` as MessageKey)}
          </option>
        ))}
      </select>
    </label>
  );
}
