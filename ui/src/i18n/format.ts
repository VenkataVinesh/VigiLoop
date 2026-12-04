export type Vars = Record<string, string | number>;

/** Replace {name} placeholders; unknown placeholders are left as-is (e.g. "Swiss {ai} Weeks"). */
export function format(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
