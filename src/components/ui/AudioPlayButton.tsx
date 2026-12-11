"use client";

import { useRef, useState } from "react";

import { formatDuration } from "@/lib/format";

/** Night button that plays a short recording: "Escúchelo · 0:08". */
export function AudioPlayButton({
  src,
  seconds,
  label = "Escúchelo",
}: {
  src: string;
  seconds: number;
  label?: string;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) void el.play();
    else el.pause();
  };
  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={playing}
        data-print="hide"
        className="flex min-h-[48px] items-center gap-2 self-start rounded-pill bg-night px-4 text-[15px] font-semibold text-on-night transition-state hover:bg-night-soft active:bg-night-soft not-disabled:active:scale-[.98]"
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 18 18" fill="currentColor">
          {playing ? <path d="M4 3h3.5v12H4zM10.5 3H14v12h-3.5z" /> : <path d="M5 3l10 6-10 6z" />}
        </svg>
        {playing ? "Pausar" : label} · {formatDuration(seconds)}
      </button>
      <audio
        ref={audio}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
    </>
  );
}
