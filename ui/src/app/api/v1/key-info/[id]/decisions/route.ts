import type { KeyInfoDecisionRequest } from "@/lib/api/types";
import { decideKeyInfo } from "@/server/engine";
import { errorResponse } from "@/server/http";

/** POST /api/v1/key-info/{id}/decisions — an analyst adds key information as a negative sample. */
export async function POST(request: Request, ctx: RouteContext<"/api/v1/key-info/[id]/decisions">) {
  try {
    const { id } = await ctx.params;
    const body = (await request.json().catch(() => ({}))) as KeyInfoDecisionRequest;
    return Response.json(decideKeyInfo(decodeURIComponent(id), body));
  } catch (e) {
    return errorResponse(e);
  }
}
