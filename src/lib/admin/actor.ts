import type { Actor } from "@/lib/db";

/** The admin console acts as a signed-in staff member; RLS checks the role on every query. */
export type StaffActor = Extract<Actor, { kind: "staff" }>;
