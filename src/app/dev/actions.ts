"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { setSessionCookie } from "@/lib/auth/cookies";
import { homeFor } from "@/lib/auth/guards";
import { createSession } from "@/lib/auth/sessions";
import { resetLocalDemoDatabase } from "@/lib/db/demo";
import { SUBJECT_KINDS } from "@/lib/domain/enums";
import { encodeTimeTravel, requestClock, TIME_TRAVEL_COOKIE } from "@/lib/request-clock";

import { requireDemo } from "./guard";

const subject = z.object({ kind: z.enum(SUBJECT_KINDS), id: z.uuid() });

/** Persona switcher: start a demo session as any seeded person. */
export async function signInAs(form: FormData): Promise<void> {
  requireDemo();
  const s = subject.parse({ kind: form.get("kind"), id: form.get("id") });
  const session = await createSession(s, "demo", await requestClock());
  await setSessionCookie(session);
  redirect(homeFor(session.actor));
}

/** Delete the local database and media; the next request re-creates and re-seeds them. */
export async function resetDemo(): Promise<void> {
  requireDemo();
  await resetLocalDemoDatabase();
  (await cookies()).delete("fp_session");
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
  redirect("/dev");
}
