/**
 * Photos from the school website, used as context imagery (a space, an activity, a stage, a
 * programme), never as the portrait of a fictional student. Copied from the website's
 * `public/photos` resized (1600 px long edge at most, JPEG q≈78) into `public/photos/web/`;
 * the alt texts are the website's (`content/assets-manifest.json`). One entry per line,
 * sorted by id.
 */
export interface WebPhoto {
  id: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  note?: string;
}

// prettier-ignore
export const PHOTOS = {
  F27: { id: "F27", src: "/photos/web/F27.jpg", width: 1080, height: 1080, alt: "Estudiantes de Global Secondary atentos en clase", note: "Paradise Ascend (website hero)" },
  F47: { id: "F47", src: "/photos/web/F47.jpg", width: 1600, height: 1199, alt: "Estudiantes de Global Secondary conversan sentados en círculo", note: "Tutoría, Global Secondary" },
} as const satisfies Record<string, WebPhoto>;

export type PhotoId = keyof typeof PHOTOS;
