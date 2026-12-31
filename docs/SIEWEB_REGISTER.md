# SIEWEB screen register

The inventory of the school's current administration system, screen by screen, as the owner shares it. It feeds the implementation plan for Paradise's own system. Started 24 December 2026. Status: batch 1 (SW-01 to SW-07) built on fictional data for the owner to review; collecting the next screens.

SIEWEB stays the official record until the school decides otherwise, module by module (BACKLOG D-01).

## Rules

- **Record only what a screen shows or the owner says.** Anything inferred is marked «to confirm».
- **No real personal data here.** No names, DNI, grades, payments or photos of real people. Screenshots are not committed to the repository; examples use the fictional seed.
- **Replicate the function, not the product.** SIEWEB's design, texts and code are not copied.
- The school's rules still apply (`SCHOOL_CONTENT_RULES.md`, `SECURITY_MODEL.md`): for example, no class ranking for families.

## Register

IDs are `SW-01`, `SW-02`… in order of arrival and never reused.

- **Verdict** (the owner decides): keep · improve · merge · drop · open.
- **Today** (in Familias Paradise): built · partial · missing.

| ID | Module | Screen | Used by | What it is for | Today | Verdict |
|---|---|---|---|---|---|---|
| SW-01 | Access | Login | Everyone with an account | Enter the system | built (batch 1) | improve |
| SW-02 | Intranet | Main frame and Cursos (first page after signing in) | Staff (roles to confirm) | Reach every module; choose a classroom and see its courses | built (menu); courses partial | improve |
| SW-03 | Communication | Announcement pop-up | Shown on signing in; who sees it to confirm | Promote or announce something to the community | built (batch 1) | improve |
| SW-04 | Intranet | Home (Dashboard) | Staff (roles to confirm) | See what is pending and the week's activity | built (batch 1) | improve |
| SW-05 | Intranet | Agenda (calendar) | Staff (roles to confirm) | See dates, bulletins and course contents by month | built (batch 1) | improve |
| SW-06 | Communication | Mensajería (messages) | Staff, students and families (to confirm) | Send and read messages inside the school | built (batch 1) | improve |
| SW-07 | Aula | Horario (timetable) | Staff (others to confirm) | See the weekly timetable of a classroom | built (batch 1) | improve |
| SW-08 | Aula | Silabus (syllabus) | Teachers and coordination (to confirm) | Keep each course's syllabus, by classroom and bimester | built (24 Dec 2026) | improve |
| SW-09 | Aula | Estudiantes (class list) | Tutors and teachers (to confirm) | See a classroom's students and write to them | built, in the profile (24 Dec 2026) | improve |
| SW-10 | Aula | Portafolio (portfolio) | Teachers and coordination (to confirm) | Open a student's work by course | built, in the profile (24 Dec 2026) | improve |
| SW-11 | Publicación | Boletín | Staff who publish | Publish the pop-up of SW-03, with dates | built (batch 1, with SW-03) | merge into SW-03 |
| SW-12 | Estudiante | Datos (student record) | Office (others to confirm) | Keep a student's personal and medical data | built, without the medical part (24 Dec 2026) | improve |
| SW-13 | Estudiante | Datos Familia (family record) | Office (others to confirm) | Keep a family's home, phones and adults | built, in the profile (24 Dec 2026) | merge into the profile (SW-12) |
| SW-14 | Estudiante | Contactos (contacts) | Students (to confirm) | Find a classmate or a teacher and write to them | built, without classmates (24 Dec 2026) | open |
| SW-15 | Estudiante | Calificaciones (grades) | Staff, students and families (to confirm) | See a student's grades by course and bimester | built, in the profile (24 Dec 2026) | improve |
| SW-16 | Estudiante | Estado de cuenta (payments) | Families and office (to confirm) | See what a family paid and open each receipt | missing | improve |

## Menu map

The module «Intranet», as read from its side menu. «▸» has a submenu not opened yet. The list goes on after Matrícula: at least seven more entries, names unknown.

| Entry | Submenu | Registered |
|---|---|---|
| Clase | none visible | SW-02 (Cursos, to confirm) |
| Inicio | none visible | SW-04 |
| Agenda | none visible | SW-05 |
| Mensajería | none visible | SW-06 |
| Aula | Horario · Silabus · Estudiantes · Informes · Clase Grabada · Reportes · Portafolio | SW-07 (Horario), SW-08 (Silabus), SW-09 (Estudiantes), SW-10 (Portafolio) |
| Recuperación Pedagógica ▸ | pending | |
| Publicación | Boletín · Eventos · Galería | SW-11 (Boletín) |
| Estudiante | Datos · Datos Familia · Contactos · Calificaciones · Estado cuenta · Silabus · Horario · Asistencia · Atención médica · Registro Peso talla · D. L. N.° 1476 · Becas | SW-12 (Datos), SW-13 (Datos Familia), SW-14 (Contactos), SW-15 (Calificaciones), SW-16 (Estado de cuenta) |
| Matrícula ▸ | pending | |

## Screen sheets

One per screen, copied from this template.

### SW-00 · Template

- **Path in SIEWEB:** menu › submenu
- **Used by:** role, and how often
- **Purpose:** one sentence
- **Fields:** name · type · required · allowed values
- **Actions:** what each button does
- **Rules and calculations:** scales, deadlines, locks, permissions
- **Prints or exports:** documents and formats
- **Connects to:** other screens (SW-nn)
- **In Paradise:** what exists today, and where this would live
- **Enhancement:** what gets better, and for whom
- **Parameters:** what the school must be able to configure
- **Who may read and change it:** by role
- **Questions for the school**

### SW-01 · Login

- **Path in SIEWEB:** the first page, before signing in
- **Used by:** one form for every user; the screen does not separate families, students and staff
- **Purpose:** enter the system with a user name and a password
- **Fields:** user (text) · password (hidden, with a show/hide control)
- **Actions:** «Ingresar» · «Olvidó su contraseña» · settings (gear icon; what it opens is to confirm)
- **Also shown:** minimum browser versions (Edge 109, Chrome 109, Safari 16.4, Firefox 115, Opera 95) · privacy policy and terms · school website and social links · a large promotional image
- **Rules and calculations:** none visible (lockout, password rules and expiry to confirm)
- **Owner's notes:** the branding is outdated. Wants the new brand, a more interactive display, and an entry that asks who is entering: one side for staff (leadership, coordinators, teachers), one for users (parents, students).
- **In Paradise:** `/entrar` signs in families and staff with a one-time code, no password; `/clase` signs in Global Secondary students with their tutor's code; each person lands on their role's home (`homeFor`). Missing: the choice of who is entering, and a staff entry of its own.
- **Enhancement (proposed):**
  - `/entrar` opens with two doors: «Familias Paradise» (families and students) and «Staff Paradise» (the school's team).
  - The first door offers «Soy madre, padre o apoderado» and «Soy estudiante». The second is one staff page; the account's role decides whether it opens Dirección, Coordinación, Docentes or Oficina.
  - No photos (owner, 24 Dec 2026): the families' door is the white logo on black, the team's the black logo on white. That inversion is the main difference.
  - The device remembers the last door, never the person.
- **Parameters:** help contact · which student grades may sign in · how long a session lasts, by type of user
- **Who may read and change it:** public page. The chosen door never grants access: the role comes from the account, checked on the server, and a wrong door answers the same way for everyone (SECURITY_MODEL §5).
- **Do not carry over:** the promotional claims and partner logos in the image. They conflict with `SCHOOL_CONTENT_RULES.md` (Cambridge claims), and the photo is not shown to be Paradise's campus.
- **Questions for the school:** see Open questions, SW-01

### SW-02 · Main frame and Cursos

Seen behind the pop-up (SW-03), so only partly visible. The side menu's labels come from a later screenshot (SW-07), which shows only its first part.

- **Path in SIEWEB:** first page after signing in, module «Intranet»
- **Used by:** the owner's account; what other roles see is to confirm
- **Purpose:** the frame around every module; its first page lists the courses of a classroom
- **Fields:** «Seleccionar salón» (list) · school year (2026, list) · module (Intranet, list)
- **Actions:** menu button · Mensajería · Agenda · Proyectos Académicos · Compromiso 01 · «Reportes de instrumentos» (print) · Ayuda (video or guide, to confirm) · user menu
- **Side menu:** at least 16 entries; the first nine are known (see «Menu map»). When collapsed it shows icons only.
- **Rules and calculations:** none visible
- **Prints or exports:** «Reportes de instrumentos» (assessment instruments, to confirm)
- **In Paradise:** each role has its own menu and home; the teacher's home opens on the week's work and the section is already chosen. Missing: choosing a past school year, and a page of courses per classroom.
- **Enhancement (proposed):** a collapsible side menu (owner's request, SW-04): open it shows icon and name, grouped by kind of work; collapsed it leaves icons whose name appears on hover or keyboard focus, and it remembers the person's choice; each role sees only its own entries; the page opens on the person's own sections instead of an empty list; the year is chosen in one place, and a past year is clearly marked and read-only.
- **Parameters:** school years and which are closed · modules per role
- **Questions for the school:** see Open questions, SW-02

### SW-03 · Announcement pop-up

- **Path in SIEWEB:** opens over the first page after signing in
- **Used by:** seen from the owner's account; which users receive it is to confirm
- **Purpose:** in this example, promote the 2027 summer workshops (title «VACACIONES», three posters: Inicial, Primaria, Secundaria)
- **Fields:** title · images. The information lives inside the images.
- **Actions:** close. No sign-up or «more information» button is visible.
- **Rules and calculations:** how often it appears, and for how long, to confirm
- **Owner's notes:** keep this possibility and adapt the format. It should also serve general communications to all parents (activities and others), and staff should be able to publish these pop-ups themselves.
- **Connects to:** SW-02 · Mensajería and Agenda (not yet seen)
- **In Paradise:** `school_events` already stores notices for the whole school, a stage, a grade or a section, with permissions by role. Missing: images, start and end of display, an action button, and the pop-up itself.
- **Enhancement (proposed):**
  - Two kinds: **Comunicado** (information) and **Invitación** (an activity or programme to join).
  - Staff fill in a form: title, short text, image, dates, audience and one optional button. They preview it on a phone and a computer before publishing.
  - Each family sees only what concerns its children's stages. A family with children in several stages gets one announcement, not three posters.
  - Shown once per person, one at a time, easy to close. It stays available afterwards in Comunicación.
  - It never covers a child's Momento or a hard-week page, and never appears when the family arrives from the Momento's link.
  - The text is real text, not part of the image, so it can be read on a phone and by a screen reader.
- **Parameters:** who may publish and to whom · leadership's delegate for approvals · how long it can run · the most that may be active at once
- **Who may read and change it (proposed):** families read what is addressed to them. Leadership, coordination and office prepare announcements for the school or a stage; a tutor publishes to their own section, as a notice without a pop-up.
- **Decided by the owner (24 Dec 2026):** a school-wide announcement needs approval before it is published, and leadership gives it.
- **Approval flow (proposed):** draft → awaiting approval → approved → visible on its dates → ended. The approver sees the exact announcement and its audience, and can return it with a comment. Any change after approval needs approval again. Who wrote it and who approved it are recorded.
- **Design note:** DESIGN_GUIDE has no pop-up pattern today; one needs to be added.
- **Questions for the school:** see Open questions, SW-03

### SW-04 · Home (Dashboard)

- **Path in SIEWEB:** Intranet › home icon. Signing in opened Cursos (SW-02), not this page.
- **Used by:** seen from the owner's account; whether each role gets a different one is to confirm
- **Purpose:** show what is pending and the activity of the week
- **Fields:** period (IV Bimestre, list) · a date for each chart
- **Cards (count and link):** Citas, pendientes · Mensajes, no leídos · Boletín, no leídos · Actividades, por revisar · Encuestas, pendientes · Comentarios, no leídos
- **Charts:** «Actividades de la semana» and «Resumen de actividades de la semana», both by realizados, no leídos and pendientes, with zoom and menu controls
- **Lower half (second screenshot):**
  - «10 últimas entregas»: the latest homework handed in, each with the student's photo and full name, classroom, course, activity title, date and time
  - «Eventos del mes»: empty, with a button «Revisar agenda»
  - «Cumpleaños del mes»: students' names and birthdays, with a month list
  - «Asistencia general»: a ring in three colours; no legend visible (cut off)
- **Right side:** an image carousel that this account can edit
- **Rules and calculations:** what each count includes, and whether the period filters the cards, to confirm
- **Owner's notes:** too much noise; the information is not clear; look and use feel outdated. The side bar does not feel premium and should be collapsible. The colour cards communicate little. The right side adds no value. Not a good home page overall. The lower half gives a teacher or coordinator little value: birthdays and lists of students do not belong in this window.
- **Seen on the screen:** six cards of equal weight in six strong colours, four of them at zero; the one large figure (185 activities to review) does not stand out · «Citas» says 0 pending beside a label saying 1 to confirm · two empty charts of the same data take most of the page · nothing says what to do first
- **In Paradise:** the teacher's home («La semana») already orders the work by urgency, and `/direccion` shows the school's week. Missing: appointments, surveys, homework to review, a home for the office, a collapsible menu.
- **Enhancement (proposed):** one home per role, built in the same order:
  1. One sentence with the first thing to do, and its button.
  2. Up to four tiles that matter to that role. A tile at zero moves to a quiet «Al día» line.
  3. Today and the next dates.
  4. A short list of what else is waiting, oldest first.
  - Colour marks the stage or something that needs attention, never decoration.
  - A chart appears only when it answers a question and has data.
  - The carousel goes; its use is covered by announcements (SW-03).
  - The lower half moves to where it is useful: handed-in work to the homework module, as «por revisar» with the oldest first · events to «Today and the next dates» · attendance to its own page, and on the home only as an exception («falta registrar 4.º B») · birthdays to the tutor's own section page, only the ones of the day or week.
  - No photos or full lists of students on a home page.
- **What each role sees first (proposed):** leadership: announcements to approve, sections that need attention, the week's Momentos · coordinator: the stage's pending approvals and sections · teacher: today's attendance, work to review, replies from families · office: requests, family verification, delivery problems
- **Parameters:** tiles per role · when something counts as late
- **Who may read and change it:** each person sees only their own work and their role's counts
- **Confirmed by the owner (24 Dec 2026):** homework is used in SIEWEB. A full replacement therefore needs a homework module (assign, hand in, review, return), which `BENCHMARK.md` had advised against while SIEWEB stayed. Its scope waits for the homework screens.
- **Do not carry over:** the carousel, duplicated charts, one colour per card
- **Questions for the school:** see Open questions, SW-04

### SW-05 · Agenda (calendar)

- **Path in SIEWEB:** Intranet › Agenda, from the side menu's third icon; the top bar also has «Agenda»
- **Used by:** seen from the owner's account; other roles to confirm
- **Purpose:** a month of events, bulletins and course contents
- **Fields:** types, each one expandable: Boletines · Eventos · Contenidos · «Todos los eventos» (Mis Eventos, list) · «Agenda de salón» (Todos, list)
- **Actions:** previous and next month · «Detalle» (switch) · print · «Revisar citas»
- **Rules and calculations:** none visible. In the month shown, only three public holidays appear.
- **Prints or exports:** the calendar (what it includes is to confirm)
- **Connects to:** SW-04 («Eventos del mes», «Revisar agenda») · Citas (not yet seen)
- **Owner's notes:** not polished; it feels like a CRM or a report of activities. It could be useful, but the information should also work as a historical record of what has been happening. Wants it better: more scrollable and more engaging.
- **In Paradise:** the family calendar (`/calendario`) has the week, «Lo que viene», the month with the chosen day and the source of each date. Teachers add dates for their sections in `/docente/avisos`. Missing: a calendar for staff, the past as a record, filters, homework, appointments and printing.
- **Enhancement (proposed):** one calendar with two directions from «Hoy»:
  - **Lo que viene:** a continuous scroll by week. Each date says what it is, for whom and what to do (confirm, prepare, read).
  - **Lo que pasó:** scrolling back gives the school's record. A past activity keeps its notice and can add an approved photo and a line about what happened.
  - The month becomes a small navigator beside the scroll: choosing a day moves the scroll there.
  - Few filters: classroom or child, and type. Each person starts with their own.
  - Empty weeks fold into one line instead of filling the screen.
  - Coordination and leadership also see clashes, for example several evaluations of one classroom on the same day.
- **Parameters:** types of date · public holidays of the year · who may publish each type (same approval as SW-03 for the whole school) · how far back families can see
- **Who may read and change it:** as `school_events` today: families see only their children's dates; tutors add to their own sections; coordination, leadership and office to any audience
- **Decided by the owner (24 Dec 2026):** families see the photos of past activities in the calendar.
- **Photo rules (proposed):** only families the activity was addressed to see its photos · every student who can be recognised has image consent, otherwise the photo is not published · no names or tags · approved by a person before publishing · no download button · if a family withdraws consent, the photo is removed. Preferred photos show the work, the place or the group from a distance. This is separate from the Momento, which never shows another student.
- **Rules to respect:** photos follow each family's image consent, and no activity record names a student to other families. Holidays with a religious name appear as «Feriado nacional» (`SCHOOL_CONTENT_RULES.md`); SIEWEB shows them by name.
- **Questions for the school:** see Open questions, SW-05

### SW-06 · Mensajería (messages)

- **Path in SIEWEB:** Intranet › Mensajería, from the side menu or the top bar
- **Used by:** staff and students appear as sender and recipients; whether families write here is to confirm
- **Purpose:** internal mail, laid out like an e-mail program
- **Fields:** search · filter · recipients, with copies (CC) · subject · body · signature
- **Folders:** Mis mensajes · Enviados · Papelera · Destacados · Carpetas (own) · Grupos (own) · Configuración
- **Actions:** Redactar · Responder · Responder a todos · Reenviar · mark, select, full screen, more options
- **Rules and calculations:** none visible (who may write to whom, read receipts, attachments and deletion to confirm)
- **Seen on the screen:** the open example is a notice that a student's course is at risk, sent shortly before the final exam. Several typefaces are mixed in one view.
- **Owner's notes:** too many typefaces. Usage is unknown, probably low because there is no constant loop between parent, teacher and coordinator. Wants something closer to Slack: invite another person to review a case, and leave a note or message that only certain people can see, out of respect and privacy.
- **Connects to:** SW-04 (Mensajes) · Citas (not yet seen) · grades and homework
- **In Paradise:** `/comunicacion` gives each family one thread per child with Momentos, replies and «leída»; teachers answer in `/docente/respuestas` with a 24-hour promise; a family can ask to talk. Missing: free conversations, inviting people, internal notes, attachments, groups.
- **Enhancement (proposed):** conversations about a child, not e-mails.
  - Each conversation has a child, a topic, its participants and a state: open, waiting for the school, waiting for the family, closed.
  - **Invite:** staff add a coordinator, another teacher or Psicología. The person who invites chooses whether they see the earlier messages. The family always sees who is in the conversation.
  - **Internal notes:** a separate staff side of the same case, with its own colour, label and writing box, so a note cannot be sent to the family by mistake. Each note says who can read it: the whole staff team of the case, or named people.
  - **Requests:** ask a colleague to review something, with a date; it reaches their home (SW-04) until it is done.
  - **Linked records:** attach a homework, a grade or a date instead of describing it.
  - **Early notice:** when a course is at risk, the teacher is prompted to write to the family while there is still time to act, with a plan and a follow-up date.
  - **Loop:** the 24-hour promise applies to every conversation, quiet hours are respected, and a closed case records what was agreed.
  - Group messages to a section are announcements (SW-03), not a chat between families.
- **Parameters:** tutor's delegate · reply time · quiet hours · topics · how long messages are kept
- **Who may read and change it (proposed):** only participants read a conversation; leadership sees counts and late replies, not content, unless invited. Messages are not edited or deleted after sending; a correction is a new message. Internal notes are never readable by families, enforced in the database and tested.
- **Decided by the owner (24 Dec 2026):** a parent starts every conversation with the tutor.
- **How «tutor first» works (proposed):** the parent chooses the child and the topic, and may name a course; the tutor answers or invites that course's teacher, who then replies in the same conversation. If the tutor is away, their delegate receives it. A conversation past its 24 hours is shown to the stage's coordinator. One separate way in reaches the coordinator directly, for a matter about the tutor or a sensitive one.
- **Rules to respect:** counselling and safeguarding matters go to a person, not to a chat. Internal notes state facts, never labels: a family may have the right to request what is stored about its child (legal review, BACKLOG L-01).
- **Questions for the school:** see Open questions, SW-06

### SW-07 · Horario (timetable)

- **Path in SIEWEB:** Intranet › Aula › Horario
- **Used by:** seen from the owner's account; whether families and students see it is to confirm
- **Purpose:** show the weekly timetable of a classroom
- **Fields:** one list at the top (the classroom, to confirm)
- **Seen on the screen:** the timetable is an image, a screenshot of a spreadsheet, with part of its dark background left in. Example «Horario 4 años»: Monday to Friday, eleven rows from 8:10 to 2:10, blocks of 10 to 50 minutes, with snack, two breaks, lunch and exit. Courses are told apart by colour only by that sheet's own code.
- **Actions, rules, prints:** none visible (how an image is uploaded and by whom, to confirm)
- **Owner's notes:** it is a mess. Teachers upload screenshots of their own Excel sheets, each with its own colours and format, because there is no pattern to follow.
- **Connects to:** Silabus · Agenda (SW-05) · attendance · homework
- **In Paradise:** nothing yet. Sections, staff, their sections and the courses of the curriculum exist and are the base for it.
- **Enhancement (proposed):** the timetable becomes data, entered once, and the system draws it the same way for every classroom.
  - **A bell schedule per stage** (start, blocks, breaks, exit), so all classrooms of a stage share the same hours.
  - **Blocks** with a course, a teacher and a room, placed on that grid. The editor warns when a teacher or a room is used twice at the same time, and when a course has fewer or more hours than planned.
  - **One look:** the course name and one icon per area; the stage gives the colour. No colour codes to learn.
  - **Views:** a classroom's week · a teacher's own week across classrooms · «Hoy» for a family, by child, with what comes next · one printable page per classroom.
  - **Changes with a date:** a new version starts on a day and the old one stays as a record; a change for one day (outing, substitution) comes from the calendar.
  - **It feeds the rest:** the class now on the teacher's home, attendance, and homework due on the next class of that course.
- **Parameters:** bell schedule per stage · courses and weekly hours per grade · rooms · how long before a change families are told
- **Who may read and change it (proposed):** one responsible person per stage edits and publishes; teachers read and can ask for a change; families read only their children's
- **Moving the current ones:** the images cannot be imported reliably. Ask for the original Excel sheets, load them once into the common grid and have each tutor confirm theirs.
- **Do not carry over:** images as timetables, a colour code per teacher
- **Questions for the school:** see Open questions, SW-07

### SW-08 · Silabus (syllabus)

- **Path in SIEWEB:** Intranet › Aula › Silabus
- **Used by:** teachers upload; who else reads it is to confirm
- **Purpose:** keep the syllabus files of each course of a classroom
- **Fields:** classroom (list) · year (top bar)
- **Seen on the screen:** one row per course with the teacher's name and a count of files. The example, Nursery 3 años, shows Matemática, Express Myself, Hands On, Plan Lector, Psicomotriz, Exploring, Personal Social and Global Perspectives. Opening a course shows a window with its files, one per bimester.
- **Actions:** open a course · «⋮» on each course and each file (contents to confirm) · «Imprimir reporte»
- **Rules and calculations:** none visible. File names are free text, so the same course reads «silabo», «SILABO 2DO BIMESTRE», «silabo del 3er bimestres», «SILABO IV BIMESTRE»; course names mix capitals and lower case.
- **Owner's notes (24 Dec 2026):** it reads as an inventory of raw material. Each subject needs a personality. Instead of every teacher uploading their own PDF, a place to develop and write the syllabus. A teacher who prepared it elsewhere, with artificial intelligence or not, brings it in as text and the system gives it a good format by itself.
- **Connects to:** Horario (SW-07) · «Contenidos» in the Agenda (SW-05, to confirm) · homework · grades
- **In Paradise:** the base exists. `curriculum_subjects` holds each course by stage and grade with its summary; `curriculum_units` holds units by bimester and is empty, waiting for the 2027 syllabi (BACKLOG E3-03); `/aprendizajes` shows a child's evidence by course.
- **Enhancement (proposed):** the syllabus becomes structured text, written once per course and grade.
  - **A cover for each subject:** its own icon and pattern, and one sentence in the teacher's voice about what the course is for. The stage keeps the colour, so no colour codes to learn.
  - **One shape for all:** four bimesters; in each, its units, what the student will be able to do, how it is assessed and the materials.
  - **Write it here or paste it:** pasted text is sorted into that shape and shown beside the original. The teacher corrects and confirms; nothing is saved as final on its own. What was not found stays empty and marked, never invented.
  - **A state instead of a file count:** each bimester is empty, draft, in review or published, with who and when.
  - **A new year starts from the last one:** copy and adjust; the previous year stays read-only.
  - **It feeds the rest:** the current unit on the teacher's week and in Captura, the link from a Momento to what the course is working on, and «Qué trabajan ahora» for the family, in plain language.
  - **Printable** page per course, in the school's format.
- **Parameters:** required sections by stage · deadline per bimester · who reviews
- **Who may read and change it (proposed):** the course's teacher writes; the stage's coordinator reviews and publishes; other teachers read the published ones; families read only the published ones of their children's courses.
- **Sorting the text (proposed):** fixed rules first (bimester, unit and heading words). An AI step for text the rules cannot sort comes later, once a provider, a budget and the notice to staff exist (BACKLOG D-12, L-03, L-06), with a versioned prompt and its evaluation set. A syllabus holds no student data; the page says not to paste any.
- **Do not carry over:** PDFs as the syllabus, free file names, a count of files as progress. `SCHOOL_CONTENT_RULES.md` applies to what families read.
- **Questions for the school:** see Open questions, SW-08

### SW-09 · Estudiantes (class list)

- **Path in SIEWEB:** Intranet › Aula › Estudiantes
- **Purpose:** list a classroom's students
- **Seen on the screen:** classroom selector, search, select all, a count, and per student a photo or initial, the name and a mail icon. A student cannot be opened.
- **Owner's notes (24 Dec 2026):** what is needed is a more complete profile of each student.
- **In Paradise:** «Mi sección» opens `/docente/estudiante/[studentId]`, the student's year.
- **Enhancement (proposed):** the list opens each child's profile, described in SW-12.
- **Questions for the school:** see Open questions, SW-12

### SW-10 · Portafolio

- **Path in SIEWEB:** Intranet › Aula › Portafolio
- **Purpose:** open a student's work, course by course
- **Fields:** year · classroom · student (three lists)
- **Seen on the screen:** one card per course with a stock illustration, the course and its teacher, an edit icon on each; «Reportes». The inside of a course has not been seen.
- **In Paradise:** `/aprendizajes` data (evidence by course, with who and when) and the subject art of SW-08.
- **Enhancement (proposed):** the portfolio is a part of the student's profile: the evidence of each course, with the course's own mark in place of clip art.
- **Questions for the school:** see Open questions, SW-10

### SW-11 · Boletín

- **Path in SIEWEB:** Intranet › Publicación › Boletín
- **Purpose:** publish the announcement that opens as a pop-up (SW-03)
- **Actions:** «Agregar» · filter · print · «⋮» on each entry (contents to confirm)
- **In Paradise:** `/direccion/comunicados` and `/admin/comunicados` do this, with a preview, an audience, dates and leadership's approval.
- **Not seen yet:** Eventos and Galería, in the same group.

### SW-12 · Datos (student record)

- **Path in SIEWEB:** Intranet › Estudiante › Datos, tabs «Alumno» and «Médico» (Médico not seen)
- **Purpose:** keep a student's personal data
- **Fields:** photo · surnames, names and full name (read only) · birth date\* · sex\* · place of birth\* · document type\* and number\* · religion\* · e-mail (several) · payment responsible\* · lives with\* · enrolment responsible\*. (\* marked required; several stand empty all the same.)
- **Compared with admission** (`paradise-tacna`, `src/content/portal/`):

| Data | SIEWEB | Admission portal |
|---|---|---|
| Names, birth date, document number | yes | Ficha de datos |
| Place of birth | yes | Ficha de datos (optional) |
| Sex | yes | Ficha socioeconómica |
| Payment responsible | a name in a list | Ficha de datos, with document, address and phone |
| Parents: document, birth, address, phones, e-mail | not here (Datos Familia, not seen) | Ficha de datos |
| Previous school | not here | Ficha de datos |
| Home address and reference | not here | Declaración de domicilio, Ficha socioeconómica |
| Siblings at the school | not here | Ficha socioeconómica |
| Image-use authorisation | not here | its own document |
| Lives with · enrolment responsible | yes | not asked in those words |
| Student photo · medical data | yes | not collected |
| Religion | yes, required | not collected |

- **Enhancement (proposed):** the family writes it once, in admission. When the child is admitted, the office reviews and confirms it into the student's record; each year the family confirms or corrects it, and the office accepts the change. Every value shows who gave it and when.
- **Profile (proposed), for SW-09 and SW-12:** who the child is and their section first; then family and contacts, school life (attendance, courses, Momentos, timetable) and, only for those allowed, administration.
- **Who may read it (proposed):** the tutor and teachers, no document numbers, addresses or payment data; the office, identity, family and administration; the family, their own child. Nobody learns from this page that a Bienestar case exists.
- **Do not carry over:** medical data (owner, 24 Dec 2026); religion; the socioeconomic answers and score, which belong to admission; the derived full name; one long form with a single save button; a list of students as the way in.
- **Blocked by:** BACKLOG L-01 to L-05 for any real data. Fictional data until then.
- **Questions for the school:** see Open questions, SW-12

### SW-13 · Datos Familia (family record)

- **Path in SIEWEB:** Intranet › Estudiante › Datos Familia, tabs «Familia», «Madre», «Padre» and «Apoderado» (only «Familia» seen)
- **Purpose:** keep the home and phones of a family
- **Fields («Familia»):** family (a list named by surnames; read only) · address (required) · reference · phone (required) · emergency phone (optional, empty in the example)
- **Compared with admission:** address and reference are in the Declaración de domicilio and the Ficha socioeconómica; each adult's phones, in the Ficha de datos. An emergency contact is not asked for in admission either.
- **In Paradise:** `guardians`, `guardian_contacts` and `guardian_students` (relationship, and a household number for a child with two homes). No address and no emergency contact yet.
- **Enhancement (proposed):** the «Familia» part of the student's profile.
  - The family is its people and homes, not a surname. One home is shared by its siblings; a child may have two.
  - An emergency contact is a person (name, relationship, phone, order of calling), required, and marked when missing.
  - It is asked in admission and confirmed by the family each year.
- **Who may read it (proposed):** the tutor sees whom to call in an emergency; the address stays with the office.
- **Do not carry over:** a family found only by surname; one fixed tab per parent, which leaves empty tabs in many homes.
- **Questions for the school:** see Open questions, SW-13

### SW-14 · Contactos (contacts)

- **Path in SIEWEB:** Intranet › Estudiante › Contactos
- **Purpose:** the people around one student, to write to them
- **Seen on the screen:** student selector, search, tabs «Todos», «Compañeros» and «Profesores», select all with a count, and per person a photo or initial, the name and a mail icon
- **In Paradise:** a family or a teacher opens a conversation in SW-06. Nobody has a list of other people's children.
- **Enhancement (proposed):** in the profile, «Quiénes le acompañan»: the tutor and each course's teacher, each with one button that opens a conversation. No family sees classmates: a page about one child never names another. Staff find classmates in the class list (SW-09).
- **Do not carry over:** a list of every classmate with a photo; writing to everyone at once from a student's page.
- **Questions for the school:** see Open questions, SW-14

### SW-15 · Calificaciones (grades)

- **Path in SIEWEB:** Intranet › Estudiante › Calificaciones
- **Purpose:** a student's grades by course and bimester
- **Fields:** student · classroom (read only) · year
- **Seen on the screen:** a list of official areas with their courses under them (Matemáticas: Aritmética/Álgebra and Geometría/Trigonometría; Ciencias Sociales: Business; Ciencia y Tecnología: Física, Química, Biología), a «+» on each; a chart with three views; «Conducta / Inasistencias» with observations, unjustified absences and lateness; «Imprimir» and «Configuración» (contents to confirm).
- **Scale:** AD · A · B · C, and «Sin nota»
- **Problems:** the chart joins one course to the next with a curve, so its shape means nothing and it dips between levels nobody gave. The four bimesters cover each other. The list shows no grade until «+» is opened. The chart's course names are codes that do not match the list.
- **In Paradise:** `learning_results` (one level per student, course and bimester, with a sentence for the family and who recorded it) and `learning_evidence`. The scale, AD · A · B · C in every grade for 2027, is confirmed by the owner (`src/lib/academics/scale.ts`).
- **Enhancement (proposed):** the «Cursos» part of the profile. One row per course with its four bimesters side by side, so progress reads along the row. Each level comes with its meaning in words, the teacher's sentence and the evidence behind it. A bimester without a grade says so. Attendance keeps its own part.
- **Who may read it (proposed):** the family, their own child, once published; the teacher, their courses; the tutor, the whole section; coordination and leadership, their stages.
- **Do not carry over:** curves between courses, averages, comparison with other students, percentages.
- **Questions for the school:** see Open questions, SW-15

### SW-16 · Estado de cuenta (payments)

- **Path in SIEWEB:** Intranet › Estudiante › Estado cuenta, tabs «Reporte por número de pago» and «Reporte por saldo» (only the first seen)
- **Purpose:** what a student's family has been charged and paid, with its receipts
- **Fields:** student · from and to dates · search
- **Seen on the screen:** one row per receipt with document number, date, concept (enrolment, then one monthly fee per month), currency, amount, discount, late charge and total; two icons open the electronic receipt as PDF and as its data file. The receipt names the payer with their document and address, and the student. «Imprimir» and a «⋮» button (contents to confirm).
- **Problems:** the first question of a family, «¿debo algo?», is in the second tab. Eight columns, two of them usually zero, do not fit a phone.
- **In Paradise:** nothing. Receipts are issued elsewhere and must stay valid with the tax authority.
- **Enhancement (proposed, revised 31 Dec 2026):**
  - The family's page opens with one sentence: up to date, or what is due and when. Then the year, one line per month, with its receipt. Discount and late charge show only when there is one.
  - The account is ours and the receipt comes from an issuer behind a port. Whether the school issues its own to SUNAT is decision D-19 (`PAYMENTS.md`).
  - Reminders in plain words, to the person who pays, never through the child.
- **Who may read it (proposed):** the payment responsible and the office. Not teachers, tutors or students; whether the other parent may is a question for the school.
- **Do not carry over:** the payer's document and address on screen.
- **Blocked by:** legal L-01 to L-05, and a way to read the billing data.
- **Questions for the school:** see Open questions, SW-16

### Not carried over (owner, 24 Dec 2026)

These entries of «Estudiante» will not be built: the «Médico» tab of Datos (SW-12), Atención médica, Registro Peso talla, D. L. N.° 1476 and Becas. The student's profile has no health part and stores no medical data. The emergency contact (SW-13) stays: it is a person to call, not health data.

## Open questions

- **SW-01** What does the gear icon open?
- **SW-01** Do students sign in to SIEWEB themselves, and from which grade? Today only Global Secondary has student accounts in Familias Paradise.
- **SW-01** Do some staff also have children at the school? They would need to switch between both sides.
- **SW-02** What are the side menu's entries after Matrícula, and the modules in the «Intranet» list?
- **SW-02** What are «Proyectos Académicos» and «Compromiso 01», and are they in use?
- **SW-03** Who approves school-wide announcements when leadership is away? Proposed: one named delegate.
- **SW-03** Do announcements to a single stage need approval too? Proposed: yes, by that stage's coordinator or leadership.
- **SW-03** Who publishes them today, and who sees them (families, students, staff)?
- **SW-04** Is this the home of teachers, of coordinators, or the same for all? The latest submissions span several classrooms and courses.
- **SW-04** Homework: which stages and grades use it, who hands it in (the student or the family), and in what form (file, photo, text, on paper)?
- **SW-04** Does homework count towards the grade?
- **SW-04** Who books «Citas», with whom, and who confirms them?
- **SW-04** What is «Boletín» here: a newsletter or the report card?
- **SW-04** Who uses «Encuestas», and for what?
- **SW-04** Are classrooms officially named «Stage 8 "U"»? Familias Paradise uses names such as «4.º B».
- **SW-05** What are «Contenidos» in the Agenda: the topics of each course, by date?
- **SW-05** Who approves an activity's photos before families see them? Proposed: the section's tutor for a section, leadership for the whole school.
- **SW-05** Does the image consent families sign today cover group photos shown to other families? To settle in the legal review (BACKLOG L-02, D-04).
- **SW-06** May a course teacher write to a family directly, or also through the tutor? Proposed: directly, with the tutor included automatically.
- **SW-06** Do families use Mensajería today, or do they use WhatsApp? Can SIEWEB give the number of messages per month?
- **SW-06** Do students write and receive messages themselves, and may their parents read them?
- **SW-07** Who should own the timetable of each stage: its coordinator, or the office?
- **SW-07** Do all classrooms of a stage share the same hours and breaks?
- **SW-07** Do families and students see the timetable in SIEWEB today?
- **SW-08** Is there an official syllabus format? One real example per stage, without personal data, would set the sections.
- **SW-08** Is a syllabus shared by every section of a grade, or does each teacher write their own? Proposed: shared by the grade.
- **SW-08** Who reviews it before it counts? Proposed: the stage's coordinator.
- **SW-08** Do families see it today? Proposed: yes, the published version, in a shorter reading.
- **SW-08** What does «Imprimir reporte» print?
- **SW-10** What is inside a course, and do families see it?
- **SW-12** Does anything official require the religion field?
- **SW-12** Is «Responsable de matrícula» ever a different person from the payment responsible?
- **SW-13** How are two homes of one child kept today, and who counts as «Apoderado»?
- **SW-13** Who is called first in an emergency today, and where is that written?
- **SW-14** Do students write to each other through SIEWEB today, and should the school offer that at all?
- **SW-15** How is an area's grade obtained from its courses (Física, Química and Biología into Ciencia y Tecnología)?
- **SW-15** What opens with «+», what do «Configuración» and «Imprimir» do, and when do families see a grade?
- **SW-16** Which system issues the receipts: SIEWEB itself or a provider behind it? Can it export or be read by another system?
- **SW-16** Do families pay online today, or at Caja and the bank? How does a payment reach SIEWEB?
- **SW-16** Which parent may see the account when they live apart?
- **SW-12** Who may correct a student's data today, and does the family ever review it?

## Implementation plan

Written by batch. Each batch is built on fictional data, reviewed by the owner on screen, and only then compared with SIEWEB in parallel. Nothing here replaces SIEWEB until the school decides it (BACKLOG D-01) and the legal review closes (L-01 to L-05).

### Batch 1 · SW-01 to SW-07

| Screen | What changes against SIEWEB | Where it lives | Left for later |
|---|---|---|---|
| SW-01 Login | Two doors, one for families and students and one for the school's team; no passwords; the browser remembers the door | `/entrar`, `/entrar/familias`, `/entrar/colegio` | Someone who is both staff and parent switching sides |
| SW-02 Frame | Menu grouped by kind of work, folds to icons, the choice is remembered. On a phone, every module is an icon on the home and under «Más»; families get a dock of five places | Every staff and family page | Courses by classroom; entries of modules not seen yet |
| SW-03 Pop-up | Written with a live preview, approved by leadership word for word, for the school, a stage or a grade, with dates; seen once, then kept | `/direccion/comunicados`, `/admin/comunicados` → Inicio, `/comunicacion` | A named delegate; approval by stage |
| SW-04 Home | The first job and its button; panels only for what is pending; one line for the rest; on a phone, tiles two by two. Families get «Hoy». Birthdays, enrolled candidates and the carousel are gone | `/docente`, `/` | Homework to review, once its screens arrive |
| SW-05 Agenda | What comes, the days with more than one thing, and what happened month by month, with the child's own Momentos | `/docente/agenda`, `/calendario` | Photos of an event (consent and approval to decide) |
| SW-06 Messages | One conversation per matter with a 24-hour promise; colleagues invited with or without the history; internal notes to the team or to one person; reviews asked and answered | `/docente/mensajes`, `/comunicacion` | Attached records, WhatsApp or e-mail notice, leadership in a case, the notice to the tutor of a course at risk |
| SW-07 Timetable | One format; a draft per section, clashes with other sections marked and impossible to publish, hours against the curriculum | `/docente/horario`, `/horario` | Changes for one day; the student's page; loading the current Excel files |

### How the data is synchronised

A record is written once, by one person, in one place. Everyone else reads that same row, filtered by the database for who they are; nothing is copied between portals. When it changes, the database adds a line to the change feed (what kind, never the content) and every open page that shows that kind refreshes itself and marks what is new.

| Written once | By | Read by the family | Read by the school | Change kind |
|---|---|---|---|---|
| Announcement | Coordination, leadership or office; approved by leadership | Pop-up on Inicio, Comunicación, «Lo que pasó» | Comunicados, agenda | `comunicado`; `comunicado_interno` before approval |
| Message | A family or a teacher | Comunicación, «Hoy» when it waits for them | Mensajes, first job of the week when it waits for the school | `mensaje` |
| Internal note or review | Whoever is in the case | Nothing: not the note, nor that it exists | The team's panel; a review reaches the person's home | `mensaje` for a note, which the family cannot read; `caso` when someone joins or leaves |
| Timetable | The stage's coordinator | Horario, «Hoy» (now and next, per child) | The teacher's own week, across sections and stages | `horario` |
| Date or notice | The tutor or teacher | Calendario, Comunicación, «Hoy» | Agenda, avisos, the week | `evento` |
| Momento | The tutor, approved | Inicio, the child's thread, «Lo que pasó» | The week, the telar | `ventana_entregada` |

### Rules set as defaults, for the owner to confirm

- Leadership approves every announcement, also one for a single stage.
- A family's message goes to the tutor first; the tutor decides whom to invite.
- The family sees the names of everyone in the conversation, including Psychology.
- Leadership is not in a conversation unless a later rule adds it.
- The coordinator of each stage owns its timetables.
- Teachers see the whole school's dates in the agenda.

### Batch 2 · in registration

SW-08 Syllabus is built, with the Coordinación and Bienestar homes (24 Dec 2026); its open questions run on the proposed defaults until the school confirms them. SW-09, SW-10 and SW-12 to SW-15 are built as one piece of work, the student's profile (24 Dec 2026), described below. SW-11 is covered by SW-03. SW-16 comes after it, once the billing source is known.

#### The student's profile, as built

- **Where:** staff, `/perfil` (class list) and `/perfil/[studentId]`; the office also `/perfil/[studentId]/[parte]` and `/admin/datos`; families, `/ficha/[studentId]`, from «Cuenta» and from «Hoy» when something is missing.
- **Four parts, each with its own readers** (`profile_records`, migration 1007; SECURITY_MODEL §3): identity, home, whom to call, who pays. A part accepts only its own fields, so health, religion or socioeconomic data cannot be stored.
- **The family gives, the office accepts.** A correction waits in «Datos por revisar» while the value before stays in use. The office accepts it or returns it with a note. What stood before stays as history, with who gave it and when. Siblings can be corrected at once and are decided once.
- **«Sigue igual»:** each school year the family confirms each part with one button.
- **Whom to call** is an ordered list of one to four people. The tutor, the stage's coordinator and leadership read it, also while the office has not reviewed it yet. A missing one is marked in the class list.
- **Two homes** of one child never read each other's address or contacts.
- **Defaults to confirm:** who reads each part; the yearly confirmation; that the person who pays is set by the office and read only by that person; that coordination and leadership do not read grades or attendance here.
- **Not built:** printing, a photo of the student, a student's own view of the profile, loading the values from admission.

### Next

The rest of the side menu below Matrícula, then homework, grades and report cards, in the order the owner shares them. Homework is in use, so it is the first candidate for batch 2: it completes the home (SW-04), the timetable (SW-07) and the conversation about a course (SW-06).
