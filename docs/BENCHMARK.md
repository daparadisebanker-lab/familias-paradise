# Familias Paradise — Benchmark de plataformas escolares

Owner's brief §7. Written 11 Dec 2026. Tables in Spanish (Peru) for leadership; notes for agents in English.

## Notes for the design agents (read this first)

1. Baseline the demo must show to be credible: per-subject progress with the school's scale (Aprendizajes), today's attendance, a calendar of dated events, a family↔tutor message thread, a term report (Resumen del bimestre), a year portfolio (El hilo), and a family sign-in that sees only its own child.
2. All eight platforms document a gradebook and some family access (Google Classroom only by e-mail summary, without grades); leadership will expect both. Show them plainly.
3. Do not build an assignments LMS. No Paradise doc plans online submission; show "evidence entered for a subject → Aprendizajes" instead, and say tasks stay in SIEWEB today. **Under review since 24 Dec 2026:** the owner confirmed homework is used in SIEWEB and wants to replace SIEWEB (`SIEWEB_REGISTER.md`, SW-04).
4. Never show a ranking, a class average or one child next to another: SIEWEB's Histórico reports «orden de mérito»; Paradise does not.
5. Live difference 1, tutor approval: the teacher captures → draft with checks → tutor approves → it arrives. Show the family screen staying unchanged until approval.
6. Live difference 2, facts with a date and a source: open any row the family sees and show who recorded it, when, and from what (syllabus unit, Mapa Personal goal, attendance record).
7. Live difference 3, one moment instead of a feed: «Adelantar al viernes 4:00 p. m.» delivers exactly one Momento per child; a week without a moment sends nothing.
8. Live difference 4, a voice that grows with age: switch the student between Early Years, Global Primary and Global Secondary to show who authors the Momento (teacher with the child's voice → the child's own sentence with agreement → the student writes it and may decline).
9. Continuity from Early Years to graduation is a plan, not a feature yet (El hilo shows one school year). Say so if it is shown; do not fake a multi-year thread.
10. Every competitor claim below was read on 11 Dec 2026 through the web search tool because the proxy refused direct fetches; quote nothing about competitors in the UI.

---

## 1. Cómo se hizo esta comparación

- **Qué se comparó.** Moodle, Blackboard (Anthology Blackboard, vista Ultra salvo que se indique), Canvas (Instructure), Google Classroom, ManageBac, Toddle, Seesaw y SIEWEB, la plataforma que las familias de Paradise usan hoy para notas, asistencia y comunicados.
- **Fuentes.** Solo la documentación o el centro de ayuda de cada proveedor, y para SIEWEB su sitio oficial y su ficha en las tiendas de aplicaciones (publicada por el propio proveedor). No se usaron reseñas, foros de terceros ni la memoria de quien escribe.
- **Fecha de lectura.** Todas las fuentes se leyeron el **11 de diciembre de 2026**.
- **Limitación importante.** El proxy de red de esta sesión rechazó la conexión directa (HTTP 403) a: `docs.moodle.org`, `support.google.com`, `community.canvaslms.com`, `help.blackboard.com`, `help.seesaw.me`, `www.sieweb.com.pe`, `help.toddleapp.com` y `help.managebac.com`. Por eso cada afirmación se verificó con la herramienta de búsqueda web, que lee las páginas del proveedor en su servidor y devuelve extractos con la URL de origen. No se abrió ninguna página completa. Donde el extracto venía de una versión antigua de la documentación, se indica.
- **Regla aplicada.** Si una función no apareció en la documentación del proveedor, la celda dice **«No verificado»**. Eso no significa que la plataforma no la tenga. No se dice nada sobre precios.
- **Estado de cada función en Paradise.**
  - **Construido**: existe hoy en el código de Familias Paradise, con datos ficticios, y está cubierto por pruebas.
  - **En construcción (v2)**: lo está haciendo ahora un agente de la ola 1 del brief v2.
  - **Planificado**: está en `docs/BACKLOG.md` o en el brief, sin construir.
  - **No previsto**: ningún documento del producto lo plantea.

Fuentes internas para «la forma Paradise»: `docs/PRODUCT_BRIEF.md`, `docs/WEEKLY_WINDOW_SPEC.md`, `docs/VISUAL_VISION.md`, `docs/BACKLOG.md`, `docs/ARCHITECTURE.md`, `docs/DELIVERY.md` y el brief v2 del propietario (§5 y §6).

---

## 2. Función por función

### 2.1 Libro de calificaciones

| Plataforma | Cómo lo hace | Fuente (leída el 11 dic 2026) |
|---|---|---|
| Moodle | Informe del calificador e informe del usuario. Las notas se muestran como valor, porcentaje o letra; los límites de cada letra se editan por curso. Las escalas personalizadas pueden contar como números en los promedios. | https://docs.moodle.org/402/en/Grader_report · https://docs.moodle.org/403/en/Grade_letters |
| Blackboard | Cuatro esquemas por defecto (puntos, porcentaje, completo/incompleto, letra) y esquemas propios por curso. La nota global se calcula por puntos, pesos o fórmula. Las notas no son visibles para el estudiante hasta que el docente las publica. | https://help.blackboard.com/Learn/Instructor/Ultra/Grade/Customize_Grading_Interface/Grading_Schemas · https://help.anthology.com/blackboard/instructor/en/grading/grading-setup/grade-columns/overall-grade-column.html |
| Canvas | Libro de calificaciones con política de publicación por curso o por tarea (automática o manual). Aparte, el «Learning Mastery Gradebook» muestra el logro de resultados de aprendizaje en lugar de letras, con métodos de cálculo como promedio ponderado o puntaje más reciente. | https://community.instructure.com/en/en/kb/articles/660844-how-do-i-select-a-grade-posting-policy-for-a-course-in-the-gradebook · https://community.instructure.com/en/en/kb/articles/662762-what-are-outcomes |
| Google Classroom | Tres modos de nota global: ninguna, puntos totales o ponderada por categorías. Periodos de calificación (bimestres, trimestres) según la edición de Google Workspace. Para empezar de cero un nuevo periodo, se crea una clase nueva. | https://support.google.com/edu/classroom/answer/9184995 · https://support.google.com/edu/classroom/answer/13138449 |
| ManageBac | Notas de cada tarea, visibles en tiempo real para estudiantes y familias. Las notas de término se ven solo cuando el colegio genera la libreta que las incluye. El administrador puede bloquear las notas de término después de una fecha. | https://help.managebac.com/hc/en-us/articles/360018801952-Tracking-your-Academic-Progress-Task-Grades-Report-Cards · https://help.managebac.com/hc/en-us/articles/360042554471-What-do-Students-Parents-See-on-ManageBac |
| Toddle | Libro de calificaciones por clase; los informes de progreso se rellenan desde él y el docente puede corregir. Las familias ven el rendimiento por curso y por periodo en una vista de libro de calificaciones. | https://help.toddleapp.com/en/articles/10110307-overview-of-progress-reports-for-school-administrator · https://support.toddleapp.com/en/articles/8612390-how-can-family-members-view-their-child-s-gradebook-for-myp-on-web |
| Seesaw | «Gradebook»: el docente etiqueta una publicación con un estándar y le pone estrellas. Estudiantes y familias no ven los estándares etiquetados ni la calificación; el docente puede enviar un informe de progreso por mensaje. Función de suscripción escolar. | https://help.seesaw.me/hc/en-us/articles/360059017052-Getting-started-with-Gradebook · https://help.seesaw.me/hc/en-us/articles/4411089329421-How-to-view-and-share-progress-reports-in-Seesaw |
| SIEWEB | Módulo Académico: registro de calificaciones, consolidado de notas, calificación cualitativa y cuantitativa por curso. Las familias revisan las calificaciones por curso en la intranet y en la app. | https://sieweb.com.pe/academico/ · https://sieweb.com.pe/modulos/ |

**La forma Paradise — Aprendizajes. En construcción (v2).**
Por curso: la unidad actual, lo que el estudiante ya puede hacer, la evidencia, lo que sigue y el progreso en los cuatro bimestres, dibujado como una forma con cuerpo y no como una barra delgada. La escala es la que documenta el colegio; es configuración y, hasta recibir el Reglamento Interno, la demo usa una «Escala de ejemplo, pendiente de confirmar». El contenido curricular es real (los archivos de grados de la web pública, «Trabajado en 2026»). Sin rankings, sin promedios de la clase, sin comparar a un niño con otro, y cada dato con fecha y fuente. Mientras el colegio no decida (decisión D-01), SIEWEB sigue siendo el registro oficial de notas.
*Por qué es distinto:* la familia no ve solo un número; ve qué hay detrás y qué sigue.

### 2.2 Asistencia

| Plataforma | Cómo lo hace | Fuente |
|---|---|---|
| Moodle | Actividad «Asistencia»: sesiones con estados configurables (por defecto Presente, Ausente, Tarde, Justificado), auto-registro del estudiante con contraseña o código QR si el sitio lo permite, informes por clase o por estudiante y exportación. | https://docs.moodle.org/503/en/Attendance_activity |
| Blackboard | Por cada sesión: presente, tarde, ausente o justificado; marcar a todos a la vez. La asistencia es una columna del libro de calificaciones y su nota se publica al marcar. El administrador debe activarla. | https://help.blackboard.com/Learn/Instructor/Ultra/Grade/Attendance |
| Canvas | «Roll Call Attendance», herramienta externa integrada: vista de lista o de plano del aula; crea una tarea «Attendance» con puntaje. El estudiante ve su registro en esa tarea; informes de cuenta por correo en CSV. | https://community.instructure.com/en/en/kb/articles/662770-what-is-the-roll-call-attendance-tool · https://community.instructure.com/en/en/kb/articles/660707-how-do-i-take-roll-call-using-the-attendance-tool |
| Google Classroom | La ayuda documenta la asistencia solo para videollamadas de Google Meet: un informe en Hojas de cálculo con entradas y salidas de cada participante, según la edición. | https://support.google.com/edu/classroom/answer/10090454 |
| ManageBac | Asistencia por clase o de tutoría (homeroom), con comentarios; exportación a Excel o PDF; puede entrar en la libreta. Lo no registrado se marca «Presente» a medianoche. Las familias ven un resumen y pueden enviar justificaciones. | https://help.managebac.com/hc/en-us/articles/360033716151-Recording-Homeroom-or-Class-Attendance · https://help.managebac.com/hc/en-us/articles/360018801352-Recording-Attendance-via-the-Attendance-Manager · https://help.managebac.com/hc/en-us/articles/360042554471-What-do-Students-Parents-See-on-ManageBac |
| Toddle | Asistencia diaria o por periodo, configurada por el colegio; las familias envían solicitudes de justificación que revisan la administración y el tutor; informes con la asistencia incluida. | https://support.toddleapp.com/en/articles/8612365-how-can-i-send-attendance-excusal-requests-for-my-child-as-a-family-member · https://help.toddleapp.com/en/articles/10110307-overview-of-progress-reports-for-school-administrator |
| Seesaw | No verificado. | — |
| SIEWEB | Módulo Académico: control de asistencia. La ficha de la app menciona la asistencia de alumnos. Lo que ve la familia: no verificado. | https://sieweb.com.pe/academico/ · https://apps.apple.com/pe/app/sieweb/id1455988495 |

**La forma Paradise — Bienestar. En construcción (v2).**
La asistencia marcada por el docente aparece en Bienestar y en Inicio de la familia en menos de un segundo, con la fecha y quién la registró (paso 1 del guion de la demo). La asistencia no se convierte en nota. Hoy el registro oficial sigue en SIEWEB (D-01).
*Ya construido y relacionado:* una semana en que el estudiante estuvo ausente no genera un Momento automático (`docs/WEEKLY_WINDOW_SPEC.md` §13).

### 2.3 Calendario

| Plataforma | Cómo lo hace | Fuente |
|---|---|---|
| Moodle | Eventos de sitio, de curso, de grupo y de usuario, cada uno con su alcance; las fechas de cierre de las actividades aparecen solas como eventos del curso. | https://docs.moodle.org/503/en/Using_Calendar |
| Blackboard | Vista consolidada de entregas, eventos y horarios de atención de todos los cursos; notificaciones de eventos activables. | https://help.anthology.com/blackboard/student/en/getting-started/navigate-outside-a-course.html |
| Canvas | Eventos del curso sin nota y tareas con fecha; cada curso con su color. Al importar un curso se pueden desplazar todas las fechas a un nuevo periodo. | https://community.instructure.com/en/en/kb/articles/662789-how-do-i-add-an-event-to-a-course-calendar · https://community.instructure.com/en/en/kb/articles/660737-how-do-i-adjust-events-and-due-dates-in-a-course-import |
| Google Classroom | Calendario de Classroom de solo lectura con las fechas de entrega; también en Google Calendar. No se pueden añadir eventos al calendario de Classroom. | https://support.google.com/edu/classroom/answer/7184151 · https://support.google.com/edu/classroom/answer/6020265 |
| ManageBac | La familia ve el calendario de su hijo y puede suscribirlo en su aplicación de calendario. | https://help.managebac.com/hc/en-us/articles/360019111451-Viewing-your-Child-s-Calendar-Attendance-Timetable · https://help.managebac.com/hc/en-us/articles/360042554471-What-do-Students-Parents-See-on-ManageBac |
| Toddle | Calendario del año para familias: feriados, reuniones con docentes, eventos del colegio; vista diaria o semanal en la app. Resumen semanal opcional por correo con los eventos de los próximos siete días. | https://support.toddleapp.com/en/articles/8612344-how-to-navigate-toddle-on-the-app-as-a-family-member · https://support.toddleapp.com/en/articles/9721531-weekly-email-summaries-for-family-members |
| Seesaw | No verificado. | — |
| SIEWEB | Intranet: agenda escolar; la app presenta las tareas en formato de calendario. | https://sieweb.com.pe/modulos/ · https://apps.apple.com/pe/app/sieweb/id1455988495 |

**La forma Paradise — Calendario ilustrado. En construcción (v2); base construida.**
Un bloque de fecha (día grande en serif, mes en mono) y una vista de mes con días marcados: el próximo Momento, revisiones e informes de bimestre, conferencias dirigidas por el estudiante, evaluaciones, feriados y actividades. **Cada fecha cita su documento de origen.** Las fechas del colegio esperan el Plan Anual de Trabajo y el Reglamento Interno; mientras tanto quedan vacías y marcadas, o como «Fecha de ejemplo». Los feriados nacionales solo con su fuente legal.
*Ya construido:* el calendario de semanas de la oficina (`/admin/calendario`): cierre de captura, hora de envío y semanas de feriado sin ciclo.

### 2.4 Tareas y entregas

| Plataforma | Cómo lo hace | Fuente |
|---|---|---|
| Moodle | Actividad «Tarea»: entrega en texto o archivo, borradores, retroalimentación con comentario, archivo o anotación del PDF; flujo de calificación. | https://docs.moodle.org/503/en/Assignment_activity |
| Blackboard | La tarea crea su columna en el libro de calificaciones; oculta hasta que el docente la muestra; entregas tardías permitidas salvo que se bloqueen; edición de fechas en bloque. | https://help.blackboard.com/Learn/Instructor/Ultra/Assignments/Create_and_Edit_Assignments · https://help.blackboard.com/Learn/Instructor/Ultra/Course_Content/Ultra_Batch_Edit |
| Canvas | Tareas agrupadas en vencidas, próximas, sin fecha y pasadas; hora de entrega por defecto del curso; fechas distintas por estudiante o sección. | https://community.instructure.com/en/instructure/kb/articles/661207-how-do-i-view-assignments-as-a-student |
| Google Classroom | Tarea con fecha y hora opcionales, categoría, puntaje y rúbrica; se marca «Falta» o «Entregada con retraso» al vencer. | https://support.google.com/edu/classroom/answer/6020265 |
| ManageBac | Tareas con nota y comentario que estudiante y familia ven en tiempo real. | https://help.managebac.com/hc/en-us/articles/360018801952-Tracking-your-Academic-Progress-Task-Grades-Report-Cards |
| Toddle | Fecha de entrega (activa por defecto) y fecha de cierre; estados «Entregada» y «Entregada con retraso»; recordatorio al estudiante un día antes. | https://help.toddleapp.com/en/articles/10850993-how-to-create-assessments-learning-experiences-or-quick-tasks |
| Seesaw | Actividades de una biblioteca, asignadas a la clase, a grupos o a estudiantes, con fechas de inicio y entrega; las respuestas quedan con el nombre del estudiante. | https://help.seesaw.me/hc/en-us/articles/17964278341005-How-to-create-edit-and-assign-Activities-in-Seesaw |
| SIEWEB | Intranet: aula virtual con tareas, evaluaciones y materiales; la app muestra mensajes, tareas, circulares y material en una pantalla. | https://sieweb.com.pe/modulos/ · https://apps.apple.com/pe/app/sieweb/id1455988495 |

**La forma Paradise. No previsto como entrega de tareas.**
Ningún documento del producto plantea que el estudiante entregue tareas en Familias Paradise. Lo que sí está en construcción (v2): el docente registra una **evidencia** o una nota de un curso y Aprendizajes se actualiza (paso 3 del guion). Hoy las tareas siguen en SIEWEB.
*Decisión abierta para el colegio:* si las tareas se quedan en SIEWEB o se integran después. Este benchmark no lo recomienda ni lo descarta.

### 2.5 Mensajería

| Plataforma | Cómo lo hace | Fuente |
|---|---|---|
| Moodle | Mensajes privados activos por defecto; el usuario limita quién le escribe; silenciar conversaciones; mensajes de grupo; avisos por ventana emergente, correo o app. | https://docs.moodle.org/503/en/Messaging |
| Blackboard | Mensajes del curso; la institución puede desactivarlos o limitar a los estudiantes a responder; vista global de mensajes de cursos actuales, pasados y futuros. | https://help.blackboard.com/Learn/Instructor/Ultra/Interact/Messages |
| Canvas | Bandeja de entrada por curso; los observadores (familias) pueden escribir al docente y al estudiante que observan; con el curso concluido ya no se pueden enviar mensajes. Guía de observadores con antigüedad. | https://community.canvaslms.com/t5/Observer-Guide/How-do-I-use-the-Inbox-as-an-observer/ta-p/463718 |
| Google Classroom | Publicaciones y comentarios en el tablón, con tres niveles de permiso para los estudiantes; comentarios privados en cada tarea aunque el tablón esté cerrado. Mensajería con familias: no verificado. | https://support.google.com/edu/classroom/answer/6099424 |
| ManageBac | Las familias leen los mensajes del grado y de la clase pero no pueden responderlos; foros de discusión, incluido uno de la asociación de padres que el colegio puede dejar en solo lectura. | https://help.managebac.com/hc/en-us/articles/360042554471-What-do-Students-Parents-See-on-ManageBac · https://help.managebac.com/hc/en-us/articles/360018225131-Creating-Discussions-Messages-for-your-School-Community |
| Toddle | Comunicados (un solo sentido) y mensajes (dos sentidos); la familia responde o inicia conversación con el docente; traducción automática. | https://support.toddleapp.com/en/articles/8612344-how-to-navigate-toddle-on-the-app-as-a-family-member |
| Seesaw | Comunicados de un solo sentido y conversaciones de dos sentidos; la familia responde a un comunicado en privado si la configuración lo permite; traducción de mensajes, comunicados y comentarios. | https://help.seesaw.me/hc/en-us/articles/115003336703-How-do-teachers-use-Messages · https://help.seesaw.me/hc/en-us/articles/218102343-How-to-translate-Messages-Announcements-and-Comments-in-Seesaw |
| SIEWEB | Mensajería entre docentes, familias y estudiantes; circulares, boletines y notificaciones; la app permite responder mensajes. | https://sieweb.com.pe/modulos/ · https://sieweb.com.pe/aplicativo/ |

**La forma Paradise — Responder y la bandeja del tutor. Construido; Comunicación planificada.**
La familia responde a un Momento concreto, con su voz (hasta 60 s) o por escrito. La respuesta llega a la bandeja del tutor con su transcripción y la promesa de leerla en menos de 24 horas, con el tiempo visible para el tutor (`/docente/respuestas`). Dirección ve cuántas respuestas hay, nunca su contenido. Las semanas difíciles van primero en la bandeja.
*Planificado:* el espacio Comunicación (E11-05).
*Por qué es distinto:* la conversación nace de algo que pasó y tiene fecha, no de un muro de avisos.

### 2.6 Informes

| Plataforma | Cómo lo hace | Fuente |
|---|---|---|
| Moodle | Informes del calificador y del usuario; informes de asistencia por clase o por estudiante. | https://docs.moodle.org/402/en/Grader_report · https://docs.moodle.org/503/en/Attendance_activity |
| Blackboard | El observador ve la nota global, fechas próximas y vencidas, excepciones e indicadores de retraso de cada curso. | https://help.anthology.com/blackboard/instructor/en/analytics/observer-role.html |
| Canvas | Página de notas del estudiante y pestaña «Learning Mastery» con los resultados dominados. | https://community.instructure.com/en/en/kb/articles/662762-what-are-outcomes |
| Google Classroom | Resumen por correo para apoderados (diario o semanal): trabajos faltantes, próximos y actividad de la clase. **No incluye notas.** Desactivado por defecto. | https://support.google.com/edu/classroom/answer/6386354 · https://support.google.com/edu/classroom/answer/7126518 |
| ManageBac | Libretas por plantilla con notas, reflexiones y asistencia; revisión antes de generar; la familia las ve agrupadas por año académico y las descarga en PDF. | https://help.managebac.com/hc/en-us/articles/360045275492-Multi-Curricula-Non-IB-Reports-Editing-Report-Card-Templates-Publishing · https://help.managebac.com/hc/en-us/articles/360018801952-Tracking-your-Academic-Progress-Task-Grades-Report-Cards |
| Toddle | Informes de progreso con notas del libro de calificaciones y asistencia; exportación; las familias ven solo los informes compartidos. | https://help.toddleapp.com/en/articles/10110307-overview-of-progress-reports-for-school-administrator |
| Seesaw | Informe de progreso enviado por el docente como mensaje a la familia, con suscripción escolar. | https://help.seesaw.me/hc/en-us/articles/4411089329421-How-to-view-and-share-progress-reports-in-Seesaw |
| SIEWEB | Consolidado de notas (Académico). Módulo Histórico: puntaje acumulado, **orden de mérito**, certificado de estudios y constancias. | https://sieweb.com.pe/academico/ · https://sieweb.com.pe/historico/ |

**La forma Paradise — Resumen del bimestre y figuras de dirección. Planificado / Construido.**
*Planificado:* Resumen del bimestre para la familia (E11-06), con la reserva de la conferencia.
*Construido:* `/direccion` muestra cobertura (estudiantes con Momento por semana), equidad (estudiantes con dos semanas o más sin Momento) y el recorrido de la semana, **solo con conteos y su línea de fuente**; informe semanal por correo a dirección, también solo con conteos.
*Por qué es distinto:* no hay orden de mérito ni comparación entre niños; lo que se mide es si el colegio miró a cada niño.

### 2.7 Portafolio

| Plataforma | Cómo lo hace | Fuente |
|---|---|---|
| Moodle | Exportar a un portafolio externo (Mahara) publicaciones del foro, tareas y otros elementos, si el administrador lo activa. | https://docs.moodle.org/503/en/Mahara_portfolio |
| Blackboard | Herramienta Portafolios: el estudiante comparte con usuarios, cursos o externos; cada vez que comparte, se envía una copia fija de ese momento. En Ultra no hay tipo de tarea «portafolio». | https://help.blackboard.com/Learn/Administrator/SaaS/Tools_Management/Portfolios · https://help.anthology.com/blackboard/student/en/original-course-view/portfolios/create-and-share-portfolios.html |
| Canvas | ePortfolios del estudiante (ahora «Legacy»); Instructure anuncia su retiro (sus páginas dan dos fechas distintas en 2026). | https://community.instructure.com/en/en/kb/articles/662942-what-is-canvas-student-eportfolios-legacy |
| Google Classroom | No verificado. | — |
| ManageBac | Línea de tiempo del portafolio con archivos, fotos, videos, metas y reflexiones; las familias solo miran. | https://help.managebac.com/hc/en-us/articles/360019113531-Uploading-Organising-your-Portfolio |
| Toddle | Portafolio de clase; el docente comparte las publicaciones con los familiares que elija. | https://help.toddleapp.com/en/articles/8612151-how-to-add-posts-in-a-class-portfolio-as-an-educator-on-web |
| Seesaw | Diario del estudiante con fotos, dibujos, video, notas y enlaces; la familia recibe aviso de cada publicación nueva, la ve, pone «me gusta» y comenta. | https://help.seesaw.me/hc/en-us/articles/115001096743-How-do-students-and-teachers-add-posts-to-Seesaw · https://help.seesaw.me/hc/en-us/articles/203729445-What-can-families-see- |
| SIEWEB | No verificado. | — |

**La forma Paradise — El hilo. Construido.**
Todos los Momentos del año en un hilo de 40 semanas: cada Momento entregado es un nudo en el carril de su pregunta (Ser · Oficio · Carácter · Contribución), las respuestas de la casa cuelgan debajo, las semanas sin Momento se ven como hueco. Se filtra por las cuatro preguntas (`/hilo/[studentId]`). «Lo que se repite» es un patrón que el tutor aprueba antes de que la familia lo vea (la revisión está construida; la propuesta automática todavía no).
*Planificado:* selección de Momentos para la conferencia dirigida por el estudiante del IV bimestre (E8-03) y «Mi año en Paradise» (E8-04).
*Por qué es distinto:* el portafolio no es una carpeta de trabajos sino lo que el colegio vio y contó, semana a semana, con su fecha.

### 2.8 Acceso de las familias

| Plataforma | Cómo lo hace | Fuente |
|---|---|---|
| Moodle | Un rol «Padre» se crea y se asigna en el perfil de cada hijo; ve informes de actividad, notas, blogs y foros del hijo según los permisos. La documentación en desarrollo indica que ese rol no ve las actividades del hijo en la app. | https://docs.moodle.org/503/en/Parent_role |
| Blackboard | Rol observador: tablero propio, elegir estudiante y curso, pestaña de notas. La institución crea y vincula las cuentas; el docente decide si los observadores entran a su curso. | https://help.anthology.com/blackboard/instructor/en/analytics/observer-role.html · https://help.blackboard.com/Learn/Instructor/Courses/Manage_Course_Enrollment/Guest_and_Observer_Access |
| Canvas | Rol observador y app Canvas Parent: notas, tareas, eventos y alertas configurables del estudiante; no puede entregar por él. | https://community.instructure.com/en/en/kb/articles/662734-what-is-the-observer-role · https://community.instructure.com/en/instructure/kb/articles/662786-what-is-the-canvas-parent-app |
| Google Classroom | Solo resúmenes por correo, con enlaces de vista previa de solo lectura en ciertas ediciones; el apoderado no ve tablón, trabajos ni notas. | https://support.google.com/edu/classroom/answer/6386354 · https://support.google.com/edu/classroom/answer/7126518 |
| ManageBac | Portal de familias: notas de tareas, unidades, asistencia, horario, calendario, libretas y las notas de conducta que el personal marcó como visibles. | https://help.managebac.com/hc/en-us/articles/360042554471-What-do-Students-Parents-See-on-ManageBac |
| Toddle | El familiar se vincula a un estudiante y no ve nada hasta que el docente aprueba su solicitud. | https://help.toddleapp.com/en/articles/8611834-how-to-invite-family-members-on-toddle-as-an-educator |
| Seesaw | Cuenta de familia: solo el diario de su hijo (lo etiquetado con su nombre y lo que el docente publica para todos); puede comentar y responder mensajes, no publicar. Avisos por correo por defecto. | https://help.seesaw.me/hc/en-us/articles/203729445-What-can-families-see- · https://help.seesaw.me/hc/en-gb/articles/25114624023821-Differences-between-a-Student-Account-and-a-Family-Account |
| SIEWEB | Intranet y app: estado de cuenta, calificaciones por curso, circulares, mensajería, agenda y aula virtual. | https://sieweb.com.pe/modulos/ · https://sieweb.com.pe/aplicativo/ |

**La forma Paradise. Construido (con adaptadores de prueba).**
Cada apoderado recibe su propio enlace por WhatsApp (correo si no hay WhatsApp) y entra con un código de un solo uso, sin contraseña. Antes de ver nada responde las autorizaciones (datos, imagen, voz, WhatsApp), que puede retirar desde su cuenta. Solo ve a sus hijos: lo impone la base de datos (seguridad por filas), no solo la pantalla, y está probado cambiando la URL. Cada página dice quién la ve: «Solo ustedes y su tutora ven esta página.»
*Límite actual:* ningún adaptador (WhatsApp, correo, transcripción) se ha conectado todavía a un servicio real (`docs/ARCHITECTURE.md` §13a).

### 2.9 Voz del estudiante

| Plataforma | Cómo lo hace | Fuente |
|---|---|---|
| Moodle | En los planes de aprendizaje, el estudiante sube evidencia de aprendizaje previo, la vincula a una competencia y pide revisión. | https://docs.moodle.org/503/en/Learning_plans |
| Blackboard | Foros con «Post first» (el estudiante responde antes de ver a los demás); portafolios que el estudiante comparte. | https://help.blackboard.com/Learn/Instructor/Ultra/Interact/Discussions/Create_Discussions |
| Canvas | El estudiante crea su ePortfolio (en retiro, ver 2.7). | https://community.instructure.com/en/en/kb/articles/662942-what-is-canvas-student-eportfolios-legacy |
| Google Classroom | Por defecto el estudiante publica y comenta en el tablón; el docente puede limitarlo; los comentarios privados siempre quedan abiertos. | https://support.google.com/edu/classroom/answer/6099424 |
| ManageBac | El estudiante publica en su portafolio, fija metas y escribe reflexiones. | https://help.managebac.com/hc/en-us/articles/360019113531-Uploading-Organising-your-Portfolio |
| Toddle | El estudiante publica en el portafolio de clase, desde la web o la app. | https://help.toddleapp.com/en/articles/8612282-how-to-add-posts-in-class-portfolio-as-a-student-on-web |
| Seesaw | El estudiante publica en su diario; puede dibujar y grabar su voz a la vez para explicar lo que piensa. | https://help.seesaw.me/hc/en-us/articles/205923226-How-to-use-the-synchronized-draw-and-record-feature |
| SIEWEB | No verificado. | — |

**La forma Paradise — Una voz que crece con la edad. Construido.**
- **Early Years:** el docente graba la voz del niño y fotografía su dibujo (pruebas de captura de Early Years).
- **Global Primary:** la frase del niño, solo con su acuerdo, añadida en la revisión del tutor.
- **Global Secondary:** el estudiante elige el momento y lo escribe en la hora de tutoría de los jueves (`/estudiante`); puede decir «Esta semana prefiero no compartir» o retirar lo enviado. Del Mapa Personal, la familia ve solo las metas que el estudiante decide compartir.
*Por qué es distinto:* la autoría cambia por etapa y el estudiante puede decir que no; no es el mismo espacio de publicación para todas las edades.

### 2.10 Aprobación y moderación

| Plataforma | Cómo lo hace | Fuente |
|---|---|---|
| Moodle | Actividad «Base de datos» con «Se requiere aprobación»: la entrada es visible para todos solo después de que un docente la aprueba. | https://docs.moodle.org/502/en/Database_activity_settings |
| Blackboard | En la vista Original, foros con moderación forzada: cada publicación pasa por una cola. En Ultra no se encontró una cola equivalente; sí la publicación de notas por el docente. | https://help.blackboard.com/Learn/Instructor/Original/Interact/Discussions/Manage/Moderate_Discussions · https://help.blackboard.com/Learn/Instructor/Ultra/Grade/Customize_Grading_Interface/Grading_Schemas |
| Canvas | Política de publicación manual: las notas quedan ocultas al estudiante hasta que el docente las publica, y mientras tanto no salen notificaciones. | https://community.instructure.com/en/en/kb/articles/660844-how-do-i-select-a-grade-posting-policy-for-a-course-in-the-gradebook |
| Google Classroom | El docente decide si los estudiantes publican, solo comentan o no participan en el tablón, y puede ver lo que borraron. | https://support.google.com/edu/classroom/answer/6099424 |
| ManageBac | El asesor aprueba o rechaza las experiencias del estudiante (CAS) antes de la revisión del supervisor; las notas de conducta llegan a la familia solo si el personal las marca como visibles. | https://help.managebac.com/hc/en-us/articles/360019106751-Reviewing-CAS-Experiences · https://help.managebac.com/hc/en-us/articles/360044527432-Adding-Behaviour-Notes-Sharing-with-Parents-and-Students |
| Toddle | Si el administrador lo activa, las publicaciones del estudiante necesitan la aprobación del docente; el docente decide con qué familiares las comparte. | https://help.toddleapp.com/en/articles/8612151-how-to-add-posts-in-a-class-portfolio-as-an-educator-on-web |
| Seesaw | Ajuste «Las publicaciones nuevas requieren aprobación»: lo que publica el estudiante llega al diario y a la familia solo después de que el docente lo aprueba; los comentarios nuevos de estudiantes requieren aprobación por defecto. | https://help.seesaw.me/hc/en-us/articles/4403040931981-How-to-manage-Class-Settings · https://help.seesaw.me/hc/en-us/articles/207719593-How-do-I-manage-comments-on-posts |
| SIEWEB | No verificado. | — |

**La forma Paradise — Aprobación de la tutora. Construido.**
Nada llega a una familia sin la aprobación de la tutora, también lo que escribe el propio docente. La aprobación queda registrada con quién y cuándo; si el texto se edita después, vuelve a borrador y se revisa otra vez. El envío del viernes vuelve a comprobar la aprobación dentro de la misma transacción, y la base de datos rechaza una entrega sin aprobación. Los Momentos marcados por las revisiones (otro estudiante nombrado, sin hecho concreto, tema sensible) nunca se aprueban en bloque. Una semana difícil nunca recibe un borrador automático: la tutora escribe cada palabra.
*Por qué es distinto:* en varias plataformas la aprobación existe pero es opcional o se aplica solo a lo que publica el estudiante. Aquí es obligatoria para todo lo que llega a la familia y la garantiza la base de datos.

### 2.11 Continuidad entre años

| Plataforma | Cómo lo hace | Fuente |
|---|---|---|
| Moodle | Las competencias se usan en muchos cursos; cada curso completado o calificación docente queda como evidencia en el plan de aprendizaje del estudiante. | https://docs.moodle.org/503/en/Learning_plans · https://docs.moodle.org/503/en/Competencies |
| Blackboard | No verificado. | — |
| Canvas | Al importar un curso, se desplazan sus fechas al nuevo periodo; los ePortfolios del estudiante se retiran (ver 2.7). Continuidad del registro del estudiante: no verificado. | https://community.instructure.com/en/en/kb/articles/660737-how-do-i-adjust-events-and-due-dates-in-a-course-import |
| Google Classroom | Las notas se calculan por clase; para un nuevo periodo se crea una clase nueva. Las clases archivadas quedan visibles para el estudiante y sus materiales siguen en Drive. | https://support.google.com/edu/classroom/answer/9184995 · https://support.google.com/edu/classroom/answer/6149813 |
| ManageBac | El portafolio se conserva mientras el estudiante pasa de grado y de programa; se filtra por año académico. Las libretas se agrupan por año. Al archivar a un egresado, su familia ya no puede entrar. | https://help.managebac.com/hc/en-us/articles/360033800251-Uploading-Organising-Student-Portfolios-as-a-Teacher-Admin · https://help.managebac.com/hc/en-us/articles/360018804052-Archiving-Unarchiving-and-Deleting-Users |
| Toddle | Docentes, estudiantes y familias ven publicaciones de años anteriores con un filtro de año académico; las familias pueden descargar portafolios pasados. | https://support.toddleapp.com/en/articles/8612371-overview-of-class-portfolio-for-family-members · https://help.toddleapp.com/en/articles/12114883-toddle-essentials-release-notes-2-24-0 |
| Seesaw | El portafolio sigue al estudiante al año siguiente (enlazado por su ID de estudiante); las clases archivadas pasan a «Portafolio histórico»; estudiante y familia las ven en solo lectura. | https://help.seesaw.me/hc/en-us/articles/115003658503-How-to-access-student-portfolios-from-previous-years · https://help.seesaw.me/hc/en-us/articles/6001695568397-End-of-Year-Checklist-for-Teachers |
| SIEWEB | Módulo Histórico: historial por promoción, información de años anteriores y certificado de estudios. | https://sieweb.com.pe/historico/ |

**La forma Paradise. Planificado; hoy, un año.**
Las mismas cuatro preguntas (Ser · Oficio · Carácter · Contribución) y las mismas marcas sirven en Early Years, Global Primary y Global Secondary, y el Mapa Personal se llama «Mi camino» en Early Years. La intención es un solo hilo desde Early Years hasta el egreso, con Paradise Ascend en 3.º–5.º de Global Secondary (Explora · Compara · Decide y postula). **Hoy El hilo muestra un año escolar** (40 semanas). La retención recomendada (D-10, pendiente de confirmar) conserva los Momentos durante la permanencia del estudiante más un año.
*Por qué es distinto:* el hilo de continuidad es el desarrollo personal del niño, no solo sus trabajos. Pero Seesaw, ManageBac y Toddle ya documentan portafolios que pasan de un año a otro, así que la continuidad por sí sola no es una diferencia hasta que se construya.

---

## 3. Dónde igualamos la base

| Función | Qué basta mostrar | Estado |
|---|---|---|
| Libro de calificaciones | Aprendizajes por curso con la escala del colegio, cuatro bimestres | En construcción (v2) |
| Asistencia | Marcada por el docente, visible en Bienestar e Inicio | En construcción (v2) |
| Calendario | Mes con fechas marcadas, cada una con su fuente | En construcción (v2); semanas y feriados construidos |
| Tareas | Evidencia por curso; las entregas siguen en SIEWEB | No previsto como entrega |
| Mensajería | Respuesta de la familia → bandeja del tutor, 24 h | Construido; Comunicación planificada |
| Informes | Resumen del bimestre; conteos para dirección | Planificado / construido |
| Portafolio | El hilo del año | Construido |
| Acceso de familias | Enlace personal, autorizaciones, solo sus hijos | Construido (adaptadores de prueba) |

Lo que no tenemos y otras plataformas sí documentan: entrega de tareas en línea (Moodle, Blackboard, Canvas, Google Classroom, Toddle, Seesaw), auto-registro de asistencia del estudiante (Moodle), traducción de mensajes (Seesaw, Toddle), suscripción al calendario desde una aplicación externa (ManageBac) y justificación de inasistencias enviada por la familia (ManageBac, Toddle). Ninguno está en el plan actual; se anotan para que dirección decida si importan.

## 4. Dónde vamos más allá

Cada punto dice qué es distinto y por qué, y qué plataforma hace algo cercano.

1. **Hechos con fecha y fuente.** Cada frase que la familia lee lleva quién la registró, cuándo y de dónde viene (unidad del sílabo, meta del Mapa Personal, registro). El asistente, cuando exista, responderá solo desde esos registros y citará su fuente. *Cercano:* todas las plataformas fechan notas y entregas; ninguna de las fuentes leídas describe una fuente citada en cada frase que ve la familia. *Por qué:* las familias leen marketing donde hay adjetivos; un hecho fechado se puede comprobar.
2. **Un momento en lugar de un muro.** Un Momento por niño a la semana, el viernes a las 4:00 p. m.; si no hay un momento real, no se envía nada de relleno y el hueco se cuenta. *Cercano:* Seesaw avisa de cada publicación nueva; Google Classroom y Toddle envían resúmenes diarios o semanales de tareas y avisos. *Por qué:* una conversación en la cena necesita una sola cosa concreta, no una lista.
3. **Ser · Oficio · Carácter · Contribución.** Los carriles del hilo son las cuatro preguntas del Programa de Desarrollo Personal Paradise, no estándares académicos. *Cercano:* las competencias de Moodle, los resultados de Canvas y los estándares de Seesaw organizan la evidencia, pero por logro académico. *Por qué:* lo que el colegio hace por un niño va más allá de las notas, y hoy la familia no lo ve.
4. **Una voz que crece con la edad.** Docente con la voz del niño → frase del niño con su acuerdo → el estudiante escribe y puede decir que no. *Cercano:* Seesaw (dibujo con voz), ManageBac (reflexiones) y Toddle (publicaciones) dan voz al estudiante; las páginas leídas no describen una autoría que cambie por etapa ni una opción del estudiante para no compartir. *Por qué:* la autoría y el derecho a no compartir maduran con el estudiante.
5. **La aprobación de la tutora, siempre.** Obligatoria para todo lo que llega a la familia, registrada y garantizada por la base de datos. *Cercano:* Seesaw y Toddle permiten exigir aprobación de lo que publica el estudiante; Canvas y Blackboard ocultan notas hasta publicarlas; ManageBac aprueba experiencias. *Por qué:* un error de privacidad (otro niño nombrado, un tema delicado) se detiene antes de llegar a la casa, y una mala noticia la da una persona.
6. **Continuidad desde Early Years hasta el egreso (planificado).** El mismo lenguaje en las tres etapas y un solo hilo de desarrollo personal. *Cercano:* Seesaw, ManageBac y Toddle conservan portafolios de un año a otro. *Por qué:* la conferencia dirigida por el estudiante y Paradise Ascend necesitan la historia completa. Mientras no esté construido, no se presenta como diferencia.

## 5. Afirmaciones retiradas o no verificadas

- Seesaw: asistencia y calendario. No aparecieron en su centro de ayuda; quedan «No verificado».
- Google Classroom: portafolio y mensajería con familias. No verificado.
- Blackboard: continuidad entre años y cola de moderación en la vista Ultra. No verificado (la moderación se documenta en la vista Original).
- SIEWEB: lo que ve la familia sobre la asistencia, portafolio, voz del estudiante y aprobación. No verificado; su sitio no lo describe.
- Se retiraron las menciones de planes y ediciones con precio (por ejemplo, qué funciones de Seesaw o Google exigen pago). Donde la disponibilidad depende de la edición, se dice así, sin precio.
- Canvas: la fecha de retiro de los ePortfolios aparece distinta en dos páginas de Instructure (30 de junio y 30 de diciembre de 2026); no se afirma una fecha.
