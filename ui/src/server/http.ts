import { EngineError } from "./engine";

/** JSON error body the client maps to its error codes: { error: { code, message } }. */
export function errorResponse(e: unknown): Response {
  if (e instanceof EngineError) return Response.json({ error: { code: e.code, message: e.message } }, { status: e.status });
  console.error("[api]", e);
  return Response.json({ error: { code: "internal", message: "Something went wrong." } }, { status: 500 });
}
