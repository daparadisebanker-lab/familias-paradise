# SIEWEB screen register

The inventory of the school's current administration system, screen by screen, as the owner shares it. It feeds the implementation plan for Paradise's own system. Started 24 December 2026. Status: collecting screens (1 so far).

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

## Open questions

- **SW-01** What does the gear icon open?
- **SW-01** Do students sign in to SIEWEB themselves, and from which grade? Today only Global Secondary has student accounts in Familias Paradise.
- **SW-01** Do some staff also have children at the school? They would need to switch between both sides.

## Implementation plan

Written once a module's screens are complete: its scope, data, permissions, screens, enhancements, order and the parallel run against SIEWEB.
