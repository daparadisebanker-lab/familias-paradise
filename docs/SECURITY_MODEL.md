# Familias Paradise — Security model

How access to data is decided, where it is enforced and how it is tested. Read this before you add a table, a policy, a query or a job.

## 1. Principles

1. **The database decides.** Every table in `public` has row-level security **enabled and forced** (owners included). Nothing is granted to `anon`. With no matching policy, a role sees nothing and writes nothing.
2. **Every query names who is asking.** Application code reaches the database only through `withActor(actor, fn)` (runs as `authenticated` with the person's claims) or `asSystem(reason, fn)` (runs as `service_role`, bypasses RLS, and writes an `audit_log` row with the reason). The raw drivers are importable only inside `src/lib/db` (ESLint rule). Statements that try to change the role or the claims (`set role`, `set_config('request.jwt…')`) are refused before they reach the database (`identity_escape`).
3. **Invariants live in the database too.** Triggers enforce the rules that must hold even for the system: approval gate, delivered content lock, append-only records, consent for photos, voice and WhatsApp, the state machine. RLS decides *who*; triggers decide *what is allowed to happen at all*.
4. **Deny by default, test every boundary.** `tests/rls/` has a cross-boundary block for every table. `tests/rls/meta.test.ts` fails if a table lacks forced RLS, lacks an entry in `tests/rls/tables.ts`, or its file lacks a `describeTable("<table>", …)` block.

## 2. Identities and claims

| Actor | How they get a session | Database role | Claims read by policies |
|---|---|---|---|
| Guardian | One-time code (E1-04) or signed access link (E5-04). Needs at least one office-verified link to a student (E1-06). | `authenticated` | `sub` = guardian id, `app_kind = guardian`, `sid` |
| Student (Global Secondary) | One-time code to the school e-mail; account must be enabled. | `authenticated` | `sub` = student id, `app_kind = student`, `sid` |
| Student (Global Secondary), in tutor time | Tutor-issued one-time class code at `/clase` (E9-04): 8 characters, 20 minutes, single use; session shortened to 3 hours. Account must be enabled. | `authenticated` | same as above |
| Staff | One-time code to the school e-mail for now; SSO is open (E1-05). Role checked on every request. | `authenticated` | `sub` = staff id, `app_kind = staff`, `app_staff_role`, `sid` |
| Anonymous | No session | `anon` | none |
| System (jobs, sign-in, seed) | `asSystem(reason, fn)` | `service_role` | none; audited |

Claims are set per transaction with `set_config(…, true)`; `auth.uid()` and `auth.jwt()` read them exactly as on Supabase. Sessions are app-owned: an HS256 token (jose) in an httpOnly, `SameSite=Lax` cookie names a row in `sessions`; `resolveSession` checks the signature, then the row (not revoked, not expired), then that a staff member is still active **with the same role**. A role change or a revocation ends the session on the next request.

Helpers that decide membership are `security definer` functions in schema `app` with `search_path = ''` (meta-tested): `app.my_student_ids()` (verified, non-revoked links only), `app.my_section_ids()` (tutor, assigned teacher, active delegate), `app.my_section_student_ids()`, `app.my_referred_window_ids()`, `app.is_school_wide_staff()` (coordinator, leadership, admin), `app.approver_capacity(window)`.

## 3. Table × role matrix

R = read, I = insert, U = update, D = delete. "—" = nothing (no rows or permission denied).
*Own* = the actor's own rows. *Kids* = the guardian's verified, non-revoked children (`app.my_student_ids()`).
*Section* = students of sections where the staff member is tutor, assigned teacher or holder of an active approval delegation (`app.my_section_ids()`); a coordinator's section rights come only from delegations. Unverified guardians see only their own guardian row, contacts and links. System (`service_role`) can do everything the invariants in §4 allow.

| Table | Guardian | Student | Teacher / tutor | Coordinator | Psychology | Leadership | Admin |
|---|---|---|---|---|---|---|---|
| staff | R: kids' teachers | R: own teachers | R all | R all | R all | R all | R I U |
| staff_private | — | — | R own | R own | R own | R own | R I U |
| sections | R: kids' sections | R: own | R all | R all | R all | R all | R I U |
| staff_sections | — | — | R: own + section | R all | R own | R all | R I U |
| students | R: kids | R: self | R: section | R all | R: referred students | R all | R I U |
| student_accounts | — | R: self | — | — | — | — | R I U |
| guardians | R U: self | — | R: guardians of section | R: of section | — | — | R I U |
| guardian_contacts | R: own | — | — | — | — | — | R I U |
| guardian_students | R: own links (incl. pending) | — | R: section | R: section | — | — | R I U (verify, revoke) |
| consent_documents | R | R | R | R | R | R | R I |
| consents | R: own; I: for kids in own name; U: revoke own | — | R: section | R: section | — | — | R |
| weeks | R | R | R | R | R | R | R I U |
| week_markers | — | — | R I: section (signed by self) | R all; I: section | — | R all | R all; I |
| approval_delegations | — | — | Tutor: R grants for own sections and to self; I for own section (to an active coordinator); U: revoke own grants | R all; I; U: revoke own grants | — | R all | R all; I; U |
| syllabus_units | — | — | R: section | R all; I U | — | R all | R all; I U |
| mapa_goals | R: kids' goals the student **shared** | R I U: own | R I U: section | R I U: section | — | — | — |
| ruta_practices | R | R | R | R I U | R | R | R I U |
| captures | — | — | R: section; I U: own, in section | same, section | — | — | — |
| windows | R: kids', **delivered states only** | R: own, delivered only | R I U: section (all states) | R I U: section; one window outside via `app.read_window_for_review` (audited) | R: windows referred by the hard-week protocol | one window via `app.read_window_for_review` (audited); counts via `app.week_coverage`, `app.equity_gaps`, the 0800 insights functions, `app.review_late_sections` | — |
| window_behind | R: of visible windows | R: of visible windows | R I U D: section (locked once delivered) | same, section | R: referred | — | — |
| window_flags | — | — | R I U: section (resolve in own name) | same, section | — | — | — |
| draft_runs (run details, migration 0300: check states, reason, suggestion, sensitive categories; the suggestion can quote the draft, so the readers are the window's) | — | — | R: section | R: section | — | — | — |
| approvals | — | — | R: section; I as `tutor` of the section | R: section; I as `delegate` (active delegation for that section and week) | — | — | — |
| deliveries | — | — | R: section | R: section | — | — | — |
| replies | R: own; I: on kids' delivered windows | — | R: section; U: acknowledge in own name | same, section | — | — | — |
| review_requests | — | — | R: section; I in own name (window of the section); U: resolve in own name | same, section | — | — | — |
| reply_reminders | — | — | R: reminders about replies of the section | same, section | — | — | — |
| conversation_requests | R: own; I: on kids' delivered windows, in own name (`acepta_propuesta` only on a hard week with a proposal) | — | R: section; U: acknowledge in own name | same, section | — | — | — |
| thread_patterns | R: kids', **approved only** | R: own, approved only | R I U: section (review in own name) | same, section | — | — | — |
| ascend_steps | R | R | R | R | R | R | R |
| ascend_records | R: kids' (Global Secondary only) | R: own; I: own `decision` / `pregunta` (`by_student`) | Tutor only: R; I `conversacion` / `exploracion` / `evidencia` in own name: sections they tutor (assigned teachers: —) | — (counts only, `app.ascend_counts`, own stages) | — | — (counts only, `app.ascend_counts`) | — |
| psychology_referrals | — | — | R: section; I as approver of the window | R all; I | R all; U: acknowledge in own name | — | — |
| student_submissions | — | R I U: own (draft, sent, withdrawn) | R U: section | R U: section | — | — | — |
| student_class_codes | — | — | Tutor: R (no `code_hash`) I U (`revoked_at`): GS students with an account in sections they tutor | same, sections they tutor | — | — | — |
| student_talk_requests | — | R I: own (no text; one open at a time) | Tutor: R; U (`seen_at`, `seen_by` = self): sections they tutor | same, sections they tutor | — | — | — |
| coordinator_stages | — | — | R | R | R | R | R I (for a coordinator, in own name); U (`ended_at`) |
| auth_codes | — | — | — | — | — | — | — |
| access_links | — | — | — | — | — | — | — |
| sessions | R: the session in use | same | same | same | same | same | same |
| outbox | — | — | — | — | — | — | — |
| delivery_messages | — | — | — (problems of own sections via `app.delivery_issues`) | — (problems school-wide via `app.delivery_issues`) | — | — (counts per section and kind via `app.delivery_issue_counts`, no names) | — (problems school-wide via `app.delivery_issues`; counts) |
| job_runs | — | — | — | — | — | — | R |
| media_objects (0008; MEDIA_STORE=database, hosted demo) | — | — | — | — | — | — | — |
| demo_seed (0009; seed version, hosted demo) | — | — | — | — | — | — | — |
| demo_live (0041; the live demo's student and shared clock, demo only) | — | — | — | — | — | — | — |
| audit_log | I: about self | I: about self | I: about self | I: about self | I: about self | I: about self | R; I: about self |
| consent_decisions (0100) | R: own; I: `denegado` for own kids only (grants and revocations are written by the `consents` trigger) | — | — | — | — | — | R |
| notification_preferences (0100) | R I U: own | — | — | — | — | — | R |
| data_requests (0100) | R: own; I: `eliminacion` (pendiente) or `exportacion` (atendida, no note) | — | — | — | — | — | R; U: resolve (resolver = self) |
| roster_imports (0100) | — | — | — | — | — | — | R I U (created_by = self) |
| retention_settings (0100) | — | — | — | — | — | — | R U |
| curriculum_subjects, curriculum_units, curriculum_statements (0020; reference loaded from `content/curriculum/*.json` by the system) | R | R | R | R | R | R | R |
| attendance (0021) | R: kids' days | R: own days | R: section; I U (`recorded_by` = self): section students, school days only | same, section | same, section | — (counts per section and status via `app.attendance_counts`, no names) | — |
| learning_evidence (0021) | R: kids' | R: own | R: section; I (`recorded_by` = self): section students, a subject of their grade | same, section | same, section | — | — |
| learning_results (0021) | R: kids' | R: own | R: section; I U (`recorded_by` = self): section students | same, section | same, section | — | — |
| school_events (0022) | R: not withdrawn, addressed to the school, a kid's stage, grade or section | same, own section | R all; I: `seccion` audience of own sections, kinds aviso/actividad/evaluacion/conferencia, never `is_example`, `created_by` = self; U: withdraw own | R all; I any audience and kind (own name); U: withdraw any | R all; I as a section teacher | R all; I; U: withdraw any | R all; I; U: withdraw any |
| announcements (1000) | R: approved and addressed to the school, a kid's stage or grade | — | R: approved | R I U all; never approves | — (R: approved) | R I U all; the only role that approves | R I U all; never approves |
| announcement_views (1000) | R I: own | — | — | — (counts only, `app.announcement_seen_counts`) | — | — (counts only) | — (counts only) |
| conversations (1001) | R I: own (this guardian, this kid); never the other guardian's | — | R: those they are in, or whose child they tutor; I: section students with a verified guardian | R: those they were invited to | same | — | — |
| conversation_members (1001) | — (names through `app.conversation_people`) | — | R I: of conversations they are in; U: `left_at`, self or whom they invited | same | same | — | — |
| conversation_messages (1001) | R: `familia` messages of own conversations; I: same | — | R: from `sees_from` on; internal notes only if addressed to all the staff in it or to them; I: in own name | same | same | — | — |
| bell_periods (1002) | R | R | R | R | R | R | R |
| timetables, timetable_blocks (1002) | R: published, kids' sections | R: published, own section | R: published | R: published; R I U drafts (and D blocks of a draft) of own stages | R: published | R all | R: published |
| syllabi (1005) | — (through `app.family_syllabus`: published units of own kids' courses, short) | — (same function, own courses) | R all; I U (the presentation sentence) of the courses they write | R all; writes only courses they teach | R all | R all | R all |
| syllabus_bimesters (1005) | — (same function) | — (same function) | R: published, and drafts of the courses they write; I U those drafts; never publishes own work | R: published and their stages; publishes or returns their stages | R: published | R all; publishes or returns only for a stage without a coordinator | R: published |
| wellbeing_cases (1006) | — | — | — | — | R I; closes | — | — |
| wellbeing_notes (1006) | — | — | — | — | R I: in own name; never changed | — | — |
| wellbeing_followups (1006) | — | — | — | — | R I; marks done | — | — |
| profile_records (1007) | R: identity of kids; home and whom to call of **their own household** only; who pays, only the payer. I: a proposal in own name (never who pays); withdraws own proposal | — | Tutor: R whom to call (in use or proposed) of the section. Other teachers: — | R whom to call, their stages | — | R whom to call | R all; I a value in use; accepts or returns proposals |
| profile_confirmations (1007) | R with the record it confirms; I own, on a value in use | — | R with the record | same | — | same | R |
| admission_invitations (1008) | — (a visiting family is not a guardian: its signed link reads and answers through `src/lib/admission/store.ts`, system) | — | — | R I U D their stages; never the family's own columns (answer, consent) | — | R I U D; same limit | same as leadership |
| admission_moments (1008) | — (the link shows it only once approved) | — | — | R their stages; writes in own name; approves or returns another person's | — | R; writes; approves or returns another person's | R; writes; never approves |
| changes (0023; change feed: kind, ids, time, never content) | R: a change whose underlying row the guardian may read | R: same rule | R: same rule; `ventana_estado` for section students | same | same | — (reads none: no row it may read) | — (same rule) |

Honest by Paradise (1101, 1103; staff roles `honest_manager`, `kitchen`, `distribution`, which read none of the students' records above). Teachers, tutors, coordinators, psychology, leadership and students read none of these tables. "Function" = written only by an `app.honest_*` function (1102) that checks the caller again.

| Table | Guardian | Office (admin) | Honest manager | Kitchen | Distribution |
|---|---|---|---|---|---|
| honest_ingredients, honest_products | — (a published menu's dishes, ingredients and allergens via `app.honest_menu_products`) | — | R I U | R | — |
| honest_recipes, honest_recipe_items | — | — | R; function | R | — |
| honest_recipe_steps | — | — | R; function: record the next step | R | — |
| honest_combos, honest_combo_items | — (reviewed ones of a published menu via `app.honest_menu_combos`) | — | R; function: save | R | — |
| honest_menus | R: published | — | R I U (own name) | R | R |
| honest_menu_items | — (via the function) | — | R I U; D: draft only. On a published menu a dish is added or marked «agotado», never removed | R | R |
| honest_restrictions (health data) | R: kids'; function: declare | R; function: confirm or refuse | — (the day's orders carry what to avoid, via `app.honest_day_orders`) | — (same) | — |
| honest_orders, honest_order_lines | R: kids'; function: place, cancel | — | R; function: cancel, substitute, refund | R: paid and to be made; function: kitchen steps | R: same; function: hand-over |
| honest_order_events | R: kids' | — | R | — | — |
| honest_payments, honest_payment_orders | R: those they pay, never the other guardian's; function: start | — | R; function: settle a `manual` payment | — | — |

Referrals are accepted only for hard-week windows (trigger, §4). `app.week_coverage` and `app.equity_gaps` are also open to tutors, limited to their sections. `app.mark_window_opened` lets a guardian record the first open of a kid's delivered window. `app.delivery_issues(week)` (0500) returns delivery problems (`sin_autorizacion`, `sin_canal`, `fallido`, `incierto`, `reintentando`) with guardian and student ids: tutors and teachers for their sections, coordinators and admins for the school; other roles, guardians and students are refused. It and `app.delivery_issue_counts(week)` both read the one definition, `app.delivery_issues_in(week, whole_school)`, which no signed-in role may call directly. `app.delivery_issue_counts` returns only `(section_name, issue, n)`, for school-wide staff (coordination, leadership, office): leadership sees how many, never who. `app.delivery_channels` is `service_role` only. `app.review_late_sections` (0400) lists sections with windows still unapproved for a week: coordination and leadership see every section, a tutor only their own; anyone else is refused (`forbidden`). `reply_reminders` rows are written by the reminder job only (system). `app.family_window_note(window)` and `app.family_week_note(student, week)` (migration 0600) tell a guardian only a *state* of their own kid's window or week (`retirada`, `pendiente`, `ausente`, `sin_clases`, `ninguna`), never content; for anyone else's id they return nothing, exactly as for an id that does not exist.

`app.attendance_counts(from, to)` (0021) returns only `(section_id, section_name, stage, status, n)`, for coordination and leadership; anyone else is refused (`forbidden`). The change feed (0023) is written only by trigger functions (`app.changes_on_*`), which Postgres refuses to call directly, so no signed-in role can write or forge a change; `app.changes_high_water()` returns the highest change id (a count, never a row) so a poller's cursor can move past rows it may not read. A change row is readable exactly when its underlying row is (the policy asks that table, whose RLS applies); `ventana_estado` changes are for section staff only. `GET /api/cambios` returns kinds, ids and times, never content.

The live demo (0041) adds functions that do nothing on a database without the fictional seed (`public.demo_seed`): `public.demo_live_clock()` (the only function `anon` may call: two timestamps, the demo's clock, or no row), `app.demo_live_state()` (signed-in roles: the demo student's id and section, the window status of that student's week and four booleans since the last reset; never content), and the writers `app.demo_live_set` and `app.demo_live_reset`, which raise `demo_live_system_only` unless the caller is `service_role` with no signed-in claims (`asSystem`), so 0100's blanket grant to `authenticated` does not open them. The reset is audited (`demo.live.reset`, counts only). New change kinds (0040, 0602) follow the same rule: `conversacion`, `ascend`, `hilo` are readable exactly when their row is (`app.change_row_visible` asks that table under the reader's RLS); `ventana_retirada` by the student's guardians and section staff; `demo` (no content) by anyone signed in.

`anon` has no grants on any table (tested for every table in `tests/rls/anon.test.ts`); functions in schema `app` are executable only by `authenticated` and `service_role` (anon is refused, also tested there). Nobody signed in can delete from any table except `window_behind` (tutor, before delivery) and `timetable_blocks` (stage coordinator, draft only).

## 4. Database invariants (hold for everyone, the system included)

| Invariant | Where | Error code |
|---|---|---|
| A window can be `aprobado`, `programado`, `fallido`, `entregado`, `abierto` or `respondido` only with an approval whose `content_hash` equals `app.window_content_hash()` of the current content | `windows_guard`, `app.window_has_valid_approval` | `approval_required` |
| An approval is refused if the window changed after it was shown (stale hash), has open flags, lacks a moment or question, or is not `listo`/`dificil`; a signed-in non-approver learns nothing about the window | `approvals_before_insert` | `approval_stale`, `approval_open_flags`, `approval_incomplete`, `approval_wrong_status`, `permission denied` |
| A bulk approval covers only `listo` windows with no flag left unresolved by a person; flagged and hard-week windows are approved one by one | `approvals_bulk_guard` (0400) | `bulk_not_allowed` |
| A review request (re-record or re-check) matches its window's student and week, is open when created, and only its resolution may change, once | `review_requests_guard` (0400) | `review_request_mismatch`, `review_request_resolved_on_insert`, `review_request_immutable` |
| Editing an approved (not yet delivered) window sends it back to `borrador` (or `dificil`) | `windows_guard`, `window_behind_guard` | — |
| Delivered content is never rewritten (it may be withdrawn with a reason) | `windows_guard`, `window_behind_guard` | `window_content_locked` |
| Status changes follow `app.window_transitions` (same table as `src/lib/domain/window-state.ts`, compared by a test) | `windows_guard` | `invalid_transition` |
| A hard week never gets an automatic draft | `draft_runs_guard`, CHECK constraints, `guardTransition` | `dificil_no_automatic_draft` |
| Photo needs image consent, recorded voice needs voice consent, from every verified guardian | `windows_guard`, `captures_guard`, `app.student_has_consent` | `consent_required: imagen` / `voz` |
| A capture's identity (student, staff, week, client id, source, created_at) never changes; no capture in a holiday week or for an inactive student; the child's own audio and the drawing only in Early Years, and the child's audio needs voice consent (0200) | `captures_guard` | `capture_identity_immutable`, `capture_holiday_week`, `capture_student_inactive`, `capture_early_years_only`, `consent_required: voz` |
| A delivery needs a scheduled window, a matching approval (linked by trigger), a verified guardian and, for WhatsApp, opt-in plus WhatsApp consent | `deliveries_guard` | `delivery_not_scheduled`, `approval_required`, `guardian_not_verified`, `consent_required: whatsapp` |
| Replies only on delivered windows, by verified guardians of the child; words never change | `replies_guard` | `reply_window_not_delivered`, `reply_immutable` |
| A voice reply needs the replying guardian's active voice consent for that child (text replies do not) | `replies_voice_consent` | `consent_required: voz` |
| Conversation requests only on kids' delivered windows, by the guardian in their own name; accepting a proposal only on a hard week with a «propuesta» row; only the acknowledgement changes; never deleted | `conversation_requests_guard`, `app.forbid_mutation` | `conversation_request_window_not_delivered`, `conversation_request_no_proposal`, `conversation_request_immutable` |
| A thread pattern reaches a family only once the section's tutor (or the coordinator with an active delegation for the section) approved it in their own name; another staff member of the section may propose, never approve; text and windows never change; an approved pattern can only be withdrawn; never deleted | `thread_patterns_guard`, `thread_patterns_approver_guard` (0601), RLS, `app.forbid_mutation` | `permission denied: review in your own name`, `permission denied: only the tutor (or delegate) approves a pattern` |
| Approvals, deliveries, replies, windows, consents and the audit log are never deleted; the audit log and approvals are never updated | `app.forbid_mutation`, `consents_guard` | `append_only` |
| Consents: only `revoked_at` may be set, once; only effective documents can be granted | `consents_guard`, `consents_check_document` | `consent_immutable`, `consent_document_not_effective` |
| Referrals only for hard-week windows; only the acknowledgement changes | `psychology_referrals_guard` | `referral_requires_hard_week_window`, `referral_immutable` |
| A delivery message starts `pendiente` and moves only forward (`pendiente → enviando → aceptado → entregado`, or `fallido` / `incierto` / `cancelado`); its guardian, week, channel, attempt and idempotency key never change; it is never deleted. An `incierto` message is never re-sent | `delivery_messages_guard`, `app.forbid_mutation`, unique `idempotency_key` | `delivery_message_initial_state`, `delivery_message_invalid_transition`, `delivery_message_identity_immutable`, `append_only` |
| An approval delegation never changes section, week, delegate or granter; only its revocation changes, and re-granting a revoked one needs an active coordinator and a tutor of the section (or coordination/office). A window flag stays on a window of the caller's sections | `approval_delegations_guard`, `window_flags_update` policy (0007) | `delegation_immutable`, `permission denied` |
| A guardian may change only their own `preferred_name` (never `full_name` or the import key `external_ref`) | `guardians_self_update_guard` (0101) | `permission denied` |
| Content limits (moment 220, child's words 160, behind rows 120 and at most 3, question 80, …) | CHECK constraints, mirrored in `LIMITS` (compared by a test) | constraint violation |
| A student's send produces at most a `borrador` window (`drafted_by = 'student'`) through valid transitions; the student never sets `window_id` or `sent_at`, never touches a hard-week (`dificil`) or delivered window, and only in Global Secondary, in a school week, for a day of that week | `student_submissions_guard` (0700) | `submission_wrong_stage`, `submission_holiday_week`, `submission_day_outside_week`, `submission_locked`, `submission_window_closed`, `submission_already_sent`, `submission_incomplete` |
| A declined week is never shared and never linked to a window; the tutor's line alone only with the student's `tutor_may_send_line` | CHECK constraints on `student_submissions` | constraint violation |
| Withdrawing a sent submission discards the student-drafted window unless it was delivered | `student_submissions_guard` | — |
| A student may share or unshare a Mapa goal but never change its progress | `mapa_goals_student_guard` (0700) | `mapa_progress_staff_only` |
| Insights (`app.insights_rows`, `insights_trend`, `insights_equity`, `insights_cost`) return counts only, for coordinators (their `coordinator_stages`) and leadership (all stages); no window, reply or family column. Student names only via `app.insights_equity_names`, coordinator only, own stages. `app.equity_gaps` returns names only for the actor's own sections or a coordinator's stages (null for leadership) | 0800 | `forbidden` |
| A delivery needs the `datos` consent of the guardian for that child, in force | `deliveries_require_data_consent` (0100) | `consent_required: datos` |
| Families and students see a delivered photo, drawing or audio only while the matching consent (imagen, or voz for audio) is in force; revoking takes effect on the next read. Section staff always see what they captured | `app.window_media_allowed` (0100) | — (media not served) |
| Consent texts are append-only versions; the version in force is the highest effective on the day; each carries a legal status (`pendiente_revision_legal` until counsel approves) | `consent_documents` trigger, `app.current_consent_version` (0100) | `append_only` |
| Every grant, refusal and revocation is kept as a decision row with the text version and time; decisions are never changed | `consents_history`, `consent_decisions` (0100) | `append_only` |
| Link review: the verifier and revoker are the acting admin; a revoked link is not reopened without review; the pair never changes | `guardian_students_review_guard` (0100) | `link_verifier_must_be_self`, `link_revoker_must_be_self`, `link_reopen_needs_review`, `link_identity_immutable` |
| Data requests: identity fields never change, a closed request is final, a rejection needs a note, one open deletion request per guardian, never deleted | `data_requests_guard`, CHECKs, unique index (0100) | `data_request_immutable`, `data_request_closed`, `append_only`, constraint violation |
| A withdrawn student is inactive; retention deletes capture audio only in `activo` mode, which needs a legal confirmation | CHECKs on `students`, `retention_settings` (0100) | constraint violation |
| Every admin insert or update on roster, sections, staff, links, contacts, consent texts, weeks, requests, imports, retention and preferences is audited with the changed field names, never values | `app.audit_admin_write` (0100) | — |
| Paradise Ascend (0010): records only for Global Secondary students; a route only on a step that compares routes (`ascend_steps.routes`); a decision or an open question is the student's own (`by_student`, no `staff_id`), a conversation, exploration or evidence the tutor's, in their own name; records are never changed or deleted; the path (`ascend_steps`) changes only through a migration. `app.ascend_counts` returns whole numbers of students (no names, notes or percentages), coordinators for their stages, leadership for the school | `ascend_records_guard`, CHECKs, RLS, `app.forbid_mutation`, `app.ascend_counts` (0010) | `ascend_global_secondary_only`, `ascend_route_not_on_step`, `append_only`, `forbidden` |
| Attendance: one row per student and day, only Monday to Friday in a school week (not a holiday week), only for an active student; the student and the day never change; never deleted | `attendance_guard` (0021), unique `(student_id, day)`, `app.forbid_mutation` | `attendance_not_school_day`, `attendance_holiday_week`, `attendance_student_inactive`, `attendance_identity_immutable`, `append_only` |
| Learning evidence and results: the subject belongs to the student's stage and grade; an evidence's statement belongs to its subject and is a «lo que ya puede hacer»; evidence is append-only; a result may be corrected, never deleted; a scale value always names its scale | `learning_record_guard`, `learning_evidence_statement_guard` (0021), CHECKs, `app.forbid_mutation` | `learning_subject_mismatch`, `learning_statement_mismatch`, `learning_record_identity_immutable`, `append_only` |
| School dates and notices: only `withdrawn_at` may change, once; never deleted; the audience columns match the audience kind | `school_events_guard` (0022), CHECK, `app.forbid_mutation` | `event_immutable`, `append_only` |
| An announcement starts as a draft; only an active member of leadership approves it, in their own name; any change of content (even after approval) makes a new version that needs approval again; a withdrawn one is closed; never deleted. A school-wide or stage-wide `aviso` cannot be written as a school event | `announcements_guard` (1000), CHECK, `school_events_insert` | `announcement_starts_as_draft`, `announcement_needs_leadership`, `announcement_invalid_transition`, `announcement_closed` |
| A conversation needs a verified guardian of the child and a section with a tutor, who is always in it. Messages are never changed or deleted. An internal note leaves no trace for the family: it moves no state, date or change they can read | `conversations_guard`, `conversations_add_tutor`, `conversation_messages_guard`, `conversation_messages_turn`, `app.forbid_mutation` (1001) | `guardian_not_verified`, `conversation_needs_tutor`, `append_only` |
| Whoever invites cannot show more history than they read themselves; a note's named readers and a review's reviewer must be in the conversation; only the person asked answers a review | RLS, `conversation_members_guard`, `conversation_messages_guard` (1001) | `member_not_available`, `note_reader_not_in_conversation`, `review_not_possible`, `review_answer_mismatch` |
| Someone invited to a case reads the child's name, section and the guardian's first name for that case only; the `students` and `guardians` rows stay closed to them | `app.conversation_heads()` (1004), definer, filtered by `app.is_my_conversation` and `app.conversation_reads_from` | no row |
| A published timetable never changes (a correction is a new version); it cannot be published with a teacher or a named room in two places at overlapping hours; a block names a class hour, a course of the grade and a teacher of the section | `timetables_guard`, `timetable_blocks_guard`, `app.timetable_clashes_of` (1002) | `timetable_published`, `timetable_clash`, `timetable_empty`, `timetable_teacher_not_in_section` |
| A syllabus is published by someone other than its writer, complete and with nothing left to place; a published bimester never changes (a correction is a new version) | `syllabus_bimesters` guard, `app.writes_syllabus`, `app.reviews_syllabus` (1005) | `syllabus_needs_second_person`, `syllabus_incomplete`, `syllabus_has_leftover`, `syllabus_published` |
| Only Psychology knows that a Bienestar case exists: no other role reads a row and the change feed says nothing; a note never changes; a case closes only without pending follow-ups | RLS, `wellbeing_cases_guard`, `wellbeing_entry_guard` (1006) | no row, `wellbeing_followup_pending`, `wellbeing_case_closed` |
| A child's profile keeps only the agreed fields; a value never changes or disappears (a newer one replaces it); a family's value is in use only after the office accepts it; one household never reads the other's | `app.profile_data_ok`, `profile_records_guard`, unique indexes, RLS through `app.my_household_of` (1007) | check violation, `profile_record_immutable`, `profile_invalid_transition`, `profile_household_unknown`, `profile_payer_unknown` |
| Nothing is written about a visiting child without the family's consent and before the visit; the first Momento is approved by leadership or the stage's coordinator, never by its author, on the exact words that were in review, and then never changes; the system is held to it too | `admission_moments_guard` (1008) | `admission_consent_required`, `admission_not_visited`, `admission_approver_refused`, `admission_not_in_review`, `admission_moment_final`, `admission_author_only` |
| An invitation's link holds the id and a 192-bit HMAC over it and its version; opening it takes a press, so a chat preview reads no name; changing the link ends the old one; the row ends 90 days after the visit (daily job) or when the family deletes it | `src/lib/admission/token.ts`, `purgeInvitations` | link does not open |
| The change feed is append-only and written only inside the writing transaction (triggers) | `changes_append_only` (0023) | `append_only` |
| Honest: an order, payment or restriction changes only by its function and along `app.honest_next_statuses` (same table as `ORDER_TRANSITIONS`, compared by a test); every step leaves an event; a paid order never changes its dishes without a recorded substitution | `honest_*_guard`, no write grants (1101, 1002) | `honest_order_immutable`, `honest_invalid_transition`, `permission denied` |
| Honest: no order that conflicts with a child's allergens can be placed, paid, produced or advanced. What counts is the confirmed declaration plus every pending one, so a declaration protects at once and a removal waits for the office | `app.honest_conflicting_orders` in every function (1102) | `honest_allergen_conflict` |
| Honest: only a paid order is produced, only after orders close; a payment settles once, for its exact amount, with a reference not used before | 1102 | `honest_orders_still_open`, `honest_amount_mismatch`, `honest_reference_used`, `honest_payment_void` |
| Office (admin) never reads windows, window_behind, captures or replies | RLS (no admin policy on those tables), tested in `tests/rls/account.test.ts` | — |

## 5. Sign-in and links

- **Codes** (E1-04, E1-05): 6 digits, 10 minutes, 5 attempts (wrong attempts are committed), 3 per destination per 15 minutes and 10 per day. Only an HMAC digest of the code and of the destination is stored. An unknown destination gets exactly the same response and the same rate-limit row, so the form does not reveal who is registered. Nothing is sent for it.
- **Access links** (E5-04): 256-bit token, digest stored, one guardian, single use, 7 days. A link landing on another family's window lands on the guardian's home instead. The landing page spends the link only on a button press (POST): WhatsApp and e-mail previews fetch URLs and would otherwise burn it.
- **Re-sent links** (E6-09): an expired or used link can ask for a new one, sent only to the guardian's channel on file (never to an address typed on the page), at most 3 per guardian per 24 h. The page shows only a masked destination. A link page never switches the signed-in person: another account's session is refused.
- **Delivery webhook**: `POST /api/webhooks/whatsapp` accepts only bodies signed with `WHATSAPP_APP_SECRET` (HMAC-SHA256, constant-time compare), at most 256 KB, and only updates message status. 404 when not configured.
- **Verification** (E1-06): a guardian without a verified, non-revoked link gets no session, by code or by link.
- **Keys**: one `AUTH_SECRET`; HMAC-derived keys per purpose (`session`, `auth-code`, `access-link`, `destination`, `media-url`). Required in production (the app refuses to start sign-in without it).

## 6. Media

Audio and photos are private (E2-07). `MediaStore.signedUrl()` returns `/media/<key>?exp=…&sig=…` valid for 5 minutes; the media route checks the signature and expiry, refuses keys that could escape the store, and answers `Cache-Control: private, no-store` with a sandboxing CSP. Mint a URL only after the caller has read the window under `withActor`. Media bypasses the Next.js image optimiser (`unoptimized`) so private images are never cached by a shared optimiser.

Family window media (E6-06) uses its own route, `/ventana/<id>/medio/<kind>?exp=…&sig=…[&w=…]` (kind `foto`, `dibujo`, `voz`, `respuesta-<replyId>`), signed for 10 minutes over `familia/<id>/<kind>`. The route checks the signature, then reads the window again as the signed-in guardian under `withActor` (delivered states only; a reply's audio only for its author), and answers 404 for every failure, so a leaked URL is useless to anyone else. Images are resized to the requested width and sent as AVIF or WebP, metadata stripped, `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`, inline, sandboxing CSP.

## 7. Headers and browser policy

`X-Robots-Tag: noindex…`, `robots.txt` disallows all, `Referrer-Policy: no-referrer` (tokens in URLs never leak), `X-Frame-Options: DENY` and `frame-ancestors 'none'` (demo mode only: `SAMEORIGIN` and `'self'`, for the live demo's side-by-side page, and no `upgrade-insecure-requests`, so a phone can open a laptop's local server over HTTP), `nosniff`, COOP/CORP same-origin, HSTS, a restrictive `Permissions-Policy` (camera and microphone for this origin only). CSP with a per-request script nonce and `strict-dynamic` is set in `src/proxy.ts`; styles allow `'unsafe-inline'` because React style attributes need it.

## 8. Demo mode

`FAMILIAS_DEMO=1` enables `/dev` (persona switcher, outbox, gallery, reset, time travel, the live demo). `/dev/*` is a hard 404 otherwise (proxy, layout and every action check). Demo mode **refuses to turn on** in a production runtime with a `DATABASE_URL` unless `FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1` is also set; the reset action works only on local PGlite. All seed data is fictional.

**The live demo's view sessions** (`/dev/en-vivo`, ARCHITECTURE §11a). In demo mode only, the proxy maps a view cookie (`fp_view_docente`, `fp_view_familia`: each an ordinary demo session token, httpOnly, SameSite=Lax) to `fp_session` for the requests of that view, so two windows of one browser can be the tutor and the family at once. Nothing downstream is relaxed: the session JWT and row are verified as for any request, RLS applies to that persona, the consent step runs, server actions keep the origin check. A view is opened only through a link signed by this server with its own key (`demo-view`, 4 h, same-site landing in its own view, staff on Docente and guardians on Familia only), so another site cannot sign a browser in. `x-fp-live-view` is set only by the proxy (deleted from every incoming request). Outside demo mode the view cookies are never read: tests/lib/demo-views.test.ts, and the e2e checks a second server without `FAMILIAS_DEMO` (`/dev/en-vivo*` 404, no demo bar, a view cookie signs nobody in).

## 9. Logging

`src/lib/log.ts` drops fields whose names suggest content or contact data and masks e-mail addresses and phone numbers in any string. Log ids, counts, durations and error codes (`errorCode()`), never messages from the database or content about a child.

## 10. Adding a table: checklist

1. Migration in your area's number range (ARCHITECTURE.md §5). `enable` + `force row level security` (the 0006 loop only covers tables that existed then: do it in your migration), revoke from `anon`/`public`, grant only what the roles need, write policies.
2. Add it to `tests/rls/tables.ts` and write a `describeTable("<table>", …)` block with at least one cross-boundary attempt per role that should be refused.
3. Add a row to the matrix above.
4. `pnpm test` (the meta-test tells you what is missing).

## 11. Account, consent and admin (0100)

- **Who sees another household.** `app.my_family_access()` returns, per verified child, the other people with verified access. Names and relationships only for the caller's own household; another household is counted, never named (two-household separation).
- **Data export (E1-08).** `/cuenta/datos` reads under the guardian's own `withActor`, so RLS bounds it: own contacts, own verified children, delivered windows only, shared goals, own consent history, own replies (not the co-guardian's), own preferences and requests. Media is referenced, never embedded. Each download is recorded as an `exportacion` request. POST only, same-origin (Sec-Fetch-Site, Origin host).
- **Deletion (E1-08).** A request record only. Nothing is deleted automatically; the office resolves it by hand.
- **Consent gate (E1-07).** `requireConsentedGuardian()` (`src/lib/consent/guard.ts`) redirects to `/cuenta/autorizaciones` while any text in force is unanswered or the `datos` consent is missing for a verified child.
- **Admin console.** Only `admin` reaches `/admin` (layout guard plus a `requireStaff(AREA_ROLES.admin)` in every server action). The office has no policy on window content or replies, and the audit viewer shows only whitelisted detail keys.
