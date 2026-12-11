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
| School activities (`actividad`) | Plan Anual de Trabajo | Cronograma de actividades |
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

### Questions for Muaaz

1. The documents are the 2026 editions; the app's year is 2027. Are 2027 editions coming, or
   should 2026 dates be used only where the school confirms they repeat?
2. `docs/SCHOOL_CONTENT_RULES.md` (from the public site) says never to publish the PEI, PAT or
   Reglamento Interno, nor the academic calendar. The brief asks to cite them under each date
   in this private family app. Confirm that naming the document and page in a source line
   («Fuente: Plan Anual de Trabajo 2026, p. 12») is allowed here, and whether families should
   read «Proyecto Educativo Institucional 2026» or «PEI 2026».
3. Which grades hold student-led conferences, and are they per section or per stage? The
   model takes either (`audience`).

### How a source drops in

1. Read the PDF. For each date, add an entry to its file: `id`, `date` (and `end` for a range),
   optional `time`, `kind`, `title` (what a family reads), `audience` (`all`, `stage`, `grade`
   or `section`), `page`, optional `quote` (the exact words, short).
2. Set the header's `status` to `"confirmado"` and add `readOn`.
3. `pnpm test tests/calendar` validates the file. Every screen that shows the calendar picks
   it up through `schoolCalendar()`; each date shows «Fuente: <document>, p. N».
