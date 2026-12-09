/**
 * Delivery policy in one place (E5-02, E5-03, E5-07). docs/DELIVERY.md explains each value.
 */
export const DELIVERY_POLICY = {
  /** WhatsApp attempts before the e-mail fallback (spec §7: "after two failed attempts"). */
  whatsappAttempts: 2,
  /** E-mail attempts before the message is reported as failed. */
  emailAttempts: 3,
  /** Wait before attempt n+1, in minutes (index = attempt that failed − 1). */
  backoffMinutes: [5, 20, 60],
  /** Messages sent per job run (the rest go in the next run). */
  batchSize: 150,
  /** Stop starting new sends after this long, so a run ends inside the function timeout. */
  timeBudgetMs: 45_000,
  /** A message stuck in 'enviando' longer than this is marked 'incierto' (never re-sent). */
  sendingLeaseMinutes: 10,
  /** Default quiet hours, Lima wall-clock, when the guardian has not chosen any. */
  quietDefault: { start: "21:00", end: "07:00" },
  /** Signed links in Friday messages. Re-sent links keep the same life. */
  linkTtlDays: 7,
  /** One-tap re-sends of an expired or used link, per guardian, per 24 hours. */
  reissuePerDay: 3,
} as const;

export function backoffMinutes(failedAttempt: number): number {
  const list = DELIVERY_POLICY.backoffMinutes;
  return list[Math.min(failedAttempt, list.length) - 1] ?? list[list.length - 1]!;
}
