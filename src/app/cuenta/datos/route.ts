import { getActor } from "@/lib/auth/guards";
import { exportMyData, renderExportText } from "@/lib/consent/export";
import { limaDateKey } from "@/lib/format";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

/**
 * "Descargar mis datos" (E1-08): POST only (a prefetch or a link preview must not create a
 * download record), same-origin only, signed-in guardian only. The export is read under
 * the guardian's own withActor, so RLS bounds it.
 */
export async function POST(request: Request): Promise<Response> {
  // Same-origin check. The app's no-referrer policy makes browsers send "Origin: null" on
  // form posts, so rely on Sec-Fetch-Site where present and compare an explicit Origin's
  // host with the Host header (request.url may carry an internal host behind a proxy).
  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (
    (site && site !== "same-origin" && site !== "none") ||
    (origin && origin !== "null" && safeHost(origin) !== host)
  ) {
    return new Response("Forbidden", { status: 403 });
  }
  const actor = await getActor();
  if (actor.kind !== "guardian") return new Response("Not Found", { status: 404 });

  const form = await request.formData().catch(() => null);
  const format = form?.get("formato") === "json" ? "json" : "texto";
  const now = (await requestClock()).now();
  try {
    const data = await exportMyData(actor, now);
    const day = limaDateKey(now);
    const body = format === "json" ? JSON.stringify(data, null, 2) + "\n" : renderExportText(data);
    return new Response(body, {
      headers: {
        "Content-Type":
          format === "json" ? "application/json; charset=utf-8" : "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="mis-datos-familias-paradise-${day}.${format === "json" ? "json" : "txt"}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    log.error("account.export.failed", { errorCode: errorCode(error) });
    return new Response("No pudimos preparar sus datos. Intente de nuevo en unos minutos.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
}

function safeHost(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}
