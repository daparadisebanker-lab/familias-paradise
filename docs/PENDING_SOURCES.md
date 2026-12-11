# Pending sources

What the v2 work needs from the school and does not have yet. Each area appends its own
section. Until a source arrives, nothing from it is invented: the data files stay empty and
the screens say that the dates are not loaded yet.

## Calendar (owner's brief §4)

Searched on 11 Dec 2026 (disk and the owner's Drive): not in this workspace.

| Document | Expected at | Data file |
|---|---|---|
| Plan Anual de Trabajo 2026 | `Paradise/PLAN_ANUAL_DE_TRABAJO_2026.pdf` | `content/calendar/plan-anual-2026.json` |
| PEI 2026 | `Paradise/PEI_2026.pdf` | `content/calendar/pei-2026.json` |
| Reglamento Interno | `Paradise/REGLAMENTO_INTERNO_PARADISE.pdf` | `content/calendar/reglamento-interno.json` |
| National public holidays 2027 | an official Peruvian source (gob.pe, El Peruano) | `content/calendar/feriados-peru-2027.json` |

Every file is valid, `status: "pendiente"` and has no entries; the schema
(`src/lib/calendar/sources.ts`) refuses any entry in a pending file, and
`tests/calendar/sources.test.ts` fails if one appears.

### Dates the brief asks for, all missing

Pages are not known: nobody here has seen the PDFs. The "expected in" column says which
document should hold each date and in which part, from what the brief says and how these
documents are usually organised. Record the real page of each date when it is read.

| Date (kind in the model) | Expected in | Part of the document (to confirm) |
|---|---|---|
| Start and end of the school year; start and end of each bimester; mid-year break | Plan Anual de Trabajo | Calendarización del año escolar |
| When each bimester review is held (`revision_bimestre`) | Plan Anual de Trabajo; Reglamento Interno | Cronograma de actividades; régimen de evaluación |
| When each report reaches families (`informe`) | Plan Anual de Trabajo; Reglamento Interno | Cronograma; evaluación y comunicación de resultados |
| Student-led conferences (`conferencia`) | Plan Anual de Trabajo; PEI | Cronograma; propuesta pedagógica |
| Assessments (`evaluacion`) | Plan Anual de Trabajo; Reglamento Interno | Cronograma; régimen de evaluación |
| School days without classes (`feriado`, school's own) | Plan Anual de Trabajo | Calendarización |
| The day of each school activity (`actividad`; the list itself is known, see below) | Plan Anual de Trabajo | Cronograma de actividades |
| National public holidays 2027 (`feriado`) | The legal norm (Decreto Legislativo N.° 713 and later laws) | The article that lists them |

Not pending: when the Momento of the week arrives. The app owns that date (each week's
`send_at`, Friday 4:00 p. m. Lima by default) and cites itself: «Fuente: calendario semanal de
Familias Paradise». Notices a teacher adds live come from the school events table (area
`academico`) and cite who registered them and when.

### National holidays: not verified

Official sources could not be reached from this workspace (gob.pe, elperuano.pe,
spij.minjus.gob.pe and congreso.gob.pe are blocked by the network). Unofficial guides found by
search are not enough, and they mention a proposal to move some 2027 holidays to Mondays that
was not decided. To load them: check the list against gob.pe or El Peruano, fill the file with
`status: "confirmado"`, `verifiedAgainst` and `readOn`, and cite the norm and article on each
entry. Holidays whose official name is religious are written «Feriado nacional»
(`docs/SCHOOL_CONTENT_RULES.md`).

### Decided by the owner (11 Dec 2026)

1. **The 2026 documents' dates are used as they are.** When the Plan Anual de Trabajo 2026, the
   PEI 2026 and the Reglamento Interno arrive, their dates are loaded as written and shown as
   2026 dates; nothing is moved to 2027 and no 2027 date is guessed from them.
2. **Families never read the names of the internal documents.** Under a date from one of them a
   family reads «Fuente: calendario del colegio 2026»; the document and its page stay in the
   data, and staff screens may show them («Fuente: Plan Anual de Trabajo 2026, p. 12»).
   `sourceLine(source, audience)` takes `"familia"` or `"personal"`, so every screen decides
   (`tests/calendar/events.test.ts`). This answers the old questions 1 and 2.
3. **The 2027 activities are known, without dates.** `content/activities/plan-actividades-2027.json`
   (the school's «Plan Internacional de Actividades y Proyectos Institucionales», 2027): fourteen
   activities with area, frequency and stages, and no dates. They are listed by stage as
   «Actividades del colegio» (`src/lib/calendar/activities.ts`; the calendar gallery and, small,
   the family Inicio), never placed on a day. Families read «Fuente: plan de actividades del
   colegio 2027». The day of each activity is still pending: it enters the calendar as an
   `actividad` event when the school gives it.

### Still open

- Which grades hold student-led conferences, and are they per section or per stage? The model
  takes either (`audience`).
- The day of each 2027 activity (see 3 above).

### How a source drops in

1. Read the PDF. For each date, add an entry to its file: `id`, `date` (and `end` for a range),
   optional `time`, `kind`, `title` (what a family reads), `audience` (`all`, `stage`, `grade`
   or `section`), `page`, optional `quote` (the exact words, short).
2. Set the header's `status` to `"confirmado"` and add `readOn`.
3. `pnpm test tests/calendar` validates the file. Every screen that shows the calendar picks
   it up through `schoolCalendar()`; under each date staff read «Fuente: <document>, p. N» and
   families «Fuente: calendario del colegio 2026».

## Aprendizajes (owner's brief §5)

Converted on 11 Dec 2026 from the public website's data (read-only, `paradise-tacna/content`):
`grades-primary.json`, `grades-global-secondary.json`, `early-years.json`, `english.json`,
plus the examples and their bimesters in `recorrido-primary.json` and
`recorrido-global-secondary.json`. Script: `scripts/academics/convert-curriculum.ts`.
Output: `content/curriculum/*.json`, every item with its `source`.

### What is real

- Subjects per grade and stage (112), with the names the school uses: «Perspectivas
  globales» in Early Years and Global Primary, «GP - Social Sciences» in Global Secondary
  1.º–2.º, «Business» in 3.º–5.º (key `glo` everywhere).
- «Lo que ya puede hacer» statements (463): what the website says a child can do at the end
  of each grade, split into one statement per clause. Early Years keeps its four phases
  (inicia, practica, consolida, al cerrar).
- English: 7 hours a week in Global Primary and Global Secondary; YLE targets per grade in
  Global Primary (1.º–2.º Starters, 3.º–4.º Movers, 5.º Flyers, 6.º A2 Key for Schools); level
  groups in Global Secondary (A2, B1, B2 in 1.º–2.º; A2/B1, B1/B2, B2/C1 in 3.º–5.º).
- Examples labelled «Trabajado en 2026», with the bimester the website gives for each.

### Missing

| What | Needed for | Where it would come from | Now |
|---|---|---|---|
| Units per bimester, 2027 | «Ahora · II bimestre» and «Lo que viene» per subject | Sílabos 2027 | `curriculum_units` is empty; the page says the unit arrives with the 2027 syllabus and shows the 2026 examples of that bimester |
| The grading scale | Evidence values, bimester results, «La forma del año» | Reglamento Interno | Example scale (C, B, A, AD) in `src/lib/academics/scale.ts`, labelled «Escala de ejemplo, pendiente de confirmar con el colegio» on every family and student screen (owner's decision 4) and «…con el Reglamento Interno» on staff screens |
| Bimester boundaries, 2027 | Which bimester a date belongs to | School calendar 2027 (Plan Anual de Trabajo) | Example weeks 1–10, 11–20, 21–30, 31–40 in `src/lib/academics/bimesters.ts`, labelled «Bimestres de ejemplo» (staff: «…pendientes del Plan Anual de Trabajo») |
| Attendance rules | What counts as «tardanza» and «falta justificada», who records (tutor or first-hour teacher), by what time | Reglamento Interno | Any teacher of the section may record the day; no cut-off time; the four values only |
| Early Years English hours | The «horas a la semana» line in Early Years | `english.json` has no figure for Early Years | Not shown |
| Hours per week, other subjects | The «horas a la semana» line | Sílabos 2027 or the study plan | Not shown (only English is published) |
| Items not marked as from the 2026 syllabi | Confidence in the statement | Sílabos 2026/2027 | Shown with «pendiente de confirmar con el sílabo»: all of Global Primary 3.º; 5 of 8 subjects in Global Secondary 1.º, all 8 in 2.º; several elsewhere |
| «Trabajado en 2026» examples for some grades | «Ahora» per subject | Recorrido files | Global Secondary 2.º has none; Global Primary 3.º has one |
| Real school dates (momentos, revisión de bimestre, informes, conferencias, feriados) | `school_events` | Calendar sources (see the calendar section) | Only three demo notices, each marked «Fecha de ejemplo» |

The old `syllabus_units` rows of the foundation seed (migration 0003) are fictional and are
not shown in Aprendizajes.

### Questions for Muaaz

1. Which scale does the Reglamento Interno use for each stage (letters, words, numbers), and
   does Early Years use one at all?
2. The 2027 bimester dates, once the calendar is approved.
3. Who records attendance each morning, and until what time a late arrival is «tardanza».
4. Early Years English hours per week.

## Espacios (owner's brief §2–§3)

The eight espacios are built from rows that exist. What each still needs from the school,
and what the screens do until it arrives:

| Missing | Needed for | Expected from | Until then |
|---|---|---|---|
| The school's Ruta de familias programme 2027 (its practices, modules or sessions, and their dates) | `/ruta`, the Ruta panel | F08 wireframe asks for «the six home practices as content» (BACKLOG E11-07); no document in the repo | The ten monthly practices of the seed (`ruta_practices`, March–December), labelled «Prácticas de ejemplo, pendientes de confirmar con el colegio»; no parents' programme, sessions or dates are invented |
| Escuela de Padres or any meetings for families beyond section notices | `/ruta`, «Fechas para la familia» | School calendar 2027 | Only the section's notices in `school_events` (demo notices, «Fecha de ejemplo») |
| «Mark as tried» for a practice (DESIGN_GUIDE §8 pattern map) | `/ruta` primary action | A product decision and a table (none exists) | Not built; the primary action is replying to the Momento that carries the practice |
| Paradise Social Club 2027: schedules, places, fees, sign-up | `/comunidad` | The school (only the offer is public: website, Vida Paradise) | The offer, intro and note exactly as on the website (`src/content/social-club.ts`); «Horarios e inscripciones: pregunte a la tutoría» |
| Dates of the 2027 school activities by stage | `/comunidad`, the Comunidad panel when no notice is ahead | Plan de actividades 2027 (undated in `src/lib/calendar/activities.ts`) | Listed without dates, «todavía sin fecha» |
| Tutor's written answers to a family reply | `/comunicacion` | A messaging model (BACKLOG E11-05, «24 h promise») | The tutor's answer is the record that exists: «Leída por … el …» (`replies.acknowledged_at`) and «Atendido» for a request to talk |
| Bienestar beyond attendance (tutor notes, D-01 in SIEWEB) | `/bienestar` | SIEWEB integration | Attendance and the Momentos about Ser and Carácter only; no health data, diagnoses or scores |
| Conference booking and its date (IV bimester) | `/resumen` | School calendar 2027 | Not shown; the next dates come from `school_events` and the weekly Momento calendar |

### Questions for Muaaz

1. Does the school have a Ruta de familias programme for 2027 (monthly practices, sessions,
   dates)? If so, who owns its text?
2. Should Comunicación ever carry a written answer from the tutor, or is «leída» the promise?
3. Paradise Social Club: when do schedules and sign-up open, and may families sign up here?
