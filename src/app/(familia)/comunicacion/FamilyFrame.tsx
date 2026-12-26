import Link from "next/link";
import type { ReactNode } from "react";

import { BackArrow, Eyebrow, Page } from "@/components/ui";

/** The frame of the family's conversation pages: host chrome, back to Comunicación. */
export function FamilyFrame({
  back,
  eyebrow,
  title,
  lede,
  children,
}: {
  back: string;
  eyebrow: string;
  title: string;
  lede?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Page width="page">
      <header className="flex h-[56px] items-center">
        <Link
          href={back}
          prefetch={false}
          className="flex min-h-[44px] items-center gap-2 text-[15px] font-medium no-underline hover:underline"
        >
          <BackArrow />
          Comunicación
        </Link>
      </header>
      <main className="flex flex-1 flex-col gap-8 pt-6 pb-16 lg:pt-12">
        <div className="flex flex-col gap-4">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="m-0 max-w-[20ch] font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance break-words lg:text-60">
            {title}
          </h1>
          {lede ? <div className="m-0 max-w-[56ch] text-muted">{lede}</div> : null}
        </div>
        {children}
      </main>
    </Page>
  );
}
