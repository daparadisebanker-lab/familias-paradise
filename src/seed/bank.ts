/**
 * The bank the generated history draws from (seed revision 2). Fictional throughout, and
 * written to the product's voice (docs/DESIGN_GUIDE.md §6): one fact someone could have seen
 * per window, never another student's name, no adjective of praise, no grades, no religion,
 * no claims about exams or Cambridge. Early Years moments are assembled by the teacher and
 * end in a home task; Global Primary moments end in an open dinner question; Global Secondary
 * moments are written by the student in the first person, with one line from the tutor.
 *
 * Placeholders, resolved per student: `[a|b|c]` one of the options; `{o}` o/a, `{lo}` lo/la,
 * `{el}` él/ella (the student's family pronoun).
 */
import type { PdpQuestion, Stage } from "@/lib/domain/enums";

/** The school's values (PRODUCT_BRIEF): universal principles. */
export type SchoolValue = "Unión" | "Democracia" | "Confianza";

export interface MomentSeed {
  /** Stable key: a student never gets the same one twice. */
  id: string;
  /** Unit key (school.ts SECTION_UNITS). Without a unit the moment needs `valor`. */
  unit?: string;
  /** Only in sections of these grades (years in Early Years). */
  grades?: number[];
  pdp: PdpQuestion;
  moment: string;
  /** Global Primary and Secondary: a question for the child. Early Years: a home task. */
  question: string;
  /** What the learning row says, without the area («medir con instrumentos…»). */
  learn?: string;
  /** Key of a goal in GOALS that this moment is a step towards. */
  goal?: string;
  valor?: [SchoolValue, string];
  /** Early Years: the child's own words, as the teacher noted them. */
  words?: string;
  /** Global Secondary: the tutor's line. */
  tutorLine?: string;
}

export const MOMENTS: Record<Stage, MomentSeed[]> = {
  early_years: [
    // Mis sentidos (Sala de 3 años)
    {
      id: "ey.tacto",
      unit: "ey.sentidos",
      pdp: "oficio",
      moment:
        "Tocó con los ojos cerrados [una esponja y una piedra|una pluma y una lija|un algodón y una corteza] y dijo cuál era suave.",
      question: "Escondan un objeto en una bolsa y pídale que adivine qué es.",
      learn: "Explorar objetos con las manos y decir cómo son.",
    },
    {
      id: "ey.olores",
      unit: "ey.sentidos",
      pdp: "oficio",
      moment:
        "Olió los frascos de la mesa de los sentidos y reconoció [el de canela|el de naranja|el de café].",
      question: "Pídale que huela algo de la cocina y le diga qué es.",
      learn: "Reconocer olores conocidos.",
    },
    {
      id: "ey.sonidos",
      unit: "ey.sentidos",
      pdp: "ser",
      moment:
        "Escuchó la grabación de sonidos y levantó la mano cuando sonó [la lluvia|un perro|una campana].",
      question: "Escuchen juntos los sonidos de la casa un minuto, en silencio.",
      learn: "Escuchar con atención y reconocer sonidos.",
    },
    {
      id: "ey.sabores",
      unit: "ey.sentidos",
      pdp: "ser",
      moment:
        "Probó [mandarina y limón|plátano y piña|manzana y tuna] en la ronda y dijo cuál le gustaba más.",
      words: "Esta es dulce. La otra pica.",
      question: "Ofrézcale dos frutas y pregúntele cuál prefiere y por qué.",
      learn: "Decir lo que prefiere.",
    },
    {
      id: "ey.colores-mezcla",
      unit: "ey.sentidos",
      pdp: "oficio",
      moment: "Mezcló pintura azul y amarilla en su plato y dijo en voz alta que salió verde.",
      words: "¡Se volvió verde!",
      question: "Dele dos colores de témpera y deje que los mezcle.",
      learn: "Explorar qué pasa al mezclar colores.",
    },
    // Cuento (Salas de 3 y 4 años)
    {
      id: "ey.cuento-escucha",
      unit: "ey.cuento",
      pdp: "oficio",
      moment:
        "Escuchó el cuento de [la oruga|los tres chanchitos|el oso y la luna] sentad{o} hasta el final y dijo qué pasó primero.",
      question: "Léale un cuento y pregúntele qué pasó al final.",
      learn: "Escuchar un cuento y contar qué pasó.",
    },
    {
      id: "ey.cuento-elige",
      unit: "ey.cuento",
      pdp: "oficio",
      moment:
        "Eligió un libro del rincón de lectura y contó la historia mirando los dibujos, página por página.",
      question: "Deje que elija el cuento de esta noche y que se lo cuente a usted.",
      learn: "Contar una historia a partir de imágenes.",
      goal: "ey.preguntar",
    },
    {
      id: "ey.ronda-domingo",
      unit: "ey.cuento",
      pdp: "ser",
      moment:
        "Contó en la ronda que el domingo [fue al mercado|visitó a su abuela|ayudó a regar], en orden y sin que le preguntaran.",
      question: "Pregúntele qué hizo el domingo y escuche toda la historia.",
      learn: "Contar con sus palabras algo que hizo.",
    },
    {
      id: "ey.rima",
      unit: "ey.cuento",
      pdp: "ser",
      moment: "Dijo la rima de la semana completa frente a su grupo, sin ayuda.",
      question: "Pídale que le enseñe la rima de la semana.",
      learn: "Decir una rima de memoria.",
    },
    {
      id: "ey.final-nuevo",
      unit: "ey.cuento",
      pdp: "oficio",
      moment:
        "Le puso un final nuevo al cuento: [el lobo se hacía amigo de los chanchitos|la oruga se quedaba a vivir en el huerto|el oso le regalaba una linterna a la luna].",
      question: "Inventen juntos otro final para su cuento favorito.",
      learn: "Imaginar y contar un final distinto.",
    },
    {
      id: "ey.titeres",
      unit: "ey.cuento",
      pdp: "contribucion",
      moment: "Movió el títere del abuelo en la función del aula y esperó su parte para hablar.",
      question: "Hagan un títere con una media y cuenten una historia corta.",
      learn: "Representar un cuento con otros.",
      goal: "ey.turno",
    },
    // Contar (las tres salas)
    {
      id: "ey.contar-objetos",
      unit: "ey.contar",
      pdp: "oficio",
      moment:
        "Contó [los vasos de la lonchera|las sillas de su mesa|los pinceles del frasco] tocando cada objeto y dijo cuántos eran.",
      question: "Cuenten juntos los platos antes de servir la cena.",
      learn: "Contar objetos señalando cada uno.",
    },
    {
      id: "ey.mas-menos",
      unit: "ey.contar",
      pdp: "oficio",
      moment: "Separó los bloques en dos montones y dijo cuál tenía más.",
      question: "Pídale que reparta las cucharas y le diga quién tiene más.",
      learn: "Comparar cantidades: más y menos.",
    },
    {
      id: "ey.ordenar-tamano",
      unit: "ey.contar",
      pdp: "oficio",
      moment: "Ordenó cinco palitos del más corto al más largo y los volvió a contar.",
      question: "Pídale que ordene sus zapatos del más pequeño al más grande.",
      learn: "Ordenar por tamaño.",
    },
    {
      id: "ey.formas",
      unit: "ey.contar",
      pdp: "oficio",
      moment: "Encontró en el patio tres cosas redondas y las trajo a la ronda para mostrarlas.",
      question: "Busquen juntos cosas redondas en la casa.",
      learn: "Reconocer formas en lo que le rodea.",
    },
    {
      id: "ey.repartir",
      unit: "ey.contar",
      pdp: "contribucion",
      moment: "Repartió las galletas de la lonchera, una para cada niño de su mesa.",
      question: "Pídale que reparta la fruta de la cena, una para cada uno.",
      learn: "Repartir uno a uno.",
      valor: ["Unión", "Se aseguró de que a nadie de su mesa le faltara."],
    },
    {
      id: "ey.rompecabezas",
      unit: "ey.contar",
      pdp: "caracter",
      moment: "Terminó su rompecabezas de doce piezas aunque le costó encontrar las del borde.",
      question: "Armen juntos un rompecabezas y deje que ponga la última pieza.",
      learn: "Armar un rompecabezas de doce piezas.",
      goal: "ey.terminar",
    },
    {
      id: "ey.grupos",
      unit: "ey.contar",
      grades: [4, 5],
      pdp: "oficio",
      moment: "Formó grupos de cinco botones y contó cuántos grupos le salieron.",
      question: "Formen grupos de cinco con las chapitas de la casa.",
      learn: "Agrupar y contar grupos.",
    },
    // Mi aula (Salas de 3 y 4 años)
    {
      id: "ey.mochila",
      unit: "ey.aula",
      pdp: "caracter",
      moment: "Colgó su mochila y su lonchera en su lugar al llegar, sin que se lo recordaran.",
      question: "Dele un lugar en casa para sus cosas y que lo use sol{o}.",
      learn: "Ordenar sus cosas al llegar.",
      goal: "ey.ordenar",
    },
    {
      id: "ey.fila",
      unit: "ey.aula",
      pdp: "caracter",
      moment:
        "Esperó su turno en la fila del lavadero y después le dio paso a un compañero que llegó corriendo.",
      question: "Jueguen algo en casa que tenga turnos.",
      learn: "Esperar su turno.",
      goal: "ey.turno",
      valor: ["Unión", "Pensó en otro antes que en sí."],
    },
    {
      id: "ey.guardar-bloques",
      unit: "ey.aula",
      pdp: "contribucion",
      moment: "Ayudó a guardar los bloques al final del juego, aunque no los había usado.",
      question: "Al terminar de jugar, pídale que guarde sus juguetes antes de cenar.",
      learn: "Ordenar el aula con los demás.",
      valor: ["Unión", "Guardó lo que era de todos."],
    },
    {
      id: "ey.panuelo",
      unit: "ey.aula",
      pdp: "contribucion",
      moment: "Le llevó un pañuelo a un compañero que lloraba y se quedó a su lado.",
      question: "Pregúntele cómo supo que su compañero estaba triste.",
      learn: "Mirar lo que necesitan los demás.",
      goal: "ey.mirar",
    },
    {
      id: "ey.nombrar-enojo",
      unit: "ey.aula",
      pdp: "ser",
      moment:
        "Dijo «estoy [enojad{o}|triste|cansad{o}]» cuando algo no le gustó, en lugar de gritar.",
      question: "Cuando se enoje, pregúntele cómo se siente y espere.",
      learn: "Ponerle nombre a lo que siente.",
      goal: "ey.sentir",
    },
    {
      id: "ey.pedir-ayuda",
      unit: "ey.aula",
      pdp: "ser",
      moment: "Pidió ayuda con palabras cuando no pudo abrir su lonchera: «¿Me ayudas?».",
      question: "Cuando algo le cueste, espere a que se lo pida con palabras.",
      learn: "Pedir ayuda con palabras.",
      goal: "ey.pedir",
    },
    {
      id: "ey.saludo",
      unit: "ey.aula",
      pdp: "ser",
      moment: "Saludó a su maestra y a su grupo al llegar, los cinco días de la semana.",
      question: "Al llegar a casa, salude usted primero y espere su saludo.",
      learn: "Saludar al llegar.",
    },
    {
      id: "ey.cargo-luces",
      unit: "ey.aula",
      grades: [4, 5],
      pdp: "caracter",
      moment: "Cumplió su cargo de la semana: apagó las luces al salir al patio, todos los días.",
      question: "Encárguele algo pequeño en casa durante toda la semana.",
      learn: "Cumplir un cargo del aula.",
      goal: "ey.ordenar",
    },
    // Mi cuerpo se mueve (Salas de 3 y 5 años)
    {
      id: "ey.vestirse",
      unit: "ey.cuerpo",
      pdp: "ser",
      moment: "Se puso [las zapatillas|la casaca|el mandil] sin ayuda después de psicomotricidad.",
      question: "Deje que se vista sol{o} por la mañana, aunque tarde.",
      learn: "Vestirse con poca ayuda.",
      goal: "ey.solo",
    },
    {
      id: "ey.equilibrio",
      unit: "ey.cuerpo",
      pdp: "oficio",
      moment: "Caminó sobre la línea del patio de punta a punta sin salirse.",
      question: "Pinten una línea con tiza y caminen sobre ella.",
      learn: "Mantener el equilibrio.",
    },
    {
      id: "ey.tijera",
      unit: "ey.cuerpo",
      pdp: "oficio",
      moment:
        "Recortó por la línea [un círculo|una estrella|un cuadrado] con la tijera, sujetando el papel con la otra mano.",
      question: "Dele papel y una tijera de punta redonda para recortar.",
      learn: "Usar la tijera con control.",
    },
    {
      id: "ey.pelota",
      unit: "ey.cuerpo",
      pdp: "caracter",
      moment: "Lanzó la pelota al aro hasta encestar tres veces y la recogió cada vez.",
      question: "Jueguen a lanzar una pelota dentro de una caja.",
      learn: "Lanzar con puntería.",
      goal: "ey.terminar",
    },
    {
      id: "ey.escalera",
      unit: "ey.cuerpo",
      pdp: "ser",
      moment: "Subió y bajó la escalera del patio alternando los pies, sin tomarse de la baranda.",
      question: "Deje que suba las escaleras de la casa sol{o}, con usted cerca.",
      learn: "Subir escaleras alternando los pies.",
      goal: "ey.solo",
    },
    // Plantas (Sala de 4 años)
    {
      id: "ey.regar",
      unit: "ey.plantas",
      pdp: "contribucion",
      moment: "Regó la planta de su mesa y antes tocó la tierra para ver si estaba seca.",
      question: "Dele una planta para que la cuide, y no la riegue usted.",
      learn: "Cuidar una planta.",
      goal: "ey.cuidar",
    },
    {
      id: "ey.medir-frijol",
      unit: "ey.plantas",
      pdp: "oficio",
      moment: "Midió con una tira de papel cuánto creció su frijol y pegó la tira en su cuaderno.",
      question: "Pídale que le cuente cuánto creció su frijol esta semana.",
      learn: "Observar cómo crece una planta.",
    },
    {
      id: "ey.hojas-secas",
      unit: "ey.plantas",
      pdp: "contribucion",
      moment: "Sacó las hojas secas de las macetas del rincón y las llevó al compost.",
      question: "Pídale que saque las hojas secas de una planta de la casa.",
      learn: "Cuidar las plantas del rincón.",
      valor: ["Unión", "Cuidó las plantas de todos, no solo la suya."],
    },
    {
      id: "ey.partes-planta",
      unit: "ey.plantas",
      pdp: "oficio",
      moment: "Dibujó su planta con raíz, tallo y hojas, y dijo para qué sirve cada parte.",
      words: "La raíz está escondida abajo.",
      question: "Pídale que le dibuje una planta de la casa.",
      learn: "Nombrar las partes de una planta.",
    },
    {
      id: "ey.semillas",
      unit: "ey.plantas",
      pdp: "oficio",
      moment: "Separó las semillas de la bandeja en frijoles, maíz y habas, en tres vasitos.",
      question: "Separen juntos los granos de la despensa en grupos.",
      learn: "Clasificar semillas.",
    },
    // La granja (Sala de 5 años): solo pavos reales
    {
      id: "ey.plumas",
      unit: "ey.granja",
      pdp: "oficio",
      moment: "Contó las plumas que juntó en la granja y dijo que eran de pavo real.",
      question: "Pregúntele de qué colores son las plumas del pavo real.",
      learn: "Observar y contar lo que encuentra.",
    },
    {
      id: "ey.pavo-dibujo",
      unit: "ey.granja",
      pdp: "oficio",
      moment:
        "Observó a los pavos reales desde la reja, en silencio, y luego dibujó uno con la cola abierta.",
      question: "Pídale que le cuente qué hace el pavo real cuando abre la cola.",
      learn: "Observar animales y dibujar lo que ve.",
    },
    {
      id: "ey.pavo-agua",
      unit: "ey.granja",
      pdp: "contribucion",
      moment:
        "Llevó con su grupo el balde de agua para los pavos reales y lo sostuvo hasta el bebedero.",
      question: "Encárguele una tarea con agua esta semana: regar o llenar la jarra.",
      learn: "Cuidar a los animales de la granja.",
      goal: "ey.cuidar",
    },
    {
      id: "ey.pavo-pregunta",
      unit: "ey.granja",
      pdp: "oficio",
      moment:
        "Preguntó por qué los pavos reales duermen en lo alto, y su maestra anotó la pregunta para investigarla.",
      question: "Busquen juntos la respuesta a su pregunta sobre los pavos reales.",
      learn: "Hacer preguntas sobre lo que observa.",
      goal: "ey.preguntar",
    },
    // Mi nombre (Sala de 5 años)
    {
      id: "ey.nombre",
      unit: "ey.nombre",
      pdp: "oficio",
      moment: "Escribió su nombre completo en su dibujo, de izquierda a derecha y sin modelo.",
      question: "Pídale que escriba su nombre en la lista de compras.",
      learn: "Escribir su nombre.",
      goal: "ey.solo",
    },
    {
      id: "ey.letra-inicial",
      unit: "ey.nombre",
      pdp: "oficio",
      moment: "Encontró la letra inicial de su nombre en tres carteles del aula.",
      question: "Busquen juntos su letra en los carteles de la calle.",
      learn: "Reconocer las letras de su nombre.",
    },
    {
      id: "ey.leer-imagenes",
      unit: "ey.nombre",
      pdp: "oficio",
      moment: "Leyó las imágenes del cuento y dijo qué pasaba en cada página.",
      question: "Deje que pase las páginas del cuento y le diga qué pasa.",
      learn: "Leer imágenes.",
    },
    {
      id: "ey.carta-dictada",
      unit: "ey.nombre",
      pdp: "ser",
      moment: "Le dictó a su maestra una carta para su familia y la firmó con su nombre.",
      question: "Escríbale un mensaje corto y déjelo en su mochila.",
      learn: "Decir una idea para que otro la escriba.",
    },
    // Mi familia y mi comunidad (Sala de 5 años)
    {
      id: "ey.oficios",
      unit: "ey.comunidad",
      pdp: "oficio",
      moment:
        "Contó a la clase qué trabajo hace una persona de su familia y lo representó con mímica.",
      question: "Pregúntele qué trabajo le gustaría probar un día.",
      learn: "Conocer los trabajos de su comunidad.",
    },
    {
      id: "ey.foto-familia",
      unit: "ey.comunidad",
      pdp: "ser",
      moment: "Llevó una foto de su familia y nombró a cada persona y lo que hace en casa.",
      question: "Pídale que le diga qué hace cada uno en casa.",
      learn: "Reconocer a su familia y sus tareas.",
    },
    {
      id: "ey.tiendita",
      unit: "ey.comunidad",
      pdp: "contribucion",
      moment:
        "Ayudó a ordenar la tiendita del aula y le puso precio a tres productos, del uno al cinco.",
      question: "Jueguen a la tiendita con monedas de juguete.",
      learn: "Usar los números en el juego.",
    },
    // Inglés (Sala de 5 años)
    {
      id: "ey.colores-ingles",
      unit: "ey.ingles",
      pdp: "oficio",
      moment: "Cantó la canción de los colores en inglés y señaló cada color en su ropa.",
      question: "Pídale que le enseñe los colores en inglés.",
      learn: "Nombrar colores en inglés.",
    },
    {
      id: "ey.good-morning",
      unit: "ey.ingles",
      pdp: "ser",
      moment: "Saludó con «Good morning» al entrar a la clase de Inglés, toda la semana.",
      question: "Salúdense en inglés por la mañana.",
      learn: "Saludar en inglés.",
    },
    {
      id: "ey.contar-ingles",
      unit: "ey.ingles",
      pdp: "oficio",
      moment: "Contó en inglés hasta diez mientras saltaba la soga.",
      question: "Cuenten en inglés las gradas de la casa.",
      learn: "Contar hasta diez en inglés.",
    },
    // Without a unit: a value seen
    {
      id: "ey.crayolas",
      pdp: "contribucion",
      moment:
        "Prestó sus crayolas a un compañero que no tenía y al final se las pidió de vuelta con calma.",
      question: "Pregúntele qué sintió cuando prestó sus crayolas.",
      valor: ["Confianza", "Prestó lo suyo y confió en que se lo devolverían."],
      goal: "ey.mirar",
    },
    {
      id: "ey.juguete-encontrado",
      pdp: "caracter",
      moment: "Le entregó a su maestra un juguete que encontró en el patio y que no era suyo.",
      question: "Pregúntele qué hizo con el juguete que encontró.",
      valor: ["Confianza", "Devolvió lo que no era suyo."],
    },
    {
      id: "ey.votar-cuento",
      pdp: "caracter",
      moment: "En la asamblea levantó la mano para votar qué cuento leer y aceptó el que ganó.",
      question: "Voten en casa qué comer el domingo y respeten lo que gane.",
      valor: ["Democracia", "Votó y aceptó lo que eligió el grupo."],
      goal: "ey.turno",
    },
    {
      id: "ey.caida",
      pdp: "contribucion",
      moment: "Se quedó con un compañero que se cayó en el patio y fue a avisar a su maestra.",
      question: "Pregúntele qué hizo cuando su compañero se cayó.",
      valor: ["Unión", "Se ocupó de un compañero antes de volver a jugar."],
      goal: "ey.mirar",
    },
  ],

  global_primary: [
    // Medir, registrar y representar datos (4.º B)
    {
      id: "gp.sombra",
      unit: "gp.datos",
      pdp: "oficio",
      moment: "Midió tres veces la sombra del poste antes de anotar el dato.",
      question: "¿Por qué mediste tres veces?",
      learn: "medir y registrar con precisión.",
    },
    {
      id: "gp.cinta",
      unit: "gp.datos",
      pdp: "oficio",
      moment:
        "Midió con la cinta [el largo del aula|el ancho del patio|la altura de la puerta] y anotó el resultado en centímetros en su tabla.",
      question: "¿Qué fue lo más difícil de medir?",
      learn: "medir con instrumentos y registrar datos en una tabla.",
    },
    {
      id: "gp.encuesta-fruta",
      unit: "gp.datos",
      pdp: "oficio",
      moment:
        "Hizo con su grupo una encuesta sobre la fruta favorita de la clase y contó las respuestas con palotes.",
      question: "¿Qué fruta ganó y por qué crees que ganó?",
      learn: "recoger datos y organizarlos en una tabla.",
    },
    {
      id: "gp.barras",
      unit: "gp.datos",
      pdp: "oficio",
      moment:
        "Dibujó un gráfico de barras con [las lluvias de abril|la asistencia de la semana|la altura de las plantas del huerto] y explicó qué barra era la más alta.",
      question: "¿Qué te dice la barra más alta?",
      learn: "representar datos en un gráfico de barras y explicarlo.",
      goal: "gp.explicar",
    },
    {
      id: "gp.dato-mal",
      unit: "gp.datos",
      pdp: "caracter",
      moment:
        "Revisó su tabla, encontró un dato mal copiado y lo corrigió antes de hacer el gráfico.",
      question: "¿Cómo te diste cuenta del error?",
      learn: "revisar los datos antes de usarlos.",
      goal: "gp.revisar",
      valor: ["Confianza", "Corrigió su error sin esperar a que se lo marcaran."],
    },
    {
      id: "gp.termometro",
      unit: "gp.datos",
      pdp: "oficio",
      moment:
        "Leyó el termómetro del patio a las 8 y a las 12 durante cinco días y anotó las diez medidas.",
      question: "¿A qué hora hizo más calor?",
      learn: "medir y registrar datos durante varios días.",
      goal: "gp.cargo",
    },
    // Fracciones (4.º B)
    {
      id: "gp.medio-cuartos",
      unit: "gp.fracciones",
      pdp: "oficio",
      moment: "Explicó con fichas por qué un medio es igual a dos cuartos.",
      question: "¿Cómo lo demostrarías con comida?",
      learn: "representar fracciones con material concreto.",
      goal: "gp.explicar",
    },
    {
      id: "gp.hoja-cuartos",
      unit: "gp.fracciones",
      pdp: "oficio",
      moment: "Dobló una hoja en cuatro partes iguales y pintó tres para mostrar tres cuartos.",
      question: "¿Dónde viste fracciones fuera del aula?",
      learn: "representar fracciones con material concreto.",
    },
    {
      id: "gp.octavos",
      unit: "gp.fracciones",
      pdp: "oficio",
      moment:
        "Comparó dos tiras de papel y explicó por qué tres octavos es menos que cinco octavos.",
      question: "¿Cómo se lo explicarías a alguien de primero?",
      learn: "comparar fracciones de igual denominador.",
      goal: "gp.explicar",
    },
    {
      id: "gp.cinta-cuatro",
      unit: "gp.fracciones",
      pdp: "oficio",
      moment:
        "Repartió una cinta de un metro en cuatro partes iguales y comprobó cada parte con la regla.",
      question: "¿Cuánto medía cada parte?",
      learn: "fracciones en situaciones cotidianas.",
    },
    {
      id: "gp.recta-cuarto",
      unit: "gp.fracciones",
      pdp: "ser",
      moment: "Se equivocó dos veces al ubicar un cuarto en la recta y a la tercera lo ubicó bien.",
      question: "¿Qué cambiaste la tercera vez?",
      learn: "ubicar fracciones en la recta numérica.",
      goal: "gp.pedir",
    },
    {
      id: "gp.receta",
      unit: "gp.fracciones",
      pdp: "contribucion",
      moment:
        "Midió con su grupo medio litro de agua y un cuarto de taza de avena para la receta de la clase.",
      question: "¿Qué otra receta usa fracciones?",
      learn: "fracciones en situaciones cotidianas.",
    },
    // Leer en voz alta y defender una idea (4.º B)
    {
      id: "gp.conclusion",
      unit: "gp.voz",
      pdp: "oficio",
      moment: "Reescribió su conclusión después de escuchar una objeción.",
      question: "¿Qué te hizo cambiar de idea?",
      learn: "argumentar y revisar un texto.",
      goal: "gp.revisar",
    },
    {
      id: "gp.poema",
      unit: "gp.voz",
      pdp: "ser",
      moment: "Leyó su poema en voz alta y cambió el final después de leerlo.",
      question: "¿Por qué cambiaste el final?",
      learn: "revisar un texto propio.",
      goal: "gp.hablar",
    },
    {
      id: "gp.cuento-publico",
      unit: "gp.voz",
      pdp: "ser",
      moment:
        "Leyó en voz alta su cuento ante la clase y levantó la vista al final de cada párrafo.",
      question: "¿Qué parte de tu cuento te gusta más leer?",
      learn: "leer con fluidez un texto propio.",
      goal: "gp.hablar",
    },
    {
      id: "gp.debate-recreo",
      unit: "gp.voz",
      pdp: "caracter",
      moment:
        "En el debate sobre el recreo dio dos razones para su idea y escuchó la del otro grupo hasta el final.",
      question: "¿Qué razón del otro grupo te pareció buena?",
      learn: "sostener una opinión con una razón.",
      valor: ["Democracia", "Defendió su idea y escuchó la contraria."],
    },
    {
      id: "gp.no-de-acuerdo",
      unit: "gp.voz",
      pdp: "ser",
      moment:
        "Pidió la palabra para decir que no estaba de acuerdo con una idea y explicó por qué, sin levantar la voz.",
      question: "¿Cómo te sentiste al decir que no estabas de acuerdo?",
      learn: "sostener una opinión con una razón.",
      valor: ["Democracia", "Dijo lo que pensaba con respeto por quien pensaba distinto."],
      goal: "gp.hablar",
    },
    {
      id: "gp.leer-pausas",
      unit: "gp.voz",
      pdp: "oficio",
      moment:
        "Marcó con lápiz las pausas de su texto antes de leerlo y luego lo leyó respetando cada una.",
      question: "¿Para qué te sirvieron las marcas?",
      learn: "preparar una lectura en voz alta.",
    },
    // El agua (4.º B, 6.º A)
    {
      id: "gp.canos",
      unit: "gp.agua",
      pdp: "contribucion",
      moment: "Revisó con su grupo los caños del colegio y anotó cuáles goteaban.",
      question: "¿Cuánta agua crees que se pierde en un día?",
      learn: "proponer acciones para cuidar el agua en la escuela.",
      goal: "gp.cuidar",
    },
    {
      id: "gp.vaso-goteo",
      unit: "gp.agua",
      pdp: "oficio",
      moment: "Midió cuánta agua se juntaba en una hora bajo un caño que goteaba: casi un vaso.",
      question: "¿Qué harías con ese dato?",
      learn: "medir el agua que se pierde.",
    },
    {
      id: "gp.cartel-cano",
      unit: "gp.agua",
      pdp: "contribucion",
      moment:
        "Hizo un cartel para cerrar bien el caño y lo pegó junto al lavadero del segundo piso.",
      question: "¿Qué escribiste en el cartel?",
      learn: "proponer acciones para cuidar el agua.",
      valor: ["Unión", "Pensó en algo que es de todos."],
      goal: "gp.cuidar",
    },
    {
      id: "gp.camino-agua",
      unit: "gp.agua",
      pdp: "oficio",
      moment: "Explicó con un mapa de dónde viene el agua que llega a las casas de Tacna.",
      question: "¿Qué te sorprendió del camino del agua?",
      learn: "conocer el agua de nuestra ciudad.",
      goal: "gp.explicar",
    },
    {
      id: "gp.ducha",
      unit: "gp.agua",
      grades: [6],
      pdp: "contribucion",
      moment:
        "Comparó cuánta agua usa una ducha corta y una larga, con el tiempo que midió en su casa.",
      question: "¿Qué propondrías en casa?",
      learn: "usar datos para cuidar el agua.",
    },
    // Leer y escribir textos cortos (2.º A)
    {
      id: "gp.lee-cuento",
      unit: "gp.lectura",
      pdp: "oficio",
      moment:
        "Leyó sin ayuda un cuento corto de la biblioteca del aula y contó el final en la ronda.",
      question: "¿Cómo termina el cuento?",
      learn: "leer un texto corto y contar qué pasó.",
    },
    {
      id: "gp.oraciones",
      unit: "gp.lectura",
      pdp: "oficio",
      moment:
        "Escribió tres oraciones sobre su animal favorito, con mayúscula al inicio y punto al final.",
      question: "¿Qué más escribirías sobre ese animal?",
      learn: "escribir oraciones completas.",
      goal: "gp.revisar",
    },
    {
      id: "gp.silabas",
      unit: "gp.lectura",
      pdp: "oficio",
      moment: "Separó en sílabas las palabras del dictado dando palmadas y corrigió dos.",
      question: "¿Cuál fue la palabra más larga?",
      learn: "separar palabras en sílabas.",
    },
    {
      id: "gp.carta",
      unit: "gp.lectura",
      pdp: "ser",
      moment:
        "Escribió una carta corta para [su abuela|un amigo de otra sección|su hermano] y la dobló para entregarla.",
      question: "¿Qué contaste en la carta?",
      learn: "escribir una carta corta.",
    },
    {
      id: "gp.instrucciones-juego",
      unit: "gp.lectura",
      pdp: "contribucion",
      moment: "Leyó en voz alta las instrucciones del juego para su grupo, palabra por palabra.",
      question: "¿Qué decía la instrucción más difícil?",
      learn: "leer en voz alta para otros.",
      goal: "gp.hablar",
    },
    // Sumar y restar hasta 100 (2.º A)
    {
      id: "gp.regletas",
      unit: "gp.sumas",
      pdp: "oficio",
      moment:
        "Sumó con las regletas [veintitrés más quince|treinta y cuatro más doce|cuarenta más diecinueve] y comprobó el resultado contando.",
      question: "¿Cómo comprobaste que estaba bien?",
      learn: "sumar hasta cien con material concreto.",
    },
    {
      id: "gp.vuelto",
      unit: "gp.sumas",
      pdp: "oficio",
      moment: "En la tiendita del aula pagó con monedas de juguete y calculó su vuelto.",
      question: "¿Cuánto vuelto te dieron?",
      learn: "restar en situaciones de compra.",
    },
    {
      id: "gp.problema-inventado",
      unit: "gp.sumas",
      pdp: "contribucion",
      moment:
        "Inventó un problema de resta con las figuritas del aula y se lo dio a resolver a su grupo.",
      question: "¿Qué problema inventaste?",
      learn: "plantear problemas de resta.",
      goal: "gp.explicar",
    },
    {
      id: "gp.decenas",
      unit: "gp.sumas",
      pdp: "oficio",
      moment: "Contó de diez en diez hasta cien con los paquetes de palitos, sin saltarse ninguno.",
      question: "¿Para qué sirve contar de diez en diez?",
      learn: "agrupar de diez en diez.",
    },
    {
      id: "gp.resta-ayuda",
      unit: "gp.sumas",
      pdp: "ser",
      moment:
        "Se trabó con una resta, pidió ayuda y después terminó las demás sin ayuda, con la recta numérica.",
      question: "¿Qué te ayudó a seguir?",
      learn: "restar con la recta numérica.",
      goal: "gp.pedir",
    },
    // Los seres vivos (2.º A)
    {
      id: "gp.lupa",
      unit: "gp.seres",
      pdp: "oficio",
      moment: "Buscó insectos con la lupa en el huerto y dibujó una hormiga con sus seis patas.",
      question: "¿Qué otros animales pequeños encontraste?",
      learn: "observar seres vivos con la lupa.",
    },
    {
      id: "gp.vivo-no-vivo",
      unit: "gp.seres",
      pdp: "oficio",
      moment:
        "Clasificó las tarjetas en seres vivos y no vivos, y explicó por qué una semilla está viva.",
      question: "¿Cómo sabes que una semilla está viva?",
      learn: "distinguir seres vivos y no vivos.",
      goal: "gp.explicar",
    },
    {
      id: "gp.lenteja",
      unit: "gp.seres",
      pdp: "caracter",
      moment: "Anotó durante cinco días si su planta de lenteja tenía hojas nuevas.",
      question: "¿Qué cambió en tu planta de un día a otro?",
      learn: "registrar los cambios de una planta.",
      goal: "gp.cargo",
    },
    {
      id: "gp.pavos",
      unit: "gp.seres",
      pdp: "oficio",
      moment: "Observó a los pavos reales de la granja y anotó qué comían y a qué hora.",
      question: "¿Qué más te gustaría saber de los pavos reales?",
      learn: "observar animales y registrar lo que hacen.",
    },
    // Mi escuela (2.º A)
    {
      id: "gp.entrevista-granja",
      unit: "gp.escuela",
      pdp: "oficio",
      moment:
        "Entrevistó con su grupo a la persona que cuida la granja del colegio y anotó dos respuestas.",
      question: "¿Qué te contó sobre su trabajo?",
      learn: "conocer a las personas que cuidan la escuela.",
    },
    {
      id: "gp.plano-aula",
      unit: "gp.escuela",
      pdp: "oficio",
      moment: "Dibujó el plano de su aula y marcó la puerta, las ventanas y su sitio.",
      question: "¿Dónde pondrías algo nuevo en el aula?",
      learn: "representar su escuela en un plano.",
    },
    {
      id: "gp.turno-pizarra",
      unit: "gp.escuela",
      pdp: "caracter",
      moment: "Propuso a su grupo un turno para borrar la pizarra y lo cumplió el día que le tocó.",
      question: "¿Cómo eligieron los turnos?",
      learn: "organizarse para cuidar el aula.",
      goal: "gp.cargo",
      valor: ["Democracia", "Su grupo votó la propuesta de turnos y la cumplieron."],
    },
    // Inglés (2.º A)
    {
      id: "gp.objetos-ingles",
      unit: "gp.ingles-bajo",
      pdp: "oficio",
      moment: "Nombró en inglés diez objetos del aula, señalando cada uno.",
      question: "¿Qué palabras en inglés ya usas en casa?",
      learn: "nombrar objetos del aula en inglés.",
    },
    {
      id: "gp.how-old",
      unit: "gp.ingles-bajo",
      pdp: "ser",
      moment: "Respondió en inglés a la pregunta «How old are you?» con una oración completa.",
      question: "¿Qué otra pregunta en inglés sabes responder?",
      learn: "responder preguntas sencillas en inglés.",
      goal: "gp.hablar",
    },
    {
      id: "gp.dias-ingles",
      unit: "gp.ingles-bajo",
      pdp: "oficio",
      moment:
        "Cantó con su grupo la canción de los días de la semana en inglés y marcó el día en el calendario.",
      question: "¿Qué día de la semana te gusta más y por qué?",
      learn: "decir los días de la semana en inglés.",
    },
    // El texto argumentativo (6.º A)
    {
      id: "gp.areas-verdes",
      unit: "gp.argumento",
      pdp: "oficio",
      moment:
        "Escribió un texto de tres párrafos a favor de más áreas verdes en Tacna, con dos datos y su fuente.",
      question: "¿Qué dato te costó más encontrar?",
      learn: "escribir un texto argumentativo con datos.",
    },
    {
      id: "gp.objecion",
      unit: "gp.argumento",
      pdp: "ser",
      moment:
        "En el debate respondió a una objeción con un ejemplo, sin repetir su primer argumento.",
      question: "¿Qué objeción te hicieron?",
      learn: "defender una postura con ejemplos.",
      valor: ["Democracia", "Respondió con razones a quien pensaba distinto."],
      goal: "gp.hablar",
    },
    {
      id: "gp.revision-par",
      unit: "gp.argumento",
      pdp: "contribucion",
      moment:
        "Revisó el texto de un compañero con la lista de criterios y le dejó dos sugerencias escritas.",
      question: "¿Qué sugerencia le diste?",
      learn: "revisar un texto con criterios.",
      goal: "gp.ayudar",
    },
    {
      id: "gp.introduccion",
      unit: "gp.argumento",
      pdp: "caracter",
      moment: "Reescribió su introducción tres veces hasta dejarla en dos oraciones.",
      question: "¿Qué quitaste en la última versión?",
      learn: "revisar y mejorar un texto propio.",
      goal: "gp.revisar",
    },
    // Porcentajes (6.º A)
    {
      id: "gp.descuentos",
      unit: "gp.porcentajes",
      pdp: "oficio",
      moment:
        "Calculó el descuento de tres productos del folleto de un supermercado y lo comprobó con la calculadora.",
      question: "¿Qué descuento te pareció de verdad conveniente?",
      learn: "calcular porcentajes en situaciones reales.",
    },
    {
      id: "gp.pan",
      unit: "gp.porcentajes",
      pdp: "oficio",
      moment: "Usó una regla de tres para ajustar una receta de pan de cuatro a diez porciones.",
      question: "¿Qué ingrediente fue más difícil de calcular?",
      learn: "resolver problemas de proporcionalidad.",
    },
    {
      id: "gp.mitad",
      unit: "gp.porcentajes",
      pdp: "oficio",
      moment: "Explicó en la pizarra por qué el 50 % de 30 es lo mismo que la mitad de 30.",
      question: "¿Dónde usarías porcentajes fuera del colegio?",
      learn: "relacionar porcentajes y fracciones.",
      goal: "gp.explicar",
    },
    // Circuitos (6.º A)
    {
      id: "gp.circuito",
      unit: "gp.circuitos",
      pdp: "oficio",
      moment:
        "Armó un circuito con una pila, dos cables y un foco, y encontró por qué no encendía.",
      question: "¿Qué estaba mal en el circuito?",
      learn: "armar un circuito eléctrico simple.",
    },
    {
      id: "gp.conductores",
      unit: "gp.circuitos",
      pdp: "oficio",
      moment:
        "Probó con su grupo qué materiales dejan pasar la corriente y anotó los resultados en una tabla.",
      question: "¿Qué material te sorprendió?",
      learn: "clasificar materiales conductores y aislantes.",
    },
    {
      id: "gp.enchufados",
      unit: "gp.circuitos",
      pdp: "contribucion",
      moment:
        "Hizo la lista de los aparatos que quedan enchufados en el aula al salir y propuso apagarlos.",
      question: "¿Qué aparato gasta luz aunque esté apagado?",
      learn: "proponer formas de ahorrar energía.",
      valor: ["Unión", "Pensó en algo que es de toda la sección."],
      goal: "gp.cuidar",
    },
    // Inglés (6.º A)
    {
      id: "gp.correo-ingles",
      unit: "gp.ingles-alto",
      pdp: "oficio",
      moment:
        "Escribió en inglés un correo corto para invitar a un amigo a su cumpleaños, con fecha, hora y lugar.",
      question: "¿Cómo empezaste el correo?",
      learn: "escribir un mensaje corto en inglés.",
    },
    {
      id: "gp.presentacion-ingles",
      unit: "gp.ingles-alto",
      pdp: "ser",
      moment: "Presentó en inglés su lugar favorito de Tacna durante un minuto, con tres fotos.",
      question: "¿Qué palabra en inglés te faltó?",
      learn: "presentar un tema breve en inglés.",
      goal: "gp.hablar",
    },
    {
      id: "gp.lectura-ingles",
      unit: "gp.ingles-alto",
      pdp: "oficio",
      moment:
        "Leyó un texto en inglés sobre animales de la selva y respondió cinco preguntas por escrito.",
      question: "¿Qué animal del texto no conocías?",
      learn: "comprender un texto breve en inglés.",
    },
    // Without a unit: a value seen
    {
      id: "gp.riego",
      pdp: "caracter",
      moment: "Organizó el turno de riego del huerto sin que nadie se lo pidiera.",
      question: "¿Cómo decidiste a quién le tocaba?",
      valor: ["Unión", "Pensó en una tarea que es de todos."],
      goal: "gp.cargo",
    },
    {
      id: "gp.cartuchera",
      pdp: "caracter",
      moment: "Llevó a la mesa de objetos perdidos una cartuchera que encontró en el patio.",
      question: "¿Qué pensaste cuando encontraste la cartuchera?",
      valor: ["Confianza", "Devolvió lo que no era suyo sin que nadie lo viera."],
    },
    {
      id: "gp.fila-kiosko",
      pdp: "contribucion",
      moment:
        "Dejó su lugar en la fila del kiosko a un niño de primero que se había quedado atrás.",
      question: "¿Por qué le diste tu lugar?",
      valor: ["Unión", "Pensó en alguien más pequeño."],
    },
    {
      id: "gp.asamblea-voto",
      pdp: "caracter",
      moment:
        "En la asamblea de aula votó por una propuesta distinta de la que ganó y después ayudó a ponerla en marcha.",
      question: "¿Cómo te sentiste cuando ganó la otra propuesta?",
      valor: ["Democracia", "Aceptó lo que decidió el grupo y ayudó a cumplirlo."],
    },
    {
      id: "gp.explica-tarea",
      pdp: "contribucion",
      moment: "Le explicó la tarea en el recreo a un compañero que faltó el lunes.",
      question: "¿Qué fue lo más difícil de explicar?",
      valor: ["Unión", "Dedicó su recreo a un compañero."],
      goal: "gp.ayudar",
    },
    {
      id: "gp.pieza-perdida",
      pdp: "caracter",
      moment: "Contó a su grupo que había perdido una pieza del material y propuso cómo reponerla.",
      question: "¿Qué propusiste para reponerla?",
      valor: ["Confianza", "Dijo lo que pasó antes de que alguien preguntara."],
    },
    {
      id: "gp.asamblea-espera",
      pdp: "ser",
      moment: "Esperó a que todos terminaran de hablar antes de dar su idea en la asamblea.",
      question: "¿Qué idea diste en la asamblea?",
      valor: ["Democracia", "Escuchó a todos antes de hablar."],
      goal: "gp.turno",
    },
    {
      id: "gp.reciclaje-caja",
      pdp: "contribucion",
      moment: "Propuso separar los papeles del aula para reciclarlos y armó la caja.",
      question: "¿Qué pusiste primero en la caja?",
      valor: ["Unión", "Propuso algo para el aula entera."],
      goal: "gp.cuidar",
    },
  ],

  global_secondary: [
    // Paradise Ascend (3.º A Explora, 5.º B Decide y postula)
    {
      id: "gs.tia-enfermera",
      unit: "gs.ascend",
      grades: [3],
      pdp: "oficio",
      moment: "Entrevisté a mi tía, que es enfermera. Me sorprendió cuántas horas pasa de pie.",
      tutorLine: "Trajo la entrevista escrita a tutoría el lunes.",
      question: "¿Qué le preguntarías ahora?",
      learn: "Investigar una profesión hablando con quien la ejerce.",
    },
    {
      id: "gs.lista-profesiones",
      unit: "gs.ascend",
      grades: [3],
      pdp: "oficio",
      moment:
        "Hice una lista de cinco profesiones que me llaman la atención y al lado puse qué sé de cada una. De dos no sé casi nada.",
      tutorLine: "La revisamos juntos en tutoría.",
      question: "¿Por cuál vas a empezar a averiguar?",
      learn: "Hacer una primera lista de profesiones.",
    },
    {
      id: "gs.taller",
      unit: "gs.ascend",
      grades: [3],
      pdp: "oficio",
      moment:
        "Acompañé a mi papá un sábado a su taller de soldadura y anoté todo lo que hace en una mañana.",
      tutorLine: "Compartió lo que anotó con su grupo el lunes.",
      question: "¿Qué parte del trabajo no te imaginabas?",
      learn: "Observar una profesión de cerca.",
    },
    {
      id: "gs.preguntas-arquitecta",
      unit: "gs.ascend",
      grades: [3],
      pdp: "oficio",
      moment:
        "Preparé seis preguntas para entrevistar a una arquitecta. Tuve que cambiar dos porque eran muy generales.",
      tutorLine: "Las corrigió después de la primera lectura, sin ayuda.",
      question: "¿Cuál es tu mejor pregunta?",
      learn: "Preparar una entrevista sobre una profesión.",
      goal: "gs.revisar",
    },
    {
      id: "gs.tabla-carreras",
      unit: "gs.ascend",
      grades: [5],
      pdp: "oficio",
      moment:
        "Hice una tabla con tres carreras que me interesan: dónde se estudian, cuánto duran y qué cursos tienen.",
      tutorLine: "La revisamos en tutoría y agregó una columna con costos.",
      question: "¿Qué columna te ayudó más a decidir?",
      learn: "Comparar opciones de estudio con información.",
      goal: "gs.decidir",
    },
    {
      id: "gs.carta-motivacion",
      unit: "gs.ascend",
      grades: [5],
      pdp: "ser",
      moment:
        "Escribí el primer borrador de mi carta de motivación. Me costó escribir por qué quiero estudiar eso.",
      tutorLine: "Escribió dos versiones en la semana.",
      question: "¿Qué pusiste al final de la carta?",
      learn: "Preparar una postulación.",
      goal: "gs.decidir",
    },
    {
      id: "gs.charla-becas",
      unit: "gs.ascend",
      grades: [5],
      pdp: "oficio",
      moment:
        "Fui a la charla de orientación de una universidad de Tacna y pregunté por las becas.",
      tutorLine: "Trajo el folleto y lo compartió con la sección.",
      question: "¿Qué te respondieron sobre las becas?",
      learn: "Informarse antes de decidir.",
    },
    {
      id: "gs.hablar-casa",
      unit: "gs.ascend",
      grades: [5],
      pdp: "ser",
      moment:
        "Hablé en casa de las dos opciones que tengo después del colegio y mostré mi tabla de comparación.",
      tutorLine: "Lo contó en tutoría al día siguiente.",
      question: "¿Qué te preguntaron en casa?",
      learn: "Decidir con su familia, con información.",
      goal: "gs.decidir",
    },
    // Paradise Ascend, 4.º Compara (4.º A, seed revision 3)
    {
      id: "gs.perfil-vocacional",
      unit: "gs.ascend",
      grades: [4],
      pdp: "ser",
      moment:
        "Crucé en una hoja lo que me apasiona, lo que me sale bien y lo que valoro. Me quedaron tres carreras para investigar.",
      tutorLine: "Lo trabajó en tutoría y se llevó la hoja a casa.",
      question: "¿Cuál de las tres te dio más curiosidad?",
      learn: "Definir su perfil vocacional.",
    },
    {
      id: "gs.calculadora",
      unit: "gs.ascend",
      grades: [4],
      pdp: "oficio",
      moment:
        "Usé el Global Calculator para ver cuánto cuesta vivir un mes en dos ciudades. Anoté vivienda, comida y transporte.",
      tutorLine: "Comparó las dos ciudades con los mismos criterios.",
      question: "¿Qué gasto te sorprendió?",
      learn: "Comparar ciudades y costos con los mismos criterios.",
    },
    {
      id: "gs.requisitos",
      unit: "gs.ascend",
      grades: [4],
      pdp: "oficio",
      moment:
        "Busqué qué pide cada universidad para entrar: examen de admisión, certificado de inglés o entrevista. Son muy distintas entre sí.",
      tutorLine: "Hizo una tabla con lo que encontró y la explicó a su grupo.",
      question: "¿Qué requisito no conocías?",
      learn: "Comparar requisitos de ingreso.",
    },
    {
      id: "gs.guia-ciudad",
      unit: "gs.ascend",
      grades: [4],
      pdp: "ser",
      moment:
        "Leí la guía de una ciudad y anoté las tres preguntas que trae para conversar en familia.",
      tutorLine: "Eligió la pregunta que quiere hacer primero en casa.",
      question: "¿Qué pregunta quieres hacernos primero?",
      learn: "Preparar una conversación en familia sobre dónde estudiar.",
    },
    // Funciones lineales (3.º A)
    {
      id: "gs.dos-formas",
      unit: "gs.funciones",
      pdp: "oficio",
      moment: "Resolví el problema de la función lineal de dos formas y las comparé.",
      tutorLine: "Mostró las dos soluciones en la pizarra.",
      question: "¿Cuál forma te convenció más?",
      learn: "modelar con una función lineal.",
    },
    {
      id: "gs.taxi",
      unit: "gs.funciones",
      pdp: "oficio",
      moment:
        "Armé la tabla y el gráfico de lo que cobra un taxi por kilómetro. Me di cuenta de que la tarifa base es donde empieza la recta.",
      tutorLine: "Lo explicó a su grupo con el gráfico.",
      question: "¿Qué significa la inclinación de la recta?",
      learn: "modelar una situación real con una función lineal.",
      goal: "gs.explicar",
    },
    {
      id: "gs.pendiente",
      unit: "gs.funciones",
      pdp: "caracter",
      moment:
        "Me equivoqué en el signo de la pendiente en la práctica. Volví a hacer los cuatro ejercicios en casa.",
      tutorLine: "Me trajo los ejercicios corregidos el lunes.",
      question: "¿Cómo vas a revisar el signo la próxima vez?",
      learn: "funciones lineales en problemas reales.",
      goal: "gs.revisar",
    },
    // La entrevista (3.º A)
    {
      id: "gs.quiosco",
      unit: "gs.entrevista",
      pdp: "oficio",
      moment:
        "Grabé con permiso la entrevista a la señora del quiosco. Transcribirla me tomó el doble de lo que pensé.",
      tutorLine: "Entregó la transcripción completa a tiempo.",
      question: "¿Qué respuesta te sorprendió?",
      learn: "conducir una entrevista con preguntas abiertas.",
    },
    {
      id: "gs.ensayo-entrevista",
      unit: "gs.entrevista",
      pdp: "ser",
      moment:
        "Practiqué la entrevista con un compañero antes de hacerla de verdad. Me di cuenta de que yo hablaba más que el entrevistado.",
      tutorLine: "Ajustó su guion después del ensayo.",
      question: "¿Qué cambiaste después de practicar?",
      learn: "preparar y conducir una entrevista.",
      goal: "gs.hablar",
    },
    // Energía en casa (3.º A)
    {
      id: "gs.agua-colegio",
      unit: "gs.energia",
      pdp: "oficio",
      moment:
        "Hoy presenté mi gráfico de consumo de agua del colegio. Me preguntaron por qué subía los lunes y no lo sabía.",
      tutorLine: "Se llevó la pregunta para investigarla.",
      question: "¿Qué crees que pasa los lunes?",
      learn: "medir el consumo y proponer un ahorro.",
    },
    {
      id: "gs.factura",
      unit: "gs.energia",
      pdp: "contribucion",
      moment: "Expliqué a mi grupo cómo leer una factura de luz.",
      tutorLine: "Trajo una factura de su casa, con permiso.",
      question: "¿Qué parte de la factura te costó entender?",
      learn: "energía en casa.",
      goal: "gs.explicar",
    },
    {
      id: "gs.terma",
      unit: "gs.energia",
      pdp: "contribucion",
      moment:
        "Medí cuánto gasta la terma de mi casa en una semana. Propuse que nos bañemos en horario seguido para no prenderla dos veces.",
      tutorLine: "Trajo la lectura del medidor de cuatro días.",
      question: "¿Qué te dijeron en casa de tu propuesta?",
      learn: "medir el consumo de un aparato y proponer un ahorro.",
    },
    // La noticia (1.º A)
    {
      id: "gs.noticia-feria",
      unit: "gs.noticia",
      pdp: "oficio",
      moment:
        "Escribí una noticia sobre la feria de ciencias del colegio respondiendo qué, quién, cuándo, dónde y por qué.",
      tutorLine: "La publicamos en el periódico mural.",
      question: "¿Qué dato te faltó para tu noticia?",
      learn: "escribir una noticia.",
    },
    {
      id: "gs.dos-noticias",
      unit: "gs.noticia",
      pdp: "oficio",
      moment:
        "Comparé dos noticias sobre el mismo tema y encontré que una tenía una opinión escondida.",
      tutorLine: "Lo explicó en clase con ejemplos de las dos.",
      question: "¿Cómo te diste cuenta de la opinión?",
      learn: "distinguir hechos de opiniones.",
      goal: "gs.explicar",
    },
    {
      id: "gs.columna",
      unit: "gs.noticia",
      pdp: "ser",
      moment:
        "Leí en voz alta mi columna de opinión. Al principio me temblaba la voz, después ya no.",
      tutorLine: "Leyó completa, sin saltarse ningún párrafo.",
      question: "¿Qué te ayudó a calmarte?",
      learn: "expresar una opinión por escrito y en voz alta.",
      goal: "gs.hablar",
    },
    // Ecuaciones (1.º A)
    {
      id: "gs.comprobar",
      unit: "gs.ecuaciones",
      pdp: "caracter",
      moment:
        "Resolví diez ecuaciones y comprobé cada resultado reemplazando la x. Encontré dos errores míos.",
      tutorLine: "Revisó sin que se lo pidieran.",
      question: "¿Qué error se te repite?",
      learn: "resolver ecuaciones de primer grado y comprobarlas.",
      goal: "gs.revisar",
    },
    {
      id: "gs.edades",
      unit: "gs.ecuaciones",
      pdp: "contribucion",
      moment: "Planteé una ecuación con las edades de mi familia y se la di a resolver a mi grupo.",
      tutorLine: "El grupo la resolvió en diez minutos.",
      question: "¿Cómo armaste el problema?",
      learn: "plantear ecuaciones a partir de situaciones.",
    },
    {
      id: "gs.balanza",
      unit: "gs.ecuaciones",
      pdp: "ser",
      moment:
        "No entendía cómo pasar términos al otro lado. Pedí que me lo explicaran con la balanza y ahí lo entendí.",
      tutorLine: "Pidió ayuda en la misma clase.",
      question: "¿Qué tiene que ver la balanza con la ecuación?",
      learn: "ecuaciones de primer grado.",
      goal: "gs.pedir",
    },
    // La célula (1.º A)
    {
      id: "gs.microscopio",
      unit: "gs.celula",
      pdp: "oficio",
      moment: "Vi por primera vez células de cebolla en el microscopio y las dibujé con su núcleo.",
      tutorLine: "Su dibujo quedó en el cuaderno de laboratorio.",
      question: "¿Qué esperabas ver y qué viste?",
      learn: "observar células en el microscopio.",
    },
    {
      id: "gs.plastilina",
      unit: "gs.celula",
      pdp: "oficio",
      moment: "Armé con plastilina una célula animal y le puse una etiqueta a cada parte.",
      tutorLine: "Lo presentó en clase el jueves.",
      question: "¿Qué parte de la célula te costó entender?",
      learn: "reconocer las partes de la célula.",
    },
    {
      id: "gs.guardar-microscopios",
      unit: "gs.celula",
      pdp: "contribucion",
      moment:
        "Me quedé a limpiar y guardar los microscopios al final de la clase, aunque no me tocaba.",
      tutorLine: "Se quedó hasta que todo estuvo en su caja.",
      question: "¿Por qué decidiste quedarte?",
      learn: "cuidar el material del laboratorio.",
      valor: ["Unión", "Cuidó el material que usa toda la sección."],
    },
    // Problemas de mi ciudad (1.º A)
    {
      id: "gs.bolsas",
      unit: "gs.ciudad",
      pdp: "contribucion",
      moment:
        "Con mi grupo contamos las bolsas de basura que había en dos cuadras cerca del colegio. Fueron veintitrés.",
      tutorLine: "Presentaron el conteo con fotos de la calle, sin personas.",
      question: "¿Qué propondrías para esas dos cuadras?",
      learn: "investigar un problema de la ciudad con datos.",
      goal: "gs.aportar",
    },
    {
      id: "gs.carta-municipio",
      unit: "gs.ciudad",
      pdp: "contribucion",
      moment:
        "Escribí una carta a la municipalidad para pedir un tacho en el paradero del colegio.",
      tutorLine: "La carta salió firmada por toda la sección.",
      question: "¿Qué respuesta esperas?",
      learn: "proponer soluciones a un problema local.",
      goal: "gs.aportar",
    },
    {
      id: "gs.encuesta-transporte",
      unit: "gs.ciudad",
      pdp: "oficio",
      moment:
        "Hice una encuesta a quince vecinos sobre el transporte. La mayoría tarda más de media hora en llegar a su trabajo.",
      tutorLine: "Tabuló las quince respuestas en clase.",
      question: "¿Qué te dijo la persona que más tarda?",
      learn: "recoger opiniones con una encuesta.",
    },
    // Inglés (1.º A, 5.º B)
    {
      id: "gs.primer-dia-ingles",
      unit: "gs.ingles",
      grades: [1],
      pdp: "ser",
      moment:
        "Escribí en inglés sobre mi primer día en secundaria. Usé el pasado en todo el texto.",
      tutorLine: "Lo leyó en voz alta en la clase de Inglés.",
      question: "¿Qué palabra nueva aprendiste al escribirlo?",
      learn: "contar una experiencia en inglés.",
    },
    {
      id: "gs.receta-ingles",
      unit: "gs.ingles",
      grades: [1],
      pdp: "contribucion",
      moment: "Expliqué en inglés a mi grupo cómo se prepara una receta de mi casa, paso por paso.",
      tutorLine: "Su grupo la siguió sin pasar al español.",
      question: "¿Qué paso fue más difícil de decir en inglés?",
      learn: "dar instrucciones en inglés.",
      goal: "gs.explicar",
    },
    {
      id: "gs.debate-ingles",
      unit: "gs.ingles",
      grades: [5],
      pdp: "ser",
      moment:
        "Defendí en inglés la postura en contra en el debate sobre el uso del celular. Miré mi guion solo una vez.",
      tutorLine: "Preparó su intervención en dos días.",
      question: "¿Qué argumento del otro equipo te hizo pensar?",
      learn: "debatir en inglés con argumentos.",
      goal: "gs.hablar",
    },
    {
      id: "gs.charla-ingles",
      unit: "gs.ingles",
      grades: [5],
      pdp: "oficio",
      moment: "Vi una charla corta en inglés sin subtítulos y escribí sus tres ideas principales.",
      tutorLine: "Comparó sus ideas con las de su grupo.",
      question: "¿Qué idea entendiste a la primera?",
      learn: "comprender una charla en inglés.",
    },
    // El ensayo (5.º B)
    {
      id: "gs.ensayo-agua",
      unit: "gs.ensayo",
      pdp: "oficio",
      moment:
        "Terminé el primer borrador de mi ensayo sobre el agua en Tacna. Tiene cuatro páginas y tres fuentes.",
      tutorLine: "Lo entregó un día antes del plazo.",
      question: "¿Qué fuente te sirvió más?",
      learn: "escribir un ensayo con fuentes.",
    },
    {
      id: "gs.preguntas-margen",
      unit: "gs.ensayo",
      pdp: "caracter",
      moment:
        "Me devolvieron el ensayo con preguntas en el margen. Respondí cada una en una segunda versión.",
      tutorLine: "Comparamos las dos versiones en tutoría.",
      question: "¿Qué pregunta del margen te costó responder?",
      learn: "revisar un texto a partir de comentarios.",
      goal: "gs.revisar",
    },
    // Estadística (5.º B)
    {
      id: "gs.temperaturas",
      unit: "gs.estadistica",
      pdp: "oficio",
      moment:
        "Calculé la media y la mediana de las temperaturas de Tacna en abril. No salieron iguales y busqué por qué.",
      tutorLine: "Lo explicó a la clase con los datos del mes.",
      question: "¿Por qué salieron distintas?",
      learn: "calcular medidas de tendencia central.",
      goal: "gs.explicar",
    },
    {
      id: "gs.dado",
      unit: "gs.estadistica",
      pdp: "oficio",
      moment:
        "Lancé un dado cien veces con mi grupo y comparé lo que salió con lo que dice la probabilidad.",
      tutorLine: "Anotaron los cien lanzamientos en una tabla.",
      question: "¿Qué te sorprendió del experimento?",
      learn: "comparar la probabilidad teórica y la experimental.",
    },
    // Química (5.º B)
    {
      id: "gs.ph",
      unit: "gs.quimica",
      pdp: "oficio",
      moment:
        "Medí el pH de cinco productos de limpieza de mi casa con tiras indicadoras. El más ácido fue el que menos esperaba.",
      tutorLine: "Trajo los cinco resultados anotados.",
      question: "¿Cuál fue y por qué no lo esperabas?",
      learn: "medir el pH de sustancias de uso diario.",
    },
    {
      id: "gs.protocolo",
      unit: "gs.quimica",
      pdp: "caracter",
      moment:
        "Seguí el protocolo de seguridad completo en el laboratorio y guardé los reactivos al final de la práctica.",
      tutorLine: "Lo confirmé con su profesor de Ciencia.",
      question: "¿Qué paso del protocolo te parece más importante?",
      learn: "trabajar con seguridad en el laboratorio.",
    },
    // Business (5.º B)
    {
      id: "gs.costos-chicha",
      unit: "gs.business",
      pdp: "oficio",
      moment:
        "Con mi equipo calculamos el costo de producir una botella de chicha morada para la feria. Nos sale a un sol con veinte.",
      tutorLine: "Presentaron los costos en una tabla.",
      question: "¿A cuánto la venderían y por qué?",
      learn: "calcular los costos de un producto.",
    },
    {
      id: "gs.clientes",
      unit: "gs.business",
      pdp: "oficio",
      moment:
        "Hice cinco entrevistas a posibles clientes. Dos me dijeron que no comprarían nuestro producto y anoté por qué.",
      tutorLine: "Llevó las cinco respuestas a su equipo.",
      question: "¿Qué aprendiste de los que dijeron que no?",
      learn: "validar una idea de negocio con clientes.",
    },
    {
      id: "gs.presupuesto",
      unit: "gs.business",
      pdp: "ser",
      moment:
        "Presenté a la clase el presupuesto de nuestro proyecto y respondí dos preguntas sobre los gastos.",
      tutorLine: "Habló sin leer la diapositiva.",
      question: "¿Qué pregunta te hicieron?",
      learn: "presentar un presupuesto.",
      goal: "gs.hablar",
    },
    {
      id: "gs.donar",
      unit: "gs.business",
      pdp: "contribucion",
      moment:
        "Propuse donar una parte de lo que ganemos en la feria a la biblioteca del colegio. El equipo votó que sí.",
      tutorLine: "La propuesta quedó escrita en el plan.",
      question: "¿Cómo convenciste a tu equipo?",
      learn: "decidir en equipo el destino de una ganancia.",
      valor: ["Democracia", "Propuso y el equipo decidió votando."],
      goal: "gs.aportar",
    },
    // Without a unit: a value seen
    {
      id: "gs.moderar",
      pdp: "caracter",
      moment:
        "Me tocó moderar el debate y tuve que cortar a alguien. No me gustó, pero era el tiempo.",
      tutorLine: "Cuidó que todos los grupos hablaran.",
      question: "¿Cómo se lo dijiste?",
      valor: ["Democracia", "Cuidó que todos tuvieran su tiempo para hablar."],
    },
    {
      id: "gs.reparto",
      pdp: "caracter",
      moment:
        "Organicé con mi grupo el reparto de tareas del proyecto. Yo me quedé con la parte que nadie quería.",
      tutorLine: "Cumplió su parte en el plazo.",
      question: "¿Por qué elegiste esa parte?",
      valor: ["Unión", "Tomó la tarea que nadie quería."],
    },
    {
      id: "gs.celular-fuera",
      pdp: "caracter",
      moment: "Esta semana dejé el celular fuera del cuarto al estudiar. Terminé antes.",
      tutorLine: "Lo propuso en tutoría, por su cuenta.",
      question: "¿Qué hiciste con el tiempo que te sobró?",
      valor: ["Confianza", "Se puso una regla y la cumplió sin que nadie lo vigilara."],
      goal: "gs.tiempo",
    },
    {
      id: "gs.horario",
      pdp: "caracter",
      moment:
        "Esta semana hice un horario de estudio y lo pegué en mi cuarto. Lo cumplí tres de cinco días.",
      tutorLine: "Me mostró el horario el lunes.",
      question: "¿Qué pasó los días que no lo cumpliste?",
      valor: ["Confianza", "Se organizó sin supervisión."],
      goal: "gs.tiempo",
    },
    {
      id: "gs.explica-faltante",
      pdp: "contribucion",
      moment:
        "Le expliqué a un compañero que faltó lo que avanzamos en Matemática. Nos quedamos en el recreo.",
      tutorLine: "Lo hizo por su cuenta.",
      question: "¿Qué fue lo más difícil de explicar?",
      valor: ["Unión", "Dedicó su recreo a un compañero."],
      goal: "gs.explicar",
    },
    {
      id: "gs.disculpas",
      pdp: "caracter",
      moment:
        "Me equivoqué al escribir sobre un compañero en el grupo de la sección. Al día siguiente le pedí disculpas en persona.",
      tutorLine: "Lo conversamos en tutoría; dio el paso por su cuenta.",
      question: "¿Qué te ayudó a dar el paso?",
      valor: ["Confianza", "Reconoció su error y lo reparó."],
    },
    {
      id: "gs.delegado",
      pdp: "contribucion",
      moment: "Me presenté como candidat{o} a delegad{o} de la sección y expuse tres propuestas.",
      tutorLine: "Preparó sus propuestas con su grupo.",
      question: "¿Cuál de tus propuestas te importa más?",
      valor: ["Democracia", "Se presentó a una elección y expuso propuestas."],
      goal: "gs.aportar",
    },
    {
      id: "gs.campana-reciclaje",
      pdp: "contribucion",
      moment:
        "Ayudé a organizar la campaña de reciclaje de la sección y llevé el registro de lo que juntamos cada día.",
      tutorLine: "Su registro tiene los cinco días completos.",
      question: "¿Qué día juntaron más y por qué?",
      valor: ["Unión", "Llevó un registro que sirvió a toda la sección."],
      goal: "gs.aportar",
    },
  ],
};

/** Goals of the Mapa Personal («Mi camino» in Early Years) for students who have none yet. */
export const GOALS: Record<Stage, Record<string, { question: PdpQuestion; text: string }>> = {
  early_years: {
    "ey.solo": { question: "ser", text: "Hacer solo las cosas de cada día" },
    "ey.sentir": { question: "ser", text: "Decir con palabras cómo me siento" },
    "ey.pedir": { question: "ser", text: "Pedir ayuda con palabras" },
    "ey.ordenar": { question: "caracter", text: "Guardar mis cosas en su lugar" },
    "ey.turno": { question: "caracter", text: "Esperar mi turno" },
    "ey.terminar": { question: "caracter", text: "Terminar lo que empiezo" },
    "ey.preguntar": { question: "oficio", text: "Preguntar lo que quiero saber" },
    "ey.mirar": { question: "contribucion", text: "Mirar lo que necesitan los demás" },
    "ey.cuidar": {
      question: "contribucion",
      text: "Cuidar las plantas y los animales del colegio",
    },
  },
  global_primary: {
    "gp.pedir": { question: "ser", text: "Pedir ayuda cuando algo me cuesta" },
    "gp.hablar": { question: "ser", text: "Hablar frente a la clase sin miedo" },
    "gp.turno": { question: "ser", text: "Esperar mi turno para hablar" },
    "gp.explicar": { question: "oficio", text: "Explicar a otros lo que aprendí" },
    "gp.revisar": { question: "caracter", text: "Revisar mi trabajo antes de entregarlo" },
    "gp.cargo": { question: "caracter", text: "Cumplir mi cargo hasta el final del bimestre" },
    "gp.ayudar": { question: "contribucion", text: "Ayudar sin hacer el trabajo del otro" },
    "gp.cuidar": { question: "contribucion", text: "Cuidar el agua y los espacios del colegio" },
  },
  global_secondary: {
    "gs.hablar": { question: "ser", text: "Hablar en público sin leer" },
    "gs.pedir": { question: "ser", text: "Pedir ayuda antes de quedarme atrás" },
    "gs.decidir": { question: "ser", text: "Decidir qué estudiar con información" },
    "gs.explicar": { question: "oficio", text: "Explicar con claridad lo que entiendo" },
    "gs.revisar": { question: "caracter", text: "Revisar mis trabajos antes de entregarlos" },
    "gs.tiempo": {
      question: "caracter",
      text: "Organizar mi tiempo de estudio sin que me lo recuerden",
    },
    "gs.aportar": { question: "contribucion", text: "Proponer algo que mejore mi barrio" },
  },
};

/** The second sentence of a Mapa Personal row ("Su meta es «…». <this>"). */
export const GOAL_STEPS = [
  "Esta semana dio un paso hacia ella.",
  "Esta semana se vio.",
  "Va en desarrollo.",
  "Lo de esta semana va en esa dirección.",
];

/** «Semana difícil» windows, written by the tutor word for word. */
export interface HardWeekSeed {
  moment: string;
  contextLine: string;
  question: string;
  guidance: string;
  aula: string;
  propuesta: string;
}

export const HARD_WEEKS: Record<Stage, HardWeekSeed[]> = {
  early_years: [
    {
      moment: "Lloró al despedirse en la puerta los cinco días y tardó en entrar al aula.",
      contextLine: "A esta edad pasa, a veces sin una causa clara. Suele pasar en pocos días.",
      question: "Al despedirse, dígale a qué hora vuelve y cúmplalo.",
      guidance: "Una despedida corta ayuda más que una larga.",
      aula: "{Lo} recibí en la puerta con una tarea: repartir los vasos. Entró más tranquil{o}.",
      propuesta: "Que lo traiga la misma persona toda la semana próxima, si es posible.",
    },
    {
      moment: "Mordió a un compañero el martes cuando le quitaron un juguete.",
      contextLine: "A esta edad pasa. Lo estamos trabajando con palabras.",
      question: "Cuando se enoje, pregúntele cómo se siente y espere.",
      guidance: "No le pregunte por el mordisco. Ayúdele a nombrar el enojo.",
      aula: "Hablamos con {el} y practicamos decir «no me gusta» con los títeres.",
      propuesta: "Practiquen en casa decir «no me gusta» cuando algo le molesta.",
    },
    {
      moment:
        "No quiso comer su lonchera tres días y el jueves se quedó dormid{o} después del recreo.",
      contextLine: "Puede ser cansancio. Le pedimos que nos cuente cómo duerme en casa.",
      question: "Pregúntele qué le gustaría llevar en su lonchera.",
      guidance: "No le insista con la comida. Ofrézcale y espere.",
      aula: "Le dimos un momento tranquilo en el rincón de lectura después del recreo.",
      propuesta: "Una conversación breve con usted a la salida, el día que pueda.",
    },
  ],
  global_primary: [
    {
      moment: "Lloró dos veces al empezar Matemática y el miércoles no quiso sacar su cuaderno.",
      contextLine: "Pasa cuando siente que va más lento que su grupo. No es nuevo.",
      question: "¿Qué fue lo más difícil de esta semana?",
      guidance: "No le pregunte por Matemática. Pregúntele cómo se sintió.",
      aula: "El jueves trabajó conmigo en una mesa aparte y terminó tres ejercicios.",
      propuesta: "Una conversación con usted esta semana, quince minutos, a la hora de salida.",
    },
    {
      moment:
        "Discutió con su grupo en el recreo por un juego y el martes se quedó sol{o} en el aula.",
      contextLine: "Es la primera vez en el año. Lo conversamos el mismo día.",
      question: "¿Cómo te sentiste en el recreo esta semana?",
      guidance: "Escuche sin buscar culpables.",
      aula: "Hablé con {el} y con su grupo el miércoles; el jueves volvió a jugar con ellos.",
      propuesta: "Avíseme si en casa lo menciona. Lo seguiré de cerca dos semanas.",
    },
    {
      moment:
        "Llegó tres días sin la lectura de la semana y el jueves dijo que no le gusta leer en voz alta.",
      contextLine: "Le cuesta leer frente a otros. Estamos buscando otra forma.",
      question: "¿Qué historias te gustaría leer?",
      guidance: "No le insista hoy con la tarea. Lean juntos cinco minutos.",
      aula: "El viernes leyó conmigo a solas, sin público, una página entera.",
      propuesta: "Lectura en pareja con usted, diez minutos, tres noches por semana.",
    },
  ],
  global_secondary: [
    {
      moment:
        "Entregó tarde tres trabajos esta semana y el jueves me dijo que se siente atrasad{o} en todo.",
      contextLine: "Fue una semana con muchas entregas. No es grave si lo vemos a tiempo.",
      question: "¿Qué es lo que más te pesa ahora?",
      guidance: "Pregunte una vez y escuche. No haga una lista de pendientes.",
      aula: "Hicimos juntos un calendario con las entregas que faltan: son cuatro.",
      propuesta: "Una reunión con usted y con {el} el martes a las 3:10 p. m., veinte minutos.",
    },
    {
      moment: "Tuvo una discusión fuerte con su grupo de proyecto y pidió cambiarse de grupo.",
      contextLine: "Lo conversamos los dos el mismo día. Por ahora sigue en su grupo.",
      question: "¿Qué necesitarías para trabajar mejor con tu grupo?",
      guidance: "Escuche su versión sin tomar partido.",
      aula: "Hice una reunión corta con el grupo para repartir de nuevo las tareas.",
      propuesta: "Lo revisamos el viernes próximo; si sigue igual, buscamos otra salida con usted.",
    },
  ],
};

/** Family replies (text), by stage. Generic enough for any window, never naming a child. */
export const REPLIES: Record<Stage, string[]> = {
  early_years: [
    "Gracias por contarnos. Le dimos la tarea el sábado y la hizo sin ayuda.",
    "Nos reímos mucho con esto. En casa hace lo mismo.",
    "Gracias, Miss. Le preguntamos y nos contó todo con detalle.",
    "Lo intentamos el domingo. Tardó, pero lo hizo sol{o}.",
    "No sabíamos que ya lo hacía. Gracias por contarnos.",
    "Le mostramos la ventana y quiso verla dos veces.",
    "En casa le cuesta un poco más, pero lo seguimos intentando.",
    "Hicimos la tarea de la semana. Ahora nos la pide todos los días.",
    "Gracias por la idea. La pusimos en práctica en la cena.",
    "Su abuela también lo vio y se lo comentó. Gracias.",
  ],
  global_primary: [
    "Gracias por contarnos. En la cena nos explicó cómo lo hizo.",
    "Le hicimos la pregunta y habló un buen rato. No sabíamos nada de esto.",
    "Gracias. Nos contó que al principio no le salía.",
    "Lo conversamos el domingo. Dice que quiere volver a intentarlo.",
    "Gracias por la pregunta de la cena. Nos dio para conversar toda la comida.",
    "Nos mostró su cuaderno con lo mismo. Gracias por contarnos.",
    "Recibido. Lo seguimos en casa.",
    "Gracias. En casa está más callad{o} estos días y esto nos ayudó a conversar.",
    "Le leímos la ventana y nos pidió leerla otra vez.",
    "Gracias. ¿Podemos conversar unos minutos la próxima semana?",
  ],
  global_secondary: [
    "Gracias por la línea. En casa no nos había contado nada.",
    "Lo leímos juntos. Dice que la próxima vez quiere intentarlo de otra forma.",
    "Gracias. Lo comentamos en la cena y nos explicó todo.",
    "No sabíamos que había hecho esto. Gracias por avisarnos.",
    "Le preguntamos y respondió con pocas palabras, pero se le notó content{o}.",
    "Gracias. En casa seguimos con el horario que se propuso.",
    "Lo conversamos el fin de semana. Gracias por acompañar{lo}.",
    "Recibido, gracias. Estaremos atentos.",
  ],
};

/** Replies to a «semana difícil». */
export const HARD_REPLIES = [
  "Gracias por avisarnos. Aceptamos la propuesta.",
  "Lo conversamos en casa. Gracias por estar atenta a esto.",
  "Gracias. Nos parece bien; esta semana lo seguimos también en casa.",
];

/** Notes on an absence marker. */
export const ABSENCE_NOTES = [
  "Ausente toda la semana.",
  "Ausente cuatro de cinco días.",
  "Ausente por viaje familiar.",
];
