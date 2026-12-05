#!/usr/bin/env node
/**
 * Runs real phishing samples through the Verdict Engine (the running app, server mode) and reports
 * how each one is judged and which step decided.
 *
 * SAFETY: the samples are genuine phishing. They are parsed as DATA only: links are collected as text
 * and never opened or fetched, attachments are ignored (never saved or executed), HTML is never
 * rendered. Output names samples by file id and prints domains defanged (example[.]com).
 *
 * Usage: node scripts/eval-phish.mjs <samples dir> [--base http://localhost:3000] [--out results.json] [--share]
 *   --no-semantic  database and key information only (no Claude, no rules stand-in)
 *   --verbose      also print the reasons for each verdict (defanged)
 *   --share  also share each sample as a community report (as if the member agreed), so the staff portal
 *            can confirm repeated key information as scam. Only minimized fields are stored.
 *   <samples dir> may contain .eml files and .png/.jpg screenshots (read with on-device OCR).
 */
import fs from "node:fs";
import path from "node:path";
import { simpleParser } from "mailparser";
import { createWorker } from "tesseract.js";

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith("--"));
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
if (!dir) {
  console.error("Usage: node scripts/eval-phish.mjs <samples dir> [--base URL] [--out file.json]");
  process.exit(1);
}
const BASE = opt("base", "http://localhost:3000");
const OUT = opt("out", "");
const SHARE = args.includes("--share");
const SEMANTIC = !args.includes("--no-semantic");

// Only dots inside names (example.com -> example[.]com), not at the end of sentences.
const defang = (s) => s.replace(/(\w)\.(?=\w)/g, "$1[.]");

/** HTML -> plain text without rendering anything; hrefs are kept as text so their domains can be judged. */
function htmlToText(html) {
  const hrefs = [...html.matchAll(/href\s*=\s*["']?(https?:\/\/[^"'\s>]+)/gi)].map((m) => m[1]);
  const text = html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n");
  return { text: text.trim(), hrefs: [...new Set(hrefs)] };
}

async function emailText(file) {
  const mail = await simpleParser(fs.readFileSync(file), { skipImageLinks: true, skipTextToHtml: true });
  let body = mail.text ?? "";
  let hrefs = [];
  if (mail.html) {
    const h = htmlToText(mail.html);
    if (!body.trim()) body = h.text;
    hrefs = h.hrefs;
  }
  const from = mail.from?.value?.map((a) => `${a.name ?? ""} <${a.address ?? ""}>`).join(", ") ?? "";
  return [`From: ${from}`, `Subject: ${mail.subject ?? ""}`, "", body, hrefs.length ? `\nLinks: ${hrefs.join(" ")}` : ""].join("\n");
}

let worker;
async function imageText(file) {
  worker ??= await createWorker(["eng", "deu", "fra", "ita"], 1, {
    langPath: path.resolve("public/ocr/lang"),
    gzip: true,
    cacheMethod: "none",
  });
  const { data } = await worker.recognize(file);
  return data.text;
}

async function check(content, type) {
  const res = await fetch(`${BASE}/api/v1/analyses${SEMANTIC ? "" : "?semantic=off"}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ submission_type: type, content, language: "en" }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  const result = await res.json();
  if (SHARE) {
    const shared = await fetch(`${BASE}/api/v1/reports`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ analysis_id: result.analysis_id, consent: { share_minimized_report: true, consent_text_version: "eval-script" } }),
    });
    if (!shared.ok) throw new Error(`sharing failed: HTTP ${shared.status}`);
  }
  return result;
}

const files = fs
  .readdirSync(dir, { recursive: true })
  .map((f) => path.join(dir, String(f)))
  .filter((f) => /\.(eml|png|jpe?g)$/i.test(f) && fs.statSync(f).isFile())
  .sort();

const results = [];
for (const file of files) {
  const isEmail = /\.eml$/i.test(file);
  const id = path.basename(file);
  try {
    const content = isEmail ? await emailText(file) : await imageText(file);
    const r = await check(content, isEmail ? "email" : "screenshot");
    const domains = r.shareable_indicators.filter((i) => i.type === "domain").map((i) => defang(i.value));
    const reasons = r.reasons.map(defang);
    const model = r.evidence.find((e) => e.id === "model");
    results.push({ id, kind: isEmail ? "email" : "image", chars: content.length, verdict: r.verdict, score: r.scam_score ?? null, path: r.engine_path, key: r.key_info_match, domains, reasons, highlights: (r.highlights ?? []).map((h) => ({ kind: h.kind, text: defang(content.slice(h.start, h.end)) })), model: model ? `${model.status}: ${defang(model.detail)}` : null });
    console.log(`${r.verdict.padEnd(23)} ${String(r.scam_score ?? "-").padStart(3)}  ${String(r.engine_path).padEnd(14)} ${id}  ${domains.slice(0, 3).join(" ")}`);
    if (args.includes("--verbose")) {
      console.log(`    key info: ${r.key_info_match?.official ?? 0}/${r.key_info_match?.total ?? 0} official | model: ${model?.status ?? "-"}`);
      for (const x of reasons) console.log(`    - ${x}`);
      const marks = (r.highlights ?? []).map((h) => `${h.kind === "official" ? "GREEN" : "RED"} ${h.kind}: "${defang(content.slice(h.start, h.end).replace(/\s+/g, " "))}"`);
      console.log(`    marks (${marks.length}):`);
      for (const m of marks) console.log(`      ${m}`);
    }
  } catch (e) {
    results.push({ id, kind: isEmail ? "email" : "image", error: String(e.message ?? e) });
    console.log(`ERROR                                         ${id}  ${e.message ?? e}`);
  }
}
await worker?.terminate();

const ok = results.filter((r) => !r.error);
const count = (pred) => ok.filter(pred).length;
const pct = (n) => (ok.length ? `${((100 * n) / ok.length).toFixed(0)}%` : "-");
const flagged = count((r) => r.verdict !== "no_indicators_detected");
console.log(`\n=== Summary (all samples are genuine phishing/scams; semantic check ${SEMANTIC ? "on" : "OFF"}) ===`);
console.log(`samples: ${results.length}, checked: ${ok.length}, errors: ${results.length - ok.length}`);
console.log(`flagged (suspicious or can't judge): ${flagged} (${pct(flagged)})`);
for (const v of ["suspicious", "uncertain", "no_indicators_detected"]) console.log(`  ${v}: ${count((r) => r.verdict === v)}`);
console.log("decided by:");
for (const p of [...new Set(ok.map((r) => r.path))]) console.log(`  ${p}: ${count((r) => r.path === p)}`);
const missed = ok.filter((r) => r.verdict === "no_indicators_detected");
if (missed.length) console.log(`missed: ${missed.map((r) => `${r.id} (${r.path})`).join(", ")}`);
if (OUT) {
  fs.writeFileSync(OUT, JSON.stringify({ base: BASE, at: new Date().toISOString(), results }, null, 2));
  console.log(`\nresults written to ${OUT}`);
}
