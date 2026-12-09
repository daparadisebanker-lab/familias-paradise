"use server";

import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { requireConsentedGuardian } from "@/lib/consent/guard";
import { createConversationRequest } from "@/lib/family/replies";

const input = z.object({
  window_id: z.uuid(),
  kind: z.enum(["conversacion", "acepta_propuesta"]),
});

/**
 * E6-04, E6-10: "Hablar con su tutora esta semana" and accepting the tutor's proposal.
 * Records a conversation_requests row the tutor reads; the database checks the family.
 */
export async function requestConversation(form: FormData): Promise<void> {
  const actor = await requireConsentedGuardian();
  const parsed = input.safeParse({ window_id: form.get("window_id"), kind: form.get("kind") });
  if (!parsed.success) notFound();
  const ok = await createConversationRequest(actor, parsed.data.window_id, parsed.data.kind);
  redirect(`/ventana/${parsed.data.window_id}${ok ? "" : "?pedido=error"}`);
}
