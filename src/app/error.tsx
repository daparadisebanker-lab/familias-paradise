"use client";

import { useEffect } from "react";

import { Button, ErrorState, FamilyScreen, TopBar } from "@/components/ui";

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
    <FamilyScreen>
      <TopBar />
      <main>
        <ErrorState page action={<Button onClick={() => retry()}>Intentar de nuevo</Button>} />
      </main>
    </FamilyScreen>
  );
}
