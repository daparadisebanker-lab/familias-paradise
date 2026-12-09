import { setTimeout as sleep } from "node:timers/promises";

import { runDelivery, type DeliverySummary } from "@/lib/delivery/job";
import type { Messenger, SendInput } from "@/lib/ports/messenger";
import { createFixtureMessenger } from "@/lib/ports/messenger";

import { SEED, type TestDb } from "../helpers/db";

export const WEEK = 13;
export const FRIDAY_4PM = "2027-05-28T16:00:00-05:00";
export const APP_URL = "https://familias.example.com";

export const windowId = (student: string, week = WEEK) => SEED.window(student, week);

/**
 * Bring a week-13 window to 'listo' with a moment and a question (as the drafting and
 * review areas would), as the system.
 */
export async function makeReady(db: TestDb, student: string, week = WEEK): Promise<string> {
  const id = windowId(student, week);
  await db.system(async (tx) => {
    const w = await tx.one<{ status: string; stage_variant: string }>(
      "select status, stage_variant from public.windows where id = $1",
      [id],
    );
    await tx.query(
      "update public.window_flags set resolved_at = now() where window_id = $1 and resolved_at is null",
      [id],
    );
    await tx.query(
      `update public.windows set moment = coalesce(moment, 'El martes armó una torre de doce bloques y contó cada piso en voz alta.'),
              question = coalesce(question, '¿Cuántos pisos tenía tu torre?'),
              observed_on = coalesce(observed_on, '2027-05-25'), author_staff_id = coalesce(author_staff_id, $2)
        where id = $1`,
      [id, SEED.staff.carla],
    );
    if (w.stage_variant === "dificil") return;
    const path: Record<string, string[]> = {
      sin_momento: ["capturado", "transcrito", "borrador", "listo"],
      capturado: ["transcrito", "borrador", "listo"],
      transcrito: ["borrador", "listo"],
      borrador: ["listo"],
      marcado: ["listo"],
      listo: [],
    };
    for (const next of path[w.status] ?? []) {
      await tx.query("update public.windows set status = $2 where id = $1", [id, next]);
    }
  });
  return id;
}

/**
 * Approve exactly what is in the window now, through the same database path the review
 * area uses: an approvals row inserted under the approver's own session (RLS and the
 * approval trigger decide), then the status change.
 */
export async function approveAs(db: TestDb, staff: string, windowIdValue: string): Promise<void> {
  await db.as.staff(staff).tx(async (tx) => {
    const { hash, capacity } = await tx.one<{ hash: string; capacity: string }>(
      `select app.window_content_hash(w) as hash, app.approver_capacity(w.id) as capacity
         from public.windows w where w.id = $1`,
      [windowIdValue],
    );
    await tx.query(
      "insert into public.approvals (window_id, content_hash, approved_by, approved_as, approved_at) values ($1, $2, $3, $4, $5)",
      [windowIdValue, hash, SEED.staff[staff], capacity, db.clock.now()],
    );
    await tx.query("update public.windows set status = 'aprobado' where id = $1", [windowIdValue]);
  });
}

export async function readyAndApprove(db: TestDb, student: string, staff: string) {
  const id = await makeReady(db, student);
  await approveAs(db, staff, id);
  return id;
}

export function run(
  db: TestDb,
  messenger: Messenger = createFixtureMessenger(),
): Promise<DeliverySummary> {
  return runDelivery({ clock: db.clock, messenger, appUrl: APP_URL });
}

/** Fixture messenger that records every send and can fail on demand. */
export function scriptedMessenger(
  behave: (input: SendInput, n: number) => Error | null | Promise<Error | null>,
  options: { delayMs?: number } = {},
) {
  const fixture = createFixtureMessenger();
  const calls: SendInput[] = [];
  const messenger: Messenger = {
    name: "scripted",
    async send(input, tx) {
      calls.push(input);
      if (options.delayMs) await sleep(options.delayMs);
      const error = await behave(input, calls.length);
      if (error) throw error;
      return fixture.send(input, tx);
    },
  };
  return { messenger, calls };
}

export async function outbox(db: TestDb, template = "ventana_lista") {
  return db.system((tx) =>
    tx.query<{
      channel: string;
      to_address: string;
      payload: Record<string, string>;
      idempotency_key: string;
    }>(
      "select channel, to_address, payload, idempotency_key from public.outbox where template = $1 order by created_at, id",
      [template],
    ),
  );
}

export async function messages(db: TestDb) {
  return db.system((tx) =>
    tx.query<{
      id: string;
      guardian_id: string;
      channel: string;
      attempt: number;
      state: string;
      not_before: Date;
      error_code: string | null;
    }>(
      "select id, guardian_id, channel, attempt, state, not_before, error_code from public.delivery_messages order by seq",
    ),
  );
}

export async function windowStatus(db: TestDb, id: string): Promise<string> {
  const row = await db.system((tx) =>
    tx.one<{ status: string }>("select status from public.windows where id = $1", [id]),
  );
  return row.status;
}

export function tokenFrom(url: string): string {
  return url.split("/e/")[1]!;
}
