import type { KeyInfo, LanguageCode } from "@/lib/api/types";
import { engineText, type EngineKey } from "@/lib/mock/engineText";
import { translateIn, type MessageKey } from "@/i18n/I18nProvider";

/** Official TCS contacts to verify with, from lib/reference/officialContacts.ts. */
const VERIFY_WEBSITE = "tcs.ch";
const VERIFY_WEBSITE_URL = "https://www.tcs.ch";
const VERIFY_PHONE = "0800 140 140";
const VERIFY_PHONE_TEL = "+41800140140";

/**
 * Logo shown in the email header. Recipients' mail programs must be able to load it: set
 * NEXT_PUBLIC_EMAIL_LOGO_URL to a public https URL once deployed. Without it the logo is embedded
 * in the email (works when pasted into Outlook or Apple Mail; Gmail often blocks embedded images).
 */
const LOGO_URL = process.env.NEXT_PUBLIC_EMAIL_LOGO_URL || "";
const LOGO_FILE = "/brand/tcs_logo_online_rgb_left_2024_220px.png";

interface Parts {
  subject: string;
  badge: string;
  greeting: string;
  intro: string;
  keyLabel: string;
  value: string;
  adviceTitle: string;
  advice: string[];
  /** Template with {website} and {phone} still in it, so the HTML version can turn them into links. */
  verifyTemplate: string;
  closing: string;
  signature: string;
}

/**
 * A formal member warning about one confirmed scam entry, in `lang` (TCS voice: formal Sie/vous/Lei,
 * reassuring, practical; institutional, so no slogan).
 */
function parts(item: KeyInfo, lang: LanguageCode): Parts {
  const t = (key: MessageKey, vars?: Record<string, string>) => translateIn(lang, key, vars);
  const engine = engineText(lang);
  // "a, b and c" in the email's language.
  const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${engine.t("join.and")} ${xs.at(-1)}`);
  // Email-specific channel words, e.g. "by email, WhatsApp and SMS".
  const channels = list(item.channels.map((c) => t(`email.channel.${c}` as MessageKey)));
  const categories = list(item.request_categories.map((c) => engine.t(`cat.${c}` as EngineKey)));
  const kind = t(item.type === "domain" ? "email.kind.domain" : "email.kind.phone");
  const intro = [channels ? t("email.intro", { channels }) : t("email.introNoChannel")];
  if (categories) intro.push(t("email.pattern", { categories }));

  return {
    subject: t("email.subject", { value: item.value }),
    badge: t("email.badge"),
    greeting: t("email.greeting"),
    intro: intro.join(" "),
    keyLabel: t("email.keyInfo", { kind }),
    value: item.value,
    adviceTitle: t("email.adviceTitle"),
    advice: [t("email.advice1"), t("email.advice2"), t("email.advice3")],
    verifyTemplate: t("email.verify"),
    closing: t("email.closing"),
    signature: t("email.signature"),
  };
}

/** Plain-text version: the fallback for mail programs that do not take formatted text. */
export function warningEmail(item: KeyInfo, lang: LanguageCode): { subject: string; body: string } {
  const p = parts(item, lang);
  const verify = p.verifyTemplate.replace("{website}", VERIFY_WEBSITE).replace("{phone}", VERIFY_PHONE);
  const body = [
    p.greeting,
    "",
    p.intro,
    "",
    p.keyLabel,
    p.value,
    "",
    p.adviceTitle,
    ...p.advice.map((a) => `– ${a}`),
    "",
    verify,
    "",
    p.closing,
    p.signature,
  ].join("\n");
  return { subject: p.subject, body };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// TCS colours (src/styles/tcs-tokens.css) and a font stack that falls back cleanly in mail programs.
const C = { yellow: "#FFEB00", ink: "#1A1A1A", grey: "#666666", line: "#E9E9E9", page: "#F4F4F4", red: "#CD0046", redBg: "#FBE1EA", blue: "#004C99", blueBg: "#E9F1F5" };
const FONT = "'Museo Sans', Arial, Helvetica, sans-serif";

/**
 * Formatted version: a card up to 600px wide (narrower on phones) with the TCS logo on a yellow band, the key information in its own
 * card, the advice and how to verify. Table layout and inline styles only, so Outlook (Word engine),
 * Apple Mail and Gmail can show it; Outlook drops the rounded corners.
 */
export function warningEmailHtml(item: KeyInfo, lang: LanguageCode, logoSrc: string): string {
  const p = parts(item, lang);
  const link = (href: string, text: string) => `<a href="${href}" style="color:${C.blue};font-weight:bold;text-decoration:underline;">${esc(text)}</a>`;
  const verify = esc(p.verifyTemplate)
    .replace("{website}", link(VERIFY_WEBSITE_URL, VERIFY_WEBSITE))
    .replace("{phone}", link(`tel:${VERIFY_PHONE_TEL}`, VERIFY_PHONE));
  const text = `font-family:${FONT};font-size:15px;line-height:1.55;color:${C.ink};`;
  const advice = p.advice
    .map(
      (a, i) => `<tr>
  <td width="28" valign="top" style="${text}padding:0 0 8px 0;"><span style="display:inline-block;width:20px;height:20px;line-height:20px;border-radius:10px;background:${C.yellow};color:${C.ink};font-size:12px;font-weight:bold;text-align:center;">${i + 1}</span></td>
  <td valign="top" style="${text}padding:0 0 8px 0;">${esc(a)}</td>
</tr>`,
    )
    .join("\n");

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#FFFFFF;border:1px solid ${C.line};border-radius:12px;overflow:hidden;">
  <tr><td style="background:${C.yellow};padding:20px 28px;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td valign="middle"><img src="${esc(logoSrc)}" width="56" height="56" alt="TCS" style="display:block;border:0;width:56px;height:56px;"></td>
      <td valign="middle" style="padding-left:16px;font-family:${FONT};font-size:20px;font-weight:bold;color:${C.ink};">${esc(p.badge)}</td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:28px 28px 4px 28px;">
    <p style="${text}margin:0 0 16px 0;">${esc(p.greeting)}</p>
    <p style="${text}margin:0 0 20px 0;">${esc(p.intro)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.redBg};border-radius:12px;">
      <tr><td style="padding:16px 20px;">
        <p style="font-family:${FONT};font-size:13px;line-height:1.4;color:${C.ink};margin:0 0 6px 0;">${esc(p.keyLabel)}</p>
        <p style="font-family:${FONT};font-size:22px;line-height:1.3;font-weight:bold;color:${C.red};margin:0;word-break:break-all;">${esc(p.value)}</p>
      </td></tr>
    </table>
    <p style="${text}font-weight:bold;margin:24px 0 10px 0;">${esc(p.adviceTitle)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${advice}
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.blueBg};border-radius:12px;margin-top:16px;">
      <tr><td style="${text}padding:16px 20px;">${verify}</td></tr>
    </table>
    <p style="${text}margin:24px 0 24px 0;">${esc(p.closing)}<br><strong>${esc(p.signature)}</strong></p>
  </td></tr>
</table>
</td></tr>
</table>`;
}

let logoPromise: Promise<string> | null = null;
/** The configured public logo URL, or the logo embedded as a data URL (loaded once). */
export function emailLogoSrc(): Promise<string> {
  if (LOGO_URL) return Promise.resolve(LOGO_URL);
  logoPromise ??= fetch(LOGO_FILE)
    .then((r) => r.blob())
    .then(
      (b) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(b);
        }),
    );
  return logoPromise;
}

/** Copy formatted HTML with a plain-text fallback; plain text only where rich copy is unavailable. */
export async function copyRich(html: string, text: string): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      return true;
    }
  } catch {
    // fall through to plain text
  }
  return copyText(text);
}

/** Copy text; falls back to a hidden textarea where the Clipboard API is unavailable. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
