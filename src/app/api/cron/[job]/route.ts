import { safeEqualHex } from "@/lib/crypto";
import { env } from "@/lib/env";
import { JOBS } from "@/lib/jobs";
import { runJob } from "@/lib/jobs/run";
import { getClock } from "@/lib/ports";
import { createHash } from "node:crypto";

export const dynamic = "force-dynamic";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");

/** Vercel Cron entry point: `Authorization: Bearer $CRON_SECRET`, one run per job key. */
export async function GET(request: Request, { params }: { params: Promise<{ job: string }> }) {
  const secret = env().CRON_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || !safeEqualHex(digest(given), digest(secret))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const name = (await params).job;
  const job = Object.hasOwn(JOBS, name) ? JOBS[name] : undefined;
  if (!job) return Response.json({ error: "unknown_job" }, { status: 404 });
  const clock = getClock();
  const outcome = await runJob(name, job.key(clock), () => job.run(clock));
  return Response.json(outcome, { status: outcome.status === "failed" ? 500 : 200 });
}
