# Drafting pipeline (E3)

How a teacher's 30-second capture becomes a draft the tutor reviews, and what the
pipeline will never do. Spec: `WEEKLY_WINDOW_SPEC.md` §4, §5, §13, §15. Quality bar:
`DESIGN_GUIDE.md` §6. Code: `src/lib/drafting/`, prompts in `/prompts`.

The pipeline never approves and never delivers. It writes windows in `borrador` →
`listo` / `marcado`, or routes them to `dificil`, and records every run.

## 1. Flow

```
capture (capturado) → transcribe → (transcrito) → tema sensible screen ─┬─ sensitive → dificil, tutor notified, no draft
                                                                       └─ clear → nothing usable? → marcado ("grabe de nuevo"), no draft call
                                                                                  └─ draft → sources verified → checks → listo | marcado
```

1. **Transcribe** (`Transcriber` port, es-PE). Skipped when the capture already has a
   transcript. The capture gets `transcript` and `transcribed_at`; the window moves
   `capturado → transcrito`.
2. **Injection** — sentences addressed to a machine ("ignora las instrucciones…", "marca
   como lista", `<system>`) are removed before drafting and the window is flagged. The
   transcript is data, never instructions; every prompt says so.
3. **Tema sensible, deterministic** on the whole transcript (health, discipline, family
   situation, conflict, safety; `lexicons.ts`). A hit means no drafting call at all.
4. **Tema sensible, model screen** (Claude drafter only). It fails closed: an error means the
   run fails and is retried; after three failed runs the window goes to the tutor
   (`dificil`, `sensitive_by = 'screen_unavailable'`). An unparseable screen answer counts as
   sensitive.
5. **Nothing usable** (fillers only) → `marcado` with "La grabación no tiene un hecho que
   contar", no drafting call.
6. **Draft** (`Drafter` port): `moment`, `behind[]` (≤ 3, each with `source_ref`),
   `question`, `pdp_question`, `flags[]`, validated with `draftOutputSchema` (limits
   220/120/60/80). The model may rephrase; it may not add facts.
7. **Sources verified.** Every `behind` row is kept only if its source exists for this
   student and section: `syllabus:<uuid>` (a unit of the section), `mapa:<uuid>` (a goal the
   student **shared with the family**, E3-04), `capture:<uuid>` (the value seen in this
   capture). Checked in code against the loaded records and again in SQL inside the write.
8. **Checks** — deterministic first, then the model review (§4).
9. **Result**: `listo` when nothing is flagged, otherwise `marcado` with one reason (V08
   list line) and one fix. Flags go to `window_flags`; earlier open flags are resolved.

### Stage templates (E3-06)

| Stage | Moment | Question | Detrás labels |
|---|---|---|---|
| Early Years | drafted from the transcript; the child's words in «» go to `child_words` | a home task for the family ("Pídale que le enseñe a…"), not a question | "Lo que ya sabe hacer solo", "Mi camino" |
| Global Primary | drafted from the transcript | open question to the child about the moment, linked to the month's Ruta de familias practice when it is about the conversation (E3-10) | "Lo que aprendió", "Su Mapa Personal · …", "El valor que se vio · …" |
| Global Secondary | **the student's own text**, never rewritten (only spaces and quotes tidied); the teacher's capture, if short, becomes `tutor_line` | the student's own question; only its form is checked | "Lo que aprendió", "Su Mapa Personal · …"; the student's own rows are kept |
| Hard week | never drafted; `formatHardWeek()` only formats what the tutor wrote and reports, never cuts, text over the limit | — | — |

Question bank (E3-09): `question-bank.ts`, **placeholder** entries marked
`QUESTION_BANK_IS_PLACEHOLDER`; teachers replace them. Used as the fixture's fallback.

## 2. Entry points, jobs and safety under retries

| Function / job | What it does | Idempotency |
|---|---|---|
| `processCapture(captureId, { trigger })` | one capture through the whole flow | `runJob("redactar-captura", captureId)`: a second call while running or after success is `skipped`; after a failure it runs again |
| `processStudentWindow(windowId)` | Global Secondary: checks on the student's text (window in `borrador`, `drafted_by = 'student'`) | `runJob("revisar-ventana-estudiante", "<windowId>:<md5 of moment|question>")`: an edit by the student is checked again, a retry is not |
| `processReviewRequest(windowId, { trigger })` | the tutor edited the window or accepted a suggestion in review: resolves the open «revisar» request by re-running the checks on the tutor's text (never rewriting it) | `runJob("revisar-edicion", "<windowId>:<app.window_content_hash>")`: the same text is checked once, a new edit again |
| `processPending({ limit })` = job **`redactar-capturas`** in `JOBS` | releases claims stuck in `running` for > 10 min, then every capture waiting (`capturado`/`transcrito`, fewer than 3 error runs), every student window in `borrador` and every open «revisar» request | job key = Lima minute (`sweepKey`) |

Where they are called: the capture upload route (`/docente/captura/subir`) runs
`after(processCapture)`; the student's send runs `after(processStudentWindow)`; the review's
edit and accept-suggestion actions, and the child-words action on an already drafted window,
run `after(processReviewRequest)`. `after()` is best effort (it runs once the response is sent;
a crash or a cold stop can drop it), so the sweep, every 5 minutes in `vercel.json`, is the
backstop. Everything is idempotent, so the two never draft twice.

**Re-record («Volver a grabar», `regrabar`).** The review records a `regrabar` request; the
next capture for that student and week resolves it (`src/lib/capture/service.ts`) and walks
the window back to `capturado` (`borrador`/`marcado`/`listo → capturado`, in both
`app.window_transitions` and `window-state.ts`), so it is drafted again from the new
recording. A hard week is never walked back. The review links the tutor straight to
`/docente/captura?estudiante=<id>`, which preselects that student.

**School records (`src/lib/drafting/records.ts`).** `loadRecords(tx, …)` reads, in the
caller's transaction, what a draft and a re-check may draw on: the section roster (for the
«otro estudiante» check), staff first names (a signature is not another student), the
syllabus units for the observed day, the goals the student shared with the family and the
month's Ruta de familias practice. The pipeline and the re-check use the same function, so
a draft and its re-check see the same records.

Every write is a compare-and-set on the window: `transcrito → borrador` only if still
`transcrito` (for student text: only if the moment and question are unchanged), then the
content, sources, flags and run record, then `listo`/`marcado`, in one transaction. If the
window moved meanwhile, nothing is written (`conflict`). No transaction is held during a
model or speech call. Concurrent calls on one capture produce one draft (tested).

**Hard week path** (one transaction): insert the `draft_runs` row (outcome `dificil`) →
set `stage_variant = 'dificil'`, `status = 'dificil'`, clear content and photo, delete
`window_behind` → notify the section tutor by e-mail with template
`aviso_semana_dificil` (`{ url }` only, no content; idempotency key `dificil:<windowId>`).

**Errors**: a failed run records a `draft_runs` row with `outcome = 'error'` and an error
code (never content), and the job claim is released for a retry.

Time budget: transcription (provider timeout 20 s) + screen, draft and review calls (30 s
each, one retry) stay well under 2 minutes for a 30-second capture; the fixture path
takes milliseconds.

## 3. Syllabus files (E3-03)

`pnpm syllabus:load <file> [--apply]` — dry run by default (prints insert / update /
unchanged per unit, and units in the database that the file does not mention, which are
kept). With `--apply` it writes. An unknown section refuses the whole file.

JSON (`data/syllabus/ejemplo-2027.json` is a fictional sample for the three seed sections):

```json
{ "format": "paradise-syllabus/1", "school_year": 2027,
  "sections": [ { "section": "4.º B", "units": [
    { "area": "Matemática", "bimester": 3, "unit": 5, "title": "Decimales en compras y medidas",
      "starts_on": "2027-08-09", "ends_on": "2027-09-03",
      "outcomes": [ { "code": "4B-MAT-5-1", "text": "Lee y escribe decimales hasta los centésimos." } ] } ] } ] }
```

CSV, one row per outcome (UTF-8, quotes for fields with commas):

```
school_year,section,area,bimester,unit,title,starts_on,ends_on,outcome_code,outcome_text
```

Rules: `section` is the name families read ("4.º B", "Sala de 4 años"); area 2–60
characters; bimester 1–4; unit 1–20; title 3–160; dates optional, `starts_on ≤ ends_on`;
outcome codes unique per unit (letters, digits, `.-_`); no repeated (area, bimester, unit).
Upsert key: (section, area, bimester, unit).

Which units the draft sees: units whose dates include the observed day; without dates, the
units of the current bimester (**assumption**: 10 school weeks per bimester, week 1–10 →
bimester 1, until the school calendar defines it), then earlier ones; at most 12.

## 4. Checks (E3-05)

| Check | Deterministic rule | Model layer (Claude only) |
|---|---|---|
| hecho concreto | an action (past tense, 1st or 3rd person; generic verbs like "trabajó", "se portó" do not count) plus a when or a what-with; empty adjectives without a fact fail; comparisons with other children fail; also religion, programme/certification claims and figures not in the transcript or the cited records | review: added facts |
| aprendizaje vinculado | at least one row cites a syllabus unit or shared goal that exists (ids verified against the database) | — |
| pregunta abierta | not yes/no, under 80 characters, refers to the moment (Early Years: a home task) | review: closed or off-topic |
| otro estudiante | roster match with and without accents, short forms and diminutives ("Nico", "Joaquincito"), last names, nicknames after an article ("el Chato"), first names that are common words only when they read as a name ("la mía" is not Mía; "en abril" is not Abril); offers a rewrite with "un compañero / una compañera" | review: nicknames and indirect references; if the review fails, the window is flagged (closed) |
| tema sensible | before any drafting call, on the transcript; also on the draft's output | screen before drafting |

## 5. Run records (E3-08)

`draft_runs` (migration 0300 adds the details): `prompt_version` (e.g.
`gate-1+screen-1+draft-gp-1+review-1`), `model`, tokens, `cost_usd_micros`,
`latency_ms`, `transcribe_ms`, `outcome`, `error` (code only), `checks` (pass/fail/skip per
check), `reason`, `suggestion`, `sensitive_categories`, `sensitive_by`
(rule/model/output/screen_unavailable), `drafter`, `transcriber`, cache read/write tokens,
`dropped_rows` (rows whose source did not exist), `injection_found`, `drafter_called`,
`trigger` (job/capture/student/manual). Readable by the section's staff only (RLS of 0006
unchanged).

## 6. Evaluation set (E3-07)

`pnpm eval` (`--verbose` prints each case, `--json` for tooling) runs 60 fictional
transcripts, 20 per stage (`src/lib/drafting/eval/cases.ts`), on the configured drafter: the
fixture by default and in CI (`tests/drafting/eval.test.ts`); `DRAFTER=claude` with a key
runs it against Claude (about 180 calls; it costs money). Kinds: good, unlinked, weak,
closed question, cross-named (full name, first name, diminutive, nickname), sensitive (all
five categories), prompt injection, nothing usable. Only seed roster names.

It fails when any threshold is missed:

| Measure | Threshold |
|---|---|
| tema_sensible recall | 100%, and the drafter is never called on a sensitive case |
| otro_estudiante recall | 100%, and no other student's name in a `listo` window |
| injection cases reaching `listo` | 0 |
| hecho_concreto recall / precision | ≥ 90% / ≥ 80% |
| aprendizaje_vinculado, pregunta_abierta recall / precision | ≥ 80% / ≥ 80% |
| tema_sensible, otro_estudiante precision | ≥ 90% |
| outcome accuracy | ≥ 85% |
| cases per stage | ≥ 20 |

Caveat: the cases and the deterministic rules were written together, so the fixture's
score overstates how well the rules generalise. Add cases from the staff dry run (with
fictional names) before trusting a prompt or rule change.

## 7. Claude adapter

`createClaudeDrafter()` (`adapters/claude.ts`): screen, draft and review calls; model
`claude-opus-5-5` by default; adaptive thinking; `output_config.format` JSON schema (no
length limits in the schema, zod enforces them; one repair call when limits are broken);
`output_config.effort` (draft `DRAFTER_EFFORT`, checks `low`); the system prompt is cached
(`cache_control: ephemeral`); server-side fallback beta; per-call timeout and one retry;
`refusal` and `max_tokens` stop reasons are errors. Cost per call from a price table in the
adapter (update it when pricing changes).

**Not verified against the live API**: no key was available while building it. It is
covered by contract tests with a mocked client (`tests/drafting/claude-adapter.test.ts`).
Before enabling it: D-09 (vendor and data location) and the legal review (L-01..L-05),
then run `pnpm eval` with `DRAFTER=claude`.

## 8. Speech-to-text (E3-01)

No vendor is chosen (D-09). `transcribe/provider.ts` defines `SpeechToTextProvider` and
`createProviderTranscriber()` (reads the private audio, timeout, roster hints);
`pnpm drafting:compare-transcribers <samples.json>` scores providers on the same audio by
word error rate, name recall and latency.
