# SIEWEB screen register

The inventory of the school's current administration system, screen by screen, as the owner shares it. It feeds the implementation plan for Paradise's own system. Started 24 December 2026. Status: collecting screens (3 so far).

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
| SW-01 | Access | Login | Everyone with an account | Enter the system | partial | improve |
| SW-02 | Intranet | Main frame and Cursos (first page after signing in) | Staff (roles to confirm) | Reach every module; choose a classroom and see its courses | partial | open |
| SW-03 | Communication | Announcement pop-up | Shown on signing in; who sees it to confirm | Promote or announce something to the community | partial | improve |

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
  - `/entrar` opens with two doors: «Familias y estudiantes» and «Equipo del colegio».
  - The first door offers «Soy madre, padre o apoderado» and «Soy estudiante». The second is one staff page; the account's role decides whether it opens Dirección, Coordinación, Docentes or Oficina.
  - The display uses Paradise's own campus photos and stage colours, and changes with the door chosen.
  - The device remembers the last door, never the person.
- **Parameters:** photos per door · help contact · which student grades may sign in · how long a session lasts, by type of user
- **Who may read and change it:** public page. The chosen door never grants access: the role comes from the account, checked on the server, and a wrong door answers the same way for everyone (SECURITY_MODEL §5).
- **Do not carry over:** the promotional claims and partner logos in the image. They conflict with `SCHOOL_CONTENT_RULES.md` (Cambridge claims), and the photo is not shown to be Paradise's campus.
- **Questions for the school:** see Open questions, SW-01

### SW-02 · Main frame and Cursos

Seen behind the pop-up (SW-03), so only partly visible. The side menu was collapsed: its labels are unknown and are not guessed here.

- **Path in SIEWEB:** first page after signing in, module «Intranet»
- **Used by:** the owner's account; what other roles see is to confirm
- **Purpose:** the frame around every module; its first page lists the courses of a classroom
- **Fields:** «Seleccionar salón» (list) · school year (2026, list) · module (Intranet, list)
- **Actions:** menu button · Mensajería · Agenda · Proyectos Académicos · Compromiso 01 · «Reportes de instrumentos» (print) · Ayuda (video or guide, to confirm) · user menu
- **Side menu:** at least 16 entries, icons only, and it scrolls for more
- **Rules and calculations:** none visible
- **Prints or exports:** «Reportes de instrumentos» (assessment instruments, to confirm)
- **In Paradise:** each role has its own menu and home; the teacher's home opens on the week's work and the section is already chosen. Missing: choosing a past school year, and a page of courses per classroom.
- **Enhancement (proposed):** menu entries always show their name; each role sees only its own; the page opens on the person's own sections instead of an empty list; the year is chosen in one place, and a past year is clearly marked and read-only.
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
- **Parameters:** who may publish and to whom · who approves, and their delegate · how long it can run · the most that may be active at once
- **Who may read and change it (proposed):** families read what is addressed to them. Leadership, coordination and office prepare announcements for the school or a stage; a tutor publishes to their own section, as a notice without a pop-up.
- **Decided by the owner (24 Dec 2026):** a school-wide announcement needs approval before it is published.
- **Approval flow (proposed):** draft → awaiting approval → approved → visible on its dates → ended. The approver sees the exact announcement and its audience, and can return it with a comment. Any change after approval needs approval again. Who wrote it and who approved it are recorded.
- **Design note:** DESIGN_GUIDE has no pop-up pattern today; one needs to be added.
- **Questions for the school:** see Open questions, SW-03

## Open questions

- **SW-01** What does the gear icon open?
- **SW-01** Do students sign in to SIEWEB themselves, and from which grade? Today only Global Secondary has student accounts in Familias Paradise.
- **SW-01** Do some staff also have children at the school? They would need to switch between both sides.
- **SW-02** What are the names of the side menu's entries and of the modules in the «Intranet» list?
- **SW-02** What are «Proyectos Académicos» and «Compromiso 01», and are they in use?
- **SW-03** Who approves school-wide announcements, and who covers when that person is away? Proposed: leadership approves, with one named delegate.
- **SW-03** Do announcements to a single stage need approval too? Proposed: yes, by that stage's coordinator or leadership.
- **SW-03** Who publishes them today, and who sees them (families, students, staff)?

## Implementation plan

Written once a module's screens are complete: its scope, data, permissions, screens, enhancements, order and the parallel run against SIEWEB.
