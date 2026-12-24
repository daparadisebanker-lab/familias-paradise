import { redirect } from "next/navigation";

import { StaffMark, TextLink } from "@/components/ui";
import type { DoorKey } from "@/lib/auth/door";
import { getActor, homeFor } from "@/lib/auth/guards";

import { Door } from "../Door";
import type { LogoTone } from "../LogoPanel";
import { SignInForm } from "./SignInForm";

const DOOR: Record<
  DoorKey,
  { right: string; logo: LogoTone; note: string; other: { href: string; label: string } }
> = {
  familias: {
    right: "Familias",
    logo: "night",
    note: "¿Cambió de celular o de correo? Avise a la oficina de la escuela.",
    other: { href: "/entrar/colegio", label: "Soy del equipo del colegio" },
  },
  colegio: {
    right: "Equipo del colegio",
    logo: "paper",
    note: "¿No llega el código a su correo del colegio? Avise a la oficina.",
    other: { href: "/entrar/familias", label: "Soy de una familia" },
  },
};

/** One door's sign-in page: its logo panel, its words, the same code form (E1-04, E1-05). */
export async function SignInDoor({ door }: { door: DoorKey }) {
  const actor = await getActor();
  if (actor.kind !== "anonymous") redirect(homeFor(actor));
  const d = DOOR[door];
  return (
    <Door
      left={door === "colegio" ? <StaffMark /> : undefined}
      right={d.right}
      logo={d.logo}
      record="Sin contraseñas · el código vence en diez minutos"
      note={d.note}
    >
      <SignInForm door={door} />
      <div className="flex flex-col gap-3 border-t border-line pt-4 text-[15px] text-muted">
        {door === "familias" ? <StudentLine /> : null}
        <p className="m-0">
          <TextLink href={d.other.href}>{d.other.label}</TextLink>
        </p>
      </div>
    </Door>
  );
}

/** Students of Global Secondary enter with their class's code, not with a phone. */
export function StudentLine() {
  return (
    <p className="m-0 text-[15px] text-muted">
      ¿Es estudiante de Global Secondary?{" "}
      <TextLink href="/clase">Entre con el código de su clase</TextLink>.
    </p>
  );
}
