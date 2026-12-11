"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { clockFrom } from "@/lib/demo/clock";
import { advanceClockToSend, liveStudent, resetLive } from "@/lib/demo/live";
import { VIEW_COOKIE } from "@/lib/demo/views";
import { deliveryJobKey } from "@/lib/delivery/job";
import { JOBS } from "@/lib/jobs";
import { runJob } from "@/lib/jobs/run";
import { requestClock } from "@/lib/request-clock";

import { requireDemo } from "../guard";

/**
 * The live demo's controls (v2 §6). Every action: demo mode only (requireDemo; the /dev
 * layout does not guard an action posted from a /docente or family page), a known demo
 * student only, and the database functions refuse again without the fictional seed.
 */

const studentId = z.uuid();
const back = z
  .string()
  .regex(/^\/(?![/\\])[\w\-/?=&.%]*$/)
  .optional()
  .catch(undefined);

function knownStudent(form: FormData) {
  const s = liveStudent(studentId.parse(form.get("estudiante")));
  if (!s) throw new Error("live_unknown_student");
  return s;
}

/** Choose the demo's student (and so its stage), at the start of the script. */
export async function chooseLiveStudent(form: FormData): Promise<void> {
  requireDemo();
  const s = knownStudent(form);
  await resetLive(s.id);
  const to = back.parse(form.get("volver") ?? undefined);
  if (to) redirect(to);
  refresh();
}

/** «Reiniciar»: the chosen student and section back to the start of the script. */
export async function resetLiveDemo(form: FormData): Promise<void> {
  requireDemo();
  const s = knownStudent(form);
  await resetLive(s.id);
  const to = back.parse(form.get("volver") ?? undefined);
  if (to) redirect(to);
  refresh();
}

/**
 * «Adelantar al viernes 4:00 p. m.»: move the shared clock to this week's send time and run
 * the real delivery job (`entregar-ventanas`, src/lib/delivery/job.ts) at that moment,
 * through runJob and its idempotency key like the cron. Only approved Momentos go out; the
 * approval gate is checked by the job and by the database, as on any Friday.
 */
export async function advanceToFriday(): Promise<void> {
  requireDemo();
  const value = await advanceClockToSend((await requestClock()).now());
  const clock = clockFrom(value);
  const job = JOBS["entregar-ventanas"]!;
  await runJob("entregar-ventanas", deliveryJobKey(clock), () => job.run(clock));
  refresh();
}

/** Leave the live demo in this browser: both view cookies go. */
export async function leaveLiveDemo(): Promise<void> {
  requireDemo();
  const jar = await cookies();
  for (const name of Object.values(VIEW_COOKIE)) jar.delete(name);
  redirect("/dev/en-vivo");
}
