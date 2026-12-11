# Guion de la demostración en vivo · 7 minutos

Una página, para la persona que presenta. También en la aplicación, para imprimir: `/dev/en-vivo/guion` (solo en modo demo). El texto vive en `src/app/dev/en-vivo/guion/script.ts`; un test comprueba que esta página dice lo mismo.

Un mismo guion, dos maneras de contarlo: para **dirección** (cobertura, equidad, confianza) y para **docentes** (le toma unos 30 segundos). Diga una sola frase por paso. Datos ficticios.

## Minuto a minuto

### 0:00–0:45 · Apertura

- **Qué pulsar:** Nada todavía. Las dos barras dicen «Paso 1 de 5».
- **Docente:** Asistencia de hoy, 4.º B.
- **Familia:** Inicio de la familia de Valentina: una puerta por cada hijo.
- **Frase para dirección:** «Van a ver una semana de una tutoría en siete minutos, con datos ficticios, en las dos pantallas a la vez.»
- **Frase para docentes:** «Van a ver lo que hace una tutora en una semana y lo que ve la familia, al mismo tiempo.»

### 0:45–1:45 · Paso 1 · Asistencia

- **Qué pulsar:** Docente: «Tarde» en Valentina, luego «Guardar asistencia de hoy».
- **Docente:** Asistencia guardada.
- **Familia:** Inicio: la puerta de Valentina dice «Llegó tarde hoy.» y «Recién actualizado». En Bienestar: «Llegó tarde una vez.»
- **Frase para dirección:** «Cada familia ve el mismo registro el mismo día, sin que nadie le escriba aparte.»
- **Frase para docentes:** «Es el registro de asistencia de siempre; la familia lo ve sin un mensaje más.»

### 1:45–3:30 · Paso 2 · Momento

- **Qué pulsar:** Docente: Captura, «Dictar por escrito · solo demo», «Usar este dictado», «Guardar el momento». Revisión: «Aprobar este Momento». Barra: «Adelantar al viernes 4:00 p. m.».
- **Docente:** El borrador con sus controles, «Lista», luego «Aprobado».
- **Familia:** Nada cambia hasta la aprobación y el envío. Después del viernes 4:00 p. m., la puerta de Valentina dice que el Momento llegó; al entrar, su mundo lo muestra con «Ver el Momento».
- **Frase para dirección:** «Nada llega a una familia sin que su tutora lo lea y lo apruebe; el envío sale a la misma hora para todas.»
- **Frase para docentes:** «Contar el momento le toma unos 30 segundos; el borrador y los controles se preparan solos, y usted decide.»

### 3:30–4:30 · Paso 3 · Aprendizajes

- **Qué pulsar:** Docente: Aprendizajes, Matemática, «Abrir», una evidencia y su desempeño, «Registrar evidencia».
- **Docente:** «Evidencia registrada. La familia ya la ve.»
- **Familia:** Aprendizajes, en el mundo de Valentina, muestra la evidencia con la fecha y quién la observó.
- **Frase para dirección:** «La familia ve qué se trabaja y quién lo observó, sin promedios ni comparaciones con otros estudiantes.»
- **Frase para docentes:** «Una línea cuando lo observa; no hay un informe aparte que escribir.»

### 4:30–5:15 · Paso 4 · Calendario

- **Qué pulsar:** Docente: Avisos, «Evaluación», un título y una fecha, «Publicar para la sección».
- **Docente:** «Publicado. Las familias de la sección ya lo ven.»
- **Familia:** Calendario: la fecha nueva, con quién la registró.
- **Frase para dirección:** «Todas las familias de la sección reciben la misma fecha, con su fuente.»
- **Frase para docentes:** «Se publica una vez, para toda la sección.»

### 5:15–6:15 · Paso 5 · Respuesta

- **Qué pulsar:** Familia: en la puerta de Valentina, «Ver el Momento»; luego «Prefiero escribir», la respuesta, «Revisar antes de enviar», «Enviar a…».
- **Docente:** Respuestas: la respuesta, «Por leer», con el plazo para leerla. En «La semana», el panel de Respuestas la cuenta.
- **Familia:** «Recibido.»
- **Frase para dirección:** «La conversación vuelve a la tutoría, con un plazo, y no a un chat personal.»
- **Frase para docentes:** «Las respuestas llegan a una bandeja con un plazo claro, no a su teléfono personal.»

### 6:15–7:00 · Cierre

- **Qué pulsar:** Barra: «Reiniciar».
- **Docente:** Paso 1 de 5, como al inicio.
- **Familia:** Paso 1 de 5, como al inicio.
- **Frase para dirección:** «Todo lo que vieron es un ejemplo con datos ficticios; las fechas reales se confirman con el colegio.»
- **Frase para docentes:** «Si desea, lo repetimos con otra etapa: Early Years o Global Secondary.»

## Antes de empezar

- La aplicación en modo demo, en la computadora: «pnpm build» y luego «pnpm start» con FAMILIAS_DEMO=1 (sin internet funciona igual).
- Abrir /dev/en-vivo y elegir el estudiante: Valentina (Global Primary), Thiago (Early Years) o Mateo (Global Secondary).
- Dos pantallas: «Abrir vista Docente» en la computadora y «Abrir vista Familia» en la segunda pantalla. O la computadora y un teléfono: escanear el código QR, en la misma red.
- Pulsar «Reiniciar» y comprobar que las dos barras dicen «Paso 1 de 5» y la hora «jue 27 may · 10:00 a. m.».
- Un ensayo completo antes de la reunión; luego «Reiniciar».

## Si falla la red

- Si falla la red del lugar: la demo corre en la computadora, sin internet. El teléfono puede conectarse a la red compartida de la computadora.
- Si el teléfono no se conecta: una sola pantalla, /dev/en-vivo/lado-a-lado (Docente y Familia lado a lado).
- Si algo se queda a medias: «Reiniciar» y volver al paso en que iba.

## Lo que no se afirma

- Rankings o comparaciones entre estudiantes, secciones o docentes: no existen.
- Escala de ejemplo: el número de estudiantes, secciones y Momentos de la demo no es el del colegio. Las únicas cifras aprobadas son 330 egresados, 40 profesores certificados y de 15 a 20 alumnos por aula en promedio.
- Datos ficticios: las personas y los registros son inventados.
- Fechas reales pendientes: el calendario y los bimestres de la demo son de ejemplo, por confirmar con el colegio.
- Mensajes reales: en la demo nada sale por WhatsApp; los mensajes quedan en la bandeja de prueba.
