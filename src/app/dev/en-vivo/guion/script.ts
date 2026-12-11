/**
 * The run-of-show of the live demo (v2 §6), in one place for the printable page
 * (/dev/en-vivo/guion). docs/RUN_OF_SHOW.md carries the same text for the repository;
 * tests/lib/demo-run-of-show.test.ts keeps the two in step. Spanish (Peru), «usted».
 */

export interface Minute {
  /** "0:00–0:45" */
  time: string;
  title: string;
  /** What to click, in order. */
  click: string;
  docente: string;
  familia: string;
  /** The one sentence, for each audience. */
  direccion: string;
  docentes: string;
}

export const RUN_OF_SHOW_TITLE = "Guion de la demostración en vivo · 7 minutos";

export const MINUTES: Minute[] = [
  {
    time: "0:00–0:45",
    title: "Apertura",
    click: "Nada todavía. Las dos barras dicen «Paso 1 de 5».",
    docente: "Asistencia de hoy, 4.º B.",
    familia: "Inicio de la familia de Valentina: una puerta por cada hijo.",
    direccion:
      "Van a ver una semana de una tutoría en siete minutos, con datos ficticios, en las dos pantallas a la vez.",
    docentes:
      "Van a ver lo que hace una tutora en una semana y lo que ve la familia, al mismo tiempo.",
  },
  {
    time: "0:45–1:45",
    title: "Paso 1 · Asistencia",
    click: "Docente: «Tarde» en Valentina, luego «Guardar asistencia de hoy».",
    docente: "Asistencia guardada.",
    familia:
      "Inicio: la puerta de Valentina dice «Llegó tarde hoy.» y «Recién actualizado». En Bienestar: «Llegó tarde una vez.»",
    direccion: "Cada familia ve el mismo registro el mismo día, sin que nadie le escriba aparte.",
    docentes: "Es el registro de asistencia de siempre; la familia lo ve sin un mensaje más.",
  },
  {
    time: "1:45–3:30",
    title: "Paso 2 · Momento",
    click:
      "Docente: Captura, «Dictar por escrito · solo demo», «Usar este dictado», «Guardar el momento». Revisión: «Aprobar este Momento». Barra: «Adelantar al viernes 4:00 p. m.».",
    docente: "El borrador con sus controles, «Lista», luego «Aprobado».",
    familia:
      "Nada cambia hasta la aprobación y el envío. Después del viernes 4:00 p. m., la puerta de Valentina dice que el Momento llegó; al entrar, su mundo lo muestra con «Ver el Momento».",
    direccion:
      "Nada llega a una familia sin que su tutora lo lea y lo apruebe; el envío sale a la misma hora para todas.",
    docentes:
      "Contar el momento le toma unos 30 segundos; el borrador y los controles se preparan solos, y usted decide.",
  },
  {
    time: "3:30–4:30",
    title: "Paso 3 · Aprendizajes",
    click:
      "Docente: Aprendizajes, Matemática, «Abrir», una evidencia y su desempeño, «Registrar evidencia».",
    docente: "«Evidencia registrada. La familia ya la ve.»",
    familia:
      "Aprendizajes, en el mundo de Valentina, muestra la evidencia con la fecha y quién la observó.",
    direccion:
      "La familia ve qué se trabaja y quién lo observó, sin promedios ni comparaciones con otros estudiantes.",
    docentes: "Una línea cuando lo observa; no hay un informe aparte que escribir.",
  },
  {
    time: "4:30–5:15",
    title: "Paso 4 · Calendario",
    click: "Docente: Avisos, «Evaluación», un título y una fecha, «Publicar para la sección».",
    docente: "«Publicado. Las familias de la sección ya lo ven.»",
    familia: "Calendario: la fecha nueva, con quién la registró.",
    direccion: "Todas las familias de la sección reciben la misma fecha, con su fuente.",
    docentes: "Se publica una vez, para toda la sección.",
  },
  {
    time: "5:15–6:15",
    title: "Paso 5 · Respuesta",
    click:
      "Familia: en la puerta de Valentina, «Ver el Momento»; luego «Prefiero escribir», la respuesta, «Revisar antes de enviar», «Enviar a…».",
    docente:
      "Respuestas: la respuesta, «Por leer», con el plazo para leerla. En «La semana», el panel de Respuestas la cuenta.",
    familia: "«Recibido.»",
    direccion: "La conversación vuelve a la tutoría, con un plazo, y no a un chat personal.",
    docentes: "Las respuestas llegan a una bandeja con un plazo claro, no a su teléfono personal.",
  },
  {
    time: "6:15–7:00",
    title: "Cierre",
    click: "Barra: «Reiniciar».",
    docente: "Paso 1 de 5, como al inicio.",
    familia: "Paso 1 de 5, como al inicio.",
    direccion:
      "Todo lo que vieron es un ejemplo con datos ficticios; las fechas reales se confirman con el colegio.",
    docentes: "Si desea, lo repetimos con otra etapa: Early Years o Global Secondary.",
  },
];

export const CHECKLIST: string[] = [
  "La aplicación en modo demo, en la computadora: «pnpm build» y luego «pnpm start» con FAMILIAS_DEMO=1 (sin internet funciona igual).",
  "Abrir /dev/en-vivo y elegir el estudiante: Valentina (Global Primary), Thiago (Early Years) o Mateo (Global Secondary).",
  "Dos pantallas: «Abrir vista Docente» en la computadora y «Abrir vista Familia» en la segunda pantalla. O la computadora y un teléfono: escanear el código QR, en la misma red.",
  "Pulsar «Reiniciar» y comprobar que las dos barras dicen «Paso 1 de 5» y la hora «jue 27 may · 10:00 a. m.».",
  "Un ensayo completo antes de la reunión; luego «Reiniciar».",
];

export const FALLBACK: string[] = [
  "Si falla la red del lugar: la demo corre en la computadora, sin internet. El teléfono puede conectarse a la red compartida de la computadora.",
  "Si el teléfono no se conecta: una sola pantalla, /dev/en-vivo/lado-a-lado (Docente y Familia lado a lado).",
  "Si algo se queda a medias: «Reiniciar» y volver al paso en que iba.",
];

export const DO_NOT_CLAIM: string[] = [
  "Rankings o comparaciones entre estudiantes, secciones o docentes: no existen.",
  "Escala de ejemplo: el número de estudiantes, secciones y Momentos de la demo no es el del colegio. Las únicas cifras aprobadas son 330 egresados, 40 profesores certificados y de 15 a 20 alumnos por aula en promedio.",
  "Datos ficticios: las personas y los registros son inventados.",
  "Fechas reales pendientes: el calendario y los bimestres de la demo son de ejemplo, por confirmar con el colegio.",
  "Mensajes reales: en la demo nada sale por WhatsApp; los mensajes quedan en la bandeja de prueba.",
];
