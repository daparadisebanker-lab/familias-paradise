import { asSystem } from "@/lib/db";
import { errorCode, log } from "@/lib/log";

export type JobOutcome =
  | { status: "succeeded"; detail: Record<string, unknown> }
  | { status: "skipped"; reason: "already_ran" }
  | { status: "failed"; errorCode: string };

/**
 * Run a scheduled job at most once per idempotency key (CLAUDE.md: every job is idempotent
 * and logged). The claim is a row in job_runs (unique on job + key); a failed run releases
 * its claim by recording status 'failed', and a retry with the same key is allowed.
 */
export async function runJob(
  job: string,
  idempotencyKey: string,
  fn: () => Promise<Record<string, unknown>>,
): Promise<JobOutcome> {
  const claimed = await asSystem(`job.${job}.claim`, async (tx) => {
    const row = await tx.maybeOne<{ id: string }>(
      `insert into public.job_runs (job, idempotency_key) values ($1, $2)
       on conflict (job, idempotency_key) do update set status = 'running', started_at = now(), error = null
         where public.job_runs.status = 'failed'
       returning id`,
      [job, idempotencyKey],
    );
    return row?.id ?? null;
  });
  if (!claimed) {
    log.info("job.skipped", { job, reason: "already_ran" });
    return { status: "skipped", reason: "already_ran" };
  }
  const started = Date.now();
  try {
    const detail = await fn();
    await asSystem(`job.${job}.finish`, (tx) =>
      tx.query(
        "update public.job_runs set status = 'succeeded', finished_at = now(), detail = $2::jsonb where id = $1",
        [claimed, JSON.stringify(detail)],
      ),
    );
    log.info("job.succeeded", { job, ms: Date.now() - started });
    return { status: "succeeded", detail };
  } catch (error) {
    const code = errorCode(error);
    await asSystem(`job.${job}.fail`, (tx) =>
      tx.query(
        "update public.job_runs set status = 'failed', finished_at = now(), error = $2 where id = $1",
        [claimed, code],
      ),
    );
    log.error("job.failed", { job, errorCode: code });
    return { status: "failed", errorCode: code };
  }
}
