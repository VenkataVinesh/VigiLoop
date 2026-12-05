import { EngineError, report } from "@/server/engine";
import { errorResponse } from "@/server/http";

const MAX_FILE = 25 * 1024 * 1024;

/**
 * POST /api/v1/reports — share a check with the community, with consent.
 * JSON { analysis_id, consent }, or multipart with field "request" (that JSON) and an optional "file"
 * (the original screenshot or recording, which the member agreed to share).
 */
export async function POST(request: Request) {
  try {
    let body: { analysis_id?: string; consent?: { share_minimized_report?: boolean } | boolean } | null;
    let file: { kind: "screenshot" | "recording"; data: Buffer; mime: string; name: string } | undefined;
    if ((request.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
      const form = await request.formData();
      body = JSON.parse(String(form.get("request") ?? "null"));
      const f = form.get("file");
      if (f instanceof File && f.size > 0) {
        if (f.size > MAX_FILE) throw new EngineError("bad_request", 413, "The file is larger than 25 MB.");
        const kind = f.type.startsWith("image/") ? "screenshot" : f.type.startsWith("audio/") || f.type.startsWith("video/") ? "recording" : null;
        if (!kind) throw new EngineError("bad_request", 415, "Only screenshots and recordings can be attached.");
        file = { kind, data: Buffer.from(await f.arrayBuffer()), mime: f.type, name: f.name.slice(0, 120) };
      }
    } else {
      body = await request.json().catch(() => null);
    }
    const consent = typeof body?.consent === "boolean" ? body.consent : !!body?.consent?.share_minimized_report;
    if (!body?.analysis_id) throw new EngineError("bad_request", 400, "analysis_id is required.");
    return Response.json(report(body.analysis_id, consent, file));
  } catch (e) {
    return errorResponse(e);
  }
}
