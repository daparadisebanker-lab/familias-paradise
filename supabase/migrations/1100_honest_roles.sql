-- 1100 · Honest by Paradise: staff roles for the school food service.
--
-- On their own: Postgres does not let a new enum value be used in the transaction that adds
-- it, and every migration file runs in one transaction. 1101 uses them.
--
--   honest_manager  menus, products, recipes, payments, exceptions (administración Honest)
--   kitchen         production of the day (cocina)
--   distribution    hand-over to the students (distribución)
--
-- None of them is «school-wide staff» or belongs to a section, so no existing policy gives
-- them a student, a guardian, a Momento or a learning record.
alter type public.staff_role add value if not exists 'honest_manager';
alter type public.staff_role add value if not exists 'kitchen';
alter type public.staff_role add value if not exists 'distribution';
