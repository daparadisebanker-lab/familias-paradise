"use client";

import { useActionState } from "react";

import { Button, ButtonLink } from "@/components/ui";
import { AUTH_ERROR_COPY, type AuthErrorCode } from "@/lib/auth/errors";

import { exchangeLinkAction } from "./actions";

export function LinkForm({ token }: { token: string }) {
  const [error, dispatch, pending] = useActionState<AuthErrorCode | null, FormData>(
    exchangeLinkAction,
    null,
  );
  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="m-0">
          {AUTH_ERROR_COPY[error]}
        </p>
        {error !== "not_verified" ? <ButtonLink href="/entrar">Pedir un código</ButtonLink> : null}
      </div>
    );
  }
  return (
    <form action={dispatch}>
      <input type="hidden" name="token" value={token} />
      <Button type="submit" disabled={pending}>
        Abrir la ventana
      </Button>
    </form>
  );
}
