"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { setSessionCookie } from "@/lib/auth/cookies";
import { AuthError } from "@/lib/auth/errors";
import { homeFor } from "@/lib/auth/guards";
import { createSession } from "@/lib/auth/sessions";
import { resetLocalDemoDatabase } from "@/lib/db/demo";
import { VIEW_COOKIE } from "@/lib/demo/views";
import { SUBJECT_KINDS } from "@/lib/domain/enums";
import { JOBS } from "@/lib/jobs";
import { runJob } from "@/lib/jobs/run";
import { encodeTimeTravel, requestClock, TIME_TRAVEL_COOKIE } from "@/lib/request-clock";

import { requireDemo } from "./guard";

const subject = z.object({ kind: z.enum(SUBJECT_KINDS), id: z.uuid() });
/** Deep link after sign-in: a same-site path only (never "//host" or a scheme). */
const nextPath = z
  .string()
  .regex(/^\/(?![/\\])[\w\-/?=&.%]*$/)
  .optional()
  .catch(undefined);

/**
 * Persona switcher: start a demo session as any seeded person, then open their home or the
 * area they picked. The area's own guard still decides; a link here grants nothing.
 */
export async function signInAs(form: FormData): Promise<void> {
  requireDemo();
  const s = subject.parse({ kind: form.get("kind"), id: form.get("id") });
  const next = nextPath.parse(form.get("next") ?? undefined);
  let session;
  try {
    session = await createSession(s, "demo", await requestClock());
  } catch (error) {
    // The same refusals as a real sign-in (e.g. a guardian whose link is not verified yet):
    // show them on /dev instead of an error page.
    if (error instanceof AuthError) redirect(`/dev?no_entra=${error.code}#personas`);
    throw error;
  }
  await setSessionCookie(session);
  // A persona chosen here wins over the live demo's view sessions in this browser.
  const jar = await cookies();
  for (const name of Object.values(VIEW_COOKIE)) jar.delete(name);
  redirect(next ?? homeFor(session.actor));
}

const jobName = z.string().refine((name) => Object.hasOwn(JOBS, name));

/**
 * Run a scheduled job now, at this browser's demo time (so "travel to Friday 4:00 p. m.,
 * then run entregar-ventanas" walks the weekly loop by hand). Same runJob and idempotency
 * key as the cron route: a second click at the same moment is skipped, not repeated.
 */
export async function runJobNow(form: FormData): Promise<void> {
  requireDemo();
  const name = jobName.parse(form.get("job"));
  const job = JOBS[name]!;
  const clock = await requestClock();
  const outcome = await runJob(name, job.key(clock), () => job.run(clock));
  const params = new URLSearchParams({ trabajo: name, resultado: outcome.status });
  redirect(`/dev?${params.toString()}#trabajos`);
}

/** Delete the local database and media; the next request re-creates and re-seeds them. */
export async function resetDemo(): Promise<void> {
  requireDemo();
  await resetLocalDemoDatabase();
  const jar = await cookies();
  jar.delete("fp_session");
  for (const name of Object.values(VIEW_COOKIE)) jar.delete(name);
  redirect("/dev?reset=1");
}

/** Move "now" for this browser (time travel). Empty value returns to the demo clock. */
export async function travelTo(form: FormData): Promise<void> {
  requireDemo();
  const raw = String(form.get("at") ?? "").trim();
  const jar = await cookies();
  if (!raw) {
    jar.delete(TIME_TRAVEL_COOKIE);
  } else {
    // datetime-local values are Lima wall-clock times.
    const at = z.iso.datetime({ local: true }).parse(raw.length === 16 ? `${raw}:00` : raw);
    jar.set(TIME_TRAVEL_COOKIE, encodeTimeTravel(`${at}-05:00`), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
  }
  redirect("/dev#reloj");
}
