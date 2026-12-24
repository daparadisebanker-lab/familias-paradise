import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { Eyebrow, Imagotype, Page, PageFooter, TopBar } from "@/components/ui";
import { SchoolPhoto } from "@/components/ui/SchoolPhoto";
import { ArrowCircle } from "@/components/vivo";
import { PHOTOS } from "@/content/photos";
import { DOOR_COOKIE, parseDoor } from "@/lib/auth/door";
import { getActor, homeFor } from "@/lib/auth/guards";

import { SignInDoor, StudentLine } from "./DoorPage";

import "./doors.css";

export const metadata = { title: "Entrar" };

const DOORS = [
  {
    href: "/entrar/familias",
    title: "Familias y estudiantes",
    line: "El Momento de la semana, el calendario y la conversación con el colegio.",
    photo: PHOTOS["campus-03-glorieta"],
  },
  {
    href: "/entrar/colegio",
    title: "Equipo del colegio",
    line: "Docentes, coordinación, dirección y oficina.",
    photo: PHOTOS["campus-05-cancha-a"],
  },
] as const;

/**
 * SW-01 · who is entering: two windows of the school, one per door. Each opens on hover or
 * focus (the product's one animation); on a touch screen both are open. A device that asked
 * for a code before goes straight to its own door, which links to the other one.
 */
export default async function SignInPage() {
  const actor = await getActor();
  if (actor.kind !== "anonymous") redirect(homeFor(actor));
  const remembered = parseDoor((await cookies()).get(DOOR_COOKIE)?.value);
  if (remembered) return <SignInDoor door={remembered} />;
  return (
    <Page width="page">
      <TopBar left={<Imagotype />} right="Tacna" className="px-0" />
      <main className="flex flex-1 flex-col gap-8 pt-6 pb-12 lg:gap-12 lg:pt-12">
        <div className="flex flex-col gap-4">
          <Eyebrow>Familias Paradise</Eyebrow>
          <h1 className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-76">
            ¿Quién entra?
          </h1>
        </div>
        <ul className="m-0 grid list-none grid-cols-1 gap-8 p-0 tablet:grid-cols-2 tablet:gap-4 lg:gap-6">
          {DOORS.map((d) => (
            <li key={d.href} className="fp-door flex min-w-0 flex-col gap-3" data-door={d.href}>
              <SchoolPhoto
                photo={d.photo}
                ratio="fill"
                eager
                sizes="(min-width: 600px) 50vw, 100vw"
                frameClassName="h-[160px]! rounded-panel! tablet:h-[280px]! lg:h-[min(400px,46dvh)]!"
              >
                <span aria-hidden="true" className="fp-door-shutter" data-side="l" />
                <span aria-hidden="true" className="fp-door-shutter" data-side="r" />
              </SchoolPhoto>
              <Link
                href={d.href}
                className="fp-door-link flex items-start justify-between gap-4 text-night no-underline"
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="font-voice text-30 leading-[1.1] font-semibold underline-offset-[6px] lg:text-38">
                    {d.title}
                  </span>
                  <span className="text-muted">{d.line}</span>
                </span>
                <ArrowCircle />
              </Link>
            </li>
          ))}
        </ul>
        <StudentLine />
      </main>
      <div className="[&>footer]:px-0">
        <PageFooter record="Sin contraseñas · le enviamos un código de seis dígitos" />
      </div>
    </Page>
  );
}
