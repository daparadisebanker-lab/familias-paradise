import { Eyebrow, FamilyScreen, PageFooter, TopBar } from "@/components/ui";

import { LinkForm } from "./LinkForm";

export const metadata = { title: "Su enlace" };

/**
 * E5-04 landing. The link is single use, so it is spent by a button (POST), never by the
 * GET itself: WhatsApp and e-mail previews fetch links and would otherwise burn them.
 */
export default async function AccessLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <FamilyScreen>
      <TopBar />
      <main className="flex flex-col gap-8 px-6 pt-8">
        <div className="flex flex-col gap-2">
          <Eyebrow as="h1">Ventana de la semana</Eyebrow>
          <p className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.02em]">
            Su ventana está lista.
          </p>
        </div>
        <LinkForm token={token} />
      </main>
      <PageFooter note="Este enlace es solo para usted. Sirve una vez." />
    </FamilyScreen>
  );
}
