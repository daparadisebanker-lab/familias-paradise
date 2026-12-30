# CLAUDE.md — Familias Paradise

Private web app for the families, teachers and leadership of Paradise International College (Tacna, Peru). First module: the weekly moment («Momento de la semana»; code, URLs and tables keep `ventana`/`window`). Second: Honest by Paradise, school meals ordered ahead (`docs/HONEST.md`). It has its own repository (split from the public-site repository `paradise-tacna` with its history on 10 Dec 2026), Vercel project and Supabase project. The school's content rules (no religion, no Cambridge claims, no director or teacher names, approved figures only) are in `docs/SCHOOL_CONTENT_RULES.md` and apply here in full.

Also read `AGENTS.md` (Next.js 16 is not the Next.js you remember: read `node_modules/next/dist/docs/` before writing Next code).

## Read before any work
1. `docs/ARCHITECTURE.md` — how the app is built, who owns what, migration ranges, ports, tests, env, demo mode.
2. `docs/SECURITY_MODEL.md` — who can read and write what, and the invariants the database enforces.
3. `docs/PRODUCT_BRIEF.md` — what this is and the rules it lives by.
4. `docs/DESIGN_GUIDE.md` — the visual and writing standard. Not optional.
5. `docs/WEEKLY_WINDOW_SPEC.md` — the module being built.
6. `docs/BACKLOG.md` — what is decided, what is open, what comes next. Do not start an item blocked by an open decision without flagging it.
7. `design/reference/` — the screens. Match them. `/dev/galeria` shows every component.

## Commands
`pnpm dev` (port 3100, demo mode with `.env.local` from `.env.example`) · `pnpm typecheck` · `pnpm lint` · `pnpm format` · `pnpm test` · `pnpm build` · `pnpm db:reset` · `pnpm db:seed`. Run typecheck, lint, test and build before every push. Local development needs no Docker: with `DATABASE_URL` empty the app uses PGlite in `.data/`.

## Stack (decided)
Next.js 16 (App Router) + TypeScript + Tailwind v4 from `design/tokens.css` · Postgres with row-level security: Supabase in preview and production (postgres.js), PGlite locally and in tests · app-owned sessions (jose, httpOnly cookie, `sessions` table); no Supabase Auth · vendors behind ports in `src/lib/ports` with fixture adapters · Vercel.

## Non-negotiables
- **Privacy in the database.** Every table has forced row-level security. A guardian reads only their own verified children; a teacher only their sections. Query only through `withActor(actor, fn)`; use `asSystem(reason, fn)` only when no person is asking. Every new table or endpoint gets a test that tries to cross the boundary (`tests/rls`, `describeTable`), and a row in the SECURITY_MODEL matrix.
- **Approval gate.** Nothing is delivered to a family without a tutor's (or delegate's) approval of the exact content. The database refuses it otherwise.
- **No automatic draft for hard news or sensitive topics.**
- **A window never names or shows another student.**
- **The assistant (later) answers only from school records and cites them; no data means a hand-off to a person.**
- **No real personal data in code, tests, logs, prompts or screenshots.** Fictional seed only (`src/seed/data.ts`; familia Quispe Torres: Valentina, 4.º B; Mateo, 3.º A; Thiago, Sala de 4 años). Logs carry ids and error codes, never content.
- **Never write the school director's name. Never mention religion. Do not use real teacher names. Do not claim Cambridge registration or IB status. No statistics.**
- **Legal review (Ley N.° 29733 and its Reglamento) is required before any real family data enters the system.** Build with fictional data until BACKLOG L-01 to L-05 are closed.
- **Demo mode never in production.** `FAMILIAS_DEMO` must be unset in production; `/dev` is a hard 404 without it.

## Design rules in short
- Tokens only. Spacing 4·8·12·16·24·32·48·64·96. Shape from the shape tokens: panels 28 px, blocks 18 px, pills for controls, 2 px marks (`rounded-panel/block/pill/mark`). No card borders. Depth, sheen and the brand pattern only through the tokens and `surface-*` utilities (DESIGN_GUIDE §2), one level per object. The «vivo» kit (`src/components/vivo`, DESIGN_GUIDE §15) carries no score or percentage.
- Cormorant Garamond = the human voice. Uncut Sans = the interface and the record (`type-record`: 12 px, sentence case). No monospace, no uppercase labels.
- One stage colour per screen (`data-stage`), as background only. One primary action per screen (56 px).
- One animation: the window opens. Respect `prefers-reduced-motion`.
- Interface copy in Spanish (es-PE), "usted", no exclamation marks, no emoji. Dates like "Vie 21 may · 4:00 p. m." through `src/lib/format`. Time zone America/Lima. Code, comments and docs in English.
- Phone first at 390 px; must hold at 320 px. WCAG 2.1 AA.
- Run the checklist in `docs/DESIGN_GUIDE.md` §9 before calling a screen done.

## Engineering conventions
- Server components by default; client components only for recording, playback and interactive review.
- Validate every input with the zod schemas in `src/lib/domain/schemas.ts` at the boundary. Server actions re-check the actor. No secrets in the client; never import `src/lib/env.ts` from a client component.
- Schema changes are new files in your area's migration range (`docs/ARCHITECTURE.md` §4); shipped migrations are append-only. Window status changes go through the state machine in `src/lib/domain/window-state.ts` and `app.window_transitions`, changed together.
- Audio and images are private and served with short-lived signed URLs (`MediaStore`).
- AI calls: structured output, versioned prompts in `/prompts`, and the evaluation set (spec §5) must pass before a prompt or model change ships. Check the provider's current documentation for model names and limits.
- Every scheduled job runs through `runJob` (idempotent, recorded in `job_runs`).
- Keep `loading.tsx` inside each area, never at the app root (it breaks guard redirects and 404s).
- Dependencies are pre-installed for every area; ask before adding one.
- Commit small. Each pull request names the backlog ID it closes. Ask before anything irreversible: production deploy, `supabase db push` to production, deleting data, sending messages to families.

## Definition of done
Matches the reference screen; passes the design checklist; has empty, loading, error and no-data states (`src/components/ui/States.tsx`); has tests including an access test; works on a mid-range Android phone on 4G; copy reviewed in Spanish.
