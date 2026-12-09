import { maskDestination } from "@/lib/auth/codes";
import { accessTokenSchema, insertAccessLink } from "@/lib/auth/links";
import { hmacHex } from "@/lib/crypto";
import { asSystem, withActor, type Actor } from "@/lib/db";
import type { Channel } from "@/lib/domain/enums";
import { formatLongDate } from "@/lib/format";
import { log } from "@/lib/log";
import type { Clock } from "@/lib/ports/clock";
import type { Messenger } from "@/lib/ports/messenger";

import { DELIVERY_POLICY } from "./policy";

/**
 * The personal link's landing (E5-04, E6-09). Reading the state of a link never spends it:
 * link-preview bots fetch the page; only the guardian's button press (a POST) exchanges it.
 */
export type LinkState =
  | { kind: "valid"; expiresAt: Date; guardianId: string; windowId: string | null }
  | { kind: "expired"; guardianId: string; windowId: string | null }
  | { kind: "used"; guardianId: string; windowId: string | null }
  | { kind: "not_verified" }
  | { kind: "invalid" };

export async function inspectAccessLink(rawToken: string, now: Date): Promise<LinkState> {
  const parsed = accessTokenSchema.safeParse(rawToken);
  if (!parsed.success) return { kind: "invalid" };
  return asSystem("delivery.link.inspect", async (tx) => {
    const link = await tx.maybeOne<{
      guardian_id: string;
      window_id: string | null;
      expires_at: Date;
      used_at: Date | null;
      revoked_at: Date | null;
      verified: boolean;
    }>(
      `select l.guardian_id, l.window_id, l.expires_at, l.used_at, l.revoked_at,
              exists (select 1 from public.guardian_students gs
                       where gs.guardian_id = l.guardian_id and gs.verified_at is not null
                         and gs.revoked_at is null) as verified
         from public.access_links l where l.token_hash = $1`,
      [hmacHex("access-link", parsed.data)],
    );
    if (!link || link.revoked_at) return { kind: "invalid" } as const;
    if (!link.verified) return { kind: "not_verified" } as const;
    const base = { guardianId: link.guardian_id, windowId: link.window_id };
    if (link.used_at) return { kind: "used", ...base } as const;
    if (link.expires_at <= now) return { kind: "expired", ...base } as const;
    return { kind: "valid", expiresAt: link.expires_at, ...base } as const;
  });
}

export type ReissueResult =
  | { status: "sent"; channel: Channel; hint: string; expiresAt: Date }
  | { status: "rate_limited" }
  | { status: "no_channel" }
  | { status: "still_valid" }
  | { status: "invalid" };

/**
 * One-tap re-send (E6-09): a new personal link to the channel the school has on file for the
 * link's guardian. It never goes anywhere the person pressing chooses, so a forwarded link
 * can only ever reach its owner. Limited per guardian per day.
 */
export async function reissueAccessLink(
  rawToken: string,
  deps: { clock: Clock; messenger: Messenger; appUrl: string },
): Promise<ReissueResult> {
  const now = deps.clock.now();
  const state = await inspectAccessLink(rawToken, now);
  if (state.kind === "valid") return { status: "still_valid" };
  if (state.kind !== "expired" && state.kind !== "used") return { status: "invalid" };

  return asSystem("delivery.link.reissue", async (tx) => {
    await tx.query("select pg_advisory_xact_lock(hashtext($1))", [`reissue:${state.guardianId}`]);
    const { recent } = await tx.one<{ recent: number }>(
      `select count(*)::int as recent from public.access_links l
        where l.guardian_id = $1 and l.created_at > $2::timestamptz - interval '24 hours'
          and not exists (select 1 from public.delivery_messages m where m.access_link_id = l.id)`,
      [state.guardianId, now],
    );
    if (recent >= DELIVERY_POLICY.reissuePerDay) return { status: "rate_limited" } as const;

    const c = await tx.maybeOne<{
      phone: string | null;
      email: string | null;
      whatsapp: boolean;
      preferred: Channel | null;
      name: string;
    }>(
      `select gc.phone_e164 as phone, gc.email,
              (gc.phone_e164 is not null and gc.whatsapp_opt_in_at is not null
               and exists (select 1 from public.consents k where k.guardian_id = g.id
                            and k.kind = 'whatsapp' and k.revoked_at is null)) as whatsapp,
              np.preferred_channel as preferred,
              coalesce(g.preferred_name, split_part(g.full_name, ' ', 1)) as name
         from public.guardians g
         left join public.guardian_contacts gc on gc.guardian_id = g.id
         left join public.notification_preferences np on np.guardian_id = g.id
        where g.id = $1`,
      [state.guardianId],
    );
    const channel: Channel | null =
      c?.preferred === "email" && c.email
        ? "email"
        : c?.whatsapp
          ? "whatsapp"
          : c?.email
            ? "email"
            : null;
    if (!c || !channel) return { status: "no_channel" } as const;
    const to = channel === "whatsapp" ? c.phone! : c.email!;

    const link = await insertAccessLink(tx, {
      guardianId: state.guardianId,
      windowId: state.windowId,
      ttlDays: DELIVERY_POLICY.linkTtlDays,
      now,
    });
    await deps.messenger.send(
      {
        channel,
        to,
        template: "enlace_acceso",
        variables: {
          guardianName: c.name,
          url: new URL(link.path, deps.appUrl).toString(),
          expiresOn: formatLongDate(link.expiresAt),
        },
        idempotencyKey: `enlace:${link.id}`,
      },
      tx,
    );
    log.info("delivery.link.reissued", { channel });
    return {
      status: "sent",
      channel,
      hint: maskDestination({ channel, value: to }),
      expiresAt: link.expiresAt,
    } as const;
  });
}

/**
 * E5-06: record the first time a guardian opens a delivered window, through the foundation
 * function (first open only; nothing else is tracked: no pixels, no read receipts). Safe to
 * call on every view; the family window page should call it too.
 */
export async function markWindowOpened(actor: Actor, windowId: string): Promise<boolean> {
  if (actor.kind !== "guardian") return false;
  try {
    await withActor(actor, (tx) => tx.query("select app.mark_window_opened($1)", [windowId]));
    return true;
  } catch {
    return false;
  }
}
