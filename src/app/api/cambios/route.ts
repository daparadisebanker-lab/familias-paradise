import { getActor } from "@/lib/auth/guards";
import { consentedGuardianOrNull } from "@/lib/consent/guard";
import type { Actor } from "@/lib/db";
import { changesSince } from "@/lib/live/changes";
import { errorCode, log } from "@/lib/log";

/**
 * GET /api/cambios?desde=<cursor> → 200 { cursor, changes: [{ id, kind, entityId,
 * studentId, sectionId, at }], more } (src/lib/live/changes.ts holds the contract).
 *
 * Only kinds, ids and times: the caller refetches through the normal loaders. Who sees a
 * change is decided by the database (the changed row's own RLS). Signed-out → 401; a
 * guardian who has not completed the consent step → 403; a malformed cursor starts over
 * (no changes, a fresh cursor). Never cached.
 */
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

export async function GET(request: Request) {
  const actor: Actor = await getActor();
  if (actor.kind === "anonymous") {
    return Response.json({ error: "sesion" }, { status: 401, headers: HEADERS });
  }
  if (actor.kind === "guardian" && !(await consentedGuardianOrNull())) {
    return Response.json({ error: "consentimiento" }, { status: 403, headers: HEADERS });
  }
  const cursor = new URL(request.url).searchParams.get("desde");
  try {
    return Response.json(await changesSince(actor, cursor), { headers: HEADERS });
  } catch (error) {
    log.warn("live.changes_failed", { errorCode: errorCode(error) });
    return Response.json({ error: "error" }, { status: 500, headers: HEADERS });
  }
}
