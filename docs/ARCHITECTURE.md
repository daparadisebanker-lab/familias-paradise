# Familias Paradise — Architecture

The foundations every area builds on. If you are about to add a table, a route, a port or a job, read the matching section first. Security rules are in `docs/SECURITY_MODEL.md`; the product and the screens are in `docs/PRODUCT_BRIEF.md`, `docs/WEEKLY_WINDOW_SPEC.md`, `docs/DESIGN_GUIDE.md` and `docs/BACKLOG.md`.

## 1. Shape

```
familias-paradise/              its own repository, CI (.github/workflows/ci.yml), Vercel and Supabase projects
├─ src/app/                     Next.js 16 App Router (areas in §7)
├─ src/proxy.ts                 CSP nonce, /dev gate (Node runtime)
├─ src/components/ui/           the component library (DESIGN_GUIDE); gallery at /dev/galeria
├─ src/components/shell/        area chrome (StaffShell, Placeholder)
├─ src/lib/db/                  withActor / asSystem (the only way to the database)
│  └─ internal/                 drivers (PGlite, postgres.js), migration runner, connection
├─ src/lib/auth/                codes, links, sessions, cookies, guards, AUTH_POLICY
├─ src/lib/domain/              enums, zod schemas and LIMITS, window state machine
├─ src/lib/format/              America/Lima and es-PE formatting
├─ src/lib/ports/               Clock, Transcriber, Drafter, Messenger, MediaStore, Monitor
├─ src/lib/jobs/                runJob (idempotent) and the job registry
├─ src/lib/log.ts, crypto.ts, env.ts
├─ src/seed/                    fictional seed (the people and windows in the designs)
├─ supabase/migrations/         SQL, source of truth for schema, RLS and invariants
├─ supabase/local/              PGlite shim for the Supabase roles and auth.* functions
├─ design/                      tokens.css, tailwind-theme.ts, reference HTML (V01…)
└─ tests/                       Vitest on PGlite (§9)
```

**Its own repository.** Built first in `familias/` of the public-site repository (`paradise-tacna`), isolated with its own dependencies, then split out with its history (`git subtree split`, 10 Dec 2026), as the handoff asked. The school's content rules came with it: `docs/SCHOOL_CONTENT_RULES.md`. Separate Vercel project and Supabase project (E0-01).

**Request flow.** `proxy.ts` (nonce, gate) → area `layout.tsx` guard (`requireGuardian`, `requireStaff(AREA_ROLES.x)`, `requireStudent`) → page or server action → `withActor(actor, tx => …)` → Postgres, where RLS and triggers decide. Server actions re-check the actor; never trust a layout guard alone in an action.

## 2. Database access: `withActor` and `asSystem`

`src/lib/db/index.ts` exports the only two entry points. Raw drivers (`postgres`, `@electric-sql/pglite`, `src/lib/db/internal/*`) are blocked by ESLint outside `src/lib/db`, `tests/` and `scripts/`.

| | `withActor(actor, fn)` | `asSystem(reason, fn)` |
|---|---|---|
| Use for | Every request-scoped read and write | Jobs, sign-in verification, the pipeline, seed, `/dev` tools |
| Postgres role | `authenticated` (`anon` for the anonymous actor) | `service_role` (bypasses RLS) |
| Claims | `request.jwt.claims` = `{ sub, app_kind, app_staff_role, sid }`, transaction-local | empty |
| Audit | Policies and triggers write what matters | One `audit_log` row per call with `reason` (`area.verb`, e.g. `delivery.send`) |

Both run `fn` inside one transaction and hand it a `Tx` with `query`, `one` and `maybeOne`. Statements that change role or claims are refused (`identity_escape`). Rules:

- Use `asSystem` only when no person is asking, and give it a specific reason. If a person is asking, use `withActor` even if it means writing a policy.
- Never read with `asSystem` and return the result to a person without checking access under `withActor` first.
- Pass parameters (`$1`), never interpolate. Map rows through the zod schemas in `src/lib/domain/schemas.ts`.
- Use the actor from `getActor()` / the guards (cached per request); never build one from user input.

**Drivers.** `DATABASE_URL` set → postgres.js (pool size `DATABASE_POOL_MAX`, transaction-mode friendly; claims via `set_config(…, true)`). Unset → PGlite in-process (on disk at `PGLITE_DATA_DIR`, or `memory`), migrated and seeded on first use in development. PGlite enforces RLS exactly like Postgres because the shim creates the Supabase roles and `auth.uid()` / `auth.jwt()`.

**Types.** There is no generated database type file yet; row shapes are the zod schemas in `src/lib/domain/schemas.ts`, which also hold `LIMITS` (tested against the CHECK constraints). If you add `supabase gen types`, keep the zod schemas as the runtime boundary.

## 3. Ownership map

One owner per area; touching another area's files means a heads-up to its owner. Shared files (§3.2) change through a small PR of their own.

| Area | Backlog | Routes | Server code | Tables it owns (writes) |
|---|---|---|---|---|
| Foundations | E0, E1-01/02, auth primitives of E1-04/05/06 | `/entrar`, `/e/[token]`, `/cuenta` (sign out), `/dev/*`, `/media/*`, `/api/cron/*`, `/offline` | `src/lib/{db,auth,domain,format,ports,jobs}`, `src/components/ui`, `src/proxy.ts` | schema 0001–0006, `sessions`, `auth_codes`, `access_links`, `outbox`, `job_runs`, `audit_log` |
| Capture | E2 | `/docente/captura` | `src/lib/capture/` | `captures` |
| Drafting | E3 | (none; runs as jobs) | `src/lib/drafting/`, real Transcriber and Drafter adapters | `draft_runs`, `windows` (draft fields), `window_behind`, `window_flags`, `syllabus_units` |
| Review | E4 | `/docente/revision`, `/docente/panel` (section panel, patterns) | `src/lib/review/` | `approvals`, `approval_delegations`, `psychology_referrals`, `windows` (status), `thread_patterns` (review) |
| Delivery | E5 | (job `entregar-ventanas`), `/admin/envios` (issue list) | `src/lib/delivery/`, real Messenger adapter | `deliveries`, `access_links` (issue); `app.delivery_issues*` (the one definition of a delivery problem) |
| Family | E6, E7, E8, E11 | `/`, `/ventana/[id]` (+ `/medio/[kind]`), `/ventana/[id]/responder` (+ `/enviar`), `/hilo/[studentId]` | `src/lib/family/` | `replies` (+ audio under `respuestas/<windowId>/` in the MediaStore), `conversation_requests`, `windows.opened_at` (via `app.mark_window_opened`); schema 0600 adds `thread_patterns`, `students.family_pronoun`, `sections.tutor_title` |
| Tutor replies | E7-03/04 | `/docente/respuestas` | `src/lib/replies/` | `replies` (acknowledge), `conversation_requests` (acknowledge) |
| Student | E9 | `/estudiante` | `src/lib/student/` | `student_submissions`, `mapa_goals` |
| Account and admin | E1-03, E1-07…E1-10, E12 | `/cuenta`, `/admin` | `src/lib/admin/`, `src/lib/consent/` | `consents`, roster tables, `weeks`, `week_markers` |
| Paradise Ascend | Global Secondary path | `/estudiante/ascend`, `/ascend/[studentId]` (family; linked from a section on `/hilo/[studentId]`), `/docente/ascend` (+ a section on `/docente/estudiante/[studentId]`), a section on `/direccion` | `src/lib/ascend/`, `src/components/ascend/`, `src/components/viz/ascend/` | schema 0010: `ascend_steps` (the path, reference data), `ascend_records` (append-only), `app.ascend_counts`, `app.ascend_tutored_student_ids` |
| Honest by Paradise | E16 | `/almuerzos/*` (family), `/honest/*` (its staff), `/admin/restricciones` | `src/lib/honest/` | schema 1100–1103: the fifteen `honest_*` tables; orders, payments and restrictions only through `app.honest_*` functions (`docs/HONEST.md`) |
| Leadership | E12, E14 | `/direccion` | `src/lib/insights/` | none (reads via the 0800 functions, `app.review_late_sections` and `app.delivery_issue_counts`) |
| Administration modules | SIEWEB_REGISTER SW-01…SW-07 | `/direccion/comunicados`, `/admin/comunicados`, `/docente/mensajes`, `/docente/horario`, `/docente/agenda`, `/horario`, `/comunicacion/{nueva,[id]}` | `src/lib/{announcements,conversations,timetable}/` | `announcements`, `announcement_views`, `conversations`, `conversation_members`, `conversation_messages`, `bell_periods`, `timetables`, `timetable_blocks` |
| Syllabus and team homes | SIEWEB_REGISTER SW-08 | `/silabos`, `/silabos/[curso]/{editar,pegar}`, `/coordinacion`, `/bienestar`, `/bienestar/caso/[id]` | `src/lib/{syllabus,coordination,wellbeing}/` | `syllabi`, `syllabus_bimesters`, `wellbeing_cases`, `wellbeing_notes`, `wellbeing_followups` |
| Student's profile | SIEWEB_REGISTER SW-09, 10, 12–15 | `/perfil`, `/perfil/[studentId]`, `/admin/datos`, `/ficha/[studentId]` | `src/lib/profile/` | `profile_records`, `profile_confirmations` |
| Admission | E13-01 | `/invitacion/[token]` (no account: the link is the credential), `/admision`, `/admision/nueva`, `/admision/[id]` | `src/lib/admission/`, `src/components/admision/` | `admission_invitations`, `admission_moments` |
| Assistant | E10 | later | later | later |

### 3.1 Seams between areas (closed in the integration branch)

Each seam has a test that crosses it; the weekly loop as a whole runs in a browser in `tests/e2e/weekly-loop.e2e.mjs`.

| Seam | How it is connected | Proof |
|---|---|---|
| Capture → Drafting | The upload route calls `after(processCapture)`; the `redactar-capturas` sweep (every 5 min) drafts anything missed. Media (photo, drawing, the child's voice) is copied to the window by the pipeline, gated by consent. | `tests/drafting/seams.test.ts`, e2e |
| Review → Drafting | An edit or accepted suggestion records a «revisar» request; `after(processReviewRequest)` re-checks it (job `revisar-edicion`, keyed by window and content hash), the sweep resolves leftovers. «Volver a grabar» walks the window back to `capturado` and links `/docente/captura?estudiante=<id>`, which preselects that student. | `tests/drafting/seams.test.ts`, `tests/capture/screen.test.ts`, e2e |
| Student → Drafting → Review | `sendToTutor` returns the window; `after(processStudentWindow)` runs the checks (sensitive topics included) without rewriting the text. Review shows the student's authorship and a decline with `tutor_may_send_line`. Child words (`ChildWordsCapture`) are mounted in review for Global Primary and re-check an already drafted window. | `tests/student/review-seam.test.ts`, `tests/student/goals-codes-words.test.ts`, e2e |
| Review → Delivery → Family → Tutor inbox | Approval gate in the database; the Friday job sends one message per guardian (siblings together); the family reply and the hard-week `conversation_requests` reach `/docente/respuestas`, hard weeks first, each acknowledged once. | `tests/delivery/*`, `tests/replies/inbox.test.ts`, e2e |
| Consent → Family | `(familia)` layout, pages and actions call `requireConsentedGuardian()`; route handlers use `consentedGuardianOrNull()`. Media goes through `app.window_media_allowed` on every read, so a revocation hides the photo at once. | `tests/consent/media-seams.test.ts`, e2e |
| Delivery problems | One definition: `app.delivery_issues_in`. Tutors see their section's in the panel, the office the school's at `/admin/envios` (and in Pendientes), leadership only counts (`app.delivery_issue_counts`). | `tests/review/panel.test.ts`, `tests/insights/insights.test.ts`, `tests/delivery/account-seams.test.ts` |
| Patterns → Family thread | Tutors approve, dismiss or withdraw proposed `thread_patterns` in the panel; families see approved ones only. | `tests/review/panel.test.ts` |
| Roster → Family copy | `students.family_pronoun` and `sections.tutor_title` are set in `/admin` and by CSV import (`pronombre`, `tutor_titulo`; an empty cell keeps the stored value). | `tests/admin/import.test.ts`, `tests/admin/console.test.ts` |
| Jobs → Cron | Every job in `JOBS` has a `crons.json` schedule and a row in `docs/DELIVERY.md` §6. | `tests/lib/job-schedule.test.ts` |

### 3.2 Shared files (change with care, small PRs)

`src/lib/db/*`, `src/lib/auth/*`, `src/lib/env.ts`, `.env.example`, `src/lib/domain/enums.ts`, `src/lib/domain/window-state.ts` (and `app.window_transitions` with it), `src/components/ui/*`, `src/app/globals.css`, `src/app/layout.tsx`, `src/proxy.ts`, `next.config.ts`, `package.json` / `pnpm-lock.yaml`, `tests/helpers/*`, `tests/rls/tables.ts`, `src/seed/*`.

Dependencies that the areas are expected to need are already installed so parallel branches do not fight over the lockfile: `@electric-sql/pglite`, `postgres`, `jose`, `zod`, `vitest`, `idb` (capture offline queue), `@anthropic-ai/sdk` (drafting), `sharp` (image pipeline). Ask before adding others.

## 4. Schema and migrations

Files are `NNNN_area_description.sql`. The local runner (`src/lib/db/internal/migrate.ts`, PGlite only) applies them in number order and records them in `app.local_migrations`. Supabase environments get them only through `supabase db push`. Shipped migrations are append-only: fix forward with a new file.

| Range | Owner |
|---|---|
| 0001–0099 | Foundations (0001 foundations, 0002 people, 0003 curriculum, 0004 windows, 0005 auth and operations, 0006 RLS); v2 sub-ranges: 0010–0019 Paradise Ascend (0010 student ascend), 0020–0029 Aprendizajes and the change feed (§13d) |
| 0100–0199 | Account and admin (E1-03, E1-07…E1-10) |
| 0200–0299 | Capture (E2) |
| 0300–0399 | Drafting (E3) |
| 0400–0499 | Review (E4) |
| 0500–0599 | Delivery (E5) |
| 0600–0699 | Family window, reply and thread (E6–E8, E11) and tutor replies |
| 0700–0799 | Student (E9) |
| 0800–0899 | Leadership and insights (E12, E14) |
| 0900–0999 | Assistant (E10) |
| 1000–1099 | Administration modules that replace SIEWEB screens (`docs/SIEWEB_REGISTER.md`): 1000 announcements, 1001 conversations, 1002 timetables, 1003 their change kinds, 1004 the names on a case (`app.conversation_heads`), 1005 syllabi (SW-08), 1007 the student's profile (SW-09 to SW-15), 1006 Bienestar's cases, notes and follow-ups, 1008 admission |
| 1100–1199 | Honest by Paradise (E16) |

Within your range, number sequentially. **Ordering caveat:** ranges keep branches from colliding, but `supabase db push` applies files in name order and, once a higher number has been applied to an environment, refuses an older unapplied one unless run with `--include-all`. So: a migration must never depend on another area's *unmerged* migration; if yours does depend on a later range, take the next free number in the higher range or ask the owner. When a deploy reports out-of-order files, `supabase db push --include-all` is the expected fix, after review.

**One schema in both orders.** The hosted demo applies what it has not recorded yet, in name order (`pnpm db:hosted`), so a new file that sorts below one already applied (0040, 0041 after 0800) runs later there than on a fresh database. Anything a later file does to *all* objects of a kind (0100's blanket `grant execute on all functions in schema app`) then reaches the new file's objects on a fresh database only. Grant function by function, and undo such a blanket grant in a file that sorts after it in both orders (0023, 0040, 0602). Proof before a merge: build the mirror at the hosted commit (`scripts/hosted/mirror.sh` from a checkout of it), run `pnpm db:hosted` from the new tree, `pg_dump --schema-only`, and compare with a fresh `scripts/hosted/mirror.sh`; they must be identical.

Each new table needs, in the same migration: `enable` and `force row level security`, `revoke all … from anon, authenticated, public`, `grant all … to service_role`, the narrowest grants and policies for `authenticated`, and triggers for any invariant. Then `tests/rls/tables.ts`, a `describeTable("<table>", …)` block and a row in the SECURITY_MODEL matrix. `pnpm test` fails until all three exist.

Status changes for windows go through `app.window_transitions` and `WINDOW_TRANSITIONS` in `src/lib/domain/window-state.ts`; a test fails if they differ. Change both in one PR.

## 5. Ports and adapters

`src/lib/ports/` defines the edges to the outside world. Application code calls `getClock()`, `getTranscriber()`, `getDrafter()`, `getMessenger()`, `getMediaStore()`, `getMonitor()`; never a vendor SDK directly.

| Port | Today | Real adapter (owner) | Env |
|---|---|---|---|
| `Clock` | system clock; demo clock offset to `FAMILIAS_DEMO_NOW` | — | `FAMILIAS_DEMO_NOW` |
| `Transcriber` | fixture: returns the seed transcript for known audio | speech-to-text provider, after D-09 (Drafting) | `TRANSCRIBER` |
| `Drafter` | fixture: deterministic draft from the transcript | Claude via `@anthropic-ai/sdk` (`src/lib/drafting/adapters/claude.ts`, prompts in `/prompts`), built and **off by default**; see `docs/DRAFTING.md` (Drafting) | `DRAFTER`, `ANTHROPIC_API_KEY`, `DRAFTER_MODEL`, `DRAFTER_EFFORT`, `DRAFTER_TIMEOUT_MS` |
| `Messenger` | fixture: writes to `outbox`, readable at `/dev/outbox` | `live`: WhatsApp Cloud API + e-mail HTTP API, unverified against live services (`docs/DELIVERY.md` §5) | `MESSENGER` |
| `MediaStore` | local disk (`MEDIA_DIR`) and memory (tests); signed `/media/…` URLs, 5 minutes | Supabase Storage, private bucket (Capture) | `MEDIA_STORE`, `MEDIA_DIR` |
| `Monitor` | console | error monitoring vendor (Foundations, E0-07) | `MONITOR` |

To add a real adapter: implement the interface in the port's file (or a sibling), add an enum value in `src/lib/env.ts` and a branch in `build()` in `src/lib/ports/index.ts`, keep the fixture as the default for tests and demo, and add a contract test that runs the same cases against both. Tests swap ports with `setPorts()`.

## 6. Jobs

`src/lib/jobs/run.ts` → `runJob(job, key, fn)` claims a `job_runs` row for `(job, key)`; a second run with the same key returns `skipped` unless the first one failed. Keys are the Lima date or week, so a retry from the scheduler cannot send twice. Jobs run under `asSystem`.

`/api/cron/[job]` checks `Authorization: Bearer $CRON_SECRET` (constant-time) and runs a job from `JOBS` in `src/lib/jobs/index.ts`: `entregar-ventanas`, `redactar-capturas`, `recordatorio-jueves`, `recordatorio-respuestas`, `informe-direccion` and `retencion-audio`. Each one carries its schedule in a comment; `crons.json` holds the schedules (UTC; Lima is UTC−5 all year; it moves into `vercel.json` on a paid Vercel plan, see `docs/DELIVERY.md` §6) and `docs/DELIVERY.md` §6 explains them; `tests/lib/job-schedule.test.ts` keeps the three in step. Work that should not wait for the next sweep (drafting a fresh capture, re-checking an edit or a student's text) also runs right after the response with `after()`; it is best effort, and the sweep is the backstop. In demo mode `/dev` runs any job on demand at the browser's demo time.

## 7. Areas, routes and guards

| Area | Path | Guard (in `layout.tsx`) | Who |
|---|---|---|---|
| Access | `(acceso)/entrar`, `(acceso)/e/[token]` | none | anyone |
| Family | `(familia)/(inicio)`, `ventana/[id]`, `ventana/[id]/responder`, `hilo/[studentId]`, `aprendizajes/[studentId]`, `almuerzos/*` | `requireConsentedGuardian()` (consent step first) | verified guardians who answered the consent step |
| Account | `/cuenta` | `getActor()` signed in | anyone signed in |
| Teacher | `/docente/*` | `requireStaff(AREA_ROLES.docente)` | teacher, tutor, coordinator, psychology |
| Leadership | `/direccion` | `requireStaff(AREA_ROLES.direccion)` | coordinator, leadership |
| Admin | `/admin` | `requireStaff(AREA_ROLES.admin)` | admin |
| Honest by Paradise | `/honest/*`: groups `(cocina)`, `(entrega)`, `(administracion)`, each with its own guard above its `loading.tsx` | `requireStaff(AREA_ROLES.honestKitchen / honestDelivery / honestManager)` | kitchen, distribution, honest_manager |
| Student | `/estudiante` | `requireStudent()` | Global Secondary students with an account |
| Dev | `/dev/*` | `requireDemo()` + proxy | demo mode only |

Signed-out people are redirected to `/entrar`; signed-in people in the wrong area get a 404 (`notFound()`), not a hint that the area exists. Pages that load a record by id must also read it under `withActor` and `notFound()` when RLS returns nothing.

**Keep `loading.tsx` inside each area, never at the root.** A loading boundary makes the response stream before what it wraps has run. The area guards live in the area `layout.tsx`, above the area's `loading.tsx`, so they answer with real 307 and 404 statuses; a root boundary would turn them into a 200 with a meta refresh. In the family area the boundaries sit one level lower: Inicio is in the route group `(familia)/(inicio)` with its own `loading.tsx`, and `ventana/[id]/layout.tsx` and `hilo/[studentId]/layout.tsx` check the id under the guardian's RLS (`familyWindowExists`, `familyStudentExists`) and call `notFound()` before anything streams. The Momento page itself (`ventana/[id]/page.tsx`) has no loading boundary on purpose: it is sent whole, without a skeleton to swap. A streamed skeleton repeated the bar in the document and, on a network database, the document arrived in more pieces that compress worse (24 KB against 16 KB for the same page), which took the page over its 300 KB budget (`tests/e2e/weekly-loop`). The reply page under it keeps its own (`ventana/[id]/responder/loading.tsx`). Another family's window, media, thread or reply page, and an id that does not exist, all answer the same real 404 (`tests/e2e`). Do the same for any new route that loads a record by id.

Each placeholder page names its backlog items; replace the `Placeholder` with the real screen. Families see `FamilyScreen` (560 px column, `data-stage` for the stage colour); staff see `StaffShell`.

## 8. Design system in code

- Tokens: `design/tokens.css` (imported in `globals.css` in `layer(base)`) and the Tailwind v4 `@theme` in `globals.css`, which resets every namespace so only the guide's values exist: the palette, type sizes 11–76, spacing on a 4 px base, shape from four tokens (`rounded-panel` 24 px, `rounded-block` 14 px, `rounded-pill`, `rounded-mark` 2 px, all reading `--shape-*` in `design/tokens.css`), no shadows. Route-scoped looks (the «vivo» kit, `src/components/vivo/vivo.css`; the staff dock and rail, `src/components/shell/staff-nav.css`) are CSS files imported by their components, not new global utilities, so the Momento page's weight does not move. Stage colours are backgrounds only.
- Fonts: `next/font/local` with the vendored Latin woff2 files (`src/app/fonts/`, OFL), exposed as `--font-cormorant` (voice), `--font-hanken` (ui). D-11 may swap Hanken for Uncut Sans: change `src/app/fonts.ts` only. **No family is preloaded** (decision and reasons in `src/app/fonts.ts`): preload applies to every file of a family, ~165 KB on every route; with `display: swap` text paints at once and the browser fetches only the faces in use. Measured by the e2e suite on a V01 window with a photo, cold cache, production build: about 293 KB before the photo (HTML, CSS, JS and seven faces, ~123 KB of them fonts), under the 300 KB budget but close; a new face or a large client component will cross it, and the e2e check will fail.
- Components: `src/components/ui/`, imported from `@/components/ui`. Every one is shown at `/dev/galeria`; `/dev/galeria/ventana` renders V01 from components (`?foto=0` for the no-photo variant) and matches `design/reference` at 390 px.
- Motion: one animation only, the window opening (`WindowHero`, once per visit via `sessionStorage`, off with `prefers-reduced-motion`). The name block's rise is part of it.
- Interface copy: Spanish (es-PE), "usted", no exclamation marks, no emoji. Dates and times through `src/lib/format` (America/Lima, es-PE).

## 9. Tests

`pnpm test` runs Vitest. `tests/helpers/global-setup.ts` migrates and seeds one PGlite database and dumps it; every test file restores its own copy (`freshDb()` in `tests/helpers/db.ts`), so files are isolated, parallel and start in milliseconds.

```ts
const db = await freshDb();
await db.as.guardian("rosa_torres").query("select * from public.windows");
await db.as.staff("lucia").one("…");
await db.system((tx) => tx.query("…"));   // arrange data as the system
db.clock.set("2027-05-28T16:00:00-05:00");
```

`db.as.*` goes through the real `withActor`, so tests see exactly the RLS that runs in the app. Seed keys are the short keys in `src/seed/data.ts` (staff `lucia`, guardians `rosa_torres`, …). `tests/helpers/rls.ts` has `describeTable`; `tests/helpers/db.ts` has `expectRefused` and `DENIED`.

| Suite | What it guards |
|---|---|
| `tests/db` | migration runner (order, naming, PGlite only), seed (idempotent, fictional, covers every state the screens need, a full term within the content rules), reseed (seed version, both demo flags, what clearing may touch) |
| `tests/rls` | one cross-boundary block per table and role; `meta.test.ts` (forced RLS, coverage, `search_path` on security definers); `anon.test.ts` (anon on every table and entry point, `identity_escape`) |
| `tests/domain` | state machine against `app.window_transitions`, `LIMITS` against CHECK constraints, schemas |
| `tests/auth` | codes (expiry, attempts, rate limits, unknown destinations), links, sessions, verification |
| `tests/format`, `tests/lib` | Lima formatting, logging scrubber, media signing, env and demo gate, jobs |

Write tests for your area next to these (`tests/<area>/…`). An RLS change without a refused-case test will not be merged.

`pnpm test:e2e` runs `tests/e2e/run.mjs`: it starts the production build (building first if there is none; `E2E_BUILD=1` forces a rebuild after code changes) in demo mode on a free port with a throw-away PGlite database under `.data/` and fixture adapters, then runs every `tests/e2e/*.e2e.mjs` in a real Chromium (Playwright, pre-installed in the environment and installed outside the lockfile in CI; never an app dependency). Each script resets the demo data first.

| Script | What it proves |
|---|---|
| `weekly-loop.e2e.mjs` | Spec §15 with the demo clock: dictated captures drafted on their own, the classmate flag, the sensitive path with no draft, a student's own text, Friday review (fix, bulk approval without the flagged ones, the hard week by hand), the 4:00 p. m. job (one message per guardian, siblings together, nothing unapproved, idempotent), the family link, the window opening once, a text reply, the tutor inbox (reply and hard-week request acknowledged), guardian B refused by URL with real 404s, consent revoked → photo gone, leadership counts without content, the 300 KB budget |
| `navigation.e2e.mjs` | Every `/dev` persona reaches each of its areas; the staff nav lists every staff page at 44 px; families reach Inicio, the thread and their account; `/entrar` links `/clase`; unknown ids are 404 |
| `capture.e2e.mjs` | The capture screen with a fake microphone: upload, offline queue, retries without duplicates, consent, keyboard, permission denied, Early Years |

CI: `.github/workflows/ci.yml` runs on pushes to `main` and on pull requests: frozen install, typecheck, lint, `format:check`, test, the drafting evaluation (`scripts/drafting/eval.ts`, fixture drafter), build, then the e2e suite.

## 10. Environment variables

All are validated in `src/lib/env.ts` (server only; never import it from a client component). `.env.example` lists them with local defaults; empty means unset.

| Variable | Purpose | Local | Preview | Production |
|---|---|---|---|---|
| `DATABASE_URL` | Supabase Postgres (pooler) | empty → PGlite | preview project | production project |
| `DATABASE_POOL_MAX` | postgres.js pool size | 3 | 3 | 3 |
| `PGLITE_DATA_DIR` | PGlite location, or `memory` | `.data/pglite` | — | — |
| `AUTH_SECRET` | 32+ chars; keys per purpose derived from it | dev fallback | required | required |
| `CRON_SECRET` | 16+ chars, Vercel Cron bearer | optional | required for cron | required |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_API_VERSION`, `WHATSAPP_TEMPLATE_LANGUAGE`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | WhatsApp Cloud API and webhook (`docs/DELIVERY.md` §5) | empty | empty | with `MESSENGER=live` |
| `EMAIL_PROVIDER`, `EMAIL_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | e-mail HTTP API | empty | empty | with `MESSENGER=live` |
| `APP_URL` | absolute links in messages | `http://localhost:3100` | preview URL | production URL |
| `TRANSCRIBER`, `DRAFTER`, `MESSENGER`, `MEDIA_STORE`, `MONITOR` | adapter choice (§5) | fixture/local/console | fixture | real adapters when they exist |
| `ANTHROPIC_API_KEY` | Claude drafter key (`DRAFTER=claude` only) | empty | only to run the eval against Claude | after D-09 and legal review |
| `DRAFTER_MODEL`, `DRAFTER_EFFORT`, `DRAFTER_TIMEOUT_MS` | Claude drafter model, effort of the draft call, per-call timeout (ms) | `claude-opus-5-5`, `medium`, 30000 | same | same |
| `MEDIA_DIR` | local media store | `.data/media` | — | — |
| `LOG_LEVEL` | `debug`…`error` | `info` | `info` | `info` |
| `FAMILIAS_DEMO` | enable demo mode (§11) | 1 | 1 with fictional data only | **never** |
| `FAMILIAS_DEMO_ALLOW_REAL_DATABASE` | let demo run on a hosted database (fictional data only) | 0 | 1 on a demo preview | **never** |
| `FAMILIAS_DEMO_NOW` | demo clock start (ISO with offset) | `2027-05-27T10:00:00-05:00` | same | — |

Vendor keys (Anthropic, WhatsApp, speech-to-text, monitoring) are added by the area that brings the real adapter, with the same pattern: a zod entry, an `.env.example` line, and a row here.

## 11. Demo mode

`FAMILIAS_DEMO=1` turns on `/dev`: persona switcher (sign in as any seeded guardian, student or staff member without a code, straight into any area of their role; a refused sign-in such as an unverified link is shown there), time travel (one click to each moment of the demo week, or any Lima wall-clock time; per browser), every scheduled job on demand at that browser's demo time (same `runJob` and keys as cron), the outbox (codes and links the fixture Messenger "sent"), the component gallery and a reset (PGlite only: deletes the local database and media and reseeds on next request). `README.md` walks the weekly loop by hand.

Three gates keep it out of production: `isDemo()` in `src/lib/env.ts` refuses demo in a production runtime with a `DATABASE_URL` unless `FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1`; `src/proxy.ts` 404s `/dev` when demo is off; every `/dev` layout, page and action calls `requireDemo()`. Seed data is fictional (`src/seed/data.ts`): no real person, staff name, figure or claim.

The demo "now" is Thursday of week 13 of the 2027 school year (`2027-05-27 10:00` Lima): capture is open, last Friday's windows are delivered, one hard week is in review.

### 11a. The live demo: two views, one script (v2 §6)

`/dev/en-vivo` (first link on `/dev`) runs the owner's seven-minute demonstration: the Docente view on one screen, the Familia view on another (or on a phone through a QR code), each step of the script visible on the other side within a second. The script and what to say are in `docs/RUN_OF_SHOW.md` (printable at `/dev/en-vivo/guion`).

**Routes.** `/dev/en-vivo` (choose the student and stage; «Abrir vista Docente», «Abrir vista Familia»; QR to `/dev/en-vivo/telefono`, which mints a fresh link on the phone, so the QR carries no token) · `/dev/en-vivo/abrir?t=` (route handler: signs a view in) · `/dev/en-vivo/lado-a-lado` (single-screen fallback: Docente and a 390 px Familia, each framed) · `/dev/en-vivo/guion`. All are under `/dev`: a 404 without demo mode (proxy, layout, `requireDemo()` in every page and action, `isDemo()` in the route).

**Two sessions in one browser.** Two windows of one browser share cookies, so the views cannot both use `fp_session`. Each view keeps an ordinary demo session (`createSession(…, "demo")`, the same as the persona switcher) in its own cookie, `fp_view_docente` or `fp_view_familia` (httpOnly, SameSite=Lax, Secure over HTTPS). In demo mode only, `src/proxy.ts` decides the view of each request by its path (`src/lib/demo/views.ts`: `/docente/*` is Docente, family pages are Familia, `/dev`, access pages and the student area are neither; `/api/cambios` names its view with `?vista=`), and rewrites the request's `Cookie` header so the app sees that view's token as `fp_session` (and never the per-browser time-travel cookie). It also sets `x-fp-live-view` (always deleted from what the browser sent). Everything downstream is unchanged: `resolveSession` verifies the JWT and the `sessions` row as for any request, RLS applies to the persona, the consent step runs, server actions keep Next's origin check (the cookie stays SameSite=Lax). Outside demo mode the proxy reads no view cookie, deletes the header and maps nothing (tests/lib/demo-views.test.ts; the e2e starts a second server without `FAMILIAS_DEMO` and checks it). A view is opened only through a link this server signed (`src/lib/demo/link.ts`: HS256 with its own derived key `demo-view`, 4 h, a same-site landing path that must belong to the view, staff only on Docente and a guardian only on Familia), so a page elsewhere cannot sign a browser in (login CSRF). Choosing a persona on `/dev` clears both view cookies.

**One clock for both views.** `public.demo_live` (0041, one row, `service_role` only) holds the demo student and a clock anchor. `requestClock()` (`src/lib/request-clock.ts`) in demo mode is: this browser's time travel (`/dev`), else the shared clock (`src/lib/demo/clock.ts`, read through `public.demo_live_clock()` at most once a second per server instance; it returns nothing without the fictional seed), else the process clock. The hosted demo runs on the real date, so when none of these (nor `FAMILIAS_DEMO_NOW`) says otherwise, signing in from `/dev` sets this browser's time travel to the seed's Thursday, 10:00 a. m. (`demoStart()`). The views never carry the time-travel cookie, so both always agree, on any number of serverless instances. «Adelantar al viernes 4:00 p. m.» (`advanceToFriday`) moves the anchor to this week's `send_at` and runs the real delivery job (`JOBS["entregar-ventanas"]`, `src/lib/delivery/job.ts`) through `runJob` with that clock: only approved Momentos go out.

**Reset.** «Reiniciar» and choosing a student call `app.demo_live_reset(student, anchor, set_at)` (0041, through `asSystem("demo.live.reset")`): only as `service_role` with no signed-in claims, only with the fictional seed (`demo_live_requires_demo_seed`), audited (`demo.live.reset` with counts). For the student's week it removes the deliveries, messages left without a delivery (and their outbox rows and links), replies, reminders, conversation requests, referrals, review requests, approvals, flags, behind rows, draft runs and captures, and returns the window to `sin_momento`; for the section, today's attendance, evidence and results recorded since the start of the demo, and teacher notices created since then; and the delivery job's runs since the last reset (so «Adelantar» runs again). It does not reseed: other students and sections are untouched (a Momento of another student that the 4:00 p. m. job delivered stays delivered). Repeatable: tests/rls/demo.test.ts runs the whole script and resets twice; the e2e runs the script three times in a row.

**Live everywhere.** `LiveArea` (server: the feed cursor at render time, the clock offset, the view) wraps the family layout, the staff shell (`StaffShell live={actor}`: Docentes, Dirección, Administración) and the student layout. Its client `LiveProvider` needs React only; 1.2 s after the page's load event it loads `LiveLayer`, which runs one poller per tab (`pollChanges`: 500 ms, paused while hidden, backoff 1 s → 15 s after errors, an immediate poll when the browser comes back online), so no page pays for it on first paint (the Momento page: 292 KB without the live layer, 296 KB with it, budget 300 KB, tests/e2e/weekly-loop). Keep `next/link`, and any module that imports it such as `ui/Button.tsx`, out of the family layout's import graph (`LiveArea`, `LiveProvider`, `DemoBar`): the bundler counts a layout's client references by import graph, used or not, and that alone cost 13 KB on every family page. The demo bar uses `ui/button-styles.ts` and plain `<a>` and `<button>`; when a change lands it calls `router.refresh()` (normal loaders, normal RLS), shows «Recién actualizado · 10:42 a. m.» (Lima, the page's clock) and marks what changed. A page's own `LiveRefresh` listens to the provider instead of polling. Pool use: one short transaction per poll per tab, no LISTEN/NOTIFY, no long-lived connection.

**The highlight contract (`data-live-kinds`).** Any element may declare `data-live-kinds="asistencia evidencia"` (change kinds, space- or comma-separated) and optionally `data-live-student="<student id>"`. After a refresh caused by a change of one of those kinds (and that student, when both say one), the element gets `data-live-flash` for 2.4 s: one outline that fades (`globals.css`), a static outline with reduced motion. Declared on the family side on each child's door on Inicio (attendance, evidence, results, Paradise Ascend, the Momento's arrival; per student), the child's world (the Momento block, each space panel by the records its sentence reads — Bienestar: attendance; Aprendizajes: evidence and results; Futuro: Ascend; Comunicación: replies; Comunidad: dates — and the year and calendar sheet), Bienestar's attendance section, the courses (`LearningPage`), Comunicación, Comunidad and the family calendar's agenda; on the teacher's side on each job panel of «La semana» (`JobPanel liveKinds`), the review rows (per student), Mi sección's head (`StaffPageHead liveKinds`) and the replies inbox («Por leer», «Piden conversar»).

**Where each step shows** (`liveStep` in `src/lib/demo/live.ts`, the bar's «Ir al paso»; the e2e times each on the other screen, limit 1.5 s, no reload): 1 attendance → the child's door on Inicio («Llegó tarde hoy.»; then Bienestar); 2 the Momento → the door («llegó y todavía no lo abren»), then the child's world; 3 evidence → Aprendizajes; 4 a notice → Calendario; 5 the family's reply → the tutor's Respuestas, then «La semana». The Docente view lands on «La semana» (`/docente`) when no step page is given.

**The demo bar** (`src/components/live/DemoBar.tsx`) is rendered by the family and Docente layouts only when the request is a live view (demo mode only). In the flow of the page, above it (it never covers content); a native `<details>`: collapsed, the step («Paso 2 de 5 · Momento») and one line of what to do; open, the demo clock, «Ir al paso», «Adelantar al viernes 4:00 p. m.», «Reiniciar», the student and stage, and «Salir de la demostración». When the student changes, each view signs itself in as that student's tutor or guardian (`LiveSwitch`, a signed link). The step comes from `app.demo_live_state()` (booleans and the window status since the last reset).

**Framing.** In demo mode only, `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN` (the proxy's headers replace next.config's `DENY`), so `/dev/en-vivo/lado-a-lado` can frame the app's own pages; and no `upgrade-insecure-requests`, so a phone can reach a laptop's `next start` over plain HTTP on the local network. Outside demo mode: `'none'`, `DENY`, unchanged.

**Change kinds added for the script** (0040, 0602): `conversacion` (conversation requests), `ventana_retirada` (a delivered Momento withdrawn), `ascend` (Ascend records), `hilo` (thread patterns), `respuesta` also on acknowledgement, and `demo` (the live demo reset or moved its clock; refreshes silently). Each is readable exactly when its row is (`app.change_row_visible` asks the row's own table, under the reader's RLS); `demo` carries no content and is readable by anyone signed in. 0602 sits in the 0600 range because its tables come from 0600.

**Seed.** None added: the script uses the existing fictional seed (`SEED_VERSION` unchanged).

## 12. Naming

- Routes and UI copy in Spanish (`/ventana`, `/docente/revision`); code, comments, docs, tables and columns in English, except domain terms the school uses (`mapa_goals`, `ruta_practices`, status values such as `borrador`, `listo`, `entregado`).
- Stage values: `early_years`, `global_primary`, `global_secondary`. User-facing names: Early Years · Global Primary · Global Secondary.
- Migrations `NNNN_area_description.sql`; `asSystem` reasons `area.verb[.detail]`; audit actions `table.verb`; error codes `snake_case` raised from SQL and mapped to Spanish messages at the edge.
- Components PascalCase, one family per file in `src/components/ui`; server code in `src/lib/<area>/`; tests mirror it in `tests/<area>/`.
- Environment variables SCREAMING_SNAKE, app-specific ones prefixed `FAMILIAS_`.

## 13. School decisions (BACKLOG §A) and the defaults built in

The build follows each recommendation until the school decides otherwise.

| ID | Decision | Default in the code today | Where it would change |
|---|---|---|---|
| D-01 | SIEWEB: integrate, import or replace | CSV import (E1-03, not built); SIEWEB stays the record for grades and attendance | Account and admin |
| D-02 | Pilot scope | Seed has one section per stage; nothing limits sections in code | Admin (which sections are active) |
| D-03 | Delivery channel | WhatsApp link to the web app, e-mail fallback; consent and opt-in for WhatsApp enforced by `deliveries_guard` | Delivery |
| D-04 | Photo policy | Image consent required by trigger; private media, no download, short signed URLs | Capture, Family |
| D-05 | Teacher time | Thursday 9:00 a. m. reminder to tutors with windows still empty; review closes Friday 3:00 p. m.; specialist teachers can capture (role `teacher` is in `/docente`) | Capture, Review |
| D-06 | Hard-news protocol | `dificil` windows never get automatic drafts; tutor writes them; approvers can refer to Psicología | Drafting, Review |
| D-07 | Secondary authorship | `student_submissions`; the tutor approves like any other window | Student, Review |
| D-08 | Assistant name and persona | Not built | Assistant |
| D-09 | Vendors and data location | Supabase and Vercel; transcription and LLM behind ports with fixtures only | Drafting |
| D-10 | Retention | `retencion-audio` runs daily in `simulacion` (counts only) until counsel confirms and the office sets `activo` | Account and admin (retention job) |
| D-11 | Brand typeface | Hanken Grotesk | `src/app/fonts.ts` |
| D-12 | Budget and owner | Not built; cost per window belongs to `draft_runs` (E3-08) | Drafting, Leadership |

## 13a. Open items

- Staff SSO with school accounts (E1-05): staff sign in with a one-time code to their school e-mail until SSO is chosen. The session model does not change.
- Real adapters for every port (§5); none has run against a live service. `README.md` lists them.
- Roster import (E1-03) before any real data, and legal items L-01…L-05 before real families.
- Error monitoring vendor (E0-07): `Monitor` is console only.
- Install prompt for the PWA (E0-09): manifest, icons, service worker and offline page exist; the prompt does not.
- **Pattern proposer (E8-02).** Tutors review proposed `thread_patterns` in the panel, but nothing proposes them yet: the proposer (insert `status = 'propuesto'`, `proposed_by = 'system'` as `service_role`) is not built.
- **A declined student's tutor line alone.** Review shows the student's choice (`tutor_may_send_line`); sending a window with only the tutor's line is not built.
- **Sensitive-topic lexicon.** Keyword based (`src/lib/drafting/lexicons.ts`); it misses paraphrases such as «mi papá se fue de la casa». The tutor's review is the backstop; widen the lexicon with Psicología before a pilot.
- **Insights duplicates.** Section rows on `/direccion` still count failed and channel-less deliveries with their own definition in `0800` (`insights_rows`); the attention lines use `app.delivery_issue_counts`. Move the section rows onto it.

## 13b. Student authorship and leadership insights (E9, E12)

**Student sign-in (E9-04).** Global Secondary students sign in with either the foundation's one-time code to their school e-mail (`/entrar`) or, in Thursday tutor time (D-07), a one-time class code their tutor issues at `/docente/estudiantes` and the student types at `/clase`. No passwords, no personal e-mail. Codes: 8 characters from an unambiguous alphabet, 20 minutes, single use, only an HMAC digest stored (`student_class_codes`), a new code revokes the previous one, failed attempts throttled through `audit_log`. The session is a normal `createSession(student, "code")` shortened to 3 hours. Early Years and Global Primary students never sign in.

**What a student's send emits (E9-01).** `student_submissions.status = 'enviado'`, `share_with_family = true`, `window_id` and `sent_at` set by the trigger, and the week's window in `borrador` with `drafted_by = 'student'`, `stage_variant = 'global_secondary'`, moment, question and `observed_on` copied, author = section tutor. An existing pipeline window is walked to `borrador` through `app.window_transitions` (the state machine is unchanged). A `dificil` window is never touched (the submission stays unlinked, the student sees "con tutoría"); a delivered window refuses (`submission_locked`). Withdraw (`retirado`) moves a student-drafted window to `descartado`. Decline: `declined_at`, `share_with_family = false`, no window, the draft text cleared, `tutor_may_send_line` records whether the tutor may send their own line alone. Student progress is read through `app.student_week_progress()`.

**Seams for other areas** (all connected; §3.1): Drafting checks `drafted_by = 'student'` windows without rewriting them; Review shows authorship and the decline; `ChildWordsCapture` is mounted in review; the docente nav links `/docente/estudiantes` and `/entrar` links `/clase`.

**Insights (E12-02, E12-04, E14-07).** `/direccion` reads only the security-definer functions in 0800 (counts per week and section; see SECURITY_MODEL §4). Coordinators see their `coordinator_stages`; leadership all stages. The weekly report job `informe-direccion` (Monday, `reportJobKey`) sends each coordinator and leader an aggregate-only e-mail through the Messenger port (template `informe_direccion`), idempotent per week and recipient. Cost sums recorded `draft_runs.cost_usd_micros` for windows of weeks sent in the month, against `FAMILIAS_MONTHLY_COST_CEILING_USD` when set; no price is assumed.

## 13c. Account, consent and admin: seams for other areas (0100)
- **Consent gate (E1-07).** `requireConsentedGuardian()` in `src/lib/consent/guard.ts` works like `requireGuardian()` but sends the guardian to `/cuenta/autorizaciones?desde=acceso` while any consent text in force is unanswered for a verified child, or the `datos` consent is missing. Wired in the `(familia)` layout, every family page and action; route handlers use `consentedGuardianOrNull()`. `/cuenta/autorizaciones` uses `requireGuardian()`, so there is no loop.
- **Media consent.** `app.window_media_allowed(window_id, 'foto' | 'dibujo' | 'audio')` answers whether the caller may see a window's media now (section staff always; families and students only on delivered windows while imagen, or voz for audio, is in force). The family window and the media route call it on every read, so a revocation takes effect on the next read.
- **Delivery.** `deliveries_require_data_consent` refuses a delivery without the guardian's `datos` consent for that child (`consent_required: datos`). Channel and quiet hours are in `notification_preferences` (`guardian_id`, `channel` `whatsapp`|`email`, `quiet_hours_start`, `quiet_hours_end`, Lima wall-clock `time`); the Delivery owner reads them under `asSystem` when scheduling.
- **Retention job (D-10).** `retencion-audio` runs daily at 3:17 a. m. Lima (key: Lima date). It runs in `simulacion` (counts only) until the office sets `activo`, which the database allows only with a recorded legal confirmation.
- **Roster import (D-01).** CSV import is built; the SIEWEB adapter seam is in `docs/ROSTER_IMPORT.md`.
- **Data requests.** `data_requests` holds deletion requests (resolved by hand) and a record of each data download.

## 13d. Aprendizajes and the change feed (v2 §5, 0020–0023)

- **Curriculum reference.** `content/curriculum/{early-years,global-primary,global-secondary}.json`, converted from the public website's files by `scripts/academics/convert-curriculum.ts` (every item keeps its `source`; examples keep «Trabajado en 2026»), loaded into `curriculum_subjects`, `curriculum_units` (empty until the 2027 syllabi) and `curriculum_statements` by `loadCurriculum(tx)` (the seed calls it). Gaps: `docs/PENDING_SOURCES.md`.
- **Scale and bimesters.** One file each: `src/lib/academics/scale.ts` (AD · A · B · C, the school's scale in every grade; shown with `label`, «Escala del colegio») and `src/lib/academics/bimesters.ts` (example weeks 1–10, 11–20, 21–30, 31–40; «Bimestres de ejemplo»). Records store the scale id they were written with.
- **Write paths** (`src/lib/academics/*`, zod-validated, audited without text): `markSectionAttendance` (everyone present unless named, one statement, rewrites only changed rows), `addEvidence`, `setResult`, `addSectionEvent`. Teacher screens: `/docente/asistencia`, `/docente/aprendizajes`, `/docente/avisos`.
- **Read paths.** `loadLearning`, `loadAttendanceMonth` (family `/aprendizajes/[studentId]`, student `/estudiante/aprendizajes`), `loadEvents` → the calendar's one event model, `CalendarEvent` (`src/lib/calendar/types.ts`: `{ id, date, end?, time?, kind, title, body?, audience, source, example? }`). A teacher's row has source `{ kind: "registro", line }` (the line stored when it was registered); a row from a school document `document` (one of `SOURCE_DOCUMENTS`, with its page) or `colegio` (any other document). `eventSourceLine(event, audience)` adds «Fecha de ejemplo» to a demo row. Families never read a document's name.
- **Family calendar** (`/calendario`, `src/lib/family/calendar.ts` `loadFamilyCalendar`): per child, `mergeSources(schoolCalendar(), loadEvents(…, sectionId), momentoEvents(weeks))` filtered by `forViewer`, then one list for the family (a date that reaches only some of several children says whose). `Agenda` + `MonthView` + `ActivityYear` (the 2027 activities, undated, each named once by theme with the children it is for), refreshed by `LiveRefresh kinds={["evento"]}`. Linked from Inicio under «Próximo Momento».
- **Change feed.** Triggers write `public.changes (id, occurred_at, kind, entity_id, student_id, section_id)` in the writing transaction for attendance, evidence, results, school events, window state/approval/delivery and replies. `changesSince(actor, cursor)` (`src/lib/live/changes.ts`) and `GET /api/cambios?desde=` return `{ cursor, changes: [{ id, kind, entityId, studentId, sectionId, at }], more }`: no content, RLS decides who sees what. Polling only (no LISTEN/NOTIFY, one short transaction per call), so it works behind a transaction-mode pooler and on PGlite. Clients poll every 500 ms (`pollChanges`, `LiveRefresh`) and dedupe by id; a write reaches a poller in well under a second (tests/academics/changes.test.ts, tests/e2e/academico.e2e.mjs).

## 14. Hosted demo (fictional data only)

A preview-only Vercel project (`familias-paradise`, this repository at its root) against a free Supabase project (`familias-paradise-demo`, sa-east-1) that only ever holds the fictional seed.

- **Build command:** `pnpm db:hosted && pnpm build`. `scripts/db-hosted.ts` applies the migrations not yet recorded in `supabase_migrations.schema_migrations` (one transaction per file, recorded under its `NNNN` prefix) as `MIGRATION_DATABASE_URL`, then checks the seed version (below), then runs `pnpm db:seed` (idempotent) through `DATABASE_URL`. Without `MIGRATION_DATABASE_URL` it does nothing.
- **Seed version and reseed.** The seed writes `SEED_VERSION` (`src/seed/version.ts`) into the one-row table `public.demo_seed` (0009; forced RLS, `service_role` only). `db:hosted` reads it as the migration role and decides with `reseedDecision` (`src/seed/reseed.ts`):
  - no seed loaded → `db:seed` loads it;
  - stored version equals the code's → nothing to do;
  - stored version differs, or a seed without a version (revision 1) → **only when `FAMILIAS_DEMO=1` and `FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1` are both set (exactly `1`)** it clears the demo data and `db:seed` loads the new seed; with either flag missing it logs that the versions differ and leaves the data alone.

  Clearing is one transaction as the schema owner: `TRUNCATE … RESTART IDENTITY` of the explicit list `DEMO_TABLES`, every name qualified with `public.`, **no CASCADE** (a table outside the list that still pointed into it would make the statement fail, not be emptied); the `approvals_no_truncate` guard is disabled for that statement only and enabled again before commit; `retention_settings` gets its default row back. Nothing outside `public` is touched (`app`, `auth`, `storage`, `supabase_migrations`), and `public.audit_log` and `public.ascend_steps` (reference data written by migration 0010) are kept. `clearDemoStatements` refuses to build the SQL without both flags, so no caller can clear by mistake. The clear and the seed are separate transactions: if the seed fails, the next build finds no seed and loads it. Every log line starts with `db:hosted:` and says which case ran.

  `tests/db/reseed.test.ts` covers the decision, the refusal without flags, that `DEMO_TABLES` plus `audit_log` is exactly the set of tables in `public` (a new table needs a decision there), and a clear-and-reseed on PGlite that leaves another schema, `app.window_transitions` and the audit log as they were. It also compares `seedFingerprint()` (a hash of everything the seed writes) with `SEED_FINGERPRINT`: changing the seed without bumping `SEED_VERSION` fails CI. Bump the version only for a real content change; every bump empties the hosted demo of whatever people did in it.

  Two cautions. Preview builds of different branches share the demo database: a build with an older `SEED_VERSION` reseeds back to its own content (the rule is "differs", not "newer"). And 0009 sits below 0100–0800 in name order: `db:hosted` applies it anyway (it applies every unrecorded file), but a `supabase db push` to an environment that already has 0800 needs `--include-all` (§4).
- **Seed size.** Revision 11 (`2027.11`) has Honest by Paradise (`src/seed/honest.ts`): three staff, the catalogue, five menus and orders in every state. Revision 4 (`2027.4`) adds the academic records (`src/seed/academics.ts`) for every active student of the ten sections, 4.º A included: 9,659 attendance days, 3,619 evidence entries, 1,344 bimester I results, three example notices; the curriculum reference is 112 subjects and 463 statements (`tests/academics/seed.test.ts`). Revision 3 adds 4.º A (Global Secondary, fifteen students: 168 students in ten sections) and Paradise Ascend records for every Global Secondary student, with three hand-written scenarios (`src/seed/ascend.ts`, listed on `/dev`). Revision 2 has nine sections (three per stage), 153 students and a generated year (weeks 1–12) around the hand-written stories; rows are written with multi-row statements (`src/seed/batch.ts`, `jsonb_to_recordset`), so the seed is about 75 statements whatever the size (revision 1 sent one per row, some 3,800), which matters over one pooled connection: through a 30 ms round trip `db:hosted` went from about 115 s to about 11 s.
- **Roles.** `familias_migrator` (login, BYPASSRLS, member of `authenticated` for the `auth` schema; `create` on the database, on `public` and on `supabase_migrations`) owns the schema, as 0001 requires; `postgres` is a member so the dashboard can manage it. `familias_app` (login, NOINHERIT, member of `anon`, `authenticated`, `service_role`) is the app's connection; `withActor` and `asSystem` switch to those roles per transaction. Supabase's own `postgres` password cannot be set from SQL, hence the separate owner.
- **Connections** go through the Supabase pooler (IPv4): session mode (5432) for migrations, transaction mode (6543) for the app (`prepare: false`).
- **Setting up a project:** run `supabase/local/hosted-roles.sql` once as `postgres` (it creates the two roles and their grants), then deploy.
- **Local mirror and CI:** `scripts/hosted/mirror.sh` builds the same thing on a plain Postgres (Supabase roles from `pglite-shim.sql`, `hosted-roles.sql`, `pnpm db:hosted`); the CI job `hosted-mirror` runs the whole e2e suite against it (`E2E_DATABASE_URL`, `E2E_RESET_COMMAND`). PGlite cannot catch driver or permission differences: the first hosted build failed on a jsonb parameter that postgres.js encoded twice.
- **Region:** `vercel.json` runs the functions in `gru1` (São Paulo), next to the database.
- **Media:** `MEDIA_STORE=database` keeps objects in `public.media_objects` (0008); Vercel functions keep no files.
- **Environment (Preview only):** `MIGRATION_DATABASE_URL`, `DATABASE_URL`, `DATABASE_POOL_MAX=1`, `AUTH_SECRET`, `CRON_SECRET`, `FAMILIAS_DEMO=1`, `FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1`, `MEDIA_STORE=database`. Nothing is set for Production: demo mode never runs there.
- `/dev` reset is PGlite-only. To start the hosted demo over with the same seed, bump `SEED_VERSION` (and `SEED_FINGERPRINT`) and redeploy; for a clean schema, drop and recreate it in Supabase and redeploy.
