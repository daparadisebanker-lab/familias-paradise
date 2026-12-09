import { getActor } from "@/lib/auth/guards";
import { ROSTER_FILES, type RosterFile } from "@/lib/admin/roster/format";
import { SAMPLE_ROSTER } from "@/lib/admin/roster/sample";

/** The fictional sample CSVs (E1-03), for the office to see the format. Admin only. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ archivo: string }> },
): Promise<Response> {
  const actor = await getActor();
  if (actor.kind !== "staff" || actor.role !== "admin")
    return new Response("Not Found", { status: 404 });
  const name = (await params).archivo.replace(/\.csv$/, "");
  if (!ROSTER_FILES.includes(name as RosterFile)) return new Response("Not Found", { status: 404 });
  return new Response(`﻿${SAMPLE_ROSTER[name as RosterFile]}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ejemplo-${name}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
