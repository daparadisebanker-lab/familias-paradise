import { readFile } from "node:fs/promises";

import { setDriver } from "@/lib/db/internal/connection";
import { createPgliteDriver, type PgliteDriver } from "@/lib/db/internal/pglite";
import { asSystem, withActor, type Actor, type Row, type StaffRole, type Tx } from "@/lib/db";
import { fixedClock, type Clock } from "@/lib/ports/clock";
import { createMemoryMediaStore } from "@/lib/ports/media";
import { createFixtureMessenger } from "@/lib/ports/messenger";
import { createFixtureDrafter } from "@/lib/ports/drafter";
import { createFixtureTranscriber } from "@/lib/ports/transcriber";
import { setPorts } from "@/lib/ports";
import { DEMO_NOW, SEED } from "@/seed";
import { STAFF } from "@/seed/data";

import { SNAPSHOT } from "./global-setup";

export { SEED, DEMO_NOW };

/**
 * The test harness every engineer uses.
 *
 *   const db = await freshDb();             // seeded database, private to this file
 *   await db.as.guardian("rosa_torres").query("select …")
 *   await db.system((tx) => tx.query(…))    // asSystem, for arranging data
 *   db.clock.set("2027-05-28T16:00:00-05:00")
 *
 * Every helper goes through the real withActor()/asSystem(), so row-level security in tests
 * is exactly what runs in the app.
 */
export interface TestDb {
  driver: PgliteDriver;
  clock: MutableClock;
  media: ReturnType<typeof createMemoryMediaStore>;
  as: {
    guardian(key: string): Session;
    staff(key: string): Session;
    student(key: string): Session;
    anon(): Session;
    actor(actor: Actor): Session;
  };
  actors: {
    guardian(key: string): Actor;
    staff(key: string): Actor;
    student(key: string): Actor;
    anon: Actor;
  };
  system<T>(fn: (tx: Tx) => Promise<T>, reason?: string): Promise<T>;
  close(): Promise<void>;
}

export interface Session {
  actor: Actor;
  query<T extends Row = Row>(text: string, params?: readonly unknown[]): Promise<T[]>;
  one<T extends Row = Row>(text: string, params?: readonly unknown[]): Promise<T>;
  /** Run several statements in one transaction as this actor. */
  tx<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}

export interface MutableClock extends Clock {
  set(at: Date | string): void;
  advance(ms: number): void;
}

export function mutableClock(start: Date | string = DEMO_NOW): MutableClock {
  let t = new Date(start).getTime();
  return {
    now: () => new Date(t),
    set: (at) => {
      t = fixedClock(at).now().getTime();
    },
    advance: (ms) => {
      t += ms;
    },
  };
}

const staffRole = (key: string): StaffRole => {
  const s = STAFF.find((x) => x.key === key);
  if (!s) throw new Error(`Unknown seed staff "${key}"`);
  return s.role;
};

function id(map: Record<string, string>, key: string, what: string): string {
  const v = map[key];
  if (!v) throw new Error(`Unknown seed ${what} "${key}"`);
  return v;
}

export async function freshDb(options: { seeded?: boolean } = {}): Promise<TestDb> {
  const file = options.seeded === false ? SNAPSHOT.empty : SNAPSHOT.seeded;
  const driver = await createPgliteDriver({ loadDataDir: new Blob([await readFile(file)]) });
  setDriver(driver);
  const clock = mutableClock();
  const media = createMemoryMediaStore();
  setPorts({
    clock,
    media,
    messenger: createFixtureMessenger(),
    drafter: createFixtureDrafter(),
    transcriber: createFixtureTranscriber(media),
  });

  const actors = {
    guardian: (key: string): Actor => ({
      kind: "guardian",
      id: id(SEED.guardians, key, "guardian"),
    }),
    staff: (key: string): Actor => ({
      kind: "staff",
      id: id(SEED.staff, key, "staff"),
      role: staffRole(key),
    }),
    student: (key: string): Actor => ({ kind: "student", id: id(SEED.students, key, "student") }),
    anon: { kind: "anonymous" } as Actor,
  };
  const session = (actor: Actor): Session => ({
    actor,
    query: (text, params) => withActor(actor, (tx) => tx.query(text, params)),
    one: (text, params) => withActor(actor, (tx) => tx.one(text, params)),
    tx: (fn) => withActor(actor, fn),
  });

  return {
    driver,
    clock,
    media,
    actors,
    as: {
      guardian: (key) => session(actors.guardian(key)),
      staff: (key) => session(actors.staff(key)),
      student: (key) => session(actors.student(key)),
      anon: () => session(actors.anon),
      actor: (actor) => session(actor),
    },
    system: (fn, reason = "test.arrange") => asSystem(reason, fn),
    async close() {
      setDriver(null);
      setPorts(null);
      await driver.close();
    },
  };
}

/** Assert a promise is refused by the database (privilege, RLS or an invariant trigger). */
export async function expectRefused(promise: Promise<unknown>, pattern?: RegExp): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const message = (error as Error).message;
    if (pattern && !pattern.test(message)) {
      throw new Error(`Refused, but with an unexpected reason: ${message}`);
    }
    return message;
  }
  throw new Error("Expected the database to refuse, but it succeeded");
}

/** Matches Postgres refusals caused by privileges or row-level security. */
export const DENIED = /permission denied|row-level security|violates row-level security/;
