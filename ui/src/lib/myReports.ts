/** Ids of reports shared from this browser, so the member can see what became of them. Nothing else is kept. */
const KEY = "vigiloop.myReports";

export function myReportIds(): string[] {
  try {
    const ids: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function rememberReport(id: string) {
  window.localStorage.setItem(KEY, JSON.stringify([id, ...myReportIds().filter((x) => x !== id)].slice(0, 5)));
}
