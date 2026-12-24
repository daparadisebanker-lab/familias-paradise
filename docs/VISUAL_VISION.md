# Familias Paradise — Visual vision: «Un hilo, un telar, una tela»

> 24 Dec 2026: the owner asked for depth, pattern and no monospace. Where this page says «no
> shadows, no gradients» or names DM Mono, `DESIGN_GUIDE.md` §2 wins.

Status: direction set by Muaaz on 11 Dec 2026 for the leadership presentation. Where this
document and `docs/DESIGN_GUIDE.md` disagree about figures, motion or wide screens, this
document wins. Everything else in the guide still holds (tokens, three voices, radius 2 px, no
shadows, no gradients, no card borders, «usted», one stage colour per screen).

## 1. Why

The product today is correct and quiet, but it reads as lists of sentences. A parent, a tutor
and a director all have to read line after line to understand something that is really a
shape: a year, a class, a school. The aim is to let each person **see** that shape first and
read second.

## 2. The idea

One visual language at three distances.

| Distance | Who | Name | What it is |
|---|---|---|---|
| One student, one year | Family, student | **El hilo** | A drawn thread across the 40 school weeks. Each delivered Momento is a knot. |
| One section, one year | Tutor, teachers | **El telar** | The section's threads side by side: students down, weeks across. |
| The school | Coordination, leadership | **La tela** | Sections down, weeks across: where the school has looked and where it has not. |

The same marks mean the same thing everywhere, so a person who has learnt to read the hilo can
read the telar and the tela.

### The marks

- **Knot**: one delivered Momento. Filled square, 2 px radius, in the stage colour.
- **Open knot**: a Momento of the «semana difícil» variant. Same size, outline only. Not a warning.
- **Lane**: the four questions of the Programa de Desarrollo Personal Paradise (ser · oficio ·
  carácter · contribución). A knot sits on the lane of its question, and the thread moves
  between lanes from week to week. A Momento without a question sits on the centre line.
- **Casa**: a family reply. A small night-coloured mark under the knot of that week, joined to
  it by a hairline. The thread is the school speaking; the marks under it are home answering.
- **Gap**: a school week with no Momento. The thread continues as a hairline with no knot.
- **Feriado**: a week without a cycle. A break in the line with a mono label.
- **Por venir**: weeks after today. A dotted hairline. Never knots.
- **Hoy**: a short vertical hairline with the mono label «Hoy».

Position and shape carry meaning. Colour only says whose stage it is (guide §2). Status never
depends on colour alone.

## 3. Rules for every figure (non-negotiable)

1. **Every mark is a record the system holds**: a Momento, a reply, a goal, a practice, a count.
   No scores, no levels, no percentages of "progress" for a child, no averages shown to
   families, no comparison between students, no rankings. There are no grades in this product.
2. **A figure about a child shows what was seen and told, never how good the child is.** Each
   one carries a one-line caption in plain Spanish that says what it counts, for example «De
   qué han hablado sus once Momentos. No es una calificación.»
3. **Nothing invented.** No trend arrows, targets or forecasts unless the data model has them.
   Leadership figures stay counts-only with their source line, as today.
4. **A Momento never names another student**, and no family figure may let a family infer
   anything about another child.
5. **Every figure has a text equivalent**: a `<figure>` with `<figcaption>`, and either the
   list it summarises directly after it or a visually hidden table. Every knot that opens a
   Momento is a real link, reachable by keyboard, with a full accessible name («Semana 9 ·
   Oficio · Explicó el gráfico…»). Touch targets 44 px even when the mark is 12 px.
6. **School content rules apply** (`docs/SCHOOL_CONTENT_RULES.md`): no religion, no leadership
   or teacher real names, no Cambridge claims, fictional data only.
7. **Built by hand in SVG and CSS.** No chart library, no canvas. Server components unless
   interaction needs the client. The family Momento page keeps its weight budget (see the
   tests that measure it).
8. **Tokens only.** Lines are `--line` or `--night` at 1–2 px. Text in figures is the record type (Uncut Sans)
   11–12 px for labels and the serif only for a large summary figure.

## 4. Motion

The guide allowed one animation (the shutters opening over the photo). Add exactly one more: **the thread
draws once**, left to right (or top to bottom on a phone), in 900 ms or less, knots appearing
as the line reaches them. CSS only (`stroke-dashoffset`, `animation-delay`), no scroll
listeners, no looping, nothing moves again after it has drawn. With
`prefers-reduced-motion: reduce` everything is drawn from the first frame. State changes
(hover, focus, selected knot) use the existing `transition-state`.

## 5. Every screen size

"Phone first at 390 px, holds at 320 px" stays. What changes is that tablet and desktop are no
longer a centred phone column.

| Width | Layout |
|---|---|
| 320–599 | One column, 24 px margins. Figures are full width. The hilo runs **vertically** beside the list of Momentos, one knot per row. |
| 600–1023 (tablet, both orientations) | 32 px margins. Figure and reading column side by side where both fit (minimum 280 px each), otherwise stacked. The hilo runs horizontally and scrolls inside its own frame only if 40 weeks cannot fit at 16 px per week. |
| 1024 and up | 48 px padding, content up to 1200 px. Two panes: the figure stays in view (sticky) while the reading column scrolls. Staff and leadership screens use the full width. |

- Use the Tailwind breakpoints already in the project. No fixed pixel widths on content, no
  horizontal page scroll at any width from 320 to 1920, no text below 11 px, no figure that
  needs pinch-zoom.
- Figures scale with their container (`viewBox` + `width:100%`, or CSS grid with `fr`
  units). Text inside figures does not scale down with the SVG: labels are HTML or are sized
  so they stay 11 px or more at 320 px.
- Type keeps the scale (no in-between sizes); headlines change step at breakpoints.
- Test at 320, 390, 768 (portrait), 1024 (landscape tablet), 1440. Also print for the pages
  that already print.

## 6. Screens, A to Z

### Family (`src/app/(familia)`)
- **Inicio**: each child opens with a miniature hilo (the year at a glance, the current week
  marked) above this week's state. One primary action stays: open this week's Momento.
- **El hilo** (`/hilo/[studentId]`): the signature screen. The full hilo with lanes; selecting
  a question lane highlights its knots (the existing `?pregunta=` links, no JavaScript needed).
  Then three smaller figures, each with its caption:
  - *Las cuatro preguntas*: how many Momentos spoke of each question (four bars or petals with
    the count as a word or numeral, not a radar score).
  - *Lo que hay detrás*: the «detrás» rows by kind (aprendizaje, Mapa Personal, valor, Ascend…)
    and, where the row comes from a syllabus unit, by learning area.
  - *La conversación*: weeks the family opened and replied, as the casa marks.
  The list of Momentos stays below (or beside, on wide screens) as the readable record.
  «Lo que se repite» keeps its night block.
- **El Momento** (`/ventana/[id]`): the signature stays as it is. On tablet and desktop it gets
  a real layout (photo and moment side by side, the «detrás» rows and the dinner question in a
  second column), plus a small "where this week sits in the year" strip that links to the hilo.
- **Responder, cuenta**: layout only.

### Tutor and teachers (`src/app/docente`)
- **Panel**: the telar. Students down, weeks across, a knot where a Momento was delivered, the
  current week's state per student (captured, drafted, to review, approved). Beside each
  student, which of the four questions their Momentos have touched, so the tutor can see whom
  and what she has not looked at yet. This is a working screen: every cell leads somewhere.
- **Revisión, respuestas, estudiantes, captura**: progress of the week as a figure (how many of
  the section are ready), and proper tablet and desktop layouts. Capture stays phone-first.

### Leadership (`src/app/direccion`)
- **La tela**: sections × weeks, each cell the share of the section that received a Momento
  (a square that fills by count; tint steps of the neutral scale, not stage colour), with the
  stage as a small square label as today.
- **El recorrido de la semana**: moments captured → drafted → approved → delivered → opened
  before Monday → replied, as one stepped figure with counts.
- **Tendencia**: the weeks so far as small multiples (delivered, opened before Monday,
  replied), counts with their source line. No targets before `WEEKS_BEFORE_TARGETS`.
- **Equidad**: students with two weeks or more without a Momento, as marks per section (names
  only where the role already allows them).
- Admin pages: responsive pass only.

### Student (`src/app/estudiante`, `/clase`)
- **Mi hilo**: the student's own thread (what they chose to share marked as theirs).
- **Mi Mapa**: goals as paths, with a mark at each week a Momento connected to that goal;
  shared and private goals clearly different in shape, not only colour.
- Global Secondary 3.º–5.º: where the student is in Paradise Ascend (Explora · Compara ·
  Decide y postula) as a three-step path, only if the data holds it.
- Entry (`/entrar`, `/e/[token]`, `/clase`), offline and state screens: layout only.

## 7. Shared pieces (the foundation)

`src/components/viz/` — exported from `src/components/viz/index.ts`:

| Component | Job |
|---|---|
| `Figure` | `<figure>` frame: eyebrow, caption, optional hidden table, optional legend. |
| `YearThread` | The hilo. Props: weeks (number, label, state), knots (week, lane, variant, href, label, reply), today, orientation (`"auto"`, horizontal, vertical), size (`full`, `mini`), highlighted lane. |
| `Loom` | The telar and the tela: rows × weeks grid of cells, with row headers, sticky first column, cell renderers (knot, share square, state). |
| `QuestionTally` | Four questions with counts. |
| `Tally` | Generic labelled counts as horizontal bars (kinds, areas). |
| `Steps` | A stepped path with counts or states (week pipeline, Ascend, goals). |
| `SmallMultiples` | Several tiny count series on a shared week axis. |
| `Legend` | The marks and their names. |

Pure functions that shape data live in `src/lib/viz/` and are unit tested. Layout pieces for
wide screens (`Page`, `Panes`, `Stack`) live in `src/components/ui/Layout.tsx`. The gallery
at `/dev/galeria/figuras` shows every piece with fictional data.

## 8. Who builds what

| Agent | Owns (may edit) | Must not edit |
|---|---|---|
| Foundation | `src/components/viz/**`, `src/lib/viz/**`, `src/components/ui/Layout.tsx`, `src/components/ui/index.ts`, `src/app/globals.css`, `design/tokens.css`, `src/app/dev/galeria/figuras/**`, `docs/DESIGN_GUIDE.md` (new section), tests for these | any product screen |
| Family | `src/app/(familia)/**`, `src/lib/family/figures.ts`, its tests | viz primitives (ask for changes in the handback instead), other areas |
| Docente | `src/app/docente/**`, `src/components/shell/**`, `src/lib/review/figures.ts`, its tests | as above |
| Dirección | `src/app/direccion/**`, `src/app/admin/**`, `src/lib/insights/figures.ts`, its tests | as above |
| Estudiante y accesos | `src/app/estudiante/**`, `src/app/clase/**`, `src/app/(acceso)/**`, `src/app/cuenta/**`, `src/app/offline/**`, `src/components/student/**`, `src/lib/student/figures.ts`, its tests | as above |
| Responsive QA | any file, after the merge | — |

Area agents may add **area-specific** figure components under `src/components/viz/<area>/`
(new files only). New reads go through `withActor` so row-level security decides; no
`asSystem` for figures. Avoid migrations; if one is unavoidable use the reserved number
(Dirección 0810, Family 0820, Docente 0830, Estudiante 0840), add the RLS tests, and say so
in the handback. Do not change the seed's existing stories (tests depend on them).

## 9. Done means

- `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test` pass; the end-to-end tests of
  the area pass.
- Screenshots at 320, 390, 768, 1024 and 1440 were looked at, not only taken.
- No horizontal scroll; keyboard reaches every knot; reduced motion honoured; axe-clean on the
  changed screens if the project already has an axe check.
- The five tests of the guide (§1) still pass, with "one thing to understand" now being a
  shape before it is a sentence.
