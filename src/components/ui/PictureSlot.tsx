import Image from "next/image";

import { cn } from "./cn";

/**
 * A real photo or drawing, or an honest empty slot: a stage-tint field with a record caption.
 * Never a stock or placeholder image. Drawings sit on paper with `contain`.
 */
export function PictureSlot({
  src,
  alt,
  caption,
  kind = "photo",
  className,
}: {
  src?: string | null;
  alt: string;
  caption: string;
  kind?: "photo" | "drawing";
  className?: string;
}) {
  const drawing = kind === "drawing";
  return (
    <figure
      className={cn(
        "relative m-0 aspect-[4/3] w-full overflow-hidden",
        drawing ? "bg-paper" : "bg-stage-tint",
        className,
      )}
    >
      {src ? (
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(min-width: 560px) 512px, 100vw"
          className={drawing ? "object-contain" : "object-cover"}
          unoptimized
        />
      ) : null}
      <figcaption
        className={cn(
          "absolute bottom-0 left-0 p-4 type-record text-12",
          drawing ? "text-muted" : "text-night",
          src && "sr-only",
        )}
      >
        {caption}
      </figcaption>
    </figure>
  );
}
