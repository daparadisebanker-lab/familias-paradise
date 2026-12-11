# Familias Paradise — Product Brief

## The school
Paradise International College, Tacna, Peru. About 400 students in three stages: Early Years, Global Primary, Global Secondary. Classes of 15–20. Public site: paradise-tacna.vercel.app (Next.js, TypeScript, Tailwind, Sanity, Supabase, Vercel). Current official platform for families: SIEWEB (grades, attendance, notices).

## The problem
Students are the direct users of the school, but parents are the ones who judge its value, and most of what the school does for a child is invisible to them. They see grades and notices. They do not see the Tuesday their daughter explained a graph to the class. The goal is a technology layer that makes the school's attention to each child visible, useful and personal, beyond academics.

## The belief
The digital experience is part of the educational service, not marketing around it. It must show the same professionalism, coherence and care as the classroom.

## The ecosystem
One shared core, eight views.

**Core:** each child's living profile, one family account, and Asistente Paradise.

**Views about the child:** Bienestar · Aprendizajes · Mapa Personal · Futuro (Paradise Ascend).
**Views for the family:** Comunicación · Resumen del bimestre · Ruta de familias · Comunidad.

Families call the eight views **espacios**, never «herramientas». Inicio opens one door per child; inside each child's world (`/espacios/[id]`) they are eight panels (one live sentence each, from the school's records, with its date and source), and each opens its own page; the design rules are in `docs/DESIGN_GUIDE.md`, «Espacios y paneles».

**What feeds it:** teachers (30 seconds of voice per student per week), the official record (SIEWEB), students (their goals and their words), families (their replies).

**The heartbeat:** the weekly Momento, «Momento de la semana» (called «Ventana de la semana» until 11 Dec 2026; see `docs/DESIGN_GUIDE.md`, «El nombre»). Every Friday at 4:00 p. m. each family receives one real moment of their child's week. It is the first module to build because it creates the data everything else needs, and because it is the part families will feel first.

## Programme language to use exactly
- Stages: Early Years, Global Primary, Global Secondary.
- Currículo Internacional Paradise. Programa de Desarrollo Personal Paradise with four questions: Ser, Oficio, Carácter, Contribución. Values: Unión, Democracia, Confianza.
- Mapa Personal ("Mi camino" in Early Years). Character described as *en inicio / en desarrollo / consolidado*.
- Student-led conference in the IV bimester. Ruta de familias: home practices for families.
- Paradise Ascend for 3.º–5.º of secondary: Explora, Compara, Decide y postula.

## Claims the product must never make
- Paradise is not a Cambridge-registered school and not an IB school. Cambridge English exams are optional and run through an external authorised centre.
- No statistics, rankings or outcomes that the school has not published.

## Rules agreed for the product
1. The assistant answers only from what the school recorded and cites the source. No data → it says so and passes the question to the tutor (24 h).
2. Sensitive topics and hard news go to a person (tutor or Psicología). The product never counsels.
3. Each guardian sees only their own children. Consent is recorded.
4. From the Mapa Personal, families and the assistant see only what the student chooses to share.
5. A Momento never mentions another student.
6. Nothing reaches a family without the tutor's approval. Hard news is never an automatic draft.
7. No religion in any text. Values are universal principles.
8. Never use the name of the school director in any output. Do not use real teacher names in samples.
9. All names, dates and figures in the designs are fictional sample data.

## Users
- **Guardians:** mostly on Android phones, WhatsApp as the default channel, Spanish, a wide range of digital confidence.
- **Teachers and tutors:** little spare time; capture must be one hand, thirty seconds.
- **Students:** authors of their own story from Primary upward.
- **Leadership:** needs to see coverage, equity and quality, and what families ask.

## What success looks like
Every child is seen every week; teachers spend seconds, not hours; families talk with their children about something real; the year's Momentos become the evidence for the student-led conference.

## Where the designs are
- Design canvas (wireframes of the whole ecosystem and the hi-fi weekly Momento, then still called «ventana»): https://claude.ai/artifact/HYRJsuj39A32YnzS6zHSnC
- Mind map of what is at stake for parents: https://claude.ai/artifact/CNW5pDXtohHegsVRtgcMi7
- Exports of both in `design/reference/`.
