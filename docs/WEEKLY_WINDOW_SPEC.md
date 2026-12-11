# Momento de la semana — Functional Spec v1

Named «Ventana de la semana» until 11 Dec 2026; the copy rules for the name are in `docs/DESIGN_GUIDE.md` («El nombre»). Tables, routes and this file name keep `window`/`ventana`.

The first module to build. Every Friday at 4:00 p. m. (America/Lima) each family receives one real moment of their child's week: what the child did, what the child said, what it means, and a question for dinner.

Design references: `design/reference/` screens V00–V09. Design rules: `docs/DESIGN_GUIDE.md`.
Status of this document: design intent agreed; technical choices are recommendations to confirm (see `docs/BACKLOG.md`, Decisions).

---

## 1. Actors

| Actor | What they do |
|---|---|
| Teacher / tutor | Captures moments during the week (30 s of voice, optional photo). Reviews and approves on Friday. |
| Student | Early Years: voice and drawing captured by the teacher. Primary: adds a sentence. Secondary: chooses the moment and writes it. |
| Guardian | Opens the Momento, has the conversation at home, replies by voice or text. |
| Coordinator / leadership | Sees coverage and quality, not the content of private replies. |
| System | Transcribes, drafts, checks, schedules, delivers, records. |

## 2. Weekly cycle

| When | Step | Screen |
|---|---|---|
| Mon–Thu | Teacher notices a moment and records it | V07 |
| Within minutes | Transcription, draft, three quality checks | — |
| Thu evening | Nudge: students without a moment this week; students without a Momento for two weeks | V07 |
| Fri 3:00 p. m. | Capture closes. Tutor reviews, fixes flags, approves | V08 |
| Fri 4:00 p. m. | Approved Momentos are delivered | — |
| Weekend | Family reads, asks the question at dinner | V01, V04, V05, V06 |
| Any time | Guardian replies; the reply reaches the tutor | V02 |
| All year | Momentos accumulate into the thread | V03 |

Unapproved Momentos are never sent. They roll to Monday for the tutor.

## 3. States of a Momento

`sin_momento → capturado → transcrito → borrador → (marcado | listo) → aprobado → programado → entregado → abierto → respondido`

Side states: `dificil` (no automatic draft; tutor writes), `descartado`, `fallido` (delivery failed, retry or fall back to email).

## 4. Content model (what a Momento holds)

| Field | Rule |
|---|---|
| `moment` | One observed fact. Up to 220 characters. Names no other student. |
| `observed_on`, `author_staff_id` | Shown as signature and date. |
| `child_words` | Quote or audio (Early Years). Up to 160 characters. Only with the child's agreement (Primary and up). |
| `photo` | Optional. Shows only this child or the child's work. Requires image consent on file. |
| `drawing` | Early Years, optional. |
| `behind[]` | Up to three rows: learning (area + what the child can do), Mapa Personal link (question + goal), value seen. |
| `question` | Open question for dinner, up to 80 characters. Early Years: a home task instead. |
| `stage_variant` | `early_years` · `global_primary` · `global_secondary` · `dificil` |
| `source_refs[]` | Capture id, syllabus unit, Mapa Personal goal id. Every row can show its source. |

## 5. Drafting pipeline

1. **Capture** (client): audio up to 30 s (`MediaRecorder`, webm/opus or mp4/aac depending on device), optional photo, student id, timestamp. Works offline: queue locally and upload when the connection returns.
2. **Transcribe**: Spanish (Peru). Keep audio private; store transcript with the capture.
3. **Draft** (LLM, structured output). Inputs: transcript, student's stage and grade, current syllabus unit for the section, the student's Mapa Personal goals, the month's Ruta de familias practice. Output JSON: `moment`, `behind[]`, `question`, `flags[]`. The model may rephrase the teacher's words; it may not add facts.
4. **Checks** (deterministic first, model second):
   - *Hecho concreto*: the moment contains an action and a when or a what-with. Empty adjectives ("muy bien", "excelente") without a fact fail.
   - *Aprendizaje vinculado*: at least one `behind` row maps to a syllabus unit or a Mapa Personal goal that exists.
   - *Pregunta abierta*: not answerable with yes/no; refers to the moment.
   - *Otro estudiante*: no name from the section roster other than this student's appears (roster match, then model check for nicknames). Offer a rewrite.
   - *Tema sensible*: health, discipline, family situation, conflict, safety → no draft; route to `dificil` and notify the tutor.
5. **Result**: `listo` if all pass, otherwise `marcado` with a one-line reason and one suggested fix.

The hard-week path never uses step 3. The tutor writes every word; the system only formats.

Evaluation: keep a fixed set of at least 60 transcripts (20 per stage, including weak, cross-named and sensitive cases) with expected flags. Run it on every prompt or model change.

## 6. Review and approval (V08)

- List of the section's Momentos with the three checks and a status.
- Selecting a row shows the family preview.
- Actions per Momento: edit text, accept suggestion, re-record 30 s, mark as hard week, discard.
- Bulk action: "Aprobar los N que pasan". Flagged Momentos are never bulk-approved.
- Approval is recorded with staff id and time. Editing after approval re-opens the checks.
- If the tutor is absent, the coordinator can be delegated for that week.

## 7. Delivery

- Recommended: WhatsApp Business Platform utility template with a link, plus email as fallback. The message carries no content about the child beyond the first name: the content lives behind the link.
- The link opens the PWA with a signed, single-guardian token that starts a session; long-lived session on the device after first verification.
- Both guardians receive their own link. Siblings arrive as separate Momentos in one message.
- Schedule in America/Lima. Retry on failure; fall back to email after two failed attempts; surface failures to the tutor on Monday.
- Opt-in for WhatsApp is recorded per guardian. WhatsApp pricing is per delivered template message (model in force since 1 July 2025); confirm current Peru rates and template approval before launch.

## 8. Family experience

- V01 (Primary), V04 (Early Years), V05 (Secondary), V06 (hard week). Anatomy in the design guide, section 5.
- The shutters over the photo open once per visit.
- Photo: served in private storage through short-lived signed URLs; no download button; not indexed.
- Audio (Early Years): plays inline, with transcript.
- Footer always states who can see the page: "Solo ustedes y su tutora ven esta página."

## 9. Reply (V02)

- Voice up to 60 s or text. Four steps: idle → recording → review → sent.
- The reply goes to the tutor's inbox with its transcript. The tutor acknowledges within the school's 24 h promise.
- A reply can be attached by the tutor to the student's Mapa Personal as family evidence, with the guardian's agreement.
- Replies are never shown to other families or to leadership dashboards in content form (counts only).

## 10. Thread (V03)

- All Momentos of the year, newest first, filterable by the four questions of the Programa de Desarrollo Personal (Ser, Oficio, Carácter, Contribución).
- "Lo que se repite": a pattern across Momentos, proposed by the system and approved by the tutor before families see it.
- Feeds the student-led conference in the IV bimester and the end-of-year "Mi año en Paradise".

## 11. Permissions

- A guardian sees only their own children. A teacher sees only their sections. Enforced in the database (row-level security), not only in the UI.
- From the Mapa Personal, guardians see only what the student chose to share.
- Leadership sees coverage and quality metrics; Momento content only for their own review role.
- Every read of a student's Momento by staff outside the section is logged.

## 12. Data model (sketch)

```sql
students(id, first_name, last_name, stage, grade, section_id, active)
guardians(id, name, phone_e164, email, whatsapp_opt_in_at)
guardian_students(guardian_id, student_id, relationship, verified_by_staff_id, verified_at)
staff(id, name, display_name, role)
sections(id, name, stage, grade, tutor_staff_id, school_year)
consents(id, guardian_id, student_id, kind /* datos | imagen | voz | whatsapp */, version, granted_at, revoked_at)
captures(id, student_id, staff_id, audio_path, photo_path, transcript, observed_on, created_at, week_id)
windows(id, student_id, week_id, stage_variant, status, moment, child_words, child_audio_path, photo_path, drawing_path,
        question, author_staff_id, observed_on, approved_by, approved_at, scheduled_for, delivered_at, opened_at)
window_behind(id, window_id, kind /* aprendizaje | mapa | valor */, label, text, source_ref)
window_flags(id, window_id, check, message, suggestion, resolved_at)
replies(id, window_id, guardian_id, audio_path, transcript, text, created_at, acknowledged_by, acknowledged_at)
weeks(id, school_year, number, starts_on, ends_on, capture_closes_at, send_at)
mapa_goals(id, student_id, question /* ser | oficio | caracter | contribucion */, text, shared_with_family)
syllabus_units(id, section_id, area, bimester, unit, title, outcomes jsonb)
deliveries(id, window_id, guardian_id, channel, status, provider_id, attempted_at)
audit_log(id, actor_id, actor_role, action, entity, entity_id, at)
```

## 13. Edge cases

| Case | Behaviour |
|---|---|
| No moment for a student by Thursday | Nudge to the teacher. If still none on Friday, no Momento is sent and the gap is counted. Never send a filler. |
| Two weeks without a Momento | Flag to the tutor and the coordinator (equity rule). |
| Student absent all week | Mark "sin Momento esta semana: ausente". Family gets nothing automatic. |
| Photo shows other children | Teacher confirms "solo aparece este estudiante o su trabajo" before saving; otherwise the Momento goes without photo. |
| No image consent | Photo capture is disabled for that student. |
| Two households | Each verified guardian receives their own link. |
| Guardian has no WhatsApp | Email; if neither, the tutor sees "sin canal" and the office follows up. |
| Tutor does not approve by 4:00 p. m. | Nothing is sent; Momentos stay for Monday; coordinator sees it. |
| Hard week | No draft, no photo; tutor writes; primary action is a conversation; Psicología is informed when the school's protocol says so. |
| Secondary student declines to share | No Momento that week; tutor may send their one line alone, with the student's knowledge. |
| Holiday week | No cycle; the footer of the previous Momento states the next date. |

## 14. Measures

Coverage (students with a Momento / enrolled, weekly), equity (students with two or more consecutive gaps), teacher time (median seconds per capture, minutes of Friday review), quality (share passing the three checks before edits), family (opened before Monday, replied), thread (Momentos used in the IV-bimester conference). Targets are set after the first four weeks of real data.

## 15. Acceptance criteria for the pilot

1. A teacher records a moment on a mid-range Android phone in under 45 s, online or offline.
2. A draft with checks appears in under 2 minutes for a 30 s capture.
3. A draft naming another student is flagged in every case of the evaluation set.
4. A sensitive capture never produces an automatic draft.
5. A tutor can review and approve a section of 20 in a single sitting.
6. No Momento is delivered without an approval record.
7. A guardian opens the link and sees the Momento in under 3 s on a 4G connection.
8. A guardian cannot open another family's Momento by changing the URL (tested).
9. A reply reaches the tutor with a transcript.
10. All screens pass the design guide checklist and WCAG 2.1 AA.
