-- 1101 · Honest by Paradise: snacks and lunches ordered ahead (docs/HONEST.md).
--
-- The school's people data (students, guardians, sections) stays in its own tables: Honest
-- only refers to their ids and never copies them. Honest owns what is below.
--
--   catalogue   honest_ingredients, honest_products, honest_recipes (+ _items, versioned)
--   the day     honest_menus, honest_menu_items
--   safety      honest_restrictions (a child's allergens, declared by the family)
--   orders      honest_orders, honest_order_lines, honest_order_events
--   money       honest_payments, honest_payment_orders (whole céntimos, never decimals)
--
-- Orders, payments and restrictions change only through the functions in 1102; signed-in
-- roles hold no insert, update or delete on them. `p_now` is the app's clock (the demo clock
-- in demo mode), as in the rest of the schema.

create function app.honest_known_allergens() returns text[]
language sql immutable set search_path = ''
as $$ select array['gluten', 'leche', 'huevo', 'mani', 'frutos_secos', 'soya', 'pescado',
                   'crustaceos', 'moluscos', 'sesamo', 'mostaza', 'apio', 'sulfitos'] $$;

create function app.honest_is_system() returns boolean
language sql stable set search_path = ''
as $$ select auth.uid() is null and current_setting('role', true) = 'service_role' $$;

-- ── Catalogue ────────────────────────────────────────────────────────────────────────
create table public.honest_ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 60),
  unit text not null check (unit in ('g', 'ml', 'unidad')),
  allergens text[] not null default '{}' check (allergens <@ app.honest_known_allergens()),
  created_at timestamptz not null default now()
);

create table public.honest_products (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in
    ('base', 'proteina', 'verdura', 'acompanamiento', 'salsa', 'bebida', 'refrigerio')),
  name text not null unique check (char_length(name) between 2 and 60),
  description text check (char_length(description) <= 160),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- A recipe is never edited: a change is a new version, and each order line names the version
-- it was ordered with, so a past day's quantities can always be worked out again.
create table public.honest_recipes (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.honest_products (id),
  version integer not null check (version > 0),
  created_by uuid references public.staff (id),
  created_at timestamptz not null default now(),
  unique (product_id, version),
  unique (id, product_id)
);
create table public.honest_recipe_items (
  recipe_id uuid not null references public.honest_recipes (id),
  ingredient_id uuid not null references public.honest_ingredients (id),
  -- Per portion, in the ingredient's unit.
  quantity numeric(9, 2) not null check (quantity > 0),
  primary key (recipe_id, ingredient_id)
);
create trigger honest_recipes_append_only before update or delete on public.honest_recipes
  for each row execute function app.forbid_mutation();
create trigger honest_recipe_items_append_only before update or delete on public.honest_recipe_items
  for each row execute function app.forbid_mutation();

-- What a product is (its kind) never changes: orders and recipes were made for it.
create function app.honest_products_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.kind is distinct from old.kind then
    raise exception 'honest_product_kind_immutable';
  end if;
  return new;
end
$$;
create trigger honest_products_guard before update on public.honest_products
  for each row execute function app.honest_products_guard();

-- ── The day's menu ───────────────────────────────────────────────────────────────────
create table public.honest_menus (
  id uuid primary key default gen_random_uuid(),
  day date not null unique,
  status text not null default 'borrador' check (status in ('borrador', 'publicado')),
  -- Last moment to order, and last moment for a family to cancel.
  orders_close_at timestamptz not null,
  changes_close_at timestamptz not null,
  -- Null: that meal is not offered that day.
  lunch_price_cents integer check (lunch_price_cents between 1 and 100000),
  snack_price_cents integer check (snack_price_cents between 1 and 100000),
  -- Null: no limit.
  lunch_limit integer check (lunch_limit > 0),
  snack_limit integer check (snack_limit > 0),
  created_by uuid references public.staff (id),
  created_at timestamptz not null default now(),
  check (lunch_price_cents is not null or snack_price_cents is not null)
);
create table public.honest_menu_items (
  menu_id uuid not null references public.honest_menus (id),
  product_id uuid not null references public.honest_products (id),
  sold_out boolean not null default false,
  primary key (menu_id, product_id)
);

-- A menu is for a school day, closes before that day ends, and is published only when a
-- family could complete an order from it and every product has a recipe (without one its
-- allergens would be unknown). Once published it is not withdrawn, and its prices stay.
create function app.honest_menus_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  kinds text[];
begin
  if tg_op = 'UPDATE' then
    if new.day is distinct from old.day then
      raise exception 'honest_menu_day_immutable';
    end if;
    if old.status = 'publicado' and (new.status, new.lunch_price_cents, new.snack_price_cents)
         is distinct from (old.status, old.lunch_price_cents, old.snack_price_cents) then
      raise exception 'honest_menu_published';
    end if;
  end if;
  if extract(isodow from new.day) > 5 or not exists (
       select 1 from public.weeks w
        where new.day between w.starts_on and w.ends_on and not w.is_holiday) then
    raise exception 'honest_not_school_day: %', new.day;
  end if;
  if greatest(new.orders_close_at, new.changes_close_at)
       >= ((new.day + 1)::timestamp at time zone 'America/Lima') then
    raise exception 'honest_menu_closes_late';
  end if;
  if new.status = 'publicado' and (tg_op = 'INSERT' or old.status = 'borrador') then
    if exists (select 1 from public.honest_menu_items i
                where i.menu_id = new.id
                  and not exists (select 1 from public.honest_recipes r
                                   where r.product_id = i.product_id)) then
      raise exception 'honest_product_without_recipe';
    end if;
    select coalesce(array_agg(distinct p.kind), '{}') into kinds
      from public.honest_menu_items i join public.honest_products p on p.id = i.product_id
     where i.menu_id = new.id;
    if (new.lunch_price_cents is not null and not kinds @> array['base', 'proteina', 'verdura'])
       or (new.snack_price_cents is not null and not kinds @> array['refrigerio']) then
      raise exception 'honest_menu_incomplete';
    end if;
  end if;
  return new;
end
$$;
create trigger honest_menus_guard before insert or update on public.honest_menus
  for each row execute function app.honest_menus_guard();
create trigger honest_menus_no_delete before delete on public.honest_menus
  for each row execute function app.forbid_mutation();

-- On a published menu a product is marked as sold out, never removed; one added late needs
-- its recipe too.
create function app.honest_menu_items_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  published boolean;
begin
  if tg_op = 'UPDATE' and (new.menu_id, new.product_id)
       is distinct from (old.menu_id, old.product_id) then
    raise exception 'honest_menu_published';
  end if;
  select status = 'publicado' into published from public.honest_menus
   where id = case when tg_op = 'DELETE' then old.menu_id else new.menu_id end;
  if published and tg_op = 'DELETE' then
    raise exception 'honest_menu_published';
  end if;
  if published and tg_op = 'INSERT' and not exists (
       select 1 from public.honest_recipes r where r.product_id = new.product_id) then
    raise exception 'honest_product_without_recipe';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;
create trigger honest_menu_items_guard before insert or update or delete on public.honest_menu_items
  for each row execute function app.honest_menu_items_guard();

-- ── Allergens and restrictions ───────────────────────────────────────────────────────
-- Each row is one full statement by a guardian. It protects from the moment it is declared;
-- the school confirms it afterwards. Asking for fewer allergens changes nothing until the
-- school confirms (app.honest_student_allergens, 1102).
create table public.honest_restrictions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id),
  allergens text[] not null default '{}' check (allergens <@ app.honest_known_allergens()),
  note text check (char_length(note) between 1 and 200),
  -- The health-data notice the guardian accepted (legal item L-09).
  notice_version text not null check (char_length(notice_version) between 1 and 20),
  declared_by uuid not null references public.guardians (id),
  declared_at timestamptz not null,
  status text not null default 'pendiente'
    check (status in ('pendiente', 'validada', 'rechazada', 'reemplazada')),
  reviewed_by uuid references public.staff (id),
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) between 1 and 200),
  check ((reviewed_by is null) = (reviewed_at is null)),
  check (status not in ('validada', 'rechazada') or reviewed_by is not null),
  check (status <> 'rechazada' or review_note is not null)
);
create index honest_restrictions_student_idx on public.honest_restrictions (student_id, status);
create unique index honest_restrictions_one_valid_idx
  on public.honest_restrictions (student_id) where status = 'validada';
create trigger honest_restrictions_no_delete before delete on public.honest_restrictions
  for each row execute function app.forbid_mutation();

create function app.honest_restrictions_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (new.student_id, new.allergens, new.note, new.notice_version, new.declared_by, new.declared_at)
       is distinct from
     (old.student_id, old.allergens, old.note, old.notice_version, old.declared_by, old.declared_at)
     or old.status in ('rechazada', 'reemplazada') then
    raise exception 'honest_restriction_immutable';
  end if;
  return new;
end
$$;
create trigger honest_restrictions_guard before update on public.honest_restrictions
  for each row execute function app.honest_restrictions_guard();

-- ── Orders ───────────────────────────────────────────────────────────────────────────
create table public.honest_orders (
  id uuid primary key default gen_random_uuid(),
  -- The number on the label and at the counter.
  number bigint generated always as identity unique,
  student_id uuid not null references public.students (id),
  menu_id uuid not null references public.honest_menus (id),
  placed_by uuid not null references public.guardians (id),
  placed_at timestamptz not null,
  -- One order is one meal: a snack and a lunch are made and handed over at different times.
  meal text not null check (meal in ('almuerzo', 'refrigerio')),
  total_cents integer not null check (total_cents > 0),
  status text not null default 'pendiente_pago' check (status in (
    'pendiente_pago', 'pagado', 'confirmado', 'en_produccion', 'preparado', 'listo',
    'entregado', 'no_entregado', 'cancelado', 'reembolso_pendiente', 'reembolsado')),
  -- When and why it reached this status (copied to honest_order_events by trigger).
  status_at timestamptz not null,
  status_reason text check (char_length(status_reason) between 1 and 200)
);
create index honest_orders_menu_idx on public.honest_orders (menu_id, status);
-- One live order per child, day and meal.
create unique index honest_orders_one_live_idx on public.honest_orders (student_id, menu_id, meal)
  where status not in ('cancelado', 'reembolso_pendiente', 'reembolsado');

create table public.honest_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.honest_orders (id),
  product_id uuid not null,
  recipe_id uuid not null,
  kind text not null,
  -- As the family read it when they ordered.
  product_name text not null,
  foreign key (recipe_id, product_id) references public.honest_recipes (id, product_id),
  unique (order_id, product_id)
);

create table public.honest_order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.honest_orders (id),
  from_status text,
  to_status text not null,
  reason text,
  actor_kind text not null,
  actor_id uuid,
  at timestamptz not null
);
create index honest_order_events_order_idx on public.honest_order_events (order_id, id);
create trigger honest_order_events_append_only before update or delete on public.honest_order_events
  for each row execute function app.forbid_mutation();

-- Same table as ORDER_TRANSITIONS in src/lib/honest/rules.ts (compared by a test).
create function app.honest_next_statuses(p_from text) returns text[]
language sql immutable set search_path = ''
as $$
  select case p_from
    when 'pendiente_pago' then array['pagado', 'confirmado', 'cancelado']
    when 'pagado' then array['confirmado', 'reembolso_pendiente']
    when 'confirmado' then array['en_produccion', 'reembolso_pendiente']
    when 'en_produccion' then array['preparado', 'reembolso_pendiente']
    when 'preparado' then array['listo', 'reembolso_pendiente']
    when 'listo' then array['entregado', 'no_entregado']
    when 'no_entregado' then array['entregado', 'reembolso_pendiente']
    when 'cancelado' then array['reembolso_pendiente']
    when 'reembolso_pendiente' then array['reembolsado']
    else '{}'::text[]
  end
$$;

create function app.honest_orders_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'pendiente_pago' then
      raise exception 'honest_order_initial_status';
    end if;
    return new;
  end if;
  if (new.number, new.student_id, new.menu_id, new.placed_by, new.placed_at, new.meal,
      new.total_cents)
       is distinct from
     (old.number, old.student_id, old.menu_id, old.placed_by, old.placed_at, old.meal,
      old.total_cents) then
    raise exception 'honest_order_immutable';
  end if;
  if new.status is distinct from old.status
     and not (new.status = any (app.honest_next_statuses(old.status))) then
    raise exception 'honest_invalid_transition: % to %', old.status, new.status;
  end if;
  return new;
end
$$;
create trigger honest_orders_guard before insert or update on public.honest_orders
  for each row execute function app.honest_orders_guard();
create trigger honest_orders_no_delete before delete on public.honest_orders
  for each row execute function app.forbid_mutation();
create trigger honest_order_lines_no_delete before delete on public.honest_order_lines
  for each row execute function app.forbid_mutation();

create function app.honest_orders_record() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.honest_order_events
      (order_id, from_status, to_status, reason, actor_kind, actor_id, at)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status,
            new.status_reason, coalesce(auth.jwt() ->> 'app_kind', 'system'), auth.uid(),
            new.status_at);
  end if;
  return null;
end
$$;
create trigger honest_orders_record after insert or update on public.honest_orders
  for each row execute function app.honest_orders_record();

-- ── Payments ─────────────────────────────────────────────────────────────────────────
-- One payment covers one or several orders (a family pays the week at once). No card data is
-- ever stored: `reference` is the gateway's or the cashier's operation number.
create table public.honest_payments (
  id uuid primary key default gen_random_uuid(),
  -- The number a family says at the counter.
  number bigint generated always as identity unique,
  guardian_id uuid not null references public.guardians (id),
  provider text not null check (provider in ('manual', 'demo')),
  amount_cents integer not null check (amount_cents > 0),
  status text not null default 'pendiente'
    check (status in ('pendiente', 'aprobado', 'rechazado', 'anulado')),
  reference text check (char_length(reference) between 1 and 80),
  -- Money received for an order that another payment had already covered.
  refund_due_cents integer not null default 0 check (refund_due_cents >= 0),
  created_at timestamptz not null,
  settled_at timestamptz,
  settled_by uuid references public.staff (id),
  check ((status in ('aprobado', 'rechazado')) = (settled_at is not null)),
  check (status <> 'aprobado' or reference is not null)
);
-- The same operation never pays twice.
create unique index honest_payments_reference_idx
  on public.honest_payments (provider, reference) where status = 'aprobado';
create table public.honest_payment_orders (
  payment_id uuid not null references public.honest_payments (id),
  order_id uuid not null references public.honest_orders (id),
  amount_cents integer not null check (amount_cents > 0),
  primary key (payment_id, order_id)
);
create index honest_payment_orders_order_idx on public.honest_payment_orders (order_id);

create function app.honest_payments_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if (new.number, new.guardian_id, new.provider, new.amount_cents, new.created_at)
       is distinct from (old.number, old.guardian_id, old.provider, old.amount_cents, old.created_at)
     or old.status = 'aprobado' then
    raise exception 'honest_payment_immutable';
  end if;
  return new;
end
$$;
create trigger honest_payments_guard before update on public.honest_payments
  for each row execute function app.honest_payments_guard();
create trigger honest_payments_no_delete before delete on public.honest_payments
  for each row execute function app.forbid_mutation();
create trigger honest_payment_orders_append_only before update or delete on public.honest_payment_orders
  for each row execute function app.forbid_mutation();

-- ── History of the catalogue and the menus (changed column names, never values) ──────
create function app.honest_audit_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  row_new jsonb := to_jsonb(new);
  fields jsonb;
begin
  if not app.is_staff() then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    select jsonb_agg(n.key order by n.key) into fields
      from jsonb_each(row_new) n where n.value is distinct from (to_jsonb(old) -> n.key);
  end if;
  perform app.audit(tg_table_name || '.' || lower(tg_op), tg_table_name,
    coalesce(row_new ->> 'id', row_new ->> 'menu_id')::uuid,
    jsonb_strip_nulls(jsonb_build_object('fields', fields, 'product_id', row_new ->> 'product_id')));
  return null;
end
$$;
do $$
declare t text;
begin
  foreach t in array array['honest_ingredients', 'honest_products', 'honest_recipes',
                           'honest_menus', 'honest_menu_items'] loop
    execute format('create trigger %I after insert or update on public.%I for each row execute function app.honest_audit_write()',
                   t || '_audit', t);
  end loop;
end
$$;

-- ── Row-level security ───────────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'honest_ingredients', 'honest_products', 'honest_recipes', 'honest_recipe_items',
    'honest_menus', 'honest_menu_items', 'honest_restrictions', 'honest_orders',
    'honest_order_lines', 'honest_order_events', 'honest_payments', 'honest_payment_orders'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, public', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end
$$;
grant usage on all sequences in schema public to service_role;

-- Catalogue: the manager writes it, the kitchen reads it. Families read a menu's products,
-- ingredients and allergens through app.honest_menu_products (never the quantities).
create policy honest_ingredients_select on public.honest_ingredients for select to authenticated
  using (app.has_staff_role('honest_manager', 'kitchen'));
create policy honest_products_select on public.honest_products for select to authenticated
  using (app.has_staff_role('honest_manager', 'kitchen'));
create policy honest_recipes_select on public.honest_recipes for select to authenticated
  using (app.has_staff_role('honest_manager', 'kitchen'));
create policy honest_recipe_items_select on public.honest_recipe_items for select to authenticated
  using (app.has_staff_role('honest_manager', 'kitchen'));

grant insert, update on public.honest_ingredients, public.honest_products to authenticated;
create policy honest_ingredients_insert on public.honest_ingredients for insert to authenticated
  with check (app.has_staff_role('honest_manager'));
create policy honest_ingredients_update on public.honest_ingredients for update to authenticated
  using (app.has_staff_role('honest_manager')) with check (app.has_staff_role('honest_manager'));
create policy honest_products_insert on public.honest_products for insert to authenticated
  with check (app.has_staff_role('honest_manager'));
create policy honest_products_update on public.honest_products for update to authenticated
  using (app.has_staff_role('honest_manager')) with check (app.has_staff_role('honest_manager'));

grant insert, update on public.honest_menus to authenticated;
create policy honest_menus_select on public.honest_menus for select to authenticated using (
  app.has_staff_role('honest_manager', 'kitchen', 'distribution')
  or (app.is_guardian() and status = 'publicado')
);
create policy honest_menus_insert on public.honest_menus for insert to authenticated
  with check (app.has_staff_role('honest_manager') and created_by = auth.uid());
create policy honest_menus_update on public.honest_menus for update to authenticated
  using (app.has_staff_role('honest_manager')) with check (app.has_staff_role('honest_manager'));

grant insert, update, delete on public.honest_menu_items to authenticated;
create policy honest_menu_items_select on public.honest_menu_items for select to authenticated
  using (app.has_staff_role('honest_manager', 'kitchen'));
create policy honest_menu_items_insert on public.honest_menu_items for insert to authenticated
  with check (app.has_staff_role('honest_manager'));
create policy honest_menu_items_update on public.honest_menu_items for update to authenticated
  using (app.has_staff_role('honest_manager')) with check (app.has_staff_role('honest_manager'));
create policy honest_menu_items_delete on public.honest_menu_items for delete to authenticated
  using (app.has_staff_role('honest_manager'));

-- Health data: the child's guardians and the office that confirms it. The kitchen reads the
-- day's allergens through app.honest_day_orders; distribution reads none.
create policy honest_restrictions_select on public.honest_restrictions for select to authenticated using (
  student_id in (select app.my_student_ids()) or app.has_staff_role('admin')
);

-- Orders: the child's guardians and the manager; kitchen and distribution only what is paid
-- and to be made or handed over.
create policy honest_orders_select on public.honest_orders for select to authenticated using (
  student_id in (select app.my_student_ids())
  or app.has_staff_role('honest_manager')
  or (app.has_staff_role('kitchen', 'distribution')
      and status in ('confirmado', 'en_produccion', 'preparado', 'listo', 'entregado', 'no_entregado'))
);
create policy honest_order_lines_select on public.honest_order_lines for select to authenticated
  using (order_id in (select o.id from public.honest_orders o));
create policy honest_order_events_select on public.honest_order_events for select to authenticated using (
  app.has_staff_role('honest_manager')
  or (app.is_guardian() and order_id in (select o.id from public.honest_orders o))
);

-- Payments: the guardian who pays (never the other household) and the manager.
create policy honest_payments_select on public.honest_payments for select to authenticated using (
  (app.is_guardian() and guardian_id = auth.uid()) or app.has_staff_role('honest_manager')
);
create policy honest_payment_orders_select on public.honest_payment_orders for select to authenticated
  using (payment_id in (select p.id from public.honest_payments p));

-- Internal: called by triggers, checks and the functions of 1102 only.
revoke all on function app.honest_is_system() from public;
revoke all on function app.honest_next_statuses(text) from public;
grant execute on function app.honest_known_allergens() to authenticated, service_role;
grant execute on function app.honest_next_statuses(text) to service_role;
