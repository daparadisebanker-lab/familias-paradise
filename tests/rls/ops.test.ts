import { afterAll, beforeAll, expect, it } from "vitest";

import { SEED_VERSION } from "@/seed";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const H = "a".repeat(64);

/** Every signed-in persona, one per kind and role. */
const everyone = () => [
  db.as.guardian("rosa_torres"),
  db.as.student("mateo"),
  db.as.staff("lucia"),
  db.as.staff("rosa"),
  db.as.staff("teresa"),
  db.as.staff("mariela"),
  db.as.staff("karen"),
];

describeTable("auth_codes", () => {
  it("no signed-in role can read or write sign-in codes", async () => {
    await db.system((tx) =>
      tx.query(
        "insert into public.auth_codes (subject_kind, subject_id, channel, destination_hash, code_hash, expires_at) values ('guardian', $1, 'email', $2, $2, now() + interval '10 minutes')",
        [SEED.guardians.rosa_torres, H],
      ),
    );
    for (const s of everyone()) {
      await expectRefused(s.query("select id from public.auth_codes"), DENIED);
      await expectRefused(s.query("update public.auth_codes set attempts = 0"), DENIED);
    }
  });
});

describeTable("access_links", () => {
  it("no signed-in role can read or mint access links", async () => {
    for (const s of everyone()) {
      await expectRefused(s.query("select id from public.access_links"), DENIED);
      await expectRefused(
        s.query(
          "insert into public.access_links (guardian_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day')",
          [SEED.guardians.rosa_torres, H],
        ),
        DENIED,
      );
    }
  });
});

describeTable("sessions", () => {
  it("a person sees only the session they are using", async () => {
    const [mine, other] = await db.system(async (tx) => {
      const a = await tx.one<{ id: string }>(
        "insert into public.sessions (subject_kind, subject_id, created_via, expires_at) values ('guardian', $1, 'code', now() + interval '1 day') returning id",
        [SEED.guardians.rosa_torres],
      );
      const b = await tx.one<{ id: string }>(
        "insert into public.sessions (subject_kind, subject_id, created_via, expires_at) values ('guardian', $1, 'code', now() + interval '1 day') returning id",
        [SEED.guardians.jorge_quispe],
      );
      return [a.id, b.id];
    });
    const rosa = db.as.actor({
      kind: "guardian",
      id: SEED.guardians.rosa_torres!,
      sessionId: mine,
    });
    expect(
      (await rosa.query<{ id: string }>("select id from public.sessions")).map((r) => r.id),
    ).toEqual([mine]);
    // Claiming someone else's session id shows nothing.
    const forged = db.as.actor({
      kind: "guardian",
      id: SEED.guardians.rosa_torres!,
      sessionId: other,
    });
    expect(await forged.query("select id from public.sessions")).toEqual([]);
  });
  it("nobody signed in can create, extend or revoke sessions directly", async () => {
    for (const s of everyone()) {
      expect(await s.query("select id from public.sessions where false")).toEqual([]);
      await expectRefused(
        s.query("update public.sessions set expires_at = expires_at + interval '1 year'"),
        DENIED,
      );
      await expectRefused(
        s.query(
          "insert into public.sessions (subject_kind, subject_id, created_via, expires_at) values ('staff', $1, 'code', now() + interval '1 day')",
          [SEED.staff.karen],
        ),
        DENIED,
      );
    }
  });
});

describeTable("outbox", () => {
  it("no signed-in role can read or write the outbox", async () => {
    for (const s of everyone()) {
      await expectRefused(s.query("select id from public.outbox"), DENIED);
      await expectRefused(
        s.query(
          "insert into public.outbox (channel, to_address, template, adapter) values ('email', 'x@example.com', 't', 'fixture')",
        ),
        DENIED,
      );
    }
  });
});

describeTable("job_runs", () => {
  it("only admin reads job runs; nobody signed in writes them", async () => {
    await db.system((tx) =>
      tx.query("insert into public.job_runs (job, idempotency_key) values ('test.job', 'k1')"),
    );
    expect(
      (await db.as.staff("karen").query("select id from public.job_runs")).length,
    ).toBeGreaterThan(0);
    expect(await db.as.staff("teresa").query("select id from public.job_runs")).toEqual([]);
    expect(await db.as.guardian("rosa_torres").query("select id from public.job_runs")).toEqual([]);
    await expectRefused(
      db.as
        .staff("karen")
        .query("insert into public.job_runs (job, idempotency_key) values ('test.job', 'k2')"),
      DENIED,
    );
  });
  it("a job runs once per idempotency key", async () => {
    await expectRefused(
      db.system((tx) =>
        tx.query("insert into public.job_runs (job, idempotency_key) values ('test.job', 'k1')"),
      ),
      /duplicate key/,
    );
  });
});

describeTable("media_objects", () => {
  it("nobody signed in reads or writes stored media; only the system does", async () => {
    await db.system((tx) =>
      tx.query(
        "insert into public.media_objects (key, content_type, bytes) values ('test/rls-probe.bin', 'application/octet-stream', '\\x00'::bytea)",
      ),
    );
    for (const s of everyone()) {
      await expectRefused(s.query("select key from public.media_objects"), DENIED);
      await expectRefused(
        s.query(
          "insert into public.media_objects (key, content_type, bytes) values ('test/x.bin', 'a/b', '\\x00'::bytea)",
        ),
        DENIED,
      );
    }
    await expectRefused(
      db.system((tx) =>
        tx.query(
          "insert into public.media_objects (key, content_type, bytes) values ('../etc', 'a/b', '\\x00'::bytea)",
        ),
      ),
      /check constraint/,
    );
  });
});

describeTable("demo_seed", () => {
  it("nobody signed in reads or writes the seed version; the seed writes one row", async () => {
    const row = await db.system((tx) =>
      tx.one<{ version: string }>("select version from public.demo_seed"),
    );
    expect(row.version).toBe(SEED_VERSION);
    for (const s of everyone()) {
      await expectRefused(s.query("select version from public.demo_seed"), DENIED);
      await expectRefused(s.query("update public.demo_seed set version = 'x'"), DENIED);
    }
    await expectRefused(
      db.system((tx) =>
        tx.query("insert into public.demo_seed (id, version) values (false, 'otra')"),
      ),
      /check constraint/,
    );
  });
});

describeTable("audit_log", () => {
  it("only admin reads the audit log", async () => {
    expect(
      (await db.as.staff("karen").query("select id from public.audit_log")).length,
    ).toBeGreaterThan(0);
    for (const s of [
      db.as.guardian("rosa_torres"),
      db.as.student("mateo"),
      db.as.staff("lucia"),
      db.as.staff("teresa"),
    ]) {
      expect(await s.query("select id from public.audit_log")).toEqual([]);
    }
  });
  it("anyone signed in may append an entry about themselves, never about someone else", async () => {
    const rosa = db.as.guardian("rosa_torres");
    await rosa.query(
      "insert into public.audit_log (actor_kind, actor_id, action) values ('guardian', $1, 'window.viewed')",
      [SEED.guardians.rosa_torres],
    );
    await expectRefused(
      rosa.query(
        "insert into public.audit_log (actor_kind, actor_id, action) values ('guardian', $1, 'window.viewed')",
        [SEED.guardians.jorge_quispe],
      ),
      DENIED,
    );
    await expectRefused(
      rosa.query(
        "insert into public.audit_log (actor_kind, actor_id, action) values ('system', null, 'system.run')",
      ),
      DENIED,
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.audit_log (actor_kind, actor_id, actor_role, action) values ('staff', $1, 'admin', 'x.y')",
          [SEED.staff.lucia],
        ),
      DENIED,
    );
  });
  it("is append-only for everyone, the system included", async () => {
    await expectRefused(
      db.as.staff("karen").query("update public.audit_log set action = 'x.y'"),
      DENIED,
    );
    await expectRefused(db.as.staff("karen").query("delete from public.audit_log"), DENIED);
    await expectRefused(
      db.system((tx) => tx.query("update public.audit_log set action = 'x.y'")),
      /append_only/,
    );
    await expectRefused(
      db.system((tx) => tx.query("delete from public.audit_log")),
      /append_only/,
    );
    await expectRefused(
      db.system((tx) => tx.query("truncate public.audit_log")),
      /append_only|permission denied/,
    );
  });
  it("every asSystem call leaves a reason in the log", async () => {
    await db.system(async () => undefined, "test.audit_reason");
    const row = await db.system((tx) =>
      tx.maybeOne(
        "select 1 from public.audit_log where action = 'system.run' and detail ->> 'reason' = 'test.audit_reason'",
      ),
    );
    expect(row).toBeTruthy();
  });
});
