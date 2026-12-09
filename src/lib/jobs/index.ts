import { runThursdayReminder } from "@/lib/capture/reminder";
import { getMessenger } from "@/lib/ports";
import type { Clock } from "@/lib/ports/clock";
import { limaDateKey } from "@/lib/format";
import { deliveryJob } from "@/lib/delivery/cron";
import { replyReminderKey, sendReplyReminders } from "@/lib/replies/reminders";
import { reportJobKey, sendLeadershipReport } from "@/lib/insights/report";
import { getMediaStore } from "@/lib/ports";
import { runCaptureAudioRetention } from "@/lib/admin/retention";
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
  // E5-02: Friday 4:00 p. m. delivery of approved windows, then retries and the e-mail
  // fallback. Owner: delivery workstream (src/lib/delivery, docs/DELIVERY.md).
  "entregar-ventanas": deliveryJob,
  // E2-08: Thursday reminder to teachers. Owner: capture workstream.
  "recordatorio-jueves": {
    key: (clock) => limaDateKey(clock.now()),
    run: (clock) => runThursdayReminder(clock, getMessenger()),
  },
  // E7-04: hourly reminder to tutors for replies near the 24 h promise. Owner: tutor replies.
  "recordatorio-respuestas": {
    key: replyReminderKey,
    run: sendReplyReminders,
  },
  // E12-04: Monday summary of last week to leadership and coordination. Owner: insights.
  // Schedule: Monday 7:00 a. m. Lima (12:00 UTC), "0 12 * * 1".
  "informe-direccion": {
    key: (clock) => reportJobKey(clock.now()),
    run: (clock) => sendLeadershipReport({ clock, messenger: getMessenger() }),
  },
  // D-10: capture audio retention, simulation until counsel confirms. Owner: account and admin.
  "retencion-audio": {
    key: (clock) => limaDateKey(clock.now()),
    run: (clock) => runCaptureAudioRetention(clock.now(), getMediaStore()),
  },
  // E3-02/E3-05: draft every capture waiting and check student-written windows. Owner:
  // drafting workstream. Schedule (e.g. every 5 minutes) is added with vercel.json.
  [DRAFTING_JOB]: {
    key: (clock) => sweepKey(clock.now()),
    run: async () => processPending(),
  },
};
