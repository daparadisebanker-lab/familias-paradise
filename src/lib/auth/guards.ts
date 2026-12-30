import "server-only";

import { notFound, redirect } from "next/navigation";
import { cache } from "react";

import type { Actor, SignedInActor, StaffRole } from "@/lib/db";
import { requestClock } from "@/lib/request-clock";

import { readSessionCookie } from "./cookies";
import { resolveSession } from "./sessions";

/**
 * Route guards per area. Call the matching require*() at the top of every layout AND every
 * page / action / route handler that reads data (layouts do not re-run on every navigation,
 * so a layout guard alone is not enough). The database applies row-level security in any
 * case; guards decide what the person is sent to.
 */
export const getActor = cache(async (): Promise<Actor> => {
  const actor = await resolveSession(await readSessionCookie(), await requestClock());
  return actor ?? { kind: "anonymous" };
});

export type GuardianActor = Extract<SignedInActor, { kind: "guardian" }>;
export type StaffActor = Extract<SignedInActor, { kind: "staff" }>;
export type StudentActor = Extract<SignedInActor, { kind: "student" }>;

/** Honest by Paradise: each role opens on its own work. */
const HONEST_HOME: Partial<Record<StaffRole, string>> = {
  honest_manager: "/honest",
  kitchen: "/honest",
  distribution: "/honest/entrega",
};

/** Where each person lands after signing in. */
export function homeFor(actor: Actor): string {
  switch (actor.kind) {
    case "guardian":
      return "/";
    case "student":
      return "/estudiante";
    case "staff":
      if (actor.role === "admin") return "/admin";
      if (HONEST_HOME[actor.role]) return HONEST_HOME[actor.role]!;
      if (actor.role === "leadership") return "/direccion";
      if (actor.role === "coordinator") return "/coordinacion";
      if (actor.role === "psychology") return "/bienestar";
      // The teacher's home: the week's work, most urgent first (src/app/docente/page.tsx).
      return "/docente";
    default:
      return "/entrar";
  }
}

export async function requireGuardian(): Promise<GuardianActor> {
  const actor = await getActor();
  if (actor.kind === "anonymous") redirect("/entrar");
  if (actor.kind !== "guardian") redirect(homeFor(actor));
  return actor;
}

export async function requireStudent(): Promise<StudentActor> {
  const actor = await getActor();
  if (actor.kind === "anonymous") redirect("/entrar");
  if (actor.kind !== "student") redirect(homeFor(actor));
  return actor;
}

/** Staff areas. A signed-in staff member without the role gets a 404 (the area is not theirs). */
export async function requireStaff(roles: readonly StaffRole[]): Promise<StaffActor> {
  const actor = await getActor();
  if (actor.kind === "anonymous") redirect("/entrar");
  if (actor.kind !== "staff") redirect(homeFor(actor));
  if (!roles.includes(actor.role)) notFound();
  return actor;
}

/** Roles per staff area (docs/ARCHITECTURE.md, "Areas and guards"). */
export const AREA_ROLES = {
  docente: ["teacher", "tutor", "coordinator", "psychology"],
  direccion: ["coordinator", "leadership"],
  coordinacion: ["coordinator"],
  bienestar: ["psychology"],
  silabos: ["teacher", "tutor", "coordinator", "psychology", "leadership"],
  perfil: ["teacher", "tutor", "coordinator", "leadership", "admin"],
  admision: ["coordinator", "leadership", "admin"],
  admin: ["admin"],
  // Honest by Paradise (docs/HONEST.md). `honest` is the whole area; the others, its parts.
  honest: ["honest_manager", "kitchen", "distribution"],
  honestKitchen: ["honest_manager", "kitchen"],
  honestDelivery: ["honest_manager", "distribution"],
  honestManager: ["honest_manager"],
} as const satisfies Record<string, readonly StaffRole[]>;
