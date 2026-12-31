# Familias Paradise — Backlog v1

Everything still to be decided, designed and built to make the ecosystem real. Dated 9 December 2026.

**Where things stand.** Designed to hi-fi: the weekly Momento (family, reply, thread, three stage variants, hard week, teacher capture, Friday review) plus the design system. Wireframed only: the other family views, the assistant, the tutor panel, leadership tools and the innovation displays. Built: nothing yet. The public site (Next.js, Tailwind, Sanity, Supabase, Vercel) is a separate product.

**How to read it.**
Priority: **P0** blocks the pilot · **P1** needed for the pilot · **P2** right after the pilot · **P3** later.
Design: **H** hi-fi done · **W** wireframe only · **N** not designed.
Type: Decision · Legal · Design · Build · Content · Ops.

---

## A. Decisions only the school can make

These block work downstream. Each has a recommendation so the build is not stalled.

| ID | Decision | Recommendation | Blocks |
|---|---|---|---|
| D-01 | SIEWEB: integrate, import or replace | Ask SIEWEB in writing whether an API or scheduled export exists. Start with CSV import of roster and guardians; keep SIEWEB as the official record for grades and attendance during the pilot. | E1, E11 |
| D-02 | Pilot scope for March 2027 | Three sections, one per stage, with tutors who volunteer. Six weeks, then decide on the rest. | Everything |
| D-03 | Delivery channel | WhatsApp message with a link to a web app (PWA); email as fallback. No app-store app in year one. | E5 |
| D-04 | Photo policy | Only the child or the child's work in frame; image consent per family; no downloads. | E2, E6 |
| D-05 | Teacher time | Protect ten minutes a day for capture and a fixed Friday slot for review. Decide whether specialist teachers also capture. | E2, E4, E14 |
| D-06 | Hard-news protocol | Define when a phone call comes before the Momento, and when Psicología is informed. | E3, E6 |
| D-07 | Secondary authorship | Students write in tutor time on Thursdays; tutor approves like any other Momento. | E9 |
| D-08 | Assistant name and persona | Decide the name (the option on the table is Pavito, the school mascot). Text first, voice second. | E10 |
| D-09 | Vendors and data location | Supabase and Vercel as today; a speech-to-text provider and an LLM provider to be chosen with legal review of cross-border transfer. | E0, E3, L-03 |
| D-10 | Retention | Keep Momentos for the student's time at the school plus one year; audio of captures deleted after 90 days; families can request deletion. | E1, L-04 |
| D-11 | Brand typeface | Licence Uncut Sans for web, or keep Hanken Grotesk. | E0 |
| D-12 | Budget and owner | Name one product owner at the school and a monthly ceiling for messaging, transcription and AI costs. | E14 |
| D-13 | Honest: menu, combination rules and prices | The dishes are those of document N.º 04 (27 Dec 2026). Still to approve: quantities and allergens of each recipe, how many sides a lunch takes (two in the app), the signature dishes and the two prices. | E16 |
| D-14 | Honest: closing time, cancellation and refunds | 5:00 p. m. of the school day before; full refund before it, none after. | E16 |
| D-15 | Honest: payment gateway and receipts | Choose the provider (Yape and cards) and who issues the receipt. Until then families pay at Caja and the manager records it. | E16-07 |
| D-16 | Honest: allergy protocol | Who confirms a declaration, whether a medical document is asked for, what the kitchen does about traces. The owner decided on 24 Dec 2026 that the student's profile keeps no medical data (SIEWEB_REGISTER SW-12); allergens for meals are the one exception built here and need the owner's explicit yes. | E16, L-09 |
| D-17 | Honest: hand-over | Where and when snacks and lunches are handed over, and whether there are reserve plates. | E16 |
| D-18 | Honest: names «Honest School» and «Honest Restaurant», plans and balances | Keep «Honest by Paradise» and single orders until there is real demand. | E16-09, E16-11 |
| D-19 | Official receipts: keep today's issuer or issue our own to SUNAT | Build the account first, with the issuer behind a port. Own issue only after the accountant confirms the rules and one month in parallel (`docs/PAYMENTS.md`). | E17-03, E17-04, E16-07 |
| D-20 | The Momento is an option, not the default (owner, 31 Dec 2026) | A family may receive one or more things from the lived experience of Paradise. Inicio is not rebuilt around the Momento. To settle: the list of things, who chooses, and whether Fridays keep a fixed delivery. | E6, E13-01, Inicio |

## B. Legal and safeguarding (before any real family data)

| ID | Item | P | Notes |
|---|---|---|---|
| L-01 | Legal review under Ley N.° 29733 and its Reglamento (D.S. 016-2024-JUS, in force since 31 March 2025) | P0 | Covers consent, duty to inform (including automated processing), security measures, 48-hour incident notification to the authority, and whether a data protection officer is required for this processing. |
| L-02 | Consent texts: data, image, voice, WhatsApp | P0 | Versioned; recorded per guardian and per child; revocable in the account screen. Counsel confirms the rules for minors' data. |
| L-03 | Cross-border transfer and processor agreements | P0 | Hosting, transcription and AI providers are outside Peru. Contracts and disclosures needed. |
| L-04 | Data bank registration and retention schedule | P0 | Register the personal data bank; write the retention and deletion procedure. |
| L-05 | Safeguarding rules for content | P0 | What staff may never record; what goes to a person; who reads flagged items. |
| L-06 | AI use notice for families and staff | P1 | Plain statement: drafts are assisted, a tutor approves everything, the assistant answers only from school records. |
| L-07 | Incident response plan | P1 | Who does what in the first 48 hours. |
| L-08 | WhatsApp Business policy check | P1 | Template category and approval; confirm the school-specific assistant is within Meta's rules for AI on the platform before building E10 on WhatsApp. |
| L-09 | Allergies are health data (sensitive under Ley N.° 29733) | P0 | Counsel approves the notice a guardian accepts (`RESTRICTION_NOTICE_VERSION`, a draft today), who reads it and how long it is kept. Also the consumer and food-safety rules for selling meals at school. |

## C. Build epics

### E0 · Foundations

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E0-01 | New private app (separate repo, Vercel project and Supabase project from the public site) | Build | P0 | — |
| E0-02 | Next.js + TypeScript + Tailwind set-up with `design/tokens.css` and `design/tailwind-theme.ts` | Build | P0 | H |
| E0-03 | Component library from the design guide (eyebrow, shuttered photo hero, name block, moment, data row, night block, buttons, chips, flag block, check square, list row) with a gallery page | Build | P0 | H |
| E0-04 | Fonts through `next/font`, Latin subset, three CSS variables | Build | P0 | H |
| E0-05 | Environments (local, preview, production), secrets, CI with type-check, lint, tests, accessibility check | Build | P0 | — |
| E0-06 | Time zone and locale: America/Lima, es-PE date and time formats | Build | P0 | — |
| E0-07 | Error and performance monitoring; structured logs without personal data | Build | P1 | — |
| E0-08 | Seed script with the fictional sample data used in the designs | Build | P0 | — |
| E0-09 | PWA shell: manifest, icons, offline page, install prompt | Build | P1 | N |

### E1 · People, roles and consent

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E1-01 | Schema: students, guardians, links, staff, sections, weeks, consents, audit log (see spec §12) | Build | P0 | — |
| E1-02 | Row-level security for every table, with tests that try to cross families and sections | Build | P0 | — |
| E1-03 | Roster import from CSV (and SIEWEB export if D-01 allows) with a dry-run report | Build | P0 | N |
| E1-04 | Guardian sign-in: one-time code to the phone or email on file; no passwords | Build | P0 | N |
| E1-05 | Staff sign-in with school accounts; roles: teacher, tutor, coordinator, psychology, leadership, admin | Build | P0 | N |
| E1-06 | Guardian–student verification by the office before first access | Build | P0 | N |
| E1-07 | Consent capture and history (data, image, voice, WhatsApp) | Build | P0 | W (F10) |
| E1-08 | Account and privacy screen: who sees what, download my data, revoke consent | Build | P1 | W (F10) |
| E1-09 | Admin console: roster, sections, tutors, weeks calendar, holidays | Build | P1 | N |
| E1-10 | New school year rollover and student withdrawal | Build | P2 | N |

### E2 · Teacher capture

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E2-01 | Capture screen: pick student, record up to 30 s, optional photo | Build | P0 | H (V07) |
| E2-02 | Offline queue and background upload | Build | P0 | N |
| E2-03 | "Les falta esta semana" list and progress for the section | Build | P0 | H (V07) |
| E2-04 | Equity nudge: students two weeks without a Momento | Build | P1 | H (V07) |
| E2-05 | Photo rule: confirm only this child or their work; disabled without image consent | Build | P0 | N |
| E2-06 | Early Years: record the child's own words and photograph a drawing | Build | P1 | H (V04) |
| E2-07 | Private storage for audio and images with short-lived signed URLs | Build | P0 | — |
| E2-08 | Thursday reminder to the teacher | Build | P1 | N |
| E2-09 | Permission, error and low-storage states for microphone and camera | Design + Build | P1 | N |

### E3 · Drafting pipeline

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E3-01 | Speech-to-text for Peruvian Spanish; compare two providers on real classroom audio | Build | P0 | — |
| E3-02 | Draft generation with structured output (moment, behind, question, flags) | Build | P0 | — |
| E3-03 | Syllabus data: load the 2026–2027 syllabi into `syllabus_units` so drafts can link a real learning outcome | Content + Build | P0 | — |
| E3-04 | Mapa Personal goals available to the draft (only shared goals reach families) | Build | P1 | — |
| E3-05 | The three quality checks plus other-student and sensitive-topic checks | Build | P0 | H (V08) |
| E3-06 | Stage templates: Early Years, Primary, Secondary, hard week (no draft) | Build | P0 | H |
| E3-07 | Evaluation set of 60+ transcripts with expected results; run on every change | Build | P0 | — |
| E3-08 | Prompt and model versioning; cost and latency tracking per Momento | Build | P1 | — |
| E3-09 | Question bank by stage and area, written by teachers, as examples for the model | Content | P1 | — |
| E3-10 | Dinner-question link to the month's Ruta de familias practice | Build | P2 | H (V01) |

### E4 · Friday review and approval

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E4-01 | Review list with checks, status and family preview | Build | P0 | H (V08) |
| E4-02 | Edit, accept suggestion, re-record, mark as hard week, discard | Build | P0 | H (V08), edit state N |
| E4-03 | Bulk approve the Momentos that pass; approval record | Build | P0 | H (V08) |
| E4-04 | Hard-week editor: tutor writes every field | Build | P0 | N |
| E4-05 | Phone layout of the review (many tutors will approve from a phone) | Design + Build | P0 | N |
| E4-06 | Unapproved Momentos roll to Monday; coordinator view | Build | P1 | N |
| E4-07 | Delegation when the tutor is absent | Build | P2 | N |

### E5 · Delivery

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E5-01 | WhatsApp Business account, number, display name, utility template approval | Ops | P0 | — |
| E5-02 | Scheduled send, Friday 4:00 p. m., with retries and status per guardian | Build | P0 | — |
| E5-03 | Email fallback with the same link | Build | P0 | N |
| E5-04 | Signed link → session; each guardian their own link; siblings in one message | Build | P0 | N |
| E5-05 | Message and email wording and design | Design + Content | P0 | N |
| E5-06 | Open tracking (first open time only) | Build | P1 | — |
| E5-07 | Notification preferences and quiet hours | Build | P2 | W (F10) |
| E5-08 | Delivery failures surfaced to the tutor and the office | Build | P1 | N |

### E6 · The family Momento

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E6-01 | Momento page, Global Primary | Build | P0 | H (V01) |
| E6-02 | Momento page, Early Years (audio, drawing, home task) | Build | P0 | H (V04) |
| E6-03 | Momento page, Global Secondary (student-written) | Build | P0 | H (V05) |
| E6-04 | Hard-week page with "Hablar con su tutora" and accept-support action | Build | P0 | H (V06) |
| E6-05 | The shutters animation, once per visit, reduced-motion safe | Build | P0 | H |
| E6-06 | Image pipeline: resize, AVIF/WebP, alt text from the moment | Build | P0 | — |
| E6-07 | Desktop and tablet layout (centred 560 px column) | Design + Build | P1 | N |
| E6-08 | No-photo variant for Primary and Early Years | Design + Build | P0 | N |
| E6-09 | States: link expired, not verified yet, Momento withdrawn, offline | Design + Build | P0 | N |
| E6-10 | Booking a tutor conversation from the hard-week page | Build | P1 | N |
| E6-11 | Family home ("Inicio") listing the children and this week's Momentos | Build | P1 | W (F01) |

### E7 · Family reply

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E7-01 | Voice reply up to 60 s: record, review, send | Build | P0 | H (V02) |
| E7-02 | Text alternative | Build | P0 | N |
| E7-03 | Tutor inbox for replies with transcript and acknowledge | Build | P0 | W (D03) |
| E7-04 | 24-hour promise: timer and reminder for the tutor | Build | P1 | W (F06) |
| E7-05 | Attach a reply to the Mapa Personal as family evidence, with agreement | Build | P2 | N |

### E8 · The year thread

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E8-01 | Thread with filters by the four questions | Build | P1 | H (V03) |
| E8-02 | "Lo que se repite": pattern proposed by the system, approved by the tutor | Build | P2 | H (V03) |
| E8-03 | Selection of Momentos for the student-led conference (IV bimester) | Build | P2 | W (I01) |
| E8-04 | "Mi año en Paradise" keepsake at year end | Design + Build | P3 | W (I02) |

### E9 · The student's voice

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E9-01 | Secondary: student chooses a moment and writes it; tutor adds one line | Build | P0 if a Secondary section is in the pilot | N (student screen) |
| E9-02 | Primary: the child's sentence and agreement to share | Build | P1 | N |
| E9-03 | What the student shares from the Mapa Personal (per goal) | Build | P1 | W (F04) |
| E9-04 | Student sign-in suited to age | Design + Build | P1 | N |

### E10 · Asistente Paradise

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E10-01 | Knowledge sources and grounding: Momentos, calendar, notices, syllabus, policies; every answer cites its source and date | Build | P2 | W (A01) |
| E10-02 | Per-family scope: answers only about the guardian's own children | Build | P2 | W (A01) |
| E10-03 | "No tengo ese dato": hand-off to the tutor with the 24 h promise | Build | P2 | W (A03) |
| E10-04 | Sensitive topics go to a person; never counselling | Build | P2 | W (A04) |
| E10-05 | Text chat in the web app | Build | P2 | W (A02) |
| E10-06 | Voice: ask by voice, spoken answer | Build | P3 | W (A02, A06) |
| E10-07 | WhatsApp channel for the assistant (after L-08) | Build | P3 | N |
| E10-08 | Evaluation and red-team set: privacy leaks, guessing, advice it must not give | Build | P2 | — |
| E10-09 | Control panel: what it may answer, review of conversations, switch-off | Build | P2 | W (G03) |
| E10-10 | Hi-fi design of all assistant screens to the guide | Design | P2 | W |

### E11 · The family espacios (beyond the Momento)

All are wireframed (F01–F10) and need hi-fi design to the guide before build. Each depends on a data source being settled.

**Built in v2 (branch `v2-espacios`):** the eight espacios as panels on Inicio, each with one live sentence from real rows (`SpacePanel`, loaders in `src/lib/family/spaces/`, `docs/DESIGN_GUIDE.md` «Espacios y paneles», gallery `/dev/galeria/espacios`), and a page for each: `/bienestar/[id]`, `/aprendizajes/[id]`, `/mapa/[id]`, `/futuro/[id]` (→ `/ascend/[id]` in Global Secondary), `/comunicacion`, `/resumen/[id]`, `/ruta`, `/comunidad`. What each still lacks is the «Depends on» column and `docs/PENDING_SOURCES.md` («Espacios»).

| ID | View | Depends on | P | Design |
|---|---|---|---|---|
| E11-01 | Bienestar | Attendance and tutor notes (SIEWEB, D-01). v2: attendance, Ser/Carácter Momentos, write to the tutor | P2 | W (F02) |
| E11-02 | Aprendizajes | Syllabus data, evidence from Momentos, grades source | P2 | W (F03) |
| E11-03 | Mapa Personal | Mapa Personal data entry by students and tutors | P2 | W (F04) |
| E11-04 | Futuro (Paradise Ascend) | Ascend records for 3.º–5.º | P3 | W (F05) |
| E11-05 | Comunicación | Messaging model, 24 h promise. v2: one thread per child (Momentos, replies, «leída»), section notices, WhatsApp and phone | P1 | W (F06) |
| E11-06 | Resumen del bimestre | Report data, conference booking. v2: printable summary of records (example scale and bimesters) | P2 | W (F07) |
| E11-07 | Ruta de familias | The six home practices as content (the school's programme is not in the repo). v2: month practice (example), Momento question, dates | P2 | W (F08) |
| E11-08 | Comunidad | Calendar and events. v2: section dates, 2027 activities by stage (undated), Paradise Social Club as on the website | P3 | W (F09) |
| E11-09 | Cuenta y privacidad | E1-07, E1-08 | P1 | W (F10) |

### E12 · Tutor and leadership screens

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E12-01 | Tutor panel: my section this week, replies waiting, students to watch | Build | P1 | W (D03) |
| E12-02 | Leadership dashboard: coverage, equity, quality, opens, replies | Build | P1 | W (G01) |
| E12-03 | What families ask (once the assistant exists) | Build | P3 | W (G02) |
| E12-04 | Weekly report to leadership by email | Build | P2 | N |

### E13 · Innovation the school can show

| ID | Item | Type | P | Design |
|---|---|---|---|---|
| E13-01 | Admissions: the private invitation and the first Momento. Built with fictional data (30 Dec 2026, migration 1008). Open: counsel confirms the consent text and the 90 days (L-02, L-04) before a real family; the visit is typed by the office, not read from the public site; a photo of the visit needs its own consent | Build | P2 | W (I03) |
| E13-02 | Student-led conference mode | Build | P2 | W (I01) |
| E13-03 | Campus screen | Build | P3 | W (I04) |
| E13-04 | Page on the public site explaining the weekly Momento | Content + Build | P2 | N |

### E14 · Operations and people

| ID | Item | Type | P |
|---|---|---|---|
| E14-01 | Teacher training: what a good moment is, with the weak/strong examples; 45 minutes plus practice | Ops | P0 |
| E14-02 | One-page guide for teachers and a one-page guide for families | Content | P0 |
| E14-03 | Family onboarding: letter, consent, first sign-in, at the start of the year | Ops | P0 |
| E14-04 | Pilot plan: sections, dates, weekly check-in, what counts as success, stop conditions | Ops | P0 |
| E14-05 | Support path: who a family or teacher contacts when something fails | Ops | P1 |
| E14-06 | Feedback loop: three questions to families and teachers at weeks 2 and 6 | Ops | P1 |
| E14-07 | Cost monitoring against the monthly ceiling | Ops | P1 |
| E14-08 | Backups and restore test | Build | P1 |
| E14-09 | Security review before real data: access tests, dependency audit, secrets | Build | P0 |

### E15 · Design still owed

| ID | Item | P |
|---|---|---|
| E15-01 | Phone layout of the Friday review; edit and hard-week editors | P0 |
| E15-02 | No-photo variants; empty, loading, error and expired-link states for every family screen | P0 |
| E15-03 | Sign-in, verification and consent screens | P0 |
| E15-04 | WhatsApp message and email | P0 |
| E15-05 | Secondary student writing screen | P0 if in pilot |
| E15-06 | Desktop layout of the family Momento; family home | P1 |
| E15-07 | Hi-fi for the tutor panel and leadership dashboard | P1 |
| E15-08 | Hi-fi for the nine remaining family views and the assistant | P2 |
| E15-09 | Photography direction for teachers (framing, light, only the child or the work) | P1 |
| E15-10 | Swap to Uncut Sans if licensed (D-11) | P3 |

### E16 · Honest by Paradise (`docs/HONEST.md`)

| ID | Item | Type | P | Status |
|---|---|---|---|---|
| E16-01 | Catalogue, versioned recipes, daily menus | Build | P1 | Built, fictional data |
| E16-02 | Family orders for each child, one payment for all | Build | P1 | Built, fictional data |
| E16-03 | Allergen declarations, office review and blocking | Build | P0 | Built, fictional data |
| E16-04 | Production totals and steps, held orders, substitutions | Build | P1 | Built, fictional data |
| E16-05 | Labels and hand-over | Build | P1 | Built, fictional data |
| E16-06 | Payments at Caja and refunds recorded by hand | Build | P1 | Built, fictional data |
| E16-07 | Payment gateway: provider, webhook, receipts | Build | P0 | Blocked by D-15 |
| E16-08 | Notices to families: closing soon, paid, cancelled | Build | P1 | Open |
| E16-09 | Monthly plans, balances | Build | P2 | Blocked by D-18 |
| E16-12 | Recipe approval in six steps; signature dishes; ordering several days at once | Build | P1 | Built, fictional data |
| E16-13 | Own roles for the nutritionist, the chef and management, so each signs their step | Build | P1 | Open: who holds each role |
| E16-10 | Inventory, purchases and suppliers | Build | P2 | Open |
| E16-11 | Other sites and the restaurant; reports for leadership | Build | P2 | Blocked by D-18 |

### E17 · Replacing SIEWEB for real (`docs/SIEWEB_REGISTER.md`, `docs/PAYMENTS.md`)

| ID | Item | Type | P | Status |
|---|---|---|---|---|
| E17-01 | The family's account: fee plan, charges, payments, what is due | Build | P0 | Open |
| E17-02 | Receipts behind a port, with a sample issuer | Build | P0 | Open |
| E17-03 | SUNAT test service: boleta, credit note, daily summary | Build | P0 | Needs a new dependency (ask first) and network access |
| E17-04 | Official issue in production | Build | P0 | Blocked by D-19, the accountant and L-01 to L-05 |
| E17-05 | Enrolment for the year (Matrícula): data review, contract, place, first charge | Build | P0 | Waits for the SIEWEB screens |
| E17-06 | Homework: set, hand in, review | Build | P1 | Open (SW-04 questions) |
| E17-07 | Report card per bimester, reviewed and printable, from the published levels | Build | P1 | Open (SW-15 questions) |
| E17-08 | Import from SIEWEB and a comparison report for running both in parallel | Build | P0 | Blocked by D-01 |

---

## D. Suggested order

A sequence, not a promise. The school year starts in March 2027.

1. **Now, in parallel:** decisions D-01 to D-06 and D-09; legal L-01 to L-05; design E15-01 to E15-04.
2. **Foundations:** E0, E1 (schema, security, sign-in, import, consent).
3. **The loop, end to end with fictional data:** E2 → E3 → E4 → E5 → E6 → E7, thin first, then hardened. Evaluation set E3-07 from day one.
4. **Dry run with staff only:** two weeks of real captures, Momentos delivered to staff phones. Train (E14-01).
5. **Pilot:** three sections, six weeks. Tutor panel and leadership dashboard (E12-01, E12-02) arrive during the pilot.
6. **After the pilot:** thread (E8), Comunicación and account (E11-05, E11-09), then the remaining views and the assistant in the order their data becomes reliable.

## E. Risks to watch

| Risk | What reduces it |
|---|---|
| Teachers experience it as extra work | Thirty seconds by voice, protected time, volunteers first, show them families' replies |
| Momentos become generic praise | The three checks, the weak/strong training, coordinator reading a sample each week |
| Uneven coverage (some children rarely seen) | The equity nudge and the two-week rule, visible to the coordinator |
| A privacy mistake (another child named or shown) | Roster check, photo confirmation, approval step, access tests |
| Families read it as marketing | Facts with dates, hard weeks told plainly, no exclamation marks |
| Cost drifts | Per-Momento cost tracking and a monthly ceiling |
| SIEWEB cannot share data | CSV import keeps the pilot independent of it |
