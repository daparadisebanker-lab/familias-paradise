import { notFound } from "next/navigation";
import { z } from "zod";

import { Placeholder } from "@/components/shell/Placeholder";
import { FamilyScreen, TopBar } from "@/components/ui";
import { requireGuardian } from "@/lib/auth/guards";
import { withActor } from "@/lib/db";

export const metadata = { title: "Responder" };

export default async function ReplyPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireGuardian();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const window = await withActor(actor, (tx) =>
    tx.maybeOne("select id from public.windows where id = $1", [id.data]),
  );
  if (!window) notFound();
  return (
    <FamilyScreen>
      <TopBar />
      <Placeholder title="Responder con su voz." tickets="E7-01 · E7-02" />
    </FamilyScreen>
  );
}
