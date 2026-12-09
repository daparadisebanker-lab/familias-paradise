import type { SubjectKind } from "@/lib/domain/enums";

/** Sign-in policy in one place, so security review reads one file. */
export const AUTH_POLICY = {
  code: {
    length: 6,
    ttlMinutes: 10,
    maxAttempts: 5,
    // Codes per destination (and per person): a burst limit and a daily limit.
    burst: { count: 3, windowMinutes: 15 },
    daily: { count: 10, windowMinutes: 24 * 60 },
  },
  link: { ttlDays: 7 },
  sessionDays: { guardian: 90, student: 30, staff: 14 } satisfies Record<SubjectKind, number>,
  cookie: "fp_session",
} as const;
