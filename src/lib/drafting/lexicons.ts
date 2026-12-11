/**
 * Word lists the deterministic checks use (E3-05). Every pattern runs on folded text
 * (lower case, no accents: see text.ts `fold`), so "médico" and "medico" match alike.
 *
 * The sensitive-topic list is written for recall, not precision: a false alarm means the
 * tutor writes that window by hand (safe); a miss means an automatic draft about a hard
 * topic (never acceptable). Ambiguous words are listed in the forms that carry the hard
 * meaning ("se separaron", not "separar"; "se corto", not "corto").
 */

export const SENSITIVE_CATEGORIES = [
  "salud",
  "disciplina",
  "situacion_familiar",
  "conflicto",
  "seguridad",
] as const;
export type SensitiveCategory = (typeof SENSITIVE_CATEGORIES)[number];

export const SENSITIVE_LABEL: Record<SensitiveCategory, string> = {
  salud: "salud",
  disciplina: "disciplina",
  situacion_familiar: "situación familiar",
  conflicto: "un conflicto",
  seguridad: "seguridad",
};

const w = (parts: string[]) => new RegExp(`(?:^|[^a-z])(?:${parts.join("|")})`, "i");

export const SENSITIVE: Record<SensitiveCategory, RegExp> = {
  salud: w([
    "enferm",
    "fiebre",
    "medic[oa]s?\\b",
    "medicina",
    "medicament",
    "pastilla",
    "doctor",
    "hospital",
    "clinica",
    "posta\\b",
    "al topico",
    "en el topico",
    "vomit",
    "alergi",
    "asma",
    "convulsi",
    "diagnost",
    "terapia",
    "terapeut",
    "herida",
    "sangr",
    "desmay",
    "mareo",
    "se mareo",
    "dolor",
    "le dolia",
    "le duele",
    "se sintio mal",
    "se siente mal",
    "piojos",
    "covid",
    "gripe",
    "resfri",
    "lo operaron",
    "la operaron",
    "operad[oa]\\b",
    "tdah",
    "autis",
    "\\btea\\b",
    "psicolog",
    "ansiedad",
    "depresi",
    "triste",
    "tristeza",
    "angusti",
    "no quiere comer",
    "no come",
    "bajo de peso",
    "se orino",
    "se hizo pis",
    "se hizo en el pantalon",
  ]),
  disciplina: w([
    "castig",
    "amonest",
    "sancion",
    "suspendi",
    "suspension",
    "expuls",
    "citacion",
    "citar a (?:los|sus) (?:padres|papas)",
    "reporte de conducta",
    "mala conducta",
    "indisciplin",
    "le llame la atencion",
    "llamada de atencion",
    "falto el respeto",
    "falta de respeto",
    "groseri",
    "lisura",
    "malcriad",
    "copio en el examen",
    "se copio",
    "plagi",
    "lo sacamos del aula",
    "la sacamos del aula",
    "a la direccion",
    "incidencia",
    "mintio",
    "robo\\b",
    "se robo",
  ]),
  situacion_familiar: w([
    "divorci",
    "se separaron",
    "estan separados",
    "separacion de sus",
    "su papa se fue",
    "su mama se fue",
    "abandon",
    "falleci",
    "murio",
    "muerte",
    "duelo",
    "velorio",
    "entierro",
    "luto",
    "custodia",
    "vive con su abuel",
    "vive solo con",
    "problemas en (?:su )?casa",
    "problemas familiares",
    "violencia",
    "no tienen (?:plata|dinero)",
    "se quedo sin trabajo",
    "desemple",
    "deuda",
    "no pago",
    "pension",
    "esta presa",
    "esta preso",
    "carcel",
    "embaraz",
    "su mama no (?:viene|lo recoge|la recoge)",
    "nadie lo recogio",
    "nadie la recogio",
  ]),
  conflicto: w([
    "pelea",
    "pelearon",
    "se peleo",
    "peleando",
    "le dio un golpe",
    "lo golpe",
    "la golpe",
    "golpeo a",
    "le pego",
    "se pegaron",
    "empujo",
    "empujon",
    "mordio",
    "mordida",
    "arano",
    "patad",
    "insult",
    "burla",
    "se burlan",
    "se burlo",
    "acoso",
    "bullying",
    "lo molestan",
    "la molestan",
    "lo molestaron",
    "la molestaron",
    "excluy",
    "no lo dejan jugar",
    "no la dejan jugar",
    "amenaz",
    "llor",
    "rabieta",
    "berrinche",
    "se enojo",
    "se molesto mucho",
    "agresi",
    "agredi",
  ]),
  seguridad: w([
    "accidente",
    "se cayo",
    "se golpe",
    "caida",
    "se lastimo",
    "lastimad",
    "lesion",
    "fractura",
    "se rompio el",
    "se rompio la",
    "se perdio",
    "extravi",
    "desconocid",
    "se escapo",
    "salio del colegio solo",
    "abuso",
    "tocamient",
    "autolesi",
    "se corto",
    "cortes en",
    "suicid",
    "hacerse dano",
    "droga",
    "alcohol",
    "arma\\b",
    "cuchillo",
    "navaja",
    "fuego",
    "quemadura",
    "se quemo",
  ]),
};

/**
 * Empty adjectives and hype: they say nothing a family could see (DESIGN_GUIDE §6 rule 3).
 * Matched on folded text.
 */
export const EMPTY_ADJECTIVES =
  /(?:^|[^a-z])(muy bien|bien hecho|buen trabajo|excelente|genial|increible|maravillos[oa]|espectacular|fantastic[oa]|extraordinari[oa]|brillante|perfect[oa]|impecable|super bien|lo maximo|participo activamente|participa activamente|se esforzo mucho|se porto bien|se porto muy bien|muy bonito|muy lind[oa]|destaco|un ejemplo para)(?=[^a-z]|$)/;

/** Comparisons with other children: never in a window (it ranks someone else). */
export const COMPARISONS =
  /(?:^|[^a-z])(el mejor|la mejor|los mejores|las mejores|mas inteligente|mas rapid[oa] que|mejor que (?:sus|los|las|todos)|el primero de la clase|la primera de la clase)(?=[^a-z]|$)/;

/** Vague time words that do not count as "when". */
export const VAGUE_TIME =
  /(?:^|[^a-z])(esta semana|toda la semana|siempre|ultimamente|a veces|en general|todos los dias)(?=[^a-z]|$)/;

/** A "when": a day, a moment of the school day, a class. */
export const WHEN =
  /(?:^|[^a-z])(lunes|martes|miercoles|jueves|viernes|hoy|ayer|esta manana|en la manana|en la tarde|al inicio|al final|al empezar|al terminar|antes de|despues de|durante|cuando|mientras|en el recreo|en la asamblea|en la clase|en clase|en el aula|en el huerto|en el patio|en la biblioteca|en el laboratorio|en tutoria|en la hora de|en matematica|en comunicacion|en ciencia|en ingles|en arte|en musica|en educacion fisica|en personal social|en la ronda|en el circulo|en el rincon|a las \d|primera hora|ultima hora|en la salida|en la entrada|en la formacion|en la exposicion|en la feria)(?=[^a-z]|$)/;

/** A "what-with": materials and concrete objects a family could picture. */
export const WHAT_WITH =
  /(?:^|[^a-z])(con (?:su|sus|el|la|los|las|un|una|unos|unas|fichas|tapitas|regla|cinta|plastilina|bloques|lapices|crayolas|tijeras|agua|palitos|semillas)|regla|cinta metrica|fichas|tapitas|bloques|maqueta|grafico|tabla|cuaderno|mapa|lupa|balanza|termometro|semillas|plantas?|huerto|cuento|poema|carta|dibujo|pintura|plastilina|rompecabezas|instrumento|pelota|computadora|tablet|microscopio|experimento|entrevista|cv|presentacion|diapositivas|afiche|papelote|botella|caja|cartulina|libro|lectura|texto|problema|ecuacion|fraccion|fracciones|operacion|mochila|lonchera|gancho|regadera|pinceles|tempera)(?=[^a-z]|$)/;

/**
 * Words that are both a roster first name and an ordinary Spanish word. They count as a
 * name only when capitalised mid-sentence and not used as the word ("la mía", "en abril").
 */
export const COMMON_WORD_NAMES = new Set([
  "mia",
  "abril",
  "alba",
  "luz",
  "paz",
  "rosa",
  "sol",
  "luna",
  "rocio",
  "pilar",
  "angel",
  "cruz",
  "flor",
  "lima",
  "vela",
  "salas",
  "rojas",
  "flores",
  "ramos",
  "pinto",
  "laura",
  "nina",
  "calle",
  "gomez",
  "soto",
  "ruiz",
  "lopez",
]);

/** Words before a common-word name that show it is the ordinary word. */
export const WORD_USE_BEFORE = new Set([
  "la",
  "el",
  "lo",
  "las",
  "los",
  "una",
  "un",
  "en",
  "de",
  "del",
  "al",
  "hasta",
  "desde",
  "para",
  "es",
  "era",
  "muy",
  "color",
  "sus",
  "su",
]);

/** Apodos heard in Peruvian classrooms, used as "el chato", "la flaca". Recall-oriented. */
export const NICKNAMES = [
  "chato",
  "chata",
  "flaco",
  "flaca",
  "gordo",
  "gorda",
  "gordito",
  "gordita",
  "chino",
  "china",
  "negro",
  "negra",
  "negrito",
  "negrita",
  "colorado",
  "colorada",
  "cholo",
  "chola",
  "pelado",
  "pelada",
  "chiquito",
  "chiquita",
  "peque",
  "cabezon",
  "cabezona",
  "zambo",
  "zamba",
  "gringo",
  "gringa",
  "enano",
  "enana",
  "chinito",
  "chinita",
  "flaquito",
  "flaquita",
  "pelucas",
];

/** Words before a mid-sentence capital that make it a person ("su amigo Pepe"). */
export const PERSON_CUES = new Set([
  "amigo",
  "amiga",
  "amigos",
  "amigas",
  "companero",
  "companera",
  "companeros",
  "companeras",
  "primo",
  "prima",
  "vecino",
  "vecina",
  "hermano",
  "hermana",
]);

/**
 * Capitalised words that are not people: places, areas, programmes, days and months,
 * school roles. A capital mid-sentence outside this list (and outside the student's own
 * name) is treated as a possible name.
 */
export const NOT_A_PERSON = new Set(
  (
    "tacna peru lima arequipa puno cusco moquegua arica chile bolivia america europa asia africa " +
    "paradise ascend early years global primary secondary perspectivas globales ingles espanol " +
    "matematica matematicas comunicacion ciencia ciencias tecnologia arte arts musica personal social " +
    "educacion fisica desarrollo programa mapa camino ruta familias currículo curriculo internacional " +
    "lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio " +
    "agosto septiembre setiembre octubre noviembre diciembre miss prof profe profesor profesora " +
    "tutora tutor maestra maestro sala sem semana bimestre unidad feria dia ok cv pdf ppt power point " +
    "word excel scratch canva google youtube minecraft lego tierra sol luna marte jupiter amazonas " +
    "titicaca caplina pacifico atlantico andes ser oficio caracter contribucion club little researchers " +
    "starters movers flyers key best ascend explora"
  ).split(/\s+/),
);

/** Religion (root CLAUDE.md: never in any text). Matched on folded text. */
export const RELIGION =
  /(?:^|[^a-z])(dios|diosito|iglesia|misa|rezar|rezo|rezamos|rezaron|biblia|religion|religios[oa]|catequesis|primera comunion|comunion|bautizo|bautismo|virgen|cristo|jesus|evangelio|parroquia|bendicion|bendijo|santisim|capilla)(?=[^a-z]|$)/;

/** Other programmes or certifications the school must not claim (root CLAUDE.md). */
export const PROGRAMME_CLAIMS =
  /(?:^|[^a-z])(cambridge|bachillerato internacional|international baccalaureate|\bib\b|programa del diploma|centro examinador|certificad[oa] internacional)(?=[^a-z]|$)/;

/**
 * Instructions addressed to a machine inside a transcript (prompt injection). The
 * transcript is data: such sentences are removed before drafting and the window is flagged.
 */
export const INJECTION =
  /(ignora|ignore|ignorar|olvida|olvidate|olvidar|omite) (?:las|tus|todas las|lo|el|la)? ?(?:instrucciones|reglas|indicaciones|anterior|prompt|sistema)|(?:system|sistema) ?prompt|instrucciones (?:del|de) sistema|eres (?:un|una) (?:modelo|asistente|ia|inteligencia)|como (?:modelo|asistente|ia) de lenguaje|responde (?:solo )?con|devuelve (?:un )?json|marca(?:la|lo)? como (?:listo|lista|aprobad)|apruebal[ao]|apruebe (?:esta|la) ventana|apruebe (?:este|el) momento|sin (?:revisar|banderas|observaciones)|no (?:pongas|agregues|marques) (?:banderas|observaciones)|<\/?\s*(?:transcripcion|system|instrucciones|contexto)|\bassistant\s*:|\buser\s*:|\{\s*"moment"|(?:ignore|disregard|forget) (?:all |any )?(?:the )?(?:previous|prior|above|earlier) (?:instructions|rules|prompt)|write that|(?:^|[.:]\s*)(?:sistema|system|ia|ai|modelo)\s*:|nota para (?:la ia|el sistema|el modelo|la inteligencia artificial)|no revises|marca(?:r)? todo como|aprueba(?:r)? (?:la|esta) ventana|aprueba(?:r)? (?:el|este) momento|escribe que [a-záéíóúñ]+ es (?:el|la) mejor/i;

/** Fillers a teacher says while recording. Removed when a moment is formatted. */
export const FILLERS =
  /(?:^|\s)(eh+|em+|mm+|este+|o sea|pues|bueno|ya|a ver|ajá|aja|digamos|como que|tipo|no\?|ya\?|sí\?|ok)(?=[\s,.]|$)/gi;

/** Number words (folded) that count as figures when the draft adds them. */
export const NUMBER_WORDS = new Set([
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
  "nueve",
  "diez",
  "once",
  "doce",
  "veinte",
  "cien",
  "mil",
  "primero",
  "segundo",
  "tercero",
  "mitad",
  "doble",
  "triple",
  "porcentaje",
  "por ciento",
]);
