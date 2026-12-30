/**
 * Reseeding the hosted demo when the seed changes (ARCHITECTURE.md §14).
 *
 * `pnpm db:hosted` reads the stored seed version (public.demo_seed) and, only when
 *   - FAMILIAS_DEMO=1 and FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1 are both set, and
 *   - the stored version differs from SEED_VERSION (or a seed is there without a version),
 * clears the demo data and loads the seed again. Clearing is a TRUNCATE of the explicit list
 * below, every name qualified with `public.`, without CASCADE: a table outside the list that
 * still referenced one inside it would make the statement fail rather than be emptied. No other
 * schema is touched (`app`, `supabase_migrations`, auth, storage…), nor the audit log.
 */
import { SEED_VERSION } from "./version";

/**
 * Every table of the app's own schema except the audit log, which is append-only and keeps
 * the record of the reseed itself. tests/db/reseed.test.ts checks that this list plus
 * `audit_log` is exactly the set of tables in `public`, so a new table needs a decision here.
 */
export const DEMO_TABLES = [
  "admission_invitations",
  "admission_moments",
  "access_links",
  "announcement_views",
  "announcements",
  "approval_delegations",
  "ascend_records",
  "approvals",
  "attendance",
  "auth_codes",
  "bell_periods",
  "captures",
  "changes",
  "consent_decisions",
  "consent_documents",
  "consents",
  "conversation_members",
  "conversation_messages",
  "conversation_requests",
  "conversations",
  "coordinator_stages",
  "curriculum_statements",
  "curriculum_subjects",
  "curriculum_units",
  "data_requests",
  "deliveries",
  "delivery_messages",
  "demo_live",
  "demo_seed",
  "draft_runs",
  "guardian_contacts",
  "guardian_students",
  "guardians",
  "honest_combo_items",
  "honest_combos",
  "honest_ingredients",
  "honest_menu_items",
  "honest_menus",
  "honest_order_events",
  "honest_order_lines",
  "honest_orders",
  "honest_payment_orders",
  "honest_payments",
  "honest_products",
  "honest_recipe_items",
  "honest_recipe_steps",
  "honest_recipes",
  "honest_restrictions",
  "job_runs",
  "learning_evidence",
  "learning_results",
  "mapa_goals",
  "media_objects",
  "notification_preferences",
  "outbox",
  "profile_confirmations",
  "profile_records",
  "psychology_referrals",
  "replies",
  "reply_reminders",
  "retention_settings",
  "review_requests",
  "roster_imports",
  "ruta_practices",
  "school_events",
  "sections",
  "sessions",
  "staff",
  "staff_private",
  "staff_sections",
  "student_accounts",
  "student_class_codes",
  "student_submissions",
  "student_talk_requests",
  "students",
  "syllabi",
  "syllabus_bimesters",
  "syllabus_units",
  "thread_patterns",
  "timetable_blocks",
  "timetables",
  "week_markers",
  "weeks",
  "wellbeing_cases",
  "wellbeing_followups",
  "wellbeing_notes",
  "window_behind",
  "window_flags",
  "windows",
] as const;

/**
 * Tables of `public` that a reseed keeps: the audit log, and reference data written by a
 * migration rather than by the seed (the Paradise Ascend path, 0010).
 */
export const KEPT_TABLES = ["audit_log", "ascend_steps"] as const;

export interface ReseedEnv {
  readonly [name: string]: string | undefined;
  FAMILIAS_DEMO?: string;
  FAMILIAS_DEMO_ALLOW_REAL_DATABASE?: string;
}

/** Both flags, exactly "1". Anything else (unset, "true", "0") is no. */
export const reseedAllowed = (env: ReseedEnv) =>
  env.FAMILIAS_DEMO === "1" && env.FAMILIAS_DEMO_ALLOW_REAL_DATABASE === "1";

export interface SeedState {
  /** Whether the seed's staff are in the database. */
  seeded: boolean;
  /** public.demo_seed.version, or null (no row: a seed from before revision 2, or none). */
  version: string | null;
}

export type ReseedDecision =
  | { action: "seed"; message: string }
  | { action: "none"; message: string }
  | { action: "reseed"; message: string };

export function reseedDecision(env: ReseedEnv, state: SeedState): ReseedDecision {
  if (!state.seeded) {
    return { action: "seed", message: `no seed loaded; loading seed ${SEED_VERSION}.` };
  }
  if (state.version === SEED_VERSION) {
    return { action: "none", message: `seed ${SEED_VERSION} already loaded; nothing to reseed.` };
  }
  const stored = state.version ?? "(sin versión)";
  if (!reseedAllowed(env)) {
    return {
      action: "none",
      message: `stored seed ${stored} differs from ${SEED_VERSION}, but reseeding needs FAMILIAS_DEMO=1 and FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1; leaving the data as it is.`,
    };
  }
  return {
    action: "reseed",
    message: `stored seed ${stored} differs from ${SEED_VERSION}: clearing the demo data (${DEMO_TABLES.length} tables in schema public; audit_log and the Ascend path kept) and loading seed ${SEED_VERSION}.`,
  };
}

/**
 * The statements that clear the demo data, in order, to run in ONE transaction as the
 * schema owner (the migration role). The approvals table forbids TRUNCATE with a statement
 * trigger (0004); it is disabled for this transaction only and enabled again before commit.
 * retention_settings gets back the single default row its migration (0100) inserted.
 */
export function clearDemoStatements(env: ReseedEnv): string[] {
  if (!reseedAllowed(env)) {
    throw new Error(
      "reseed_refused: clearing demo data needs FAMILIAS_DEMO=1 and FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1",
    );
  }
  return [
    "alter table public.approvals disable trigger approvals_no_truncate",
    `truncate table ${DEMO_TABLES.map((t) => `public.${t}`).join(", ")} restart identity`,
    "alter table public.approvals enable trigger approvals_no_truncate",
    "insert into public.retention_settings default values",
  ];
}

/**
 * Clear the demo data through `run` (one statement per call, inside the caller's
 * transaction). Refuses, before sending anything, unless both demo flags are set.
 */
export async function clearDemoData(
  run: (statement: string) => Promise<unknown>,
  env: ReseedEnv,
): Promise<void> {
  for (const statement of clearDemoStatements(env)) await run(statement);
}
