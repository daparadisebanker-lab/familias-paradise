"use client";

import { useId, useRef } from "react";

import { cn } from "@/components/ui";

import { CameraIcon } from "./icons";

export interface PickedImage {
  blob: Blob;
  url: string;
}

/**
 * The viewfinder of V07: a night-soft field with the window's mullion cross. Tapping it opens
 * the camera. A picked picture shows in the field and must be confirmed (E2-05) before it
 * is kept; without image consent the field is disabled and says why.
 */
export function PhotoSlot({
  label,
  confirmLabel,
  picked,
  confirmed,
  disabledReason,
  busy,
  onPick,
  onConfirm,
  onRemove,
  height = 168,
  inputTestId,
}: {
  label: string;
  confirmLabel: string;
  picked: PickedImage | null;
  confirmed: boolean;
  disabledReason: string | null;
  busy?: boolean;
  onPick(file: File): void;
  onConfirm(value: boolean): void;
  onRemove(): void;
  height?: number;
  inputTestId?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const confirmId = useId();
  const cross = (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-on-night opacity-35"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-on-night opacity-35"
      />
    </>
  );

  if (disabledReason) {
    return (
      <div
        className="relative overflow-hidden bg-night-soft"
        style={{ height }}
        aria-label={`${label}: ${disabledReason}`}
        role="img"
      >
        {cross}
        <span className="absolute bottom-0 left-0 p-3 type-record text-12 text-on-night-muted">
          {disabledReason}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="relative overflow-hidden bg-night-soft" style={{ height }}>
        {picked ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local blob preview, never served
          <img src={picked.url} alt="" className="absolute inset-0 size-full object-cover" />
        ) : null}
        {cross}
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={busy}
          className="absolute inset-0 flex items-end justify-between p-3 text-left type-record text-12 text-on-night-muted transition-colors hover:bg-night/20 focus-visible:-outline-offset-4"
        >
          <span className={cn(picked && "rounded-pill bg-night px-2 py-1 text-on-night")}>
            {picked ? "Cambiar foto" : label}
          </span>
          <CameraIcon size={20} />
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-label={label}
          data-testid={inputTestId}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onPick(file);
            e.target.value = "";
          }}
        />
      </div>
      {picked ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <label
            htmlFor={confirmId}
            className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-3 text-14"
          >
            <input
              id={confirmId}
              type="checkbox"
              checked={confirmed}
              onChange={(e) => onConfirm(e.target.checked)}
              className="size-6 shrink-0 accent-ey"
            />
            {confirmLabel}
          </label>
          <button
            type="button"
            onClick={onRemove}
            className="min-h-[44px] text-14 font-medium text-on-night underline underline-offset-4"
          >
            Quitar foto
          </button>
        </div>
      ) : null}
    </div>
  );
}
