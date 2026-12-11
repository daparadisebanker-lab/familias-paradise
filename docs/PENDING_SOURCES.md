# Pending sources

What the v2 work needs from the school and does not have yet. Each area appends its own
section. Until a source arrives, nothing from it is invented: the data files stay empty and
the screens say that the dates are not loaded yet.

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
| The grading scale | Evidence values, bimester results, «La forma del año» | Reglamento Interno | Example scale (C, B, A, AD) in `src/lib/academics/scale.ts`, labelled «Escala de ejemplo, pendiente de confirmar con el Reglamento Interno» on every screen that shows it |
| Bimester boundaries, 2027 | Which bimester a date belongs to | School calendar 2027 (Plan Anual de Trabajo) | Example weeks 1–10, 11–20, 21–30, 31–40 in `src/lib/academics/bimesters.ts`, labelled as examples |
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
