# Delivery — how a window reaches a family (E5)

Owner: Delivery + Guardian Access workstream. Code: `src/lib/delivery/`, `src/app/(acceso)/`,
`src/app/api/webhooks/whatsapp/`, migration `0500_delivery.sql`. Tests: `tests/delivery/`,
`tests/rls/delivery.test.ts`.

## 1. The flow

```
tutor approves ──► window 'aprobado' ──(send_at reached)──► 'programado'
                                                            │
  job entregar-ventanas (every 5 min, runJob, advisory lock)│
    plan:  one delivery_messages row per (guardian, week, channel, attempt),
           siblings grouped; one deliveries row per (window, guardian, channel, attempt)
    send:  claim pendiente→enviando (conditional UPDATE) → tx: lock windows,
           re-check approval → Messenger.send → aceptado; window → 'entregado'
    fail:  retryable → next attempt after 5 / 20 / 60 min
           WhatsApp failed twice (or non-retryable) → e-mail, attempt 1
           e-mail failed three times → fallido, shown to tutor and office
    receipts (webhook): aceptado → entregado / fallido
```

- **Approval gate.** The job delivers only windows whose approval matches their current content.
  It re-checks the gate inside the send transaction (with the window rows locked). An edit after
  approval moves the window back to `borrador` (foundation trigger), and its pending message is
  `cancelado`. The database refuses a delivery row for an unscheduled window
  (`delivery_not_scheduled`) and a WhatsApp delivery without opt-in (`consent_required`).
- **Late approvals.** The job promotes only windows approved at or before the week's `send_at`.
  A window approved later stays `aprobado` until the review area schedules it (to
  `programado`); the next run then sends it. Unapproved windows stay for Monday: the job never
  sends them.
- **Holiday weeks** (`weeks.is_holiday`): nothing is planned or sent.
- **At most once.** Every message has a unique idempotency key
  (`ventana:<week>:<guardian>:r<round>:<channel>:<attempt>`), passed to the provider (WhatsApp
  `biz_opaque_callback_data`, e-mail `Idempotency-Key`). A message is claimed before the call. If
  the outcome is unknown (timeout, cut connection, a 200 without an id, or a failure after the
  provider accepted it), the message becomes `incierto` and is **never re-sent**. A message stuck
  in `enviando` for more than 10 minutes also becomes `incierto`. Tutors and the office see both.
  A duplicate WhatsApp is worse than a late one; the office can re-send a link by hand.
- **Idempotent runs.** The cron key is the Lima five-minute slot; `runJob` records it in
  `job_runs`, so a retried or doubled cron call does the work once. Planning is serialised with
  an advisory lock; sends are claimed row by row. Concurrency was tested with three parallel
  runs on PGlite (which serialises transactions); it was not tested against Postgres with
  several connections.
- **Batching.** Up to 150 messages per run and a 45 s budget; the rest go in the next run.
- **Channels.** WhatsApp when the guardian opted in and has a phone; otherwise e-mail. A
  guardian may prefer e-mail (`notification_preferences.preferred_channel`). A verified guardian
  with neither is "sin canal": no message, the delivery is `fallido` and the office sees it.
- **Quiet hours (E5-07).** Default 21:00–07:00 Lima; a guardian may set their own. A message due
  inside quiet hours waits until they end. Friday 4:00 p. m. is outside the default.

## 2. Seams for other areas

| What | Where | For |
| --- | --- | --- |
| `app.delivery_issues(week)` / `deliveryIssues(actor, weekId)`, `recentDeliveryIssues(actor, now)` (the two latest started weeks, with `weekNumber`) | `0500_delivery.sql`, `src/lib/delivery/issues.ts` | The one definition of a delivery problem (`app.delivery_issues_in`). Columns: `window_id`, `student_id`, `student_first_name`, `section_name`, `guardian_id`, `guardian_name`, `issue`, `channel`, `attempts`, `error_code`, `since`. Kinds: `sin_autorizacion` (no `datos` consent: never sent until the family answers), `sin_canal` (no authorised WhatsApp and no e-mail; shown from approval on so the office can fix it before Friday), `fallido`, `incierto` (never re-sent automatically), `reintentando` (a retry or the e-mail fallback is waiting after a failed attempt). Readers: the tutor's panel (own section), `/admin/envios` and the office's Pendientes (school). Copy: `DELIVERY_ISSUE_COPY`. |
| `app.delivery_issue_counts(week)` | `0500_delivery.sql` | `/direccion` attention lines: `(section_name, issue, n)` only, for coordination, leadership and the office. |
| `getNotificationPreferences` / `setNotificationPreferences` | `src/lib/delivery/preferences.ts` | The `/cuenta` settings screen (Account area). Guardian only; zod-validated. |
| `markWindowOpened(actor, windowId)` | `src/lib/delivery/access.ts` | E5-06: first open only, via `app.mark_window_opened`. The link page calls it; the window page may call it too (idempotent). |
| `insertAccessLink(tx, …)` | `src/lib/auth/links.ts` | Any area that needs to issue a personal link inside its own transaction. |
| `deliveries.message_id`, `delivery_messages` | `0500_delivery.sql` | Read-only for reports. No grants to `authenticated`: read through `delivery_issues`. |
| Window statuses | — | The job moves `aprobado → programado → entregado` (or `fallido` when no guardian can be reached). Review may schedule windows itself; the job accepts both. |

## 3. Messages (E5-05)

Rules: es-PE, «usted», no exclamation marks, no emoji. **Nothing about the child beyond the
first name**: the content lives behind the link. No images (a blocked image hides nothing).
E-mails are letter-like tables with inline styles, `color-scheme: light dark` and dark-mode
overrides, a preheader, and a plain-text part. Source of truth: `src/lib/delivery/messages.ts`.
`/dev/outbox` (demo mode) shows each message as a family would see it.

### WhatsApp templates to submit in WhatsApp Manager

Language: Spanish (`es`, set by `WHATSAPP_TEMPLATE_LANGUAGE`; confirm whether `es` or `es_PE`
is the code on the account). Footer on the utility templates:
«Paradise International College · Tacna». The button is a URL button with a dynamic suffix:
`https://<host>/e/{{1}}`, where `{{1}}` is the link token.

**`ventana_semana`** — Utility. Variables: {{1}} guardian first name, {{2}} child's first name,
{{3}} expiry date («viernes 4 de junio»). Button: «Ver el Momento».

> Hola, {{1}}. Ya está listo el Momento de la semana de {{2}}. Véalo con el botón de abajo. El enlace es personal: no lo reenvíe. Vence el {{3}}. Este chat no recibe respuestas; puede responder desde el Momento.

**`ventanas_semana`** — Utility (siblings). {{2}} is the list of first names («Valentina, Mateo y Thiago»). Button: «Ver los Momentos».

> Hola, {{1}}. Ya están listos los Momentos de la semana de {{2}}, uno para cada uno. Véalos con el botón de abajo. El enlace es personal: no lo reenvíe. Vence el {{3}}. Este chat no recibe respuestas; puede responder desde cada Momento.

**`enlace_nuevo`** — Utility (re-sent link). {{1}} first name, {{2}} expiry date. Button: «Entrar».

> Hola, {{1}}. Aquí tiene un enlace nuevo para entrar a Familias Paradise. Es personal: no lo reenvíe. Vence el {{2}}. Si usted no lo pidió, puede ignorar este mensaje.

**`codigo_acceso`** — Authentication, with a copy-code button. Meta fixes this text (it is in
«tú» and cannot be edited); `{{1}}` code, expiry in minutes. Confirm the exact Spanish rendering
in WhatsApp Manager.

E-mail versions of the same three messages: subjects «El Momento de la semana de Valentina» /
«Los Momentos de la semana de …», «Su enlace nuevo para Familias Paradise», «Su código para
entrar a Familias Paradise».

### Templates changed by the «Momento» rename (Meta re-approval needed)

On 11 Dec 2026 «Ventana de la semana» became «Momento de la semana» (DESIGN_GUIDE «El nombre»).
The template **names** stay (`ventana_semana`, `ventanas_semana`: they are identifiers), but
their body and button text changed, so both must be **edited and re-submitted in WhatsApp
Manager** before the first real Friday. Until Meta approves the edit, a send with the new text
fails with a template mismatch; the code already sends the new wording.

| Template | What changed | Re-approval |
| --- | --- | --- |
| `ventana_semana` | Body («Ya está listo el Momento… Véalo… desde el Momento») and button («Ver el Momento») | Yes |
| `ventanas_semana` | Body («Ya están listos los Momentos… uno para cada uno. Véalos… desde cada Momento») and button («Ver los Momentos») | Yes |
| `enlace_nuevo` | Unchanged | No |
| `codigo_acceso` | Unchanged (Meta's fixed text) | No |

E-mails need no approval but changed too: `ventana_lista` (subject, preheader, eyebrow,
headline, lines, button «Ver el Momento» / «Ver los Momentos»), `recordatorio_captura` (last
line), `informe_direccion` (preheader and lines) and `aviso_semana_dificil` (subject, headline,
lines). The sign-in page behind the link (`/e/[token]`) says «Ver el Momento» / «Ver los
Momentos».

### Staff notices (e-mail only)

`STAFF_EMAIL_TEMPLATES` in `src/lib/ports/messenger.ts`; the Messenger refuses them on WhatsApp
(`templateAllowsChannel`). Rendered by the same `renderEmail` as the family messages, so the
outbox shows them too. None carries a family's words or a child's content: only counts and a link.

| Template | Sent by | Variables |
| --- | --- | --- |
| `recordatorio_captura` | `recordatorio-jueves` (Capture), Thursday, to a tutor with windows still empty | `section`, `count`, `url` |
| `respuesta_pendiente` | `recordatorio-respuestas` (Replies), hourly, replies close to the 24 h promise | `count`, `url` |
| `informe_direccion` | `informe-direccion` (Insights), Monday, to coordination and leadership | `week`, `coverage`, `opened`, `replied`, `equity`, `url` |
| `aviso_semana_dificil` | Drafting, when a capture goes to the hard-week path; to the section tutor | `url` |

## 4. Signed links (E5-04, E6-09)

- One link per guardian per week (siblings share it). It lands on the window, or on `/` when
  there are several. Life: 7 days. One use: the press spends it and starts a long-lived device
  session.
- **GET never spends the link.** Chat and mail apps fetch URLs for previews. The page shows only
  the product (no name, no child) until the guardian presses «Ver el Momento» (a POST).
  `noindex`, no Open Graph, no images, one small client island.
- Already signed in as that guardian: straight in. Signed in as someone else: refused («Este
  enlace no es para esta cuenta.»); a link never switches person.
- Expired or used: one tap re-sends a new link to the channel on file (never to an address typed
  on the page), at most 3 per guardian per 24 h. Invalid: «Entrar con un código». Not verified:
  the office must confirm the link first (E1-06).

## 5. Environment and adapters

`MESSENGER=fixture` (default) writes to the `outbox` table; nothing leaves the machine.
`MESSENGER=live` uses the real adapters:

| Variable | Use |
| --- | --- |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` | Cloud API sender and system-user token |
| `WHATSAPP_API_VERSION` | Graph API version (default `v23.0`; confirm current) |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Template language code (default `es`) |
| `WHATSAPP_APP_SECRET` | Verifies `X-Hub-Signature-256` on the webhook |
| `WHATSAPP_VERIFY_TOKEN` | Webhook subscription handshake |
| `EMAIL_PROVIDER` | `resend` (the only mapping so far; another HTTP API needs a small mapping in `adapters/email.ts`) |
| `EMAIL_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | E-mail sending |

**UNVERIFIED.** The adapters (`src/lib/delivery/adapters/`) were written from memory of the
providers' public APIs; their documentation was unreachable from the build environment. They are
covered by contract tests against mocked HTTP only and **have never run against a live
service**. Before going live: check request and response shapes, error codes treated as
retryable, the API version, the template language code, and the webhook payload, in a test
account, with fictional data.

Webhook: `POST /api/webhooks/whatsapp` (status receipts only; inbound messages are ignored, the
template tells families the chat does not take replies). `GET` answers the subscription
handshake. 404 when not configured, 401 on a bad signature, 413 over 256 KB, 500 on a storage
error so the provider retries.

## 6. Cron (Vercel, UTC; Lima is UTC−5 all year)

`crons.json` schedules every job in `JOBS` (`src/lib/jobs/index.ts`, where each job carries
the same schedule in a comment); `tests/lib/job-schedule.test.ts` fails if the three disagree.

| Path | Schedule (UTC) | Lima | Owner and what it does |
| --- | --- | --- | --- |
| `/api/cron/entregar-ventanas` | `*/5 * * * *` | every 5 minutes | Delivery (E5-02). Does nothing until a week's `send_at` (Fri 16:00) has passed; then sends, retries and falls back. Key: the five-minute slot. |
| `/api/cron/redactar-capturas` | `*/5 * * * *` | every 5 minutes | Drafting (E3-02/E3-05). Sweep: drafts captures the upload's `after()` hook missed, checks student-written windows, resolves open «revisar» requests. Key: the Lima minute. |
| `/api/cron/recordatorio-jueves` | `0 14 * * 4` | Thu 9:00 a. m. | Capture (E2-08). One reminder per tutor whose section still has windows without a moment. Key: the Lima date. |
| `/api/cron/recordatorio-respuestas` | `7 * * * *` | hourly at :07 | Replies (E7-04). Reminds a tutor of family replies near the 24 h promise. Key: the Lima hour. |
| `/api/cron/informe-direccion` | `0 12 * * 1` | Mon 7:00 a. m. | Insights (E12-04). Counts-only summary of last week to leadership and coordination. Key: the week. |
| `/api/cron/retencion-audio` | `17 8 * * *` | daily 3:17 a. m. | Account and admin (D-10). Capture-audio retention; `simulacion` (counts only) until the office records counsel's confirmation and sets `activo`. Key: the Lima date. |
| `/api/cron/retencion-admision` | `27 8 * * *` | daily 3:27 a. m. | Admission (E13-01). Deletes a visiting family's invitation and first Momento on the day its page announced: 90 days after the visit. Counts only. Key: the Lima date. |

A five-minute schedule needs a Vercel plan that allows it: the Hobby plan limits cron frequency
to once a day, and the demo project is on Hobby, so the list lives in `crons.json` and
`vercel.json` schedules nothing. On the school's paid plan, move the list into `vercel.json` as
`crons` (and point the test at it). Every call carries
`Authorization: Bearer $CRON_SECRET`. In demo mode `/dev` runs any job on demand, at the demo time
of that browser, through the same `runJob` and idempotency key.

## 7. E5-01 operations checklist (before the first real Friday)

1. Meta Business portfolio for the school; business verification.
2. WhatsApp Business Account and a dedicated number not used in the WhatsApp app.
3. Display name approved («Paradise International College» or as the school decides).
4. Submit the four templates in §3, with sample values from the fictional seed; wait for approval. `ventana_semana` and `ventanas_semana` carry the «Momento» wording (§3).
5. System user with a permanent token; store it as `WHATSAPP_ACCESS_TOKEN` in Vercel (production only).
6. App webhook: callback `https://<host>/api/webhooks/whatsapp`, verify token, subscribe to `messages` (for statuses).
7. Payment method on the WhatsApp Business Account.
8. E-mail: verified sending domain (SPF, DKIM, DMARC), `EMAIL_FROM` on that domain, reply-to the office.
9. A test send to staff phones and inboxes (dark mode on, images off) with fictional data.
10. Legal review closed (BACKLOG L-01 to L-05) before any real family data; WhatsApp opt-in recorded per guardian.

## 8. Costs to confirm (no figures here)

- WhatsApp Cloud API pricing is per message and by category (utility, authentication) and by the
  recipient's country; Meta has changed its model before. Confirm the current price list for Peru
  for utility and authentication templates, and whether utility messages inside an open
  customer-service window are free.
- Weekly volume is about one message per verified guardian, plus retries, fallbacks, re-sent
  links and sign-in codes.
- E-mail provider: monthly allowance and price per thousand on the chosen plan.
- Vercel: the cron frequency above and function invocations (one every five minutes).
