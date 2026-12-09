import { insertAccessLink } from "@/lib/auth/links";
import { asSystem, type Tx } from "@/lib/db";
import type { Channel } from "@/lib/domain/enums";
import { formatLongDate, limaDateKey, limaParts } from "@/lib/format";
import { errorCode, log } from "@/lib/log";
import type { Clock } from "@/lib/ports/clock";
import type { Messenger } from "@/lib/ports/messenger";

import { classifySendError } from "./errors";
import { joinNames } from "./messages";
import { backoffMinutes, DELIVERY_POLICY } from "./policy";
import { nextAllowed, quietHoursFor } from "./quiet-hours";

/**
 * The Friday send (E5-02, E5-03, E5-07). Called by the job `entregar-ventanas` every few
 * minutes; every call is safe to repeat. docs/DELIVERY.md has the full flow. In short:
 *
 *  1. plan     due windows (programado, scheduled_for <= now, valid approval, not a holiday
 *              week) × verified guardians without a delivery yet → one message per
 *              guardian, week and channel (siblings together), plus one `deliveries` row
 *              per window. Serialised by an advisory lock; unique keys back it up.
 *  2. claim    a message moves pendiente → enviando exactly once (conditional UPDATE, and
 *              a trigger refuses any other way into 'enviando'), and gets its own link.
 *  3. send     in one transaction: lock the windows, re-check the approval gate, send,
 *              record. If the send fails, the next attempt (or the e-mail fallback) is
 *              planned with backoff and quiet hours.
 *  4. never twice  a message whose outcome is unknown (crash, or the commit failed after
 *              the provider accepted it) becomes 'incierto' and is never re-sent; tutors and
 *              the office see it in app.delivery_issues().
 */
export interface DeliveryDeps {
  clock: Clock;
  messenger: Messenger;
  /** Absolute origin for links in messages (APP_URL). */
  appUrl: string;
}

export interface DeliveryOptions {
  batchSize?: number;
  timeBudgetMs?: number;
}

export interface DeliverySummary {
  holidayWeek: boolean;
  promoted: number;
  planned: number;
  sinCanal: number;
  /** Guardian–window pairs skipped because the guardian's `datos` consent is not in force. */
  sinAutorizacion: number;
  sent: number;
  failed: number;
  retries: number;
  fallbacks: number;
  cancelled: number;
  uncertain: number;
  /** Due messages left for the next run (batch size or time budget reached). */
  remaining: number;
}

const DELIVERABLE = ["programado", "fallido", "entregado", "abierto", "respondido"];

/** Idempotency key of the job run: the Lima date and five-minute slot. */
export function deliveryJobKey(clock: Clock): string {
  const now = clock.now();
  const p = limaParts(now);
  const slot = Math.floor(p.minute / 5) * 5;
  return `${limaDateKey(now)}T${String(p.hour).padStart(2, "0")}:${String(slot).padStart(2, "0")}`;
}

export async function runDelivery(
  deps: DeliveryDeps,
  options: DeliveryOptions = {},
): Promise<DeliverySummary> {
  const now = deps.clock.now();
  const summary: DeliverySummary = {
    holidayWeek: false,
    promoted: 0,
    planned: 0,
    sinCanal: 0,
    sinAutorizacion: 0,
    sent: 0,
    failed: 0,
    retries: 0,
    fallbacks: 0,
    cancelled: 0,
    uncertain: 0,
    remaining: 0,
  };

  // Never on a holiday week (spec §13): not the Friday send, not a retry.
  summary.holidayWeek = await asSystem("delivery.calendar", async (tx) => {
    const row = await tx.maybeOne<{ is_holiday: boolean }>(
      `select is_holiday from public.weeks
        where starts_on <= $1::date and $1::date <= ends_on + 2
        order by starts_on desc limit 1`,
      [limaDateKey(now)],
    );
    return row?.is_holiday ?? false;
  });
  if (summary.holidayWeek) return summary;

  summary.uncertain += await markStale(now);
  Object.assign(summary, await plan(now));

  const started = Date.now();
  const budget = options.timeBudgetMs ?? DELIVERY_POLICY.timeBudgetMs;
  const batch = options.batchSize ?? DELIVERY_POLICY.batchSize;
  const due = await asSystem("delivery.due", (tx) =>
    tx.query<{ id: string }>(
      `select id from public.delivery_messages
        where state = 'pendiente' and not_before <= $1
        order by not_before, seq limit $2`,
      [now, batch + 1],
    ),
  );
  let handled = 0;
  for (const { id } of due.slice(0, batch)) {
    if (Date.now() - started > budget) break;
    handled += 1;
    const outcome = await sendOne(id, now, deps);
    if (outcome === "sent") summary.sent += 1;
    if (outcome === "cancelled") summary.cancelled += 1;
    if (outcome === "uncertain") summary.uncertain += 1;
    if (outcome && typeof outcome === "object") {
      summary.failed += 1;
      if (outcome.next === "retry") summary.retries += 1;
      if (outcome.next === "fallback") summary.fallbacks += 1;
    }
  }
  summary.remaining = Math.max(0, due.length - handled);
  log.info("delivery.run", { ...summary });
  return summary;
}

// ── 0. Messages whose outcome is unknown ───────────────────────────────────────────────
async function markStale(now: Date): Promise<number> {
  return asSystem("delivery.stale", async (tx) => {
    const rows = await tx.query(
      `update public.delivery_messages
          set state = 'incierto', error_code = 'send_unconfirmed'
        where state = 'enviando' and claimed_at < $1::timestamptz - make_interval(mins => $2)
        returning id`,
      [now, DELIVERY_POLICY.sendingLeaseMinutes],
    );
    return rows.length;
  });
}

// ── 1. Plan ────────────────────────────────────────────────────────────────────────────
type DuePair = {
  window_id: string;
  week_id: string;
  first_name: string;
  guardian_id: string;
  whatsapp: boolean;
  email: boolean;
  preferred_channel: Channel | null;
  quiet_start: string | null;
  quiet_end: string | null;
  data_consent: boolean;
};

export function chooseChannel(p: {
  whatsapp: boolean;
  email: boolean;
  preferred_channel: Channel | null;
}): Channel | null {
  if (p.preferred_channel === "email" && p.email) return "email";
  if (p.whatsapp) return "whatsapp";
  if (p.email) return "email";
  return null;
}

async function plan(
  now: Date,
): Promise<Pick<DeliverySummary, "promoted" | "planned" | "sinCanal" | "sinAutorizacion">> {
  return asSystem("delivery.plan", async (tx) => {
    // One planner at a time; the unique keys on messages and deliveries are the backstop.
    await tx.query("select pg_advisory_xact_lock(hashtext('familias.delivery.plan'))");

    // Windows approved by the week's send time and still in 'aprobado' are scheduled for
    // it (the review area may also schedule them itself). Approvals recorded after the send
    // time wait: "unapproved windows stay for Monday" (spec §13).
    const promoted = await tx.query(
      `update public.windows w set status = 'programado', scheduled_for = wk.send_at
         from public.weeks wk
        where wk.id = w.week_id and w.status = 'aprobado' and wk.send_at <= $1 and not wk.is_holiday
          and exists (select 1 from public.approvals a
                       where a.window_id = w.id and a.content_hash = app.window_content_hash(w)
                         and a.approved_at <= wk.send_at)
        returning w.id`,
      [now],
    );

    const pairs = await tx.query<DuePair>(
      `select w.id as window_id, w.week_id, st.first_name, gs.guardian_id,
              ch.whatsapp, ch.email, np.preferred_channel,
              np.quiet_start::text as quiet_start, np.quiet_end::text as quiet_end,
              app.guardian_has_data_consent(gs.guardian_id, w.student_id) as data_consent
         from public.windows w
         join public.weeks wk on wk.id = w.week_id and not wk.is_holiday
         join public.students st on st.id = w.student_id
         join public.guardian_students gs on gs.student_id = w.student_id
              and gs.verified_at is not null and gs.revoked_at is null
         cross join lateral app.delivery_channels(gs.guardian_id, w.student_id) ch
         left join public.notification_preferences np on np.guardian_id = gs.guardian_id
        where w.status in ('programado', 'fallido') and w.scheduled_for <= $1
          and app.window_has_valid_approval(w)
          and not exists (select 1 from public.deliveries d
                           where d.window_id = w.id and d.guardian_id = gs.guardian_id)
        order by gs.guardian_id, w.week_id, st.first_name, w.id`,
      [now],
    );

    const groups = new Map<string, { pairs: DuePair[]; channel: Channel }>();
    const reachable = new Set<string>();
    let sinCanal = 0;
    let sinAutorizacion = 0;
    for (const p of pairs) {
      // No `datos` consent in force: nothing is planned (the database would refuse the
      // delivery row and abort the whole plan). app.delivery_issues shows it to the office.
      if (!p.data_consent) {
        sinAutorizacion += 1;
        continue;
      }
      const channel = chooseChannel(p);
      if (!channel) {
        sinCanal += 1;
        continue;
      }
      reachable.add(p.window_id);
      const key = `${p.guardian_id}|${p.week_id}|${channel}`;
      const g = groups.get(key) ?? { pairs: [], channel };
      g.pairs.push(p);
      groups.set(key, g);
    }

    let planned = 0;
    for (const { pairs: group, channel } of groups.values()) {
      const first = group[0]!;
      const { round } = await tx.one<{ round: number }>(
        `select coalesce(max(round), 0)::int + 1 as round from public.delivery_messages
          where guardian_id = $1 and week_id = $2`,
        [first.guardian_id, first.week_id],
      );
      const message = await tx.one<{ id: string }>(
        `insert into public.delivery_messages
           (guardian_id, week_id, round, channel, attempt, not_before, idempotency_key, created_at)
         values ($1, $2, $3, $4, 1, $5, $6, $7) returning id`,
        [
          first.guardian_id,
          first.week_id,
          round,
          channel,
          nextAllowed(now, quietHoursFor(first)),
          `ventana:${first.week_id}:${first.guardian_id}:r${round}:${channel}:1`,
          now,
        ],
      );
      for (const p of group) {
        await tx.query(
          `insert into public.deliveries (window_id, guardian_id, channel, attempt, status, message_id, attempted_at)
           values ($1, $2, $3, 1, 'pendiente', $4, $5)`,
          [p.window_id, p.guardian_id, channel, message.id, now],
        );
      }
      planned += 1;
    }

    // A window none of whose guardians can be reached is reported as failed ("sin canal").
    const unreachable = [...new Set(pairs.map((p) => p.window_id))].filter(
      (id) => !reachable.has(id),
    );
    if (unreachable.length > 0) {
      await tx.query(
        `update public.windows w set status = 'fallido'
          where w.id = any($1::uuid[]) and w.status = 'programado'
            and not exists (select 1 from public.deliveries d where d.window_id = w.id)`,
        [unreachable],
      );
    }
    return { promoted: promoted.length, planned, sinCanal, sinAutorizacion };
  });
}

// ── 2–3. Claim and send one message ────────────────────────────────────────────────────
interface Claimed {
  id: string;
  guardian_id: string;
  week_id: string;
  round: number;
  channel: Channel;
  attempt: number;
  idempotency_key: string;
  to: string | null;
  guardian_name: string;
  windows: { window_id: string; first_name: string }[];
  link: { token: string; path: string; expiresAt: Date };
}

type SendOutcome =
  | "sent"
  | "cancelled"
  | "uncertain"
  | null
  | { failed: string; next: "retry" | "fallback" | "none" };

async function claim(id: string, now: Date): Promise<Claimed | null> {
  return asSystem("delivery.claim", async (tx) => {
    const m = await tx.maybeOne<Omit<Claimed, "to" | "guardian_name" | "windows" | "link">>(
      `update public.delivery_messages set state = 'enviando', claimed_at = $2
        where id = $1 and state = 'pendiente' and not_before <= $2
        returning id, guardian_id, week_id, round, channel, attempt, idempotency_key`,
      [id, now],
    );
    if (!m) return null; // another run has it, or it is not due
    const windows = await tx.query<{ window_id: string; first_name: string }>(
      `select d.window_id, st.first_name from public.deliveries d
         join public.windows w on w.id = d.window_id
         join public.students st on st.id = w.student_id
        where d.message_id = $1 order by st.first_name, d.window_id`,
      [id],
    );
    const contact = await tx.maybeOne<{ to: string | null; guardian_name: string }>(
      `select case when $2 = 'whatsapp' then gc.phone_e164 else gc.email end as to,
              coalesce(g.preferred_name, split_part(g.full_name, ' ', 1)) as guardian_name
         from public.guardians g
         left join public.guardian_contacts gc on gc.guardian_id = g.id
        where g.id = $1`,
      [m.guardian_id, m.channel],
    );
    const link = await insertAccessLink(tx, {
      guardianId: m.guardian_id,
      windowId: windows.length === 1 ? windows[0]!.window_id : null,
      ttlDays: DELIVERY_POLICY.linkTtlDays,
      now,
    });
    await tx.query("update public.delivery_messages set access_link_id = $2 where id = $1", [
      id,
      link.id,
    ]);
    return {
      ...m,
      to: contact?.to ?? null,
      guardian_name: contact?.guardian_name ?? "",
      windows,
      link,
    };
  });
}

async function sendOne(id: string, now: Date, deps: DeliveryDeps): Promise<SendOutcome> {
  const m = await claim(id, now);
  if (!m) return null;
  if (!m.to) return fail(m.id, "no_address", false, now);

  let handedToProvider = false;
  try {
    return await asSystem("delivery.send", async (tx) => {
      // Lock the windows and re-check the approval gate right before sending: a window
      // edited since planning went back to 'borrador' and must not go out. The guardian is
      // re-checked too: quiet hours can hold a message overnight, and a link the office
      // revoked or a `datos` consent withdrawn since planning means the child is not named.
      const rows = await tx.query<{ id: string; ok: boolean }>(
        `select w.id, (w.status::text = any($2::text[]) and app.window_has_valid_approval(w)
                       and exists (select 1 from public.guardian_students gs
                                    where gs.guardian_id = $3 and gs.student_id = w.student_id
                                      and gs.verified_at is not null and gs.revoked_at is null)
                       and app.guardian_has_data_consent($3, w.student_id)) as ok
           from public.windows w where w.id = any($1::uuid[]) for update`,
        [m.windows.map((w) => w.window_id), DELIVERABLE, m.guardian_id],
      );
      const ok = new Set(rows.filter((r) => r.ok).map((r) => r.id));
      const windows = m.windows.filter((w) => ok.has(w.window_id));
      if (windows.length === 0) {
        await tx.query(
          "update public.delivery_messages set state = 'cancelado', error_code = 'window_not_deliverable' where id = $1",
          [m.id],
        );
        await tx.query(
          "update public.deliveries set status = 'fallido', error = 'window_not_deliverable' where message_id = $1",
          [m.id],
        );
        return "cancelled" as const;
      }
      const result = await deps.messenger.send(
        {
          channel: m.channel,
          to: m.to!,
          template: "ventana_lista",
          variables: {
            guardianName: m.guardian_name,
            firstNames: joinNames(windows.map((w) => w.first_name)),
            count: String(windows.length),
            url: new URL(m.link.path, deps.appUrl).toString(),
            expiresOn: formatLongDate(m.link.expiresAt),
          },
          idempotencyKey: m.idempotency_key,
        },
        tx,
      );
      handedToProvider = true;
      const sentIds = windows.map((w) => w.window_id);
      await tx.query(
        `update public.delivery_messages set state = 'aceptado', provider_id = $2, sent_at = $3
          where id = $1`,
        [m.id, result.providerId.slice(0, 200), now],
      );
      await tx.query(
        `update public.deliveries
            set status = case when window_id = any($2::uuid[]) then 'enviado'::public.delivery_status
                              else 'fallido'::public.delivery_status end,
                provider_id = $3,
                error = case when window_id = any($2::uuid[]) then null else 'window_not_deliverable' end
          where message_id = $1`,
        [m.id, sentIds, result.providerId.slice(0, 200)],
      );
      await tx.query(
        `update public.windows set status = 'entregado', delivered_at = coalesce(delivered_at, $2)
          where id = any($1::uuid[]) and status in ('programado', 'fallido')`,
        [sentIds, now],
      );
      return "sent" as const;
    });
  } catch (error) {
    const { code, retryable, uncertain } = classifySendError(error);
    if (handedToProvider || uncertain) {
      // The provider has it (or may have it) but we could not record it: never send again.
      await asSystem("delivery.uncertain", (tx) =>
        tx.query(
          "update public.delivery_messages set state = 'incierto', error_code = $2 where id = $1 and state = 'enviando'",
          [m.id, (handedToProvider ? `record_failed_${errorCode(error)}` : code).slice(0, 80)],
        ),
      );
      log.error("delivery.uncertain", error, { messageId: m.id });
      return "uncertain";
    }
    log.warn("delivery.send_failed", { messageId: m.id, errorCode: code, retryable });
    return fail(m.id, code, retryable, now);
  }
}

// ── Failure, retry and fallback (also used by provider status webhooks) ───────────────
export async function fail(
  messageId: string,
  code: string,
  retryable: boolean,
  now: Date,
): Promise<{ failed: string; next: "retry" | "fallback" | "none" }> {
  return asSystem("delivery.fail", (tx) => failInTx(tx, messageId, code, retryable, now));
}

export async function failInTx(
  tx: Tx,
  messageId: string,
  code: string,
  retryable: boolean,
  now: Date,
): Promise<{ failed: string; next: "retry" | "fallback" | "none" }> {
  const m = await tx.maybeOne<{
    id: string;
    guardian_id: string;
    week_id: string;
    round: number;
    channel: Channel;
    attempt: number;
  }>(
    `update public.delivery_messages set state = 'fallido', error_code = $2, failed_at = $3
      where id = $1 and state in ('enviando', 'aceptado', 'incierto')
      returning id, guardian_id, week_id, round, channel, attempt`,
    [messageId, code.slice(0, 80), now],
  );
  if (!m) return { failed: code, next: "none" };
  await tx.query(
    "update public.deliveries set status = 'fallido', error = $2 where message_id = $1 and status <> 'entregado'",
    [m.id, code.slice(0, 500)],
  );

  // The next attempt: same channel after a backoff, or the e-mail fallback.
  const contact = await tx.maybeOne<{
    email: string | null;
    quiet_start: string | null;
    quiet_end: string | null;
  }>(
    `select gc.email, np.quiet_start::text as quiet_start, np.quiet_end::text as quiet_end
       from public.guardians g
       left join public.guardian_contacts gc on gc.guardian_id = g.id
       left join public.notification_preferences np on np.guardian_id = g.id
      where g.id = $1`,
    [m.guardian_id],
  );
  const quiet = quietHoursFor(contact);
  let next: { channel: Channel; attempt: number; at: Date; kind: "retry" | "fallback" } | null =
    null;
  const max =
    m.channel === "whatsapp" ? DELIVERY_POLICY.whatsappAttempts : DELIVERY_POLICY.emailAttempts;
  if (retryable && m.attempt < max) {
    next = {
      channel: m.channel,
      attempt: m.attempt + 1,
      at: new Date(now.getTime() + backoffMinutes(m.attempt) * 60_000),
      kind: "retry",
    };
  } else if (m.channel === "whatsapp" && contact?.email) {
    next = { channel: "email", attempt: 1, at: now, kind: "fallback" };
  }

  if (next) {
    // Only windows that are still deliverable move on to the next attempt.
    const windows = await tx.query<{ window_id: string }>(
      `select d.window_id from public.deliveries d join public.windows w on w.id = d.window_id
        where d.message_id = $1 and w.status::text = any($2::text[])
          and app.window_has_valid_approval(w)
          and not exists (select 1 from public.deliveries d2
                           where d2.window_id = d.window_id and d2.guardian_id = d.guardian_id
                             and d2.channel = $3 and d2.attempt = $4)`,
      [m.id, DELIVERABLE, next.channel, next.attempt],
    );
    if (windows.length > 0) {
      const created = await tx.maybeOne<{ id: string }>(
        `insert into public.delivery_messages
           (guardian_id, week_id, round, channel, attempt, not_before, idempotency_key, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict do nothing returning id`,
        [
          m.guardian_id,
          m.week_id,
          m.round,
          next.channel,
          next.attempt,
          nextAllowed(next.at, quiet),
          `ventana:${m.week_id}:${m.guardian_id}:r${m.round}:${next.channel}:${next.attempt}`,
          now,
        ],
      );
      if (created) {
        for (const w of windows) {
          await tx.query(
            `insert into public.deliveries (window_id, guardian_id, channel, attempt, status, message_id, attempted_at)
             values ($1, $2, $3, $4, 'pendiente', $5, $6)`,
            [w.window_id, m.guardian_id, next.channel, next.attempt, created.id, now],
          );
        }
        return { failed: code, next: next.kind };
      }
    }
  }

  // Nothing more to try for this guardian. A window that reached nobody is 'fallido'.
  await tx.query(
    `update public.windows w set status = 'fallido'
      where w.status = 'programado'
        and w.id in (select d.window_id from public.deliveries d where d.message_id = $1)
        and not exists (select 1 from public.deliveries d where d.window_id = w.id
                         and d.status in ('enviado', 'entregado'))
        and not exists (select 1 from public.deliveries d
                          join public.delivery_messages dm on dm.id = d.message_id
                         where d.window_id = w.id and dm.state in ('pendiente', 'enviando'))`,
    [m.id],
  );
  return { failed: code, next: "none" };
}
