import type { Clock } from "@/lib/ports/clock";
import { limaDateKey } from "@/lib/format";
import { DRAFTING_JOB, processPending, sweepKey } from "@/lib/drafting/pipeline";

/**
 * Scheduled jobs, called by Vercel Cron at /api/cron/<name> (vercel.json, added by the
 * delivery workstream). Each declares its idempotency key for a given moment, so a retried
 * or doubled cron call does the work once. Bodies are placeholders until their epics land.
 */
export interface JobDefinition {
  /** Key for this run, e.g. the Lima date: one run per day. */
  key(clock: Clock): string;
  run(clock: Clock): Promise<Record<string, unknown>>;
}

export const JOBS: Record<string, JobDefinition> = {
  // E5-02: Friday 4:00 p. m. delivery of approved windows. Owner: delivery workstream.
  "entregar-ventanas": {
    key: (clock) => limaDateKey(clock.now()),
    run: async () => ({ delivered: 0, note: "not_implemented" }),
  },
  // E2-08: Thursday reminder to teachers. Owner: capture workstream.
  "recordatorio-jueves": {
    key: (clock) => limaDateKey(clock.now()),
    run: async () => ({ reminded: 0, note: "not_implemented" }),
  },
  // E3-02/E3-05: draft every capture waiting and check student-written windows. Owner:
  // drafting workstream. Schedule (e.g. every 5 minutes) is added with vercel.json.
  [DRAFTING_JOB]: {
    key: (clock) => sweepKey(clock.now()),
    run: async () => processPending(),
  },
};
