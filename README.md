# Familias Paradise

A private web app for the families, teachers and leadership of Paradise International College (Tacna). Its first module is the **Momento de la semana** (called «Ventana de la semana» until 11 Dec 2026; code and URLs keep `window`/`ventana`): each Friday, every family gets one approved moment of their child's week, the learning behind it and a question for dinner, and can answer the tutor in a sentence or a voice note.

The loop, end to end:

1. **Capture** (Mon–Fri 3:00 p. m.): a teacher records 30 seconds about one child on a phone (`/docente/captura`).
2. **Drafting**: the recording is transcribed and drafted against the school's records, then checked: a concrete fact, linked learning, an open question, no other student named, no sensitive topic. A sensitive capture gets no draft: it goes to the tutor as a hard week.
3. **Review** (Friday): the tutor reads every Momento as the family will see it, fixes what is flagged, approves in bulk what passes and writes the hard weeks by hand (`/docente/revision`). Nothing reaches a family without a tutor's approval of the exact text; the database refuses it otherwise.
4. **Delivery** (Friday 4:00 p. m.): one WhatsApp message per guardian, siblings together, with a personal link; e-mail as the fallback.
5. **Family**: the Momento arrives (the shutters open once), the guardian replies, and the year's Momentos form a thread (`/`, `/ventana/[id]`, `/hilo/[id]`).
6. **Tutor inbox**: replies and requests to talk, hard weeks first (`/docente/respuestas`).
7. Global Secondary students write their own moment (`/estudiante`); leadership sees counts, never content (`/direccion`); the office runs the roster and consent (`/admin`).

It has its own repository (split from the public-site repository `paradise-tacna` with its history), CI, Vercel project and Supabase project. The school's content rules are in `docs/SCHOOL_CONTENT_RULES.md`. Read `CLAUDE.md` and `docs/ARCHITECTURE.md` before changing anything.

## Everything here is fictional

The seed (`src/seed/data.ts`) is invented: every student, guardian, staff member, phone number (`+51 900 000 …`), e-mail (`*.example.com`), moment, reply and syllabus unit. The «familia Quispe Torres» (Valentina, 4.º B; Mateo, 3.º A; Thiago, Sala de 4 años) appears in the designs and the tests. No real person, teacher name, figure or claim about the school is in the code. **No real family data may enter the system before the checklist below is closed.**

## Run the demo in 5 minutes

No Docker, no accounts, no network: the app uses PGlite (Postgres in WebAssembly) on disk and fixture adapters for speech-to-text, drafting, messaging and media.

```bash
cd familias
pnpm install
cp .env.example .env.local     # demo mode on, demo clock Thu 27 May 2027 10:00 (Lima)
pnpm dev                        # http://localhost:3100 — the first request creates and seeds the database
```

Open **`/dev`**. It exists only in demo mode (`FAMILIAS_DEMO=1`; a hard 404 otherwise, and refused in production).

- **Personas.** Sign in as anyone in the seed, straight into each area of their role. Families: Rosa Torres (three children), Carmen Paredes (a hard week this week), Milagros Huamán (has not answered the consent step: you land there), Pedro Ramos (link not verified: refused, as in real sign-in). Staff: Prof. Lucía M. (tutor 4.º B), Prof. Diego R. (tutor 3.º A, Global Secondary), Miss Carla V. (Sala de 4 años), Prof. Andrés T. (teacher in two sections), Prof. Rosa C. (coordination), Prof. Teresa N. (leadership), Ps. Mariela G. (psychology), Karen L. (office). Students: mateo, daniela.
- **Time travel.** One click to each moment of the demo week (Thursday capture, Friday review, Friday 4:00 p. m. send, Saturday replies, Monday report), or any Lima time. It is per browser: use one browser profile (or a private window) per person.
- **Scheduled jobs.** Run any of them now, at this browser's demo time, through the same idempotent `runJob` as cron.
- **Outbox.** Every WhatsApp and e-mail the fixture Messenger "sent", rendered as the family sees it, with the link to open it as the family.
- **Gallery** of every component, and **reset** (deletes the local database and re-seeds it).

### Walk the weekly loop by hand

Use a separate browser window per person; each starts on `/dev`.

1. **Thursday, teacher.** Prof. Andrés T. → Captura → section 4.º B → choose Fabián C. → «Dictar por escrito · solo demo» (stands in for the microphone) → write what you saw, with when and what with → Guardar. Do the same for Renata C., naming a classmate on purpose.
2. **Thursday, sensitive.** Miss Carla V. → Captura → Gabriel → dictate something about a family separation. No draft is made; the tutor gets a hard-week notice (see the outbox).
3. **Thursday, student.** Student mateo → rewrite the moment with a day («El miércoles…») → choose the day → «Enviar los cambios».
4. **Friday 12:00, review.** Prof. Lucía M. → Revisión: Fabián is «Listo»; Renata is «Por revisar» with «Solo este estudiante». Edit Renata's text, save: it is checked again and passes. «Aprobar los N que pasan» leaves the flagged ones out. Open Bruno M. (hard week), write it, save, approve. Miss Carla V. → `/dev` → run «Redactar capturas pendientes», then approve Sala de 4 años. Prof. Diego R. → Revisión → Mateo («Lo escribió Mateo») → approve.
5. **Friday 4:00 p. m., delivery.** In any browser window: `/dev` → «Viernes 4:00 p. m.» → run «Enviar los Momentos aprobados» → Bandeja: one message to Rosa Torres with Valentina, Mateo and Thiago; nothing for the flagged Momentos.
6. **The family.** In a fresh browser window, travel to Friday 4:00 p. m., open Rosa Torres's link from the outbox → «Ver los Momentos» → Valentina's Momento → «Responder con mi voz» → «Prefiero escribir» → write → send. Carmen Paredes → Bruno's hard week → ask to talk.
7. **Saturday, tutor.** Prof. Lucía M. → Respuestas: the request to talk (hard week first) and Rosa's reply; acknowledge both.
8. **Leadership.** Prof. Teresa N. → Dirección → week 13: counts move; no names or words.

`pnpm test:e2e` does all of this, and more, in a real browser (`tests/e2e/weekly-loop.e2e.mjs`).

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | demo app on port 3100 |
| `pnpm typecheck` · `pnpm lint` · `pnpm format:check` | static checks |
| `pnpm test` | Vitest: RLS boundaries per table and role, invariants, every area and seam, on a fresh PGlite copy per file |
| `pnpm exec tsx scripts/drafting/eval.ts` (`pnpm eval`) | drafting evaluation set; must pass before a prompt or model change |
| `pnpm build` | production build |
| `pnpm test:e2e` | the production build in demo mode on a free port, throw-away database, Chromium (`tests/e2e/run.mjs`; `E2E_BUILD=1` rebuilds after code changes) |
| `pnpm db:reset` · `pnpm db:seed` | recreate / seed the local PGlite database (stop `pnpm dev` first) |

## Before real data

Real families, staff or students may enter the system only when every item below is closed. Each decision has a default in the code today; the school can change it.

### Legal (Ley N.° 29733 and its Reglamento)

| ID | Item | Status in the code |
|---|---|---|
| L-01 | Legal review: consent, duty to inform (including automated processing), security measures, 48-hour incident notification | Open. Nothing real may be loaded until counsel signs off. |
| L-02 | Consent texts: data, image, voice, WhatsApp | Versioned texts, per guardian and child, revocable at `/cuenta/autorizaciones`, enforced in the database; the texts in the seed are placeholders for counsel to write. |
| L-03 | Cross-border transfer and processor agreements (hosting, speech-to-text, AI) | Open. No vendor is live; see "Providers" below. |
| L-04 | Data bank registration and retention schedule | Open. Retention job built in simulation (D-10). |
| L-05 | Safeguarding rules for content | Defaults: sensitive topics never drafted, the tutor writes hard weeks, Psicología informed by a provisional rule (D-06). Counsel and Psicología confirm. |
| L-06 | AI-use notice for families and staff | Open: no notice text in the app yet. |
| L-07 | Incident response plan | Open. |
| L-08 | WhatsApp Business policy check | Open: template category and approval (texts in `docs/DELIVERY.md` §3). |

### School decisions (`docs/BACKLOG.md` §A)

| ID | Decision | Default in the code today |
|---|---|---|
| D-01 | SIEWEB: integrate, import or replace | CSV roster import at `/admin/importar` (`docs/ROSTER_IMPORT.md`); SIEWEB stays the record |
| D-02 | Pilot scope | Nothing limits sections; the seed has one per stage |
| D-03 | Delivery channel | WhatsApp link to the web app, e-mail fallback; WhatsApp needs opt-in and consent |
| D-04 | Photo policy | Image consent from every verified guardian; private media, short signed URLs, no download; revoking hides the photo at once |
| D-05 | Teacher time | Capture closes Friday 3:00 p. m.; Thursday 9:00 a. m. reminder; specialist teachers can capture |
| D-06 | Hard-news protocol | No automatic draft; the tutor writes it; Psicología informed by a provisional rule (marked in the review screen) |
| D-07 | Secondary authorship | Students write; the tutor approves like any Momento; a student may decline |
| D-08 | Assistant name and persona | Not built |
| D-09 | Vendors and data location | Supabase and Vercel; speech-to-text and drafting behind ports with fixtures |
| D-10 | Retention | Capture audio: daily job in `simulacion` (counts only) until the office records counsel's confirmation |
| D-11 | Brand typeface | Hanken Grotesk |
| D-12 | Budget and owner | Draft cost recorded per run; monthly ceiling shown when `FAMILIAS_MONTHLY_COST_CEILING_USD` is set |

### Providers to choose, and adapters never run live

Every vendor sits behind a port in `src/lib/ports` with a fixture adapter. These have **never run against the real service**:

| Piece | State | Before a pilot |
|---|---|---|
| Claude drafter (`DRAFTER=claude`) | Built, off by default; the eval runs it when a key is given | D-09 and L-03; run the eval against it; set the cost ceiling |
| Speech-to-text (`TRANSCRIBER`) | Fixture only (returns seed transcripts) | Choose a provider (Spanish, Peru); build the adapter; compare with `pnpm drafting:compare-transcribers` |
| WhatsApp Cloud API (`MESSENGER=live`) | Built, unverified | Meta business verification, number, approved templates (`docs/DELIVERY.md` §7) |
| E-mail HTTP API | Built, unverified | Choose the provider and domain (SPF, DKIM, DMARC) |
| Supabase Storage (`MEDIA_STORE`) | Local disk only | Private bucket adapter with signed URLs |
| Supabase Postgres | Migrations and RLS tested on PGlite (single connection) | `supabase db push` to a preview project; run the suites against real Postgres with concurrent connections (Friday review and delivery race paths) |
| Staff sign-in | One-time code to the school e-mail | Staff SSO with school accounts (E1-05) |
| Error monitoring (`MONITOR`) | Console | Choose a vendor (E0-07) |
| Its own repository | Done: own repository (10 Dec 2026), own Vercel and Supabase projects for the demo | Production Vercel/Supabase projects before real data |

Also open (see `docs/ARCHITECTURE.md` §13a): the thread-pattern proposer, sending a declined student's tutor line alone, a wider sensitive-topic lexicon (it misses paraphrases), and moving the `/direccion` section rows onto the shared delivery-issue definition.

## Documentation

`CLAUDE.md` (rules) · `docs/ARCHITECTURE.md` (ownership, seams, migrations, tests, demo) · `docs/SECURITY_MODEL.md` (who reads and writes what) · `docs/PRODUCT_BRIEF.md` · `docs/DESIGN_GUIDE.md` · `docs/WEEKLY_WINDOW_SPEC.md` · `docs/BACKLOG.md` · `docs/DELIVERY.md` · `docs/DRAFTING.md` · `docs/ROSTER_IMPORT.md`.
