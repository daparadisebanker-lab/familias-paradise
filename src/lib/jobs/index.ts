import { runThursdayReminder } from "@/lib/capture/reminder";
import { getMessenger } from "@/lib/ports";
import type { Clock } from "@/lib/ports/clock";
import { limaDateKey } from "@/lib/format";
import { deliveryJob } from "@/lib/delivery/cron";
import { replyReminderKey, sendReplyReminders } from "@/lib/replies/reminders";
import { reportJobKey, sendLeadershipReport } from "@/lib/insights/report";
import { getMediaStore } from "@/lib/ports";
import { runCaptureAudioRetention } from "@/lib/admin/retention";
import { purgeInvitations } from "@/lib/admission/store";
import { DRAFTING_JOB, processPending, sweepKey } from "@/lib/drafting/pipeline";

/**
 * Scheduled jobs, called by Vercel Cron at /api/cron/<name>. Every job here has an entry in
 * crons.json (schedules in UTC; Lima is UTC−5 all year) and a row in docs/DELIVERY.md §6;
 * tests/lib/job-schedule.test.ts keeps the three in step. Each declares its idempotency key for
 * a given moment, so a retried or doubled cron call does the work once. In demo mode /dev
 * runs any of them on demand at the browser's demo time.
 */
export interface JobDefinition {
  /** Key for this run, e.g. the Lima date: one run per day. */
  key(clock: Clock): string;
  run(clock: Clock): Promise<Record<string, unknown>>;
}

export const JOBS: Record<string, JobDefinition> = {
  // E5-02: Friday 4:00 p. m. delivery of approved windows, then retries and the e-mail
  // fallback. Owner: delivery workstream (src/lib/delivery, docs/DELIVERY.md).
  // Schedule: every 5 minutes, "*/5 * * * *"; idle until a week's send_at has passed.
  "entregar-ventanas": deliveryJob,
  // E2-08: Thursday reminder to tutors with windows still empty. Owner: capture workstream.
  // Schedule: Thursday 9:00 a. m. Lima (14:00 UTC), "0 14 * * 4".
  "recordatorio-jueves": {
    key: (clock) => limaDateKey(clock.now()),
    run: (clock) => runThursdayReminder(clock, getMessenger()),
  },
  // E7-04: hourly reminder to tutors for replies near the 24 h promise. Owner: tutor replies.
  // Schedule: hourly at :07, "7 * * * *" (key: the Lima hour).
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
  // Schedule: daily 3:17 a. m. Lima (08:17 UTC), "17 8 * * *" (key: the Lima date).
  "retencion-audio": {
    key: (clock) => limaDateKey(clock.now()),
    run: (clock) => runCaptureAudioRetention(clock.now(), getMediaStore()),
  },
  // Admission: deletes a visiting family's data on the day its page says (90 days after the
  // visit). Schedule: daily 3:27 a. m. Lima (08:27 UTC), "27 8 * * *" (key: the Lima date).
  "retencion-admision": {
    key: (clock) => limaDateKey(clock.now()),
    run: (clock) => purgeInvitations(clock.now()),
  },
  // E3-02/E3-05: draft every capture waiting, check student-written windows and resolve
  // "revisar" requests the after() hook missed. Owner: drafting workstream.
  // Schedule: every 5 minutes, "*/5 * * * *" (key: the Lima minute).
  [DRAFTING_JOB]: {
    key: (clock) => sweepKey(clock.now()),
    run: async () => processPending(),
  },
};
