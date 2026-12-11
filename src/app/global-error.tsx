"use client";

import "./globals.css";

export default function GlobalError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="es-PE">
      <body className="min-h-dvh bg-ground p-6 text-night">
        <h1 className="text-24 font-semibold">No pudimos abrir Familias Paradise.</h1>
        <p className="text-muted">Intente de nuevo en unos minutos.</p>
        <button
          type="button"
          onClick={() => retry()}
          className="min-h-[56px] w-full rounded-pill bg-night text-on-night"
        >
          Intentar de nuevo
        </button>
      </body>
    </html>
  );
}
