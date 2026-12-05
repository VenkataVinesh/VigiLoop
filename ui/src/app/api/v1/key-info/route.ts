import { connection } from "next/server";
import { listKeyInfo } from "@/server/engine";
import { errorResponse } from "@/server/http";

/** GET /api/v1/key-info — staff portal: key information from reports, and the database. */
export async function GET() {
  await connection(); // always at request time: the list changes with every report
  try {
    return Response.json({ items: listKeyInfo() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
