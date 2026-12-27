import { afterAll, beforeAll, expect, it } from "vitest";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

/**
 * Honest by Paradise (migrations 1100–1103): who reads what, and that orders, payments and
 * restrictions are written only by the functions. Behaviour: tests/honest/flow.test.ts.
 * Staff: paola (manager), marco (kitchen), elena (distribution), karen (school office).
 */
let db: TestDb;
const NOW = "2027-05-27T10:00:00-05:00";
let valentina: string; // an order of the demo family, unpaid, for Friday
beforeAll(async () => {
  db = await freshDb();
  valentina = await order(db, "rosa_torres", "valentina");
});
afterAll(() => db.close());

async function order(db: TestDb, guardian: string, student: string): Promise<string> {
  const g = db.as.guardian(guardian);
  const menu = await g.one<{ id: string }>(
    "select id from public.honest_menus where day = '2027-05-28'",
  );
  const p = await g.query<{ product_id: string; name: string }>(
    "select product_id, name from app.honest_menu_products($1)",
    [menu.id],
  );
  const ids = ["Quinua blanca", "Pollo a la plancha con hierbas", "Brócoli al vapor"].map(
    (n) => p.find((x) => x.name === n)!.product_id,
  );
  const row = await g.one<{ id: string }>(
    "select app.honest_place_order($1, $2, $3::uuid[], $4) as id",
    [SEED.students[student], menu.id, ids, NOW],
  );
  return row.id;
}

const count = async (who: ReturnType<TestDb["as"]["staff"]>, table: string) =>
  (await who.query(`select 1 from public.${table}`)).length;

function catalogue(table: string) {
  it("the manager and the kitchen read it; families, teachers, distribution and anon do not", async () => {
    expect(await count(db.as.staff("paola"), table)).toBeGreaterThan(0);
    expect(await count(db.as.staff("marco"), table)).toBeGreaterThan(0);
    for (const who of [
      db.as.guardian("rosa_torres"),
      db.as.student("mateo"),
      db.as.staff("lucia"),
      db.as.staff("karen"),
      db.as.staff("elena"),
    ])
      expect(await count(who, table)).toBe(0);
    await expectRefused(count(db.as.anon(), table), DENIED);
  });
}

describeTable("honest_ingredients", () => {
  catalogue("honest_ingredients");
  it("only the manager writes it, and only with known allergens", async () => {
    const insert = (a: string) =>
      `insert into public.honest_ingredients (name, unit, allergens) values ('Prueba', 'g', '{${a}}')`;
    await expectRefused(db.as.staff("marco").query(insert("")), DENIED);
    await expectRefused(db.as.guardian("rosa_torres").query(insert("")), DENIED);
    await expectRefused(db.as.staff("paola").query(insert("kriptonita")), /check constraint/);
    await db.as.staff("paola").query(insert("leche"));
    await expectRefused(
      db.as.staff("paola").query("delete from public.honest_ingredients"),
      DENIED,
    );
  });
});

describeTable("honest_products", () => {
  catalogue("honest_products");
  it("only the manager writes it, and a product never changes its kind", async () => {
    await expectRefused(
      db.as
        .staff("marco")
        .query("insert into public.honest_products (kind, name) values ('base', 'X y')"),
      DENIED,
    );
    expect(
      await db.as
        .staff("marco")
        .query("update public.honest_products set active = false returning id"),
    ).toEqual([]);
    await expectRefused(
      db.as
        .staff("paola")
        .query("update public.honest_products set kind = 'salsa' where kind = 'base'"),
      /honest_product_kind_immutable/,
    );
  });
});

describeTable("honest_recipes", () => {
  catalogue("honest_recipes");
  it("is written only by its function, by the manager, and never changed", async () => {
    await expectRefused(
      db.as
        .staff("paola")
        .query(
          "insert into public.honest_recipes (product_id, version) select id, 9 from public.honest_products limit 1",
        ),
      DENIED,
    );
    await expectRefused(
      db.as
        .staff("marco")
        .query("select app.honest_publish_recipe($1, '[]', now())", [SEED.staff.marco]),
      /forbidden/,
    );
    await expectRefused(
      db.system((tx) => tx.query("update public.honest_recipes set version = 9")),
      /append|immutable|forbid/i,
    );
  });
});

describeTable("honest_recipe_items", () => {
  catalogue("honest_recipe_items");
  it("is never changed, even by the system", async () => {
    await expectRefused(
      db.as.staff("paola").query("update public.honest_recipe_items set quantity = 1"),
      DENIED,
    );
    await expectRefused(db.system((tx) => tx.query("delete from public.honest_recipe_items")));
  });
});

describeTable("honest_recipe_steps", () => {
  catalogue("honest_recipe_steps");
  it("is written only by its function, by the manager, and never changed", async () => {
    const recipe = await db.as
      .staff("paola")
      .one<{ id: string }>("select id from public.honest_recipes limit 1");
    const step = "select app.honest_record_step($1, 1, '', null, null, now())";
    for (const who of [
      db.as.staff("marco"),
      db.as.staff("karen"),
      db.as.guardian("rosa_torres"),
      db.as.student("mateo"),
    ])
      await expectRefused(who.query(step, [recipe.id]), /forbidden/);
    await expectRefused(db.as.anon().query(step, [recipe.id]), DENIED);
    await expectRefused(
      db.as.staff("paola").query("update public.honest_recipe_steps set note = 'x'"),
      DENIED,
    );
    await expectRefused(
      db.system((tx) => tx.query("delete from public.honest_recipe_steps")),
      /append/,
    );
  });
});

const comboTable = (table: "honest_combos" | "honest_combo_items") => {
  catalogue(table);
  it("is written only by its function, by the manager", async () => {
    await expectRefused(db.as.staff("paola").query(`delete from public.${table}`), DENIED);
    const save = "select app.honest_save_combo(null, 'Prueba', '', '{}', true, now())";
    await expectRefused(db.as.staff("marco").query(save), /forbidden/);
    await expectRefused(db.as.guardian("rosa_torres").query(save), /forbidden/);
    await expectRefused(db.as.anon().query(save), DENIED);
  });
  it("a family reads reviewed ones of a published menu, by the function", async () => {
    const g = db.as.guardian("rosa_torres");
    const menu = await g.one<{ id: string }>(
      "select id from public.honest_menus where day = '2027-05-28'",
    );
    const read = "select * from app.honest_menu_combos($1)";
    expect((await g.query(read, [menu.id])).length).toBeGreaterThan(0);
    for (const who of [db.as.staff("lucia"), db.as.student("mateo")])
      expect(await who.query(read, [menu.id])).toEqual([]);
  });
};
describeTable("honest_combos", () => comboTable("honest_combos"));
describeTable("honest_combo_items", () => comboTable("honest_combo_items"));

describeTable("honest_menus", () => {
  it("a family reads published menus only; teachers and students none", async () => {
    await db.as.staff("paola").query(
      `insert into public.honest_menus (day, orders_close_at, changes_close_at, lunch_price_cents, created_by)
       values ('2027-06-03', '2027-06-02T17:00-05', '2027-06-02T17:00-05', 1400, auth.uid())`,
    );
    expect(await count(db.as.guardian("rosa_torres"), "honest_menus")).toBe(5);
    expect(await count(db.as.staff("elena"), "honest_menus")).toBe(6);
    expect(await count(db.as.staff("lucia"), "honest_menus")).toBe(0);
    expect(await count(db.as.student("mateo"), "honest_menus")).toBe(0);
    await expectRefused(count(db.as.anon(), "honest_menus"), DENIED);
  });
  it("only the manager writes it, in their own name", async () => {
    const insert = (by: string) =>
      `insert into public.honest_menus (day, orders_close_at, changes_close_at, lunch_price_cents, created_by)
       values ('2027-06-04', '2027-06-03T17:00-05', '2027-06-03T17:00-05', 1400, ${by})`;
    await expectRefused(db.as.staff("marco").query(insert("auth.uid()")), DENIED);
    await expectRefused(db.as.staff("paola").query(insert(`'${SEED.staff.marco}'`)), DENIED);
    expect(
      await db.as
        .guardian("rosa_torres")
        .tx((tx) => tx.query("update public.honest_menus set lunch_price_cents = 1 returning id")),
    ).toEqual([]);
  });
});

describeTable("honest_menu_items", () => {
  it("a family reads a published menu through the function, never the table or a draft", async () => {
    const g = db.as.guardian("rosa_torres");
    expect(await count(g, "honest_menu_items")).toBe(0);
    const draft = await db.system((tx) =>
      tx.one<{ id: string }>(
        "select id from public.honest_menus where status = 'borrador' limit 1",
      ),
    );
    await db.as
      .staff("paola")
      .query(
        "insert into public.honest_menu_items (menu_id, product_id) select $1, id from public.honest_products limit 1",
        [draft.id],
      );
    expect(await g.query("select * from app.honest_menu_products($1)", [draft.id])).toEqual([]);
    await expectRefused(
      db.as
        .staff("marco")
        .query(
          "insert into public.honest_menu_items (menu_id, product_id) select $1, id from public.honest_products",
          [draft.id],
        ),
      DENIED,
    );
    await expectRefused(count(db.as.anon(), "honest_menu_items"), DENIED);
  });
});

describeTable("honest_restrictions", () => {
  it("only the child's guardians and the office read them", async () => {
    const read = async (who: ReturnType<TestDb["as"]["staff"]>) =>
      (
        await who.query<{ student_id: string }>("select student_id from public.honest_restrictions")
      ).map((r) => r.student_id);
    expect(await read(db.as.guardian("rosa_torres"))).toEqual([SEED.students.valentina]);
    expect(await read(db.as.guardian("jorge_quispe"))).toEqual([SEED.students.valentina]);
    expect((await read(db.as.staff("karen"))).length).toBe(2);
    for (const who of [
      db.as.guardian("milagros_huaman"),
      db.as.student("mateo"),
      db.as.staff("lucia"),
      db.as.staff("teresa"),
      db.as.staff("paola"),
      db.as.staff("marco"),
      db.as.staff("elena"),
    ])
      expect(await read(who)).toEqual([]);
    await expectRefused(count(db.as.anon(), "honest_restrictions"), DENIED);
  });
  it("nobody writes the table, and a guardian declares only for their own child", async () => {
    await expectRefused(
      db.as.staff("karen").query("update public.honest_restrictions set allergens = '{}'"),
      DENIED,
    );
    await expectRefused(
      db.as.guardian("rosa_torres").query("delete from public.honest_restrictions"),
      DENIED,
    );
    const declare = "select app.honest_declare_restriction($1, '{leche}', '', '0.1', now())";
    await expectRefused(
      db.as.guardian("milagros_huaman").query(declare, [SEED.students.valentina]),
      /forbidden/,
    );
    // Not yet verified as Camila's guardian.
    await expectRefused(
      db.as.guardian("pedro_ramos").query(declare, [SEED.students.camila]),
      /forbidden/,
    );
    await expectRefused(db.as.staff("karen").query(declare, [SEED.students.camila]), /forbidden/);
  });
});

describeTable("honest_orders", () => {
  it("a guardian reads only their children's; the other family, a teacher or a student none of them", async () => {
    const mine = await db.as
      .guardian("jorge_quispe")
      .query<{ id: string }>("select id from public.honest_orders");
    expect(mine.map((o) => o.id)).toEqual([valentina]);
    const others = await db.as
      .guardian("milagros_huaman")
      .query<{ student_id: string }>("select student_id from public.honest_orders");
    expect(others.every((o) => o.student_id === SEED.students.camila)).toBe(true);
    expect(await count(db.as.staff("lucia"), "honest_orders")).toBe(0);
    expect(await count(db.as.staff("karen"), "honest_orders")).toBe(0);
    expect(await count(db.as.student("valentina"), "honest_orders")).toBe(0);
    await expectRefused(count(db.as.anon(), "honest_orders"), DENIED);
  });
  it("the kitchen and distribution never see an unpaid order", async () => {
    for (const key of ["marco", "elena"])
      expect(
        await db.as
          .staff(key)
          .query(
            "select 1 from public.honest_orders where status in ('pendiente_pago', 'pagado', 'cancelado')",
          ),
      ).toEqual([]);
    expect(
      await db.as
        .staff("paola")
        .query("select 1 from public.honest_orders where id = $1", [valentina]),
    ).toHaveLength(1);
  });
  it("nobody writes the table; a guardian orders only for their own child", async () => {
    for (const who of [db.as.guardian("rosa_torres"), db.as.staff("paola"), db.as.staff("marco")])
      await expectRefused(
        who.query("update public.honest_orders set status = 'confirmado'"),
        DENIED,
      );
    await expectRefused(order(db, "milagros_huaman", "valentina"), /forbidden/);
    await expectRefused(order(db, "pedro_ramos", "camila"), /forbidden/);
    await expectRefused(
      db.as
        .guardian("milagros_huaman")
        .query("select app.honest_cancel_order($1, '', now())", [valentina]),
      /not_found/,
    );
  });
});

describeTable("honest_order_lines", () => {
  it("follow their order", async () => {
    const lines = "select 1 from public.honest_order_lines where order_id = $1";
    expect(await db.as.guardian("rosa_torres").query(lines, [valentina])).toHaveLength(3);
    expect(await db.as.guardian("milagros_huaman").query(lines, [valentina])).toEqual([]);
    expect(await db.as.staff("marco").query(lines, [valentina])).toEqual([]);
    expect(await count(db.as.staff("lucia"), "honest_order_lines")).toBe(0);
    await expectRefused(
      db.as.guardian("rosa_torres").query("delete from public.honest_order_lines"),
      DENIED,
    );
    await expectRefused(count(db.as.anon(), "honest_order_lines"), DENIED);
  });
});

describeTable("honest_order_events", () => {
  it("the family and the manager read the history; nobody rewrites it", async () => {
    const events = "select 1 from public.honest_order_events where order_id = $1";
    expect(await db.as.guardian("rosa_torres").query(events, [valentina])).toHaveLength(1);
    expect(await db.as.staff("paola").query(events, [valentina])).toHaveLength(1);
    expect(await db.as.guardian("milagros_huaman").query(events, [valentina])).toEqual([]);
    expect(await count(db.as.staff("elena"), "honest_order_events")).toBe(0);
    await expectRefused(
      db.as.staff("paola").query("delete from public.honest_order_events"),
      DENIED,
    );
    await expectRefused(
      db.system((tx) => tx.query("update public.honest_order_events set reason = 'x'")),
    );
    await expectRefused(count(db.as.anon(), "honest_order_events"), DENIED);
  });
});

const pay = (guardian: string, provider = "manual") =>
  db.as
    .guardian(guardian)
    .one<{ id: string }>("select app.honest_start_payment($1::uuid[], $2, $3) as id", [
      [valentina],
      provider,
      NOW,
    ]);

describeTable("honest_payments", () => {
  it("only who pays and the manager read a payment: not the other guardian, not the kitchen", async () => {
    const { id } = await pay("rosa_torres");
    const read = "select 1 from public.honest_payments where id = $1";
    expect(await db.as.guardian("rosa_torres").query(read, [id])).toHaveLength(1);
    expect(await db.as.staff("paola").query(read, [id])).toHaveLength(1);
    expect(await db.as.guardian("jorge_quispe").query(read, [id])).toEqual([]);
    for (const key of ["marco", "elena", "karen", "lucia", "teresa"])
      expect(await count(db.as.staff(key), "honest_payments")).toBe(0);
    await expectRefused(count(db.as.anon(), "honest_payments"), DENIED);
  });
  it("nobody writes the table; a family cannot settle its own payment, nor pay another's order", async () => {
    await expectRefused(pay("milagros_huaman"), /honest_order_not_payable/);
    const settle = "select app.honest_settle_payment($1, true, 1400, 'X-1', now())";
    for (const provider of ["manual", "demo"]) {
      const { id } = await pay("rosa_torres", provider);
      await expectRefused(db.as.guardian("rosa_torres").query(settle, [id]), /forbidden/);
      await expectRefused(db.as.staff("marco").query(settle, [id]), /forbidden/);
      // What a gateway settles, a person does not.
      if (provider === "demo")
        await expectRefused(db.as.staff("paola").query(settle, [id]), /forbidden/);
    }
    await expectRefused(
      db.as.staff("paola").query("update public.honest_payments set status = 'aprobado'"),
      DENIED,
    );
  });
});

describeTable("honest_payment_orders", () => {
  it("follow their payment", async () => {
    const { id } = await pay("rosa_torres");
    const read = "select 1 from public.honest_payment_orders where payment_id = $1";
    expect(await db.as.guardian("rosa_torres").query(read, [id])).toHaveLength(1);
    expect(await db.as.guardian("jorge_quispe").query(read, [id])).toEqual([]);
    expect(await count(db.as.staff("marco"), "honest_payment_orders")).toBe(0);
    await expectRefused(
      db.as.staff("paola").query("delete from public.honest_payment_orders"),
      DENIED,
    );
    await expectRefused(count(db.as.anon(), "honest_payment_orders"), DENIED);
  });
});

it("Honest's staff read no child's school records", async () => {
  for (const who of ["paola", "marco", "elena"])
    for (const table of [
      "students",
      "guardians",
      "guardian_contacts",
      "guardian_students",
      "windows",
      "captures",
      "replies",
      "consents",
      "attendance",
      "learning_results",
      "learning_evidence",
      "ascend_records",
      "psychology_referrals",
      "conversations",
      "conversation_members",
      "conversation_messages",
      "wellbeing_cases",
      "wellbeing_notes",
      "wellbeing_followups",
      "profile_records",
      "profile_confirmations",
      // The change feed also carries the school calendar, which is about no child.
      "changes where student_id is not null",
    ])
      expect(await count(db.as.staff(who), table), `${who} reads ${table}`).toBe(0);
});
