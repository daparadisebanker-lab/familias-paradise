import { notFound } from "next/navigation";
import { z } from "zod";

import { Placeholder } from "@/components/shell/Placeholder";
import { FamilyScreen, TopBar } from "@/components/ui";
import { requireGuardian } from "@/lib/auth/guards";
import { withActor } from "@/lib/db";

export const metadata = { title: "El hilo del año" };

export default async function ThreadPage({ params }: { params: Promise<{ studentId: string }> }) {
  const actor = await requireGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const student = await withActor(actor, (tx) =>
    tx.maybeOne("select id from public.students where id = $1", [id.data]),
  );
  if (!student) notFound();
  return (
    <FamilyScreen>
      <TopBar />
      <Placeholder title="El hilo del año." tickets="E8-01 · E8-02" />
    </FamilyScreen>
  );
}
