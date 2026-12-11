import type { ReactNode } from "react";

import { AudioPlayButton } from "./AudioPlayButton";
import { Eyebrow, Record } from "./Eyebrow";
import { cn } from "./cn";

/**
 * What the child said, in «comillas». Paper block in Global Primary; in Early Years a
 * jade block with a larger quote and the recording (every recording has a transcript).
 */
export function ChildWords({
  quote,
  caption,
  variant = "paper",
  audio,
  transcript,
  eyebrow = "En sus palabras",
}: {
  quote: string;
  /** Who and consent: "Valentina, 9 años · ella eligió compartirlo". */
  caption?: ReactNode;
  variant?: "paper" | "early-years";
  audio?: { src: string; seconds: number } | null;
  /** Transcript slot for the recording (shown under a disclosure). */
  transcript?: ReactNode;
  eyebrow?: string;
}) {
  const ey = variant === "early-years";
  return (
    <section
      className={cn("mx-6 mt-12 flex flex-col gap-3 p-6", ey ? "bg-ey text-night" : "bg-paper")}
    >
      <Eyebrow as="h2" tone={ey ? "inherit" : "muted"}>
        {eyebrow}
      </Eyebrow>
      <blockquote className="m-0">
        <p
          className={cn(
            "hang-quote m-0 font-voice italic",
            ey
              ? "text-38 leading-[1.05] font-semibold tracking-[-0.01em]"
              : "text-24 leading-[1.2] font-medium",
          )}
        >
          «{quote}»
        </p>
      </blockquote>
      {audio ? <AudioPlayButton src={audio.src} seconds={audio.seconds} /> : null}
      {transcript ? (
        <details className="text-14" data-print="hide">
          <summary className="-my-3 cursor-pointer py-3 font-medium underline underline-offset-4">
            Leer la transcripción
          </summary>
          <div className="pt-2">{transcript}</div>
        </details>
      ) : null}
      {caption ? <Record tone={ey ? "inherit" : "muted"}>{caption}</Record> : null}
    </section>
  );
}
