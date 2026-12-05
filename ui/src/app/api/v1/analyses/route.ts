import type { AnalysisRequest } from "@/lib/api/types";
import { EngineError, analyze } from "@/server/engine";
import { errorResponse } from "@/server/http";

const LANGS = ["en", "de", "fr", "it"];
const TYPES = ["email", "sms", "whatsapp_paste", "url", "screenshot", "call_description"];
const MAX_CHARS = 200_000;

/**
 * POST /api/v1/analyses — check a message (text only; images and recordings stay on the client).
 * ?semantic=off: database and key information only, no Claude and no rules stand-in (benchmarking).
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as AnalysisRequest | null;
    if (!body || typeof body.content !== "string" || !TYPES.includes(body.submission_type) || !LANGS.includes(body.language)) {
      throw new EngineError("bad_request", 400, "Expected submission_type, content and language.");
    }
    if (body.content.length > MAX_CHARS) throw new EngineError("bad_request", 413, "The text is too long.");
    const semantic = new URL(request.url).searchParams.get("semantic") !== "off";
    return Response.json(await analyze(body, { semantic }));
  } catch (e) {
    return errorResponse(e);
  }
}
