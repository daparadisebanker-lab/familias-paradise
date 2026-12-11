import Image from "next/image";

import { cn } from "@/components/ui";
import { PHOTOS, type PhotoId } from "@/content/photos";

/**
 * A photo from the school website as context for Paradise Ascend: the programme, a tutoría,
 * the stage. Never the portrait of the student on the screen: the caption says what the
 * photo is (the website's alt) and that it shows Global Secondary, not this student.
 */
export function AscendPhoto({
  id,
  caption,
  sizes = "(min-width: 1024px) 480px, 100vw",
  eager = false,
  className,
}: {
  id: PhotoId;
  caption: string;
  sizes?: string;
  /** Above the fold: load now (default lazy). */
  eager?: boolean;
  className?: string;
}) {
  const p = PHOTOS[id];
  return (
    <figure className={cn("m-0 flex flex-col gap-2", className)}>
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-stage-tint">
        <Image
          src={p.src}
          alt={p.alt}
          fill
          sizes={sizes}
          className="object-cover"
          loading={eager ? "eager" : "lazy"}
        />
      </div>
      <figcaption className="font-mono text-11 leading-[16px] tracking-[0.06em] text-muted uppercase">
        {caption}
      </figcaption>
    </figure>
  );
}
