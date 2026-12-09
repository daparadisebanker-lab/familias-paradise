import { afterAll, beforeAll, expect, it } from "vitest";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const STAFF_KEYS = ["lucia", "andres", "rosa", "teresa", "mariela"] as const;

describeTable("consent_decisions", () => {
  it("grants and revocations write their own history rows", async () => {
    const rows = await db.as
      .guardian("jorge_quispe")
      .query<{ decision: string }>(
        "select decision from public.consent_decisions where student_id = $1 and kind = 'imagen' order by decided_at",
        [SEED.students.mateo],
      );
    expect(rows.map((r) => r.decision)).toEqual(["otorgado", "retirado", "otorgado"]);
  });
  it("a guardian reads only their own decisions", async () => {
    const rows = await db.as
      .guardian("rosa_torres")
      .query<{ guardian_id: string }>("select guardian_id from public.consent_decisions");
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.guardian_id))).toEqual(new Set([SEED.guardians.rosa_torres]));
  });
  it("a guardian records a decline only for their own child, in their own name", async () => {
    const sql =
      "insert into public.consent_decisions (guardian_id, student_id, kind, version, decision) values ($1, $2, 'voz', '1.0', $3)";
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(sql, [SEED.guardians.rosa_torres, SEED.students.camila, "denegado"]),
      DENIED,
    );
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(sql, [SEED.guardians.jorge_quispe, SEED.students.valentina, "denegado"]),
      DENIED,
    );
    // A grant must go through consents (the trigger writes the history), never directly.
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(sql, [SEED.guardians.rosa_torres, SEED.students.valentina, "otorgado"]),
      DENIED,
    );
    expect(
      await db.as
        .guardian("rosa_torres")
        .query(`${sql} returning id`, [
          SEED.guardians.rosa_torres,
          SEED.students.valentina,
          "denegado",
        ]),
    ).toHaveLength(1);
  });
  it("history is append-only, for everyone", async () => {
    await expectRefused(
      db.system((tx) => tx.query("update public.consent_decisions set decision = 'otorgado'")),
      /append_only/,
    );
    await expectRefused(
      db.system((tx) => tx.query("delete from public.consent_decisions")),
      /append_only/,
    );
  });
  it("staff other than admin, and students, read no decisions; admin reads them", async () => {
    for (const k of STAFF_KEYS)
      expect(await db.as.staff(k).query("select id from public.consent_decisions")).toEqual([]);
    expect(await db.as.student("mateo").query("select id from public.consent_decisions")).toEqual(
      [],
    );
    expect(
      (await db.as.staff("karen").query("select id from public.consent_decisions")).length,
    ).toBeGreaterThan(0);
  });
});

describeTable("notification_preferences", () => {
  // One table (0100), written from /cuenta and read by the delivery job.
  const G = SEED.guardians;
  it("a guardian writes and reads only their own preferences", async () => {
    const rosa = db.as.guardian("rosa_torres");
    await rosa.query(
      "insert into public.notification_preferences (guardian_id, preferred_channel, quiet_start, quiet_end) values ($1, 'whatsapp', '21:00', '06:00')",
      [G.rosa_torres],
    );
    await db.system((tx) =>
      tx.query(
        "insert into public.notification_preferences (guardian_id, quiet_start, quiet_end) values ($1, '20:00', '08:00')",
        [G.carmen_paredes],
      ),
    );
    expect(
      (
        await rosa.query<{ guardian_id: string }>(
          "select guardian_id from public.notification_preferences",
        )
      ).map((r) => r.guardian_id),
    ).toEqual([G.rosa_torres]);
    // Not for someone else, not even in the same family.
    await expectRefused(
      rosa.query(
        "insert into public.notification_preferences (guardian_id, preferred_channel) values ($1, 'email')",
        [G.jorge_quispe],
      ),
      DENIED,
    );
    expect(
      await db.as.guardian("jorge_quispe").query("select * from public.notification_preferences"),
    ).toEqual([]);
    expect(
      await db.as
        .guardian("jorge_quispe")
        .query(
          "update public.notification_preferences set preferred_channel = 'email' returning guardian_id",
        ),
    ).toEqual([]);
    expect(
      await rosa.query(
        "update public.notification_preferences set preferred_channel = 'whatsapp' where guardian_id = $1 returning guardian_id",
        [G.carmen_paredes],
      ),
    ).toEqual([]);
    await expectRefused(rosa.query("delete from public.notification_preferences"), DENIED);
  });
  it("quiet hours need both ends, and different ones", async () => {
    const jorge = db.as.guardian("jorge_quispe");
    await expectRefused(
      jorge.query(
        "insert into public.notification_preferences (guardian_id, quiet_start) values ($1, '21:00')",
        [G.jorge_quispe],
      ),
      /check constraint/,
    );
    await expectRefused(
      jorge.query(
        "insert into public.notification_preferences (guardian_id, quiet_start, quiet_end) values ($1, '21:00', '21:00')",
        [G.jorge_quispe],
      ),
      /check constraint/,
    );
  });
  it("staff and students cannot read or write them; the office reads but cannot change", async () => {
    for (const s of [...STAFF_KEYS.map((k) => db.as.staff(k)), db.as.student("mateo")]) {
      expect(await s.query("select * from public.notification_preferences")).toEqual([]);
      await expectRefused(
        s.query(
          "insert into public.notification_preferences (guardian_id, preferred_channel) values ($1, 'email')",
          [G.carmen_paredes],
        ),
        DENIED,
      );
    }
    const karen = db.as.staff("karen");
    expect((await karen.query("select * from public.notification_preferences")).length).toBe(2);
    expect(
      await karen.query(
        "update public.notification_preferences set preferred_channel = null returning 1",
      ),
    ).toEqual([]);
    await expectRefused(
      db.as.anon().query("select guardian_id from public.notification_preferences"),
      DENIED,
    );
  });
});

describeTable("data_requests", () => {
  it("a guardian files a deletion request for themselves only, once at a time", async () => {
    const g = db.as.guardian("carmen_paredes");
    await g.query(
      "insert into public.data_requests (guardian_id, kind, status) values ($1, 'eliminacion', 'pendiente')",
      [SEED.guardians.carmen_paredes],
    );
    await expectRefused(
      g.query(
        "insert into public.data_requests (guardian_id, kind, status) values ($1, 'eliminacion', 'pendiente')",
        [SEED.guardians.carmen_paredes],
      ),
      /duplicate key/,
    );
    await expectRefused(
      g.query(
        "insert into public.data_requests (guardian_id, kind, status) values ($1, 'eliminacion', 'pendiente')",
        [SEED.guardians.luis_mendoza],
      ),
      DENIED,
    );
  });
  it("a guardian cannot mark their own deletion as done, or scope it to another child", async () => {
    const g = db.as.guardian("luis_mendoza");
    await expectRefused(
      g.query(
        "insert into public.data_requests (guardian_id, kind, status, resolved_at) values ($1, 'eliminacion', 'atendida', now())",
        [SEED.guardians.luis_mendoza],
      ),
      DENIED,
    );
    await expectRefused(
      g.query(
        "insert into public.data_requests (guardian_id, kind, status, student_id) values ($1, 'eliminacion', 'pendiente', $2)",
        [SEED.guardians.luis_mendoza, SEED.students.valentina],
      ),
      DENIED,
    );
    expect(
      await g.query("update public.data_requests set status = 'atendida' returning id"),
    ).toEqual([]);
  });
  it("another family never sees the request; only admin resolves it, in their own name", async () => {
    expect(
      await db.as.guardian("luis_mendoza").query("select id from public.data_requests"),
    ).toEqual([]);
    for (const k of STAFF_KEYS) {
      expect(await db.as.staff(k).query("select id from public.data_requests")).toEqual([]);
      expect(
        await db.as
          .staff(k)
          .query("update public.data_requests set status = 'en_proceso' returning id"),
      ).toEqual([]);
    }
    await expectRefused(
      db.as
        .staff("karen")
        .query(
          "update public.data_requests set status = 'atendida', resolved_at = now(), resolved_by = $1",
          [SEED.staff.lucia],
        ),
      DENIED,
    );
    const done = await db.as
      .staff("karen")
      .query(
        "update public.data_requests set status = 'atendida', resolved_at = now(), resolved_by = $1 returning id",
        [SEED.staff.karen],
      );
    expect(done).toHaveLength(1);
    await expectRefused(
      db.as.staff("karen").query("update public.data_requests set status = 'en_proceso'"),
      /data_request_closed/,
    );
    await expectRefused(
      db.system((tx) => tx.query("delete from public.data_requests")),
      /append_only/,
    );
  });
});

describeTable("roster_imports", () => {
  const insert =
    "insert into public.roster_imports (created_by, school_year, payload_hash) values ($1, 2027, repeat('a', 64)) returning id";
  it("only the admin creates and reads imports, in their own name", async () => {
    for (const k of STAFF_KEYS) {
      await expectRefused(db.as.staff(k).query(insert, [SEED.staff[k]]), DENIED);
    }
    await expectRefused(db.as.guardian("rosa_torres").query(insert, [SEED.staff.karen]), DENIED);
    await expectRefused(db.as.staff("karen").query(insert, [SEED.staff.lucia]), DENIED);
    expect(await db.as.staff("karen").query(insert, [SEED.staff.karen])).toHaveLength(1);
    for (const k of STAFF_KEYS)
      expect(await db.as.staff(k).query("select id from public.roster_imports")).toEqual([]);
    expect(await db.as.student("mateo").query("select id from public.roster_imports")).toEqual([]);
  });
});

describeTable("retention_settings", () => {
  it("only the admin reads and changes retention; never active without counsel's confirmation", async () => {
    for (const k of STAFF_KEYS) {
      expect(await db.as.staff(k).query("select * from public.retention_settings")).toEqual([]);
      expect(
        await db.as
          .staff(k)
          .query("update public.retention_settings set capture_audio_days = 1 returning id"),
      ).toEqual([]);
    }
    expect(
      await db.as.guardian("rosa_torres").query("select * from public.retention_settings"),
    ).toEqual([]);
    await expectRefused(
      db.as.staff("karen").query("update public.retention_settings set mode = 'activo'"),
      /check constraint/,
    );
    await expectRefused(
      db.as.staff("karen").query("delete from public.retention_settings"),
      DENIED,
    );
    const [row] = await db.as
      .staff("karen")
      .query<{ capture_audio_days: number }>(
        "select capture_audio_days from public.retention_settings",
      );
    expect(row?.capture_audio_days).toBe(90);
  });
});

it("admin writes to roster tables are audited with changed column names, never values", async () => {
  await db.as
    .staff("karen")
    .query("update public.guardians set preferred_name = 'Carmencita' where id = $1", [
      SEED.guardians.carmen_paredes,
    ]);
  const [entry] = await db.system((tx) =>
    tx.query<{ action: string; actor_role: string; detail: { fields: string[] } }>(
      "select action, actor_role, detail from public.audit_log where entity = 'guardians' and entity_id = $1 order by id desc limit 1",
      [SEED.guardians.carmen_paredes],
    ),
  );
  expect(entry).toMatchObject({ action: "guardians.update", actor_role: "admin" });
  expect(entry!.detail.fields).toEqual(["preferred_name"]);
  expect(JSON.stringify(entry!.detail)).not.toContain("Carmencita");
});

it("admin reads no window content, replies or captures through the database", async () => {
  const k = db.as.staff("karen");
  expect(await k.query("select id from public.windows")).toEqual([]);
  expect(await k.query("select id from public.replies")).toEqual([]);
  expect(await k.query("select id from public.captures")).toEqual([]);
  expect(await k.query("select id from public.window_behind")).toEqual([]);
  await expectRefused(
    k.query("select * from app.read_window_for_review($1, 'revisión de prueba')", [
      SEED.window("valentina", 12),
    ]),
    /forbidden/,
  );
});

it("the guardian's family view shows the same household by name and other households without names", async () => {
  const carmen = await db.as
    .guardian("carmen_paredes")
    .query<{ full_name: string | null; same_household: boolean }>(
      "select * from app.my_family_access()",
    );
  expect(carmen.some((r) => !r.same_household && r.full_name === null)).toBe(true);
  expect(JSON.stringify(carmen)).not.toContain("Luis");
  const rosa = await db.as
    .guardian("rosa_torres")
    .query<{ full_name: string | null }>("select * from app.my_family_access()");
  expect(rosa.map((r) => r.full_name)).toContain("Jorge Quispe Ramos");
  expect(JSON.stringify(rosa)).not.toMatch(/Milagros|Carmen|Pedro/);
  expect(await db.as.staff("lucia").query("select * from app.my_family_access()")).toEqual([]);
});
