"use server";

import { redirect } from "next/navigation";

import { asSystem } from "@/lib/db";
import { runDelivery } from "@/lib/delivery/job";
import { env } from "@/lib/env";
import { limaDateKey } from "@/lib/format";
import { getMessenger } from "@/lib/ports";
import { fixedClock } from "@/lib/ports/clock";
import { requestClock } from "@/lib/request-clock";

import { requireDemo } from "../guard";

/**
 * Demo only: run the Friday delivery job now. If this week's send time has not come yet on
 * the demo clock, run it as of that send time, so the outbox shows what families would get.
 * The approval gate still applies: only approved windows go out.
 */
export async function runDeliveryNow(): Promise<void> {
  requireDemo();
  const now = (await requestClock()).now();
  const week = await asSystem("dev.outbox.week", (tx) =>
    tx.query<{ send_at: Date }>(
      "select send_at from public.weeks where $1::date between starts_on and ends_on limit 1",
      [limaDateKey(now)],
    ),
  );
  const sendAt = week[0]?.send_at;
  const at = sendAt && sendAt.getTime() > now.getTime() ? sendAt : now;
  const s = await runDelivery({
    clock: fixedClock(at),
    messenger: getMessenger(),
    appUrl: env().APP_URL,
  });
  redirect(`/dev/outbox?enviados=${s.sent}&pendientes=${s.remaining}&sin_canal=${s.sinCanal}`);
}
