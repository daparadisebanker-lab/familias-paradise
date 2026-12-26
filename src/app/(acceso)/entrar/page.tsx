import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { Eyebrow, Page, PageFooter, TopBar } from "@/components/ui";
import { ArrowCircle } from "@/components/vivo";
import { DOOR_COOKIE, parseDoor } from "@/lib/auth/door";
import { getActor, homeFor } from "@/lib/auth/guards";
import { STAFF_METADATA, staffTitle } from "@/lib/brand";

import { LogoPanel } from "../LogoPanel";
import { SignInDoor, StudentLine } from "./DoorPage";

import "./doors.css";

/** A device that remembers the team's door shows the team's name and icon too. */
export async function generateMetadata(): Promise<Metadata> {
  const door = parseDoor((await cookies()).get(DOOR_COOKIE)?.value);
  return door === "colegio"
    ? { ...STAFF_METADATA, title: staffTitle("Entrar") }
    : { title: "Entrar" };
}

const DOORS = [
  {
    href: "/entrar/familias",
    title: "Familias Paradise",
    line: "Familias y estudiantes.",
    tone: "night",
  },
  {
    href: "/entrar/colegio",
    title: "Staff Paradise",
    line: "Docentes, coordinación, bienestar, dirección y administración.",
    tone: "paper",
  },
] as const;

/**
 * SW-01 · who is entering: two plain panels, the school's logo white on night for families and
 * students and night on white for the team. A device that asked
 * for a code before goes straight to its own door, which links to the other one.
 */
export default async function SignInPage() {
  const actor = await getActor();
  if (actor.kind !== "anonymous") redirect(homeFor(actor));
  const remembered = parseDoor((await cookies()).get(DOOR_COOKIE)?.value);
  if (remembered) return <SignInDoor door={remembered} />;
  return (
    <Page width="page">
      {/* Neither product's mark: this page is the door to both. */}
      <TopBar
        left={<Eyebrow as="p">Paradise International College</Eyebrow>}
        right="Tacna"
        className="px-0"
      />
      <main className="flex flex-1 flex-col gap-8 pt-6 pb-12 lg:gap-12 lg:pt-12">
        <div className="flex flex-col gap-4">
          <h1 className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance lg:text-76">
            ¿Quién entra?
          </h1>
        </div>
        <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 tablet:grid-cols-2 tablet:gap-4 lg:gap-6">
          {DOORS.map((d) => (
            <li key={d.href} className="fp-door min-w-0" data-door={d.href}>
              <LogoPanel tone={d.tone} decorative className="h-[272px] tablet:h-[420px]">
                <Link
                  href={d.href}
                  className="fp-door-link flex items-end justify-between gap-4 text-inherit no-underline"
                >
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-voice text-24 leading-[1.1] font-semibold underline-offset-[6px] tablet:text-30 lg:text-38">
                      {d.title}
                    </span>
                    <span className={d.tone === "night" ? "text-on-night-muted" : "text-muted"}>
                      {d.line}
                    </span>
                  </span>
                  <ArrowCircle />
                </Link>
              </LogoPanel>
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
