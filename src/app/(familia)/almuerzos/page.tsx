import { redirect } from "next/navigation";

import { EmptyState } from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { loadLunchChildren } from "@/lib/honest/family";

import { LunchPage } from "./parts";

export const metadata = { title: "Almuerzos y refrigerios" };

/** Honest starts at a child: the first one; the page itself switches between them. */
export default async function LunchIndex() {
  const actor = await requireConsentedGuardian();
  const [first] = await loadLunchChildren(actor);
  if (first) redirect(`/almuerzos/${first.id}`);
  return (
    <LunchPage
      back={{ href: "/", label: "Inicio" }}
      eyebrow="Honest by Paradise"
      title="Almuerzos y refrigerios"
    >
      <div className="-mx-6">
        <EmptyState title="Todavía no hay estudiantes en su cuenta.">
          Cuando el colegio verifique su vínculo, podrá pedir desde aquí.
        </EmptyState>
      </div>
    </LunchPage>
  );
}
