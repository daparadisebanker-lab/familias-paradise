-- 1002 · Honest by Paradise: every write on orders, payments and restrictions.
--
-- Each function checks who is asking, locks what it changes and enforces the rule in the
-- same transaction. The error codes are mapped to Spanish in src/lib/honest/errors.ts.

-- ── Allergens ────────────────────────────────────────────────────────────────────────
-- What the child is protected from now: the confirmed statement plus every statement still
-- waiting for the school. Never fewer than either.
create function app.honest_student_allergens(p_student uuid) returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct a order by a), '{}')
    from public.honest_restrictions r, unnest(r.allergens) a
   where r.student_id = p_student and r.status in ('pendiente', 'validada')
$$;

create function app.honest_recipe_allergens(p_recipe uuid) returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(distinct a order by a), '{}')
    from public.honest_recipe_items i
    join public.honest_ingredients g on g.id = i.ingredient_id, unnest(g.allergens) a
   where i.recipe_id = p_recipe
$$;

create function app.honest_current_recipe(p_product uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.honest_recipes where product_id = p_product order by version desc limit 1
$$;

-- An order conflicts when a product, as it was ordered or as it is made today, has an
-- allergen the child is protected from. Worked out on every read: a restriction declared
-- after the order counts too.
create function app.honest_order_conflicts(p_order uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.honest_order_lines l
      join public.honest_orders o on o.id = l.order_id
     where o.id = p_order
       and (app.honest_recipe_allergens(l.recipe_id)
            || app.honest_recipe_allergens(app.honest_current_recipe(l.product_id)))
           && app.honest_student_allergens(o.student_id))
$$;

-- ── The menu as a family reads it ────────────────────────────────────────────────────
create function app.honest_menu_products(p_menu uuid)
returns table (product_id uuid, kind text, name text, description text, sold_out boolean,
               allergens text[], ingredients text[])
language sql stable security definer set search_path = ''
as $$
  select p.id, p.kind, p.name, p.description, i.sold_out or not p.active,
         app.honest_recipe_allergens(r.id),
         (select coalesce(array_agg(g.name order by ri.quantity desc, g.name), '{}')
            from public.honest_recipe_items ri
            join public.honest_ingredients g on g.id = ri.ingredient_id
           where ri.recipe_id = r.id)
    from public.honest_menu_items i
    join public.honest_menus m on m.id = i.menu_id
    join public.honest_products p on p.id = i.product_id
    left join lateral (select app.honest_current_recipe(p.id) as id) r on true
   where i.menu_id = p_menu
     and (app.has_staff_role('honest_manager', 'kitchen')
          or (app.is_guardian() and m.status = 'publicado'))
   order by p.kind, p.name
$$;

-- ── Restrictions ─────────────────────────────────────────────────────────────────────
create function app.honest_declare_restriction(
  p_student uuid, p_allergens text[], p_note text, p_notice_version text, p_now timestamptz)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not app.is_guardian() or p_student not in (select app.my_student_ids()) then
    raise exception 'forbidden: not your child';
  end if;
  insert into public.honest_restrictions
    (student_id, allergens, note, notice_version, declared_by, declared_at)
  values (p_student, (select coalesce(array_agg(distinct a order by a), '{}') from unnest(p_allergens) a),
          nullif(btrim(p_note), ''), p_notice_version, auth.uid(), p_now)
  returning id into v_id;
  -- That there is a statement, never what it says.
  perform app.audit('honest_restrictions.declare', 'honest_restrictions', v_id,
                    jsonb_build_object('student_id', p_student));
  return v_id;
end
$$;

-- The office confirms or refuses a statement. Confirming one replaces the confirmed one and
-- the older pending ones; a newer pending one keeps protecting until it is reviewed.
create function app.honest_review_restriction(
  p_id uuid, p_confirm boolean, p_note text, p_now timestamptz)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.honest_restrictions;
begin
  if not app.has_staff_role('admin') then
    raise exception 'forbidden: the office reviews restrictions';
  end if;
  select * into r from public.honest_restrictions where id = p_id for update;
  if r.id is null or r.status <> 'pendiente' then
    raise exception 'honest_restriction_not_pending';
  end if;
  if not p_confirm and nullif(btrim(p_note), '') is null then
    raise exception 'honest_reason_required';
  end if;
  if p_confirm then
    update public.honest_restrictions set status = 'reemplazada'
     where student_id = r.student_id and id <> r.id
       and (status = 'validada' or (status = 'pendiente' and declared_at <= r.declared_at));
  end if;
  update public.honest_restrictions
     set status = case when p_confirm then 'validada' else 'rechazada' end,
         reviewed_by = auth.uid(), reviewed_at = p_now, review_note = nullif(btrim(p_note), '')
   where id = r.id;
  perform app.audit(case when p_confirm then 'honest_restrictions.confirm' else 'honest_restrictions.refuse' end,
                    'honest_restrictions', r.id, jsonb_build_object('student_id', r.student_id));
end
$$;

-- ── Recipes ──────────────────────────────────────────────────────────────────────────
create function app.honest_publish_recipe(p_product uuid, p_items jsonb, p_now timestamptz)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_version integer;
begin
  if not app.has_staff_role('honest_manager') then
    raise exception 'forbidden: recipes are the manager''s';
  end if;
  perform 1 from public.honest_products where id = p_product for update;
  if not found then
    raise exception 'not_found: product';
  end if;
  if coalesce(jsonb_array_length(p_items), 0) = 0 then
    raise exception 'honest_recipe_empty';
  end if;
  select coalesce(max(version), 0) + 1 into v_version from public.honest_recipes where product_id = p_product;
  insert into public.honest_recipes (product_id, version, created_by, created_at)
  values (p_product, v_version, auth.uid(), p_now) returning id into v_id;
  insert into public.honest_recipe_items (recipe_id, ingredient_id, quantity)
  select v_id, i.ingredient_id, i.quantity
    from jsonb_to_recordset(p_items) as i(ingredient_id uuid, quantity numeric);
  return v_version;
end
$$;

-- ── Orders: the family ───────────────────────────────────────────────────────────────
-- A pending payment asks for the exact sum of its orders: when one of them stops being
-- payable, the payment is void and the family asks for a new one.
create function app.honest_void_payments(p_order uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.honest_payments set status = 'anulado'
   where status = 'pendiente'
     and id in (select payment_id from public.honest_payment_orders where order_id = p_order)
$$;

-- One meal per call. Lunch: one base, one protein, one to three vegetables, at most one side,
-- one sauce and one drink. Snack: exactly one. (docs/HONEST.md: the school may still change
-- these.)
create function app.honest_place_order(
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
    if coalesce((n ->> 'base')::int, 0) <> 1 then raise exception 'honest_choice_invalid: base'; end if;
    if coalesce((n ->> 'proteina')::int, 0) <> 1 then raise exception 'honest_choice_invalid: proteina'; end if;
    if coalesce((n ->> 'verdura')::int, 0) not between 1 and 3 then
      raise exception 'honest_choice_invalid: verdura';
    end if;
    foreach k in array array['acompanamiento', 'salsa', 'bebida'] loop
      if coalesce((n ->> k)::int, 0) > 1 then raise exception 'honest_choice_invalid: %', k; end if;
    end loop;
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

-- Which of a child's coming orders conflict with a restriction (for the family's page).
create function app.honest_conflicting_orders(p_student uuid) returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select o.id from public.honest_orders o
   where o.student_id = p_student
     and p_student in (select app.my_student_ids())
     and o.status in ('pendiente_pago', 'pagado', 'confirmado')
     and app.honest_order_conflicts(o.id)
$$;

-- A family cancels until the menu's change deadline and before production; the manager,
-- with a reason, until the order leaves the kitchen. What was paid becomes a refund to make.
create function app.honest_cancel_order(p_order uuid, p_reason text, p_now timestamptz)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  o public.honest_orders;
  v_manager boolean := app.has_staff_role('honest_manager');
  v_to text;
begin
  select * into o from public.honest_orders where id = p_order for update;
  if o.id is null or not (v_manager or (app.is_guardian()
       and o.student_id in (select app.my_student_ids()))) then
    raise exception 'not_found: order';
  end if;
  if v_manager then
    if nullif(btrim(p_reason), '') is null then
      raise exception 'honest_reason_required';
    end if;
  elsif o.status not in ('pendiente_pago', 'pagado', 'confirmado')
     or p_now >= (select changes_close_at from public.honest_menus where id = o.menu_id) then
    raise exception 'honest_changes_closed';
  end if;
  v_to := case when o.status = 'pendiente_pago' then 'cancelado' else 'reembolso_pendiente' end;
  update public.honest_orders
     set status = v_to, status_at = p_now,
         status_reason = coalesce(nullif(btrim(p_reason), ''), 'Cancelado por la familia')
   where id = o.id;
  perform app.honest_void_payments(o.id);
  return v_to;
end
$$;

-- ── Payments ─────────────────────────────────────────────────────────────────────────
create function app.honest_start_payment(p_orders uuid[], p_provider text, p_now timestamptz)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_total integer;
  v_n integer;
  o uuid;
begin
  if not app.is_guardian() then
    raise exception 'forbidden: a guardian pays';
  end if;
  perform 1 from public.honest_orders where id = any (p_orders) order by id for update;
  select count(*), sum(h.total_cents) into v_n, v_total
    from public.honest_orders h join public.honest_menus m on m.id = h.menu_id
   where h.id = any (p_orders) and h.student_id in (select app.my_student_ids())
     and h.status = 'pendiente_pago' and p_now < m.orders_close_at;
  if v_n = 0 or v_n <> cardinality(p_orders) then
    raise exception 'honest_order_not_payable';
  end if;
  foreach o in array p_orders loop
    if app.honest_order_conflicts(o) then
      raise exception 'honest_allergen_conflict';
    end if;
    perform app.honest_void_payments(o);
  end loop;
  insert into public.honest_payments (guardian_id, provider, amount_cents, created_at)
  values (auth.uid(), p_provider, v_total, p_now) returning id into v_id;
  insert into public.honest_payment_orders (payment_id, order_id, amount_cents)
  select v_id, h.id, h.total_cents from public.honest_orders h where h.id = any (p_orders);
  return v_id;
end
$$;

-- The result of a payment. Called by the system (a gateway's verified notification, the
-- demo's cashier) or by the manager for a payment made at the counter. Repeating it changes
-- nothing: the payment is settled once. Money for an order that can no longer be served
-- becomes a refund to make; it never disappears.
create function app.honest_settle_payment(
  p_payment uuid, p_approved boolean, p_amount_cents integer, p_reference text, p_now timestamptz)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  p public.honest_payments;
  o public.honest_orders;
  v_conflict boolean;
  v_double integer := 0;
begin
  -- Orders first, then the payment: the same order every other function locks them in.
  perform 1 from public.honest_orders
   where id in (select order_id from public.honest_payment_orders where payment_id = p_payment)
   order by id for update;
  select * into p from public.honest_payments where id = p_payment for update;
  if not (app.honest_is_system() or (app.has_staff_role('honest_manager') and p.provider = 'manual')) then
    raise exception 'forbidden: only the gateway or the manager settles a payment';
  end if;
  if p.id is null then
    raise exception 'not_found: payment';
  end if;
  if p.status = 'aprobado' then
    return 'sin_cambios';
  end if;
  -- At the counter, a void payment is not charged: the family asks for a new one.
  if p.provider = 'manual' and p.status = 'anulado' then
    raise exception 'honest_payment_void';
  end if;
  if not p_approved then
    if p.status <> 'pendiente' then
      return 'sin_cambios';
    end if;
    update public.honest_payments
       set status = 'rechazado', reference = nullif(btrim(p_reference), ''), settled_at = p_now,
           settled_by = case when app.is_staff() then auth.uid() end
     where id = p.id;
    return 'rechazado';
  end if;
  if p_amount_cents is distinct from p.amount_cents then
    raise exception 'honest_amount_mismatch';
  end if;
  if nullif(btrim(p_reference), '') is null then
    raise exception 'honest_reason_required';
  end if;
  if exists (select 1 from public.honest_payments x
              where x.provider = p.provider and x.reference = btrim(p_reference) and x.status = 'aprobado') then
    raise exception 'honest_reference_used';
  end if;
  for o in select h.* from public.honest_orders h
            join public.honest_payment_orders po on po.order_id = h.id
           where po.payment_id = p.id order by h.id loop
    if o.status = 'pendiente_pago' then
      v_conflict := app.honest_order_conflicts(o.id);
      update public.honest_orders
         set status = case when v_conflict then 'pagado' else 'confirmado' end, status_at = p_now,
             status_reason = case when v_conflict then 'Tiene un alérgeno restringido' end
       where id = o.id;
    elsif o.status = 'cancelado' then
      update public.honest_orders
         set status = 'reembolso_pendiente', status_at = p_now,
             status_reason = 'El pago llegó después de cancelarse'
       where id = o.id;
    else
      v_double := v_double + o.total_cents;
    end if;
  end loop;
  update public.honest_payments
     set status = 'aprobado', reference = btrim(p_reference), settled_at = p_now,
         settled_by = case when app.is_staff() then auth.uid() end, refund_due_cents = v_double
   where id = p.id;
  perform app.audit('honest_payments.approved', 'honest_payments', p.id,
                    jsonb_build_object('provider', p.provider));
  return 'aprobado';
end
$$;

create function app.honest_refund_order(p_order uuid, p_reference text, p_now timestamptz)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not app.has_staff_role('honest_manager') then
    raise exception 'forbidden: refunds are the manager''s';
  end if;
  if nullif(btrim(p_reference), '') is null then
    raise exception 'honest_reason_required';
  end if;
  update public.honest_orders
     set status = 'reembolsado', status_at = p_now, status_reason = btrim(p_reference)
   where id = p_order and status = 'reembolso_pendiente';
  if not found then
    raise exception 'honest_invalid_transition: refund';
  end if;
end
$$;

-- ── The kitchen's day ────────────────────────────────────────────────────────────────
-- The only place where Honest's staff read who an order is for: first name and initial,
-- section, never the surname. Allergens and notes reach the manager and the kitchen;
-- distribution gets neither.
create function app.honest_day_orders(p_menu uuid)
returns table (order_id uuid, number bigint, status text, student text, section text,
               stage public.stage, meal text, lines jsonb,
               allergens text[], notes text[], conflict boolean)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  v_health boolean := app.has_staff_role('honest_manager', 'kitchen');
begin
  if not app.has_staff_role('honest_manager', 'kitchen', 'distribution') then
    raise exception 'forbidden: the day''s orders are for Honest''s staff';
  end if;
  return query
  select o.id, o.number, o.status,
         st.first_name || ' ' || upper(left(btrim(st.last_name), 1)) || '.',
         s.name, s.stage, o.meal,
         (select jsonb_agg(jsonb_build_object('kind', l.kind, 'name', l.product_name)
                           order by array_position(array['base', 'proteina', 'verdura',
                             'acompanamiento', 'salsa', 'bebida', 'refrigerio'], l.kind), l.product_name)
            from public.honest_order_lines l where l.order_id = o.id),
         case when v_health then app.honest_student_allergens(o.student_id) end,
         case when v_health then (select coalesce(array_agg(r.note order by r.declared_at), '{}')
            from public.honest_restrictions r
           where r.student_id = o.student_id and r.note is not null
             and r.status in ('pendiente', 'validada')) end,
         case when v_health then app.honest_order_conflicts(o.id) end
    from public.honest_orders o
    join public.students st on st.id = o.student_id
    join public.sections s on s.id = st.section_id
   where o.menu_id = p_menu
     and o.status in ('pagado', 'confirmado', 'en_produccion', 'preparado', 'listo',
                      'entregado', 'no_entregado')
     and (o.status <> 'pagado' or app.has_staff_role('honest_manager'))
   order by s.stage, s.name, st.first_name, o.number;
end
$$;

-- Authorise production once orders and changes are closed. Paid orders without a conflict
-- go in, once; those with one stay out until the manager resolves them; unpaid ones are
-- cancelled. Can be run again after an exception is resolved.
create function app.honest_start_production(p_menu uuid, p_now timestamptz)
returns table (started integer, held integer, unpaid integer)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  m public.honest_menus;
  o record;
begin
  if not app.has_staff_role('honest_manager', 'kitchen') then
    raise exception 'forbidden: production is the kitchen''s';
  end if;
  select * into m from public.honest_menus where id = p_menu for update;
  if m.id is null or m.status <> 'publicado' then
    raise exception 'honest_menu_not_open';
  end if;
  if p_now < greatest(m.orders_close_at, m.changes_close_at) then
    raise exception 'honest_orders_still_open';
  end if;
  started := 0; held := 0; unpaid := 0;
  for o in select h.id, h.status from public.honest_orders h
            where h.menu_id = m.id and h.status in ('pendiente_pago', 'pagado', 'confirmado')
            order by h.id for update loop
    if o.status = 'pendiente_pago' then
      update public.honest_orders
         set status = 'cancelado', status_at = p_now, status_reason = 'Sin pago al cierre'
       where id = o.id;
      perform app.honest_void_payments(o.id);
      unpaid := unpaid + 1;
    elsif app.honest_order_conflicts(o.id) then
      held := held + 1;
    else
      -- Held at payment, and since resolved by the office.
      if o.status = 'pagado' then
        update public.honest_orders
           set status = 'confirmado', status_at = p_now, status_reason = null where id = o.id;
      end if;
      update public.honest_orders
         set status = 'en_produccion', status_at = p_now, status_reason = null
       where id = o.id;
      started := started + 1;
    end if;
  end loop;
  return next;
end
$$;

-- Prepared and ready (kitchen), handed over or not (distribution), in one go for many
-- orders: all of them move or none does.
create function app.honest_advance_orders(
  p_orders uuid[], p_to text, p_reason text, p_now timestamptz)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_n integer;
begin
  if not (app.has_staff_role('honest_manager')
          or (app.has_staff_role('kitchen') and p_to in ('preparado', 'listo'))
          or (app.has_staff_role('distribution') and p_to in ('entregado', 'no_entregado')))
     or p_to not in ('preparado', 'listo', 'entregado', 'no_entregado') then
    raise exception 'forbidden: that step is not yours';
  end if;
  if p_to = 'no_entregado' and nullif(btrim(p_reason), '') is null then
    raise exception 'honest_reason_required';
  end if;
  perform 1 from public.honest_orders where id = any (p_orders) order by id for update;
  if p_to = 'preparado' and exists (
       select 1 from unnest(p_orders) x where app.honest_order_conflicts(x)) then
    raise exception 'honest_allergen_conflict';
  end if;
  update public.honest_orders
     set status = p_to, status_at = p_now, status_reason = nullif(btrim(p_reason), '')
   where id = any (p_orders) and status <> p_to;
  get diagnostics v_n = row_count;
  return v_n;
end
$$;

-- The manager changes one product for another of the same kind on that day's menu (it ran
-- out, or it has an allergen). A product the child is protected from is refused.
create function app.honest_substitute_line(
  p_line uuid, p_product uuid, p_reason text, p_now timestamptz)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  l public.honest_order_lines;
  o public.honest_orders;
  v_name text;
begin
  if not app.has_staff_role('honest_manager') then
    raise exception 'forbidden: substitutions are the manager''s';
  end if;
  if nullif(btrim(p_reason), '') is null then
    raise exception 'honest_reason_required';
  end if;
  select * into l from public.honest_order_lines where id = p_line;
  select * into o from public.honest_orders where id = l.order_id for update;
  if o.id is null then
    raise exception 'not_found: line';
  end if;
  if o.status not in ('pagado', 'confirmado', 'en_produccion') then
    raise exception 'honest_changes_closed';
  end if;
  select p.name into v_name from public.honest_products p
    join public.honest_menu_items i on i.product_id = p.id and i.menu_id = o.menu_id
   where p.id = p_product and p.kind = l.kind and p.active and not i.sold_out;
  if v_name is null then
    raise exception 'honest_product_unavailable';
  end if;
  if app.honest_recipe_allergens(app.honest_current_recipe(p_product))
       && app.honest_student_allergens(o.student_id) then
    raise exception 'honest_allergen_conflict';
  end if;
  update public.honest_order_lines
     set product_id = p_product, recipe_id = app.honest_current_recipe(p_product), product_name = v_name
   where id = l.id;
  insert into public.honest_order_events
    (order_id, from_status, to_status, reason, actor_kind, actor_id, at)
  values (o.id, o.status, o.status,
          left(l.product_name || ' → ' || v_name || ': ' || btrim(p_reason), 200), 'staff', auth.uid(), p_now);
  if o.status = 'pagado' and not app.honest_order_conflicts(o.id) then
    update public.honest_orders set status = 'confirmado', status_at = p_now, status_reason = null
     where id = o.id;
  end if;
end
$$;

-- ── Who may call what ────────────────────────────────────────────────────────────────
-- Internal helpers: they answer about any child, so no signed-in role calls them directly.
revoke all on function app.honest_student_allergens(uuid) from public;
revoke all on function app.honest_recipe_allergens(uuid) from public;
revoke all on function app.honest_current_recipe(uuid) from public;
revoke all on function app.honest_order_conflicts(uuid) from public;
revoke all on function app.honest_void_payments(uuid) from public;

do $$
declare f text;
begin
  foreach f in array array[
    'honest_menu_products(uuid)',
    'honest_declare_restriction(uuid, text[], text, text, timestamptz)',
    'honest_review_restriction(uuid, boolean, text, timestamptz)',
    'honest_publish_recipe(uuid, jsonb, timestamptz)',
    'honest_place_order(uuid, uuid, uuid[], timestamptz)',
    'honest_conflicting_orders(uuid)',
    'honest_cancel_order(uuid, text, timestamptz)',
    'honest_start_payment(uuid[], text, timestamptz)',
    'honest_settle_payment(uuid, boolean, integer, text, timestamptz)',
    'honest_refund_order(uuid, text, timestamptz)',
    'honest_day_orders(uuid)',
    'honest_start_production(uuid, timestamptz)',
    'honest_advance_orders(uuid[], text, text, timestamptz)',
    'honest_substitute_line(uuid, uuid, text, timestamptz)'
  ] loop
    execute format('revoke all on function app.%s from public', f);
    execute format('grant execute on function app.%s to authenticated, service_role', f);
  end loop;
end
$$;
