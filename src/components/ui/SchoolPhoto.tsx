import Image from "next/image";
import type { ReactNode } from "react";

import type { SchoolPhoto as Photo } from "@/content/photos";

import { cn } from "./cn";

/** The crops a school photo may take. `fill`: the parent sets the height (a fixed frame). */
export type PhotoRatio = "16/9" | "3/2" | "4/3" | "fill";

const RATIO: Record<PhotoRatio, string> = {
  "16/9": "aspect-[16/9]",
  "3/2": "aspect-[3/2]",
  "4/3": "aspect-[4/3]",
  fill: "h-full",
};

/**
 * A photo from the school's website (src/content/photos.ts) used as context: a space, an
 * activity, a stage. Never a student's portrait and never the window's own photo (that is
 * `WindowHero` / `PictureSlot`, private and signed).
 *
 * The frame has a fixed ratio (or fills a fixed frame), so the page does not move when the
 * photo arrives; the paper colour holds the place meanwhile. Served by next/image (WebP at
 * the width `sizes` asks for), lazy unless `eager`. The caption sits under the photo, never
 * on it, and always says «Foto del colegio». `children` draws on top of the photo (the
 * window's mullion cross on the doors): never text.
 */
export function SchoolPhoto({
  photo,
  sizes,
  ratio = "3/2",
  caption = true,
  remark,
  eager = false,
  className,
  frameClassName,
  children,
}: {
  photo: Photo;
  /** The `sizes` attribute: how wide the frame is at each breakpoint. Required: no guessing. */
  sizes: string;
  ratio?: PhotoRatio;
  /** Show «Foto del colegio · …» under the photo. Turn off only when the page says it. */
  caption?: boolean;
  /**
   * A sentence under the caption, in the interface voice, when the photo sits beside a
   * person's name and must not read as theirs (the hilo: «Las fotos de Mateo le llegan en
   * su Momento de la semana.»).
   */
  remark?: string;
  /** Load at once (a photo at the top of a wide screen). Default: lazy. */
  eager?: boolean;
  className?: string;
  /** Classes for the frame (height for `fill`, breakpoints). */
  frameClassName?: string;
  children?: ReactNode;
}) {
  return (
    <figure
      className={cn("m-0 flex min-w-0 flex-col gap-2", className)}
      data-school-photo={photo.id}
    >
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-block bg-paper",
          RATIO[ratio],
          frameClassName,
        )}
      >
        <Image
          src={photo.src}
          alt={photo.alt}
          fill
          sizes={sizes}
          loading={eager ? "eager" : "lazy"}
          className="object-cover"
          style={photo.focus ? { objectPosition: photo.focus } : undefined}
        />
        {children}
      </div>
      {caption ? (
        <figcaption className="flex flex-col gap-1">
          <span className="font-mono text-11 leading-[1.5] tracking-[0.06em] text-balance text-muted uppercase">
            Foto del colegio · {photo.caption}
          </span>
          {remark ? (
            <span className="text-14 leading-[1.45] text-pretty text-muted">{remark}</span>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
