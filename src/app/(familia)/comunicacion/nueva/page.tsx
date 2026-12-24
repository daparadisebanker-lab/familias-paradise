import { notFound } from "next/navigation";

import { OpenForm } from "@/components/mensajes/OpenForm";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { toTutor } from "@/lib/family/addressing";
import { loadSpaceChildren } from "@/lib/family/spaces";

import { FamilyFrame } from "../FamilyFrame";

export const metadata = { title: "Escribir al colegio" };

/** SW-06 · a family writes about one child; the tutor receives it first (owner's decision). */
export default async function NewConversationRoute({
  searchParams,
}: {
  searchParams: Promise<{ hijo?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const children = await loadSpaceChildren(actor);
  if (children.length === 0) notFound();
  const hijo = (await searchParams).hijo;
  const chosen = children.find((c) => c.id === hijo) ?? children[0]!;
  return (
    <FamilyFrame
      back={`/comunicacion?hijo=${chosen.id}`}
      eyebrow="Comunicación"
      title="Escribir al colegio"
      lede={
        <p className="m-0">
          Su mensaje le llega {toTutor(chosen.tutorTitle)}. Si hace falta, invita a otra persona del
          colegio, y usted verá su nombre.
        </p>
      }
    >
      <OpenForm
        side="familia"
        options={children.map((c) => ({ value: c.id, label: c.firstName }))}
        selected={chosen.id}
        promise="El colegio responde antes de 24 horas. Para algo urgente, llame al colegio."
      />
    </FamilyFrame>
  );
}
