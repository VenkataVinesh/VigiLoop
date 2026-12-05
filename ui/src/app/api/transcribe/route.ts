/**
 * POST /api/transcribe — turns a phone-call recording or voice message into text with ElevenLabs
 * Speech-to-Text (Scribe). Runs on the Next.js server so the API key never reaches the browser.
 *
 * Privacy: the recording is forwarded to ElevenLabs and to nowhere else. This route keeps nothing and
 * logs neither the audio nor the text. ElevenLabs may keep request logs: zero retention
 * (enable_logging=false) is only available to their enterprise customers, so the UI says the recording
 * is sent to ElevenLabs and promises nothing more.
 *
 * Env (server only, never NEXT_PUBLIC_): ELEVENLABS_API_KEY, optional ELEVENLABS_STT_MODEL (default scribe_v2).
 */
const STT_URL = "https://api.elevenlabs.io/v1/speech-to-text";
const MAX_BYTES = 25 * 1024 * 1024;
const TIMEOUT_MS = 90_000;

export interface TranscribeResponse {
  text: string;
  /** ISO 639 code ElevenLabs detected, e.g. "deu". */
  language_code: string | null;
  language_probability: number | null;
  model: string;
}

const fail = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status });

export async function POST(request: Request) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return fail(503, "STT_NOT_CONFIGURED", "Speech-to-text is not set up on this server.");

  let audio: FormDataEntryValue | null;
  try {
    audio = (await request.formData()).get("audio");
  } catch {
    return fail(400, "BAD_REQUEST", "Send the recording as multipart form data in the field 'audio'.");
  }
  if (!(audio instanceof File) || audio.size === 0) return fail(400, "BAD_REQUEST", "No recording received.");
  if (audio.type && !audio.type.startsWith("audio/") && !audio.type.startsWith("video/")) {
    return fail(415, "NOT_AUDIO", "This file is not a recording.");
  }
  if (audio.size > MAX_BYTES) return fail(413, "TOO_LARGE", "The recording is larger than 25 MB.");

  const model = process.env.ELEVENLABS_STT_MODEL || "scribe_v2";
  const form = new FormData();
  form.set("model_id", model);
  form.set("file", audio, audio.name || "recording");
  form.set("tag_audio_events", "false"); // no "(laughter)" in the text the member checks

  let res: Response;
  try {
    res = await fetch(STT_URL, {
      method: "POST",
      headers: { "xi-api-key": key },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    const timedOut = e instanceof DOMException && e.name === "TimeoutError";
    return fail(timedOut ? 504 : 502, timedOut ? "STT_TIMEOUT" : "STT_UNREACHABLE", "ElevenLabs could not be reached.");
  }
  if (!res.ok) {
    // Pass on ElevenLabs' status only; their error body may echo request details.
    return fail(502, "STT_FAILED", `ElevenLabs answered with status ${res.status}.`);
  }

  const data = (await res.json()) as { text?: string; language_code?: string; language_probability?: number };
  const body: TranscribeResponse = {
    text: (data.text ?? "").trim(),
    language_code: data.language_code ?? null,
    language_probability: data.language_probability ?? null,
    model,
  };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
