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
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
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
