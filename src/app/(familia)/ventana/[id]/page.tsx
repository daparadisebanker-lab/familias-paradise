import { notFound } from "next/navigation";
import { z } from "zod";

import { Placeholder } from "@/components/shell/Placeholder";
import { FamilyScreen, TopBar } from "@/components/ui";
import { requireGuardian } from "@/lib/auth/guards";
import { withActor } from "@/lib/db";

export const metadata = { title: "Ventana de la semana" };

/** V01/V04/V05/V06 (skeleton). RLS decides visibility: another family's id is a 404. */
export default async function WindowPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireGuardian();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const window = await withActor(actor, (tx) =>
    tx.maybeOne<{ id: string }>("select id from public.windows where id = $1", [id.data]),
  );
  if (!window) notFound();
  return (
    <FamilyScreen>
      <TopBar />
      <Placeholder title="La ventana de la semana." tickets="E6-01 · E6-02 · E6-03 · E6-04 · E6-05">
        Los componentes de esta pantalla están en /dev/galeria.
      </Placeholder>
    </FamilyScreen>
  );
}
