import { z } from "zod";

export const STAFF_ROLES = [
  "teacher",
  "tutor",
  "coordinator",
  "psychology",
  "leadership",
  "admin",
  // Honest by Paradise (docs/HONEST.md): menus and money, the kitchen, the hand-over.
  "honest_manager",
  "kitchen",
  "distribution",
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Who is asking. Every request-scoped query runs as one of these (see withActor). */
export type Actor =
  | { kind: "guardian"; id: string; sessionId?: string }
  | { kind: "student"; id: string; sessionId?: string }
  | { kind: "staff"; id: string; role: StaffRole; sessionId?: string }
  | { kind: "anonymous" };

export type SignedInActor = Exclude<Actor, { kind: "anonymous" }>;

export const actorSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("guardian"), id: z.uuid(), sessionId: z.uuid().optional() }),
  z.object({ kind: z.literal("student"), id: z.uuid(), sessionId: z.uuid().optional() }),
  z.object({
    kind: z.literal("staff"),
    id: z.uuid(),
    role: z.enum(STAFF_ROLES),
    sessionId: z.uuid().optional(),
  }),
  z.object({ kind: z.literal("anonymous") }),
]);

/** The JWT-style claims the RLS policies read through auth.uid() / auth.jwt(). */
export function claimsFor(actor: SignedInActor): Record<string, string> {
  const claims: Record<string, string> = {
    sub: actor.id,
    role: "authenticated",
    app_kind: actor.kind,
  };
  if (actor.kind === "staff") claims.app_staff_role = actor.role;
  if (actor.sessionId) claims.sid = actor.sessionId;
  return claims;
}
