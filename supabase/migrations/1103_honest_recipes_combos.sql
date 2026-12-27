-- 1103 · Honest by Paradise: how a recipe is approved, signature dishes and the lunch's sides
-- (project document N.º 04 and its recipe process; docs/HONEST.md).
--
--   honest_recipe_steps   the six sign-offs a recipe version needs before it is offered
--   honest_combos         «platos de autor»: a whole lunch chosen in advance
--   honest_combo_items    its dishes
--
-- A lunch now takes up to two sides. What a family may order is still decided here.

-- ── A recipe's way to the menu ───────────────────────────────────────────────────────
-- 1 nutrition criteria · 2 chef's recipe · 3 cost and yield · 4 tasting · 5 nutrition check of
-- the final composition · 6 management's approval. The seventh, production, is the kitchen
-- using it. Each is recorded once, in order; a recipe that fails one is written again as a
-- new version.
create table public.honest_recipe_steps (
  recipe_id uuid not null references public.honest_recipes (id),
  step smallint not null check (step between 1 and 6),
  note text check (char_length(note) between 1 and 200),
  -- Step 3 only: what a portion costs and how many portions a batch gives. The function asks
  -- for both; only recipes older than this process have neither.
  cost_cents integer check (cost_cents between 1 and 100000),
  portions integer check (portions between 1 and 10000),
  recorded_by uuid references public.staff (id),
  recorded_at timestamptz not null,
  primary key (recipe_id, step),
  check (step = 3 or (cost_cents is null and portions is null))
);
create trigger honest_recipe_steps_append_only before update or delete on public.honest_recipe_steps
  for each row execute function app.forbid_mutation();

create function app.honest_recipe_steps_guard() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.step <> 1 + (select count(*) from public.honest_recipe_steps where recipe_id = new.recipe_id) then
    raise exception 'honest_recipe_step_order';
  end if;
  return new;
end
$$;
create trigger honest_recipe_steps_guard before insert on public.honest_recipe_steps
  for each row execute function app.honest_recipe_steps_guard();

-- The recipe in force: the newest version with every sign-off. One still in development
-- changes nothing for families or the kitchen.
create or replace function app.honest_current_recipe(p_product uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select r.id from public.honest_recipes r
   where r.product_id = p_product
     and exists (select 1 from public.honest_recipe_steps s where s.recipe_id = r.id and s.step = 6)
   order by r.version desc limit 1
$$;

create function app.honest_record_step(
  p_recipe uuid, p_step integer, p_note text, p_cost_cents integer, p_portions integer, p_now timestamptz)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_staff_role('honest_manager') then
    raise exception 'forbidden: the manager records a recipe''s steps';
  end if;
  perform 1 from public.honest_recipes where id = p_recipe for key share;
  if not found then
    raise exception 'not_found: recipe';
  end if;
  if p_step = 3 and (coalesce(p_cost_cents, 0) < 1 or coalesce(p_portions, 0) < 1) then
    raise exception 'honest_recipe_cost_required';
  end if;
  insert into public.honest_recipe_steps
    (recipe_id, step, note, cost_cents, portions, recorded_by, recorded_at)
  values (p_recipe, p_step, nullif(btrim(p_note), ''),
          case when p_step = 3 then p_cost_cents end, case when p_step = 3 then p_portions end,
          auth.uid(), p_now);
  perform app.audit('honest_recipe_steps.record', 'honest_recipes', p_recipe,
                    jsonb_build_object('step', p_step));
end
$$;

create or replace function app.honest_menus_guard() returns trigger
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
                  and app.honest_current_recipe(i.product_id) is null) then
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

create or replace function app.honest_menu_items_guard() returns trigger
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
  if published and tg_op = 'INSERT' and app.honest_current_recipe(new.product_id) is null then
    raise exception 'honest_product_without_recipe';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;

-- ── What a lunch takes ───────────────────────────────────────────────────────────────
-- One base, one protein, one to three vegetables, up to two sides, at most one sauce and one
-- drink. `n` counts the dishes by kind. Same as CHOICES in src/lib/honest/rules.ts.
create function app.honest_check_lunch(n jsonb) returns void
language plpgsql immutable set search_path = ''
as $$
declare
  r record;
begin
  if n ? 'refrigerio' then raise exception 'honest_choice_invalid: refrigerio'; end if;
  for r in select * from (values ('base', 1, 1), ('proteina', 1, 1), ('verdura', 1, 3),
                                 ('acompanamiento', 0, 2), ('salsa', 0, 1), ('bebida', 0, 1))
                      as t (kind, low, high) loop
    if coalesce((n ->> r.kind)::int, 0) not between r.low and r.high then
      raise exception 'honest_choice_invalid: %', r.kind;
    end if;
  end loop;
end
$$;

create or replace function app.honest_place_order(
  p_student uuid, p_menu uuid, p_products uuid[], p_now timestamptz)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  m public.honest_menus;
  n jsonb;
  k text;
  v_found integer;
  v_meal text;
  v_price integer;
  v_limit integer;
  v_old public.honest_orders;
  v_id uuid;
begin
  if not app.is_guardian() or p_student not in (select app.my_student_ids()) then
    raise exception 'forbidden: not your child';
  end if;
  if not exists (select 1 from public.students where id = p_student and active) then
    raise exception 'honest_student_inactive';
  end if;
  -- The lock on the menu makes the limits exact when two families order the last portion.
  select * into m from public.honest_menus where id = p_menu for update;
  if m.id is null or m.status <> 'publicado' then
    raise exception 'honest_menu_not_open';
  end if;
  if p_now >= m.orders_close_at then
    raise exception 'honest_orders_closed';
  end if;

  select coalesce(sum(x.c), 0), coalesce(jsonb_object_agg(x.kind, x.c), '{}') into v_found, n from (
    select p.kind, count(*) as c from public.honest_menu_items i
      join public.honest_products p on p.id = i.product_id
     where i.menu_id = m.id and i.product_id = any (p_products) and not i.sold_out and p.active
     group by p.kind) x;
  if v_found = 0 or v_found <> cardinality(p_products) then
    raise exception 'honest_product_unavailable';
  end if;
  if n ? 'refrigerio' then
    v_meal := 'refrigerio';
    v_price := m.snack_price_cents;
    v_limit := m.snack_limit;
    if v_found <> 1 then raise exception 'honest_choice_invalid: refrigerio'; end if;
  else
    v_meal := 'almuerzo';
    v_price := m.lunch_price_cents;
    v_limit := m.lunch_limit;
    perform app.honest_check_lunch(n);
  end if;
  if v_price is null then
    raise exception 'honest_product_unavailable';
  end if;

  -- An unpaid order for that meal is replaced; a paid one must be cancelled first.
  select * into v_old from public.honest_orders
   where student_id = p_student and menu_id = m.id and meal = v_meal
     and status not in ('cancelado', 'reembolso_pendiente', 'reembolsado')
   for update;
  if v_old.id is not null then
    if v_old.status <> 'pendiente_pago' then
      raise exception 'honest_order_exists';
    end if;
    update public.honest_orders
       set status = 'cancelado', status_at = p_now, status_reason = 'Reemplazado por otro pedido'
     where id = v_old.id;
    perform app.honest_void_payments(v_old.id);
  end if;

  if v_limit <= (select count(*) from public.honest_orders o
        where o.menu_id = m.id and o.meal = v_meal
          and o.status not in ('cancelado', 'reembolso_pendiente', 'reembolsado')) then
    raise exception 'honest_menu_full';
  end if;

  insert into public.honest_orders
    (student_id, menu_id, meal, placed_by, placed_at, total_cents, status_at)
  values (p_student, m.id, v_meal, auth.uid(), p_now, v_price, p_now)
  returning id into v_id;
  insert into public.honest_order_lines (order_id, product_id, recipe_id, kind, product_name)
  select v_id, p.id, app.honest_current_recipe(p.id), p.kind, p.name
    from public.honest_products p where p.id = any (p_products);
  if app.honest_order_conflicts(v_id) then
    raise exception 'honest_allergen_conflict';
  end if;
  return v_id;
end
$$;

-- ── Signature dishes ─────────────────────────────────────────────────────────────────
create table public.honest_combos (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 60),
  description text check (char_length(description) <= 160),
  -- The nutrition team has reviewed this combination: only then do families see it.
  reviewed boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.honest_combo_items (
  combo_id uuid not null references public.honest_combos (id),
  product_id uuid not null references public.honest_products (id),
  primary key (combo_id, product_id)
);

-- Orders keep their own lines, so changing a combination never touches a past order.
create function app.honest_save_combo(
  p_id uuid, p_name text, p_description text, p_products uuid[], p_reviewed boolean, p_now timestamptz)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
  n jsonb;
begin
  if not app.has_staff_role('honest_manager') then
    raise exception 'forbidden: signature dishes are the manager''s';
  end if;
  select coalesce(jsonb_object_agg(x.kind, x.c), '{}') into n from (
    select kind, count(*) as c from public.honest_products where id = any (p_products) group by kind) x;
  perform app.honest_check_lunch(n);
  if p_id is null then
    insert into public.honest_combos (id, name, description, reviewed, created_at)
    values (v_id, btrim(p_name), nullif(btrim(p_description), ''), p_reviewed, p_now);
  else
    update public.honest_combos
       set name = btrim(p_name), description = nullif(btrim(p_description), ''), reviewed = p_reviewed
     where id = p_id;
    if not found then raise exception 'not_found: combo'; end if;
    delete from public.honest_combo_items where combo_id = p_id;
  end if;
  insert into public.honest_combo_items (combo_id, product_id)
  select distinct v_id, x from unnest(p_products) x;
  perform app.audit('honest_combos.save', 'honest_combos', v_id,
                    jsonb_build_object('reviewed', p_reviewed));
  return v_id;
end
$$;

-- The reviewed combinations that can be ordered whole from a menu.
create function app.honest_menu_combos(p_menu uuid)
returns table (combo_id uuid, name text, description text, products uuid[])
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name, c.description, array_agg(ci.product_id)
    from public.honest_combos c
    join public.honest_combo_items ci on ci.combo_id = c.id
    left join public.honest_products p on p.id = ci.product_id and p.active
    left join public.honest_menu_items i
      on i.product_id = p.id and i.menu_id = p_menu and not i.sold_out
   where c.reviewed and app.is_guardian()
     and exists (select 1 from public.honest_menus m
                  where m.id = p_menu and m.status = 'publicado' and m.lunch_price_cents is not null)
   group by c.id, c.name, c.description
  having count(*) = count(i.product_id)
   order by c.name
$$;

-- ── Row-level security ───────────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['honest_recipe_steps', 'honest_combos', 'honest_combo_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, public', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (app.has_staff_role(''honest_manager'', ''kitchen''))',
                   t || '_select', t);
  end loop;
end
$$;

revoke all on function app.honest_check_lunch(jsonb) from public;
do $$
declare f text;
begin
  foreach f in array array[
    'honest_record_step(uuid, integer, text, integer, integer, timestamptz)',
    'honest_save_combo(uuid, text, text, uuid[], boolean, timestamptz)',
    'honest_menu_combos(uuid)'
  ] loop
    execute format('revoke all on function app.%s from public', f);
    execute format('grant execute on function app.%s to authenticated, service_role', f);
  end loop;
end
$$;

-- Recipes written before this process stay in force: they were already on published menus.
insert into public.honest_recipe_steps (recipe_id, step, note, recorded_by, recorded_at)
select r.id, s, 'Anterior al proceso de aprobación', r.created_by, r.created_at
  from public.honest_recipes r cross join generate_series(1, 6) s
 order by r.id, s;
