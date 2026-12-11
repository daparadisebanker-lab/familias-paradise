"use client";

import { useEffect } from "react";

import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { Button, ButtonLink, ErrorState, cn } from "@/components/ui";

/**
 * A docente screen failed: inside the staff shell, so the bar and the navigation stay and
 * every other job is one tap away. One way forward (try again) and one way back (the week).
 */
export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    // Only the digest: the server already logged the details (without personal data).
    console.error("render_error", error.digest ?? "no-digest");
  }, [error]);
  return (
    <main className={cn("flex flex-col pt-8 pb-16", STAFF_GUTTER)}>
      <ErrorState
        page
        action={
          <div className="flex flex-wrap gap-4">
            <Button onClick={() => retry()}>Intentar de nuevo</Button>
            <ButtonLink href="/docente" variant="secondary">
              Volver a la semana
            </ButtonLink>
          </div>
        }
      >
        Intente de nuevo en unos minutos. Si vuelve a fallar, avise a la oficina.
      </ErrorState>
    </main>
  );
}
