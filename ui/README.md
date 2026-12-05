# VigiLoop — member & analyst UI

Hackathon prototype (TCS challenge, Swiss {ai} Weeks Lausanne, 4–5 Dec 2026). **Owner: Ebrima.**
Next.js 16 + Tailwind v4, styled with the TCS design system. Not an official TCS service.

## Run

```bash
npm install
npm run dev          # http://localhost:3000
```

With no backend configured the UI runs in **demo mode**: a clearly labelled in-browser mock
(`src/lib/mock/`) with synthetic examples. To use the backend:

```bash
cp .env.example .env.local   # then set NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

The backend must allow CORS from the UI origin. If the backend fails, the UI shows an error —
it never silently falls back to the mock.

## Pages

| Route | Who | What |
|---|---|---|
| `/` | Member | Choose type (SMS, email, WhatsApp, link, screenshot, phone call) → verdict, one next action, what was / was not checked → optional consented report. Screenshots: choose, paste (Ctrl/⌘+V) or drag in an image; its text is read on the device |
| `/alerts` | Member | Approved warnings only |
| `/analyst` | Analyst (demo, no login) | Candidate campaigns with *why they are grouped* → approve (publishes warning) or reject |
| `/analyst/trends` | Analyst (backend mode) | Scam trends from official agency sources; prepare and publish warnings |

## Demo story (demo mode)

1. `/` → open **Demo examples (synthetic)** → run examples 1, 2, 3 and share each report.
2. `/analyst` → one candidate campaign (3 reports, 3 channels, 3 languages) → **Approve**.
3. `/alerts` → the warning is published.
4. `/` → example 4 (new domain, French) → matches the approved warning.
5. Example 5 (real-looking delivery notice) → no warning signs, **no** match.
6. Example 7 (synthetic screenshot, drawn in the browser) → text is read on the device, checked by the
   member, then checked like pasted text; shared, it joins the same campaign as examples 1–3.
7. `/analyst` → **Reset demo data** to start over.

## Rules the UI enforces

- Verdicts are only `suspicious` / `uncertain` / `no_indicators_detected`. The word "safe" is never used;
  "no warning signs" is styled blue, not green.
- Every evidence line shows its real status (`observed`, `checked`, `not_checked`, `failed`, `timed_out`).
- Reports need a ticked consent box and show exactly what would be shared. "No thanks" stores nothing.
- Demo mode never stores the raw message text (verified: only domains, request pattern, channel, language).
- Screenshots never leave the device: the text is read in the browser (Tesseract.js, WebAssembly), put in
  the text box for the member to check and correct, and only that text is checked. The result says how
  confident the recognition was and whether the member corrected it; low confidence asks for a careful
  comparison, especially of web addresses.

## Screenshots (on-device OCR)

`npm install` (and `npm run dev` / `build`) copies the OCR engine and English/German/French/Italian language
models from `node_modules` into `public/ocr/` (git-ignored; `npm run ocr:assets` to redo it by hand).
They are served from our own server, never a CDN, so it works offline. The browser downloads about 12 MB
the first time a screenshot is read and caches the language models, never images or text. If the files are
missing, the member sees "Reading the image did not work" and can type the text instead. Code:
`src/lib/ocr/readScreenshot.ts`, `src/components/check/useScreenshotOcr.ts`.

## Languages (Apertus)

Two English sources, each translated to DE/FR/IT by Apertus (v1.5 70B via the organisers' Infomaniak
endpoint):

| Set | Source | What |
|---|---|---|
| `ui` | `src/i18n/messages/en.json` | Interface text |
| `engine` | `src/i18n/engine/en.json` | Demo-engine result text: reasons, next action, evidence, limitations, shared fields |

Put `APERTUS_API_KEY`, `APERTUS_BASE_URL` and `APERTUS_MODEL` in `.env.local` (see `.env.example`), then:

```bash
npm run translate:ui -- --list-models   # check which Apertus model IDs your key can use
npm run translate:ui                    # regenerate both sets after any change to an en.json
npm run translate:ui -- --set=engine    # only one set (ui | engine); --only=de,fr for some languages
npm run translate:ui -- --missing-only  # only new or changed English strings; keeps the rest untouched
```

Prefer `--missing-only` after adding strings: a full run re-translates everything, and wording can shift
in strings that were already checked.

Output is marked `machine_translated`, `reviewed: false`; the UI labels it. Corrections are recorded in
each file's `_meta.manual_fixes` (with Apertus' original and the reason) and re-applied on the next run
while the English source is unchanged. They were made in review, not by a native speaker. Untranslated keys
fall back to English with a visible notice. Only these fixed strings are sent to Apertus, never member
messages.

Errors carry a code (`src/lib/api/errors.ts`) and the UI shows them in the chosen language
(`src/i18n/errorText.ts`); a real backend's own `detail` text is shown as sent.

Switching language while a result is open re-runs the same check in the new language; the message is
held in memory only until "Check another message". Analyst-facing text (campaign reasons, draft warning)
stays English, and an approved warning's title is shown as the analyst wrote it. With a real backend,
result text is expected in the requested `language`.

## Files

- `src/lib/api/types.ts` — the types the screens use
- `src/lib/api/client.ts` — demo/backend switch
- `src/lib/mock/` — demo-mode analyzer + store (placeholder for backend logic)
- `src/lib/demo/examples.ts` — synthetic demo messages (`.example` domains, RFC 5737 IPs)
- `src/components/ui.tsx` — TCS primitives (Button, Card, Badge, IconCircle, Notice)
- `src/styles/tcs-tokens.css` — TCS colour/type/spacing tokens

**Fonts:** Museo Sans / Museo Slab are licensed. `public/fonts/tcs/` is git-ignored until we confirm we
may publish them; without them the UI falls back to system fonts.
