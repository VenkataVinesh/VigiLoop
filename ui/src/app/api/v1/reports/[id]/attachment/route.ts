import { connection } from "next/server";
import { reportAttachment } from "@/server/engine";
import { readFile } from "@/server/store";

/** GET /api/v1/reports/{id}/attachment — the original file a member shared (staff portal). */
export async function GET(_request: Request, ctx: RouteContext<"/api/v1/reports/[id]/attachment">) {
  await connection();
  const { id } = await ctx.params;
  const meta = reportAttachment(id);
  const data = meta ? readFile(id) : null;
  if (!meta || !data) return Response.json({ error: { code: "not_found", message: "No file for this report." } }, { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": meta.mime || "application/octet-stream",
      "X-Attachment-Kind": meta.kind,
      "Cache-Control": "no-store",
      // Shown inline in the staff portal only; never executed.
      "X-Content-Type-Options": "nosniff",
    },
  });
}
