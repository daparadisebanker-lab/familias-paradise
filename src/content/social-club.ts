/**
 * The Paradise Social Club for families (Comunidad). Copied from the school's public website
 * (paradise-tacna, src/content/vida.ts, `vidaClub`): the 2027 offer, the intro and the note,
 * word for word. Nothing more is known here (no schedule, no fee, no sign-up): the page says
 * so and docs/PENDING_SOURCES.md lists what is missing. Every activity carries the asterisk
 * and the note stands right below the list, as on the website.
 */
export const SOCIAL_CLUB = {
  name: "Paradise Social Club",
  year: 2027,
  title: "Idiomas del mundo, deportes y teatro en el Paradise Social Club",
  intro:
    "Espacios orientados a fortalecer el trabajo en equipo, la disciplina y la sana convivencia.",
  items: [
    { name: "Idiomas del mundo", detail: "Francés, alemán, chino y árabe" },
    { name: "Deportes" },
    { name: "Teatro" },
  ] as readonly { name: string; detail?: string }[],
  note: "* Sujeto a un mínimo de 6 estudiantes por actividad.",
  source: "Fuente: página Vida Paradise del sitio web del colegio, 2027",
} as const;
