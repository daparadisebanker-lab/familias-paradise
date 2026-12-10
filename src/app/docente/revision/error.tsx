"use client";

import { Button, ErrorState } from "@/components/ui";

export default function ReviewError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="px-6 lg:px-12">
      <ErrorState
        page
        title="No pudimos abrir la revisión."
        action={
          <Button variant="secondary" onClick={reset}>
            Intentar de nuevo
          </Button>
        }
      >
        Lo que ya aprobó sigue aprobado. Si vuelve a pasar, avise a coordinación.
      </ErrorState>
    </main>
  );
}
