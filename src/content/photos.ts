import type { Stage } from "@/lib/domain/enums";

/**
 * Photos from the school's public website (paradise-tacna, `content/assets-manifest.json`),
 * used as context: a space, an activity, a stage. They are real, authorised photos of real
 * students, and the people in this product are fictional, so a photo is never a named
 * student's portrait, avatar or "the photo of this child's moment" (that is the window's own
 * private photo). Every one is shown with «Foto del colegio» and what it shows.
 *
 * Files: `public/photos/web/`, resized from the website's originals (longest edge 1600 px or
 * less, JPEG q78), the file name kept. Alt texts are the website's (manifest, or the page
 * that uses the photo when the manifest has none); `caption` is the short, neutral line
 * under the photo: the place or the activity, nothing about who is in it. `focus` is the CSS
 * object-position that keeps the subject in frame when a layout crops the photo.
 *
 * Keep one entry per line, sorted by id, so merging another branch's photos stays trivial.
 */
export interface SchoolPhoto {
  id: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
  focus?: string;
  note?: string;
}

// prettier-ignore
const LIST = [
  { id: "F07", src: "/photos/web/F07.jpg", width: 1600, height: 1199, alt: "Estudiantes de Paradise con el estandarte del colegio en un desfile en Tacna", caption: "El estandarte del colegio en un desfile en Tacna", focus: "60% 25%" },
  { id: "F10", src: "/photos/web/F10.jpg", width: 1080, height: 1440, alt: "Dos niñas ríen juntas en el patio", caption: "Early Years · Recreo en el patio", focus: "50% 38%" },
  { id: "F13", src: "/photos/web/F13.jpg", width: 1600, height: 1199, alt: "Estudiantes de Global Secondary en el desfile cívico de Tacna", caption: "Global Secondary · Desfile en Tacna", focus: "50% 45%" },
  { id: "F22", src: "/photos/web/F22.jpg", width: 1080, height: 980, alt: "Estudiantes muestran palabras escritas en sus manos en una actividad de tutoría", caption: "Global Primary · Tutoría", focus: "50% 40%", note: "Cropped to leave out the website's logo and slogan overlay." },
  { id: "F27", src: "/photos/web/F27.jpg", width: 1080, height: 720, alt: "Estudiantes de Global Secondary atentos en clase", caption: "Global Secondary · En clase", focus: "55% 40%", note: "Paradise Ascend (the website's Ascend photo). Cropped to leave out the website's logo and slogan overlay." },
  { id: "campus-03-glorieta", src: "/photos/web/campus-03-glorieta.jpg", width: 1344, height: 752, alt: "Glorieta y jardines del campus", caption: "La glorieta y los jardines del campus", focus: "40% 60%" },
  { id: "campus-05-cancha-a", src: "/photos/web/campus-05-cancha-a.jpg", width: 1344, height: 752, alt: "Cancha y edificio de secundaria", caption: "La cancha y el edificio de secundaria", focus: "55% 45%" },
  { id: "gs-huesos", src: "/photos/web/gs-huesos.jpg", width: 1600, height: 1066, alt: "Estudiantes de Global Secondary examinan un cráneo y un fémur en un laboratorio de la Universidad Privada de Tacna", caption: "Global Secondary · En un laboratorio de la Universidad Privada de Tacna", focus: "60% 55%", note: "Paradise Ascend (student). Taken at the university, not the school: the caption says where, as the website does." },
] as const satisfies readonly SchoolPhoto[];

export type PhotoId = (typeof LIST)[number]["id"];

export const PHOTOS: Record<PhotoId, SchoolPhoto> = Object.fromEntries(
  LIST.map((p) => [p.id, p]),
) as Record<PhotoId, SchoolPhoto>;

/** Every photo, in id order. */
export const PHOTO_LIST: readonly SchoolPhoto[] = LIST;

/**
 * The photo of a stage for a page about one child's year (the hilo): a group of that stage
 * at school, as the website's pages for each stage use it (Global Primary: its tutoría
 * photo, `photosByArea.tut` in the Recorrido; Global Secondary: the civic parade in Tacna,
 * `photosByArea.soc`; Early Years: recess, from «Un día en Early Years»). Never one child
 * alone and never an adult at the centre, so it does not read as the child the page is about.
 */
const STAGE_PHOTO: Record<Stage, PhotoId> = {
  early_years: "F10",
  global_primary: "F22",
  global_secondary: "F13",
};

export function stagePhoto(stage: Stage): SchoolPhoto {
  return PHOTOS[STAGE_PHOTO[stage]];
}
