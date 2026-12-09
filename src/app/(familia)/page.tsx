import Link from "next/link";

import { Eyebrow, FamilyScreen, PageFooter, Record, TopBar } from "@/components/ui";
import { requireGuardian } from "@/lib/auth/guards";
import { withActor } from "@/lib/db";
import { STAGE_LABEL, type Stage } from "@/lib/domain/enums";
import { formatThreadLabel } from "@/lib/format";

export const metadata = { title: "Inicio" };

/** F01 Inicio (skeleton): the guardian's children and their latest delivered window. */
export default async function FamilyHome() {
  const actor = await requireGuardian();
  const children = await withActor(actor, (tx) =>
    tx.query<{
      id: string;
      first_name: string;
      stage: Stage;
      grade_label: string;
      window_id: string | null;
      number: number | null;
      ends_on: string | null;
    }>(
      `select st.id, st.first_name, s.stage, s.grade_label, w.id as window_id, wk.number, wk.ends_on
         from public.students st
         join public.sections s on s.id = st.section_id
         left join lateral (
           select w.id, w.week_id from public.windows w
            where w.student_id = st.id order by w.delivered_at desc nulls last limit 1
         ) w on true
         left join public.weeks wk on wk.id = w.week_id
        order by st.birth_date`,
    ),
  );
  return (
    <FamilyScreen>
      <TopBar />
      <main className="flex flex-col gap-6 px-6 pt-8">
        <Eyebrow as="h1">Sus ventanas</Eyebrow>
        {children.map((c) => (
          <div key={c.id} className="flex flex-col gap-2 border-t border-line pt-3">
            <div className="font-voice text-38 leading-[1.08] font-semibold">{c.first_name}</div>
            <Record>
              {c.grade_label} · {STAGE_LABEL[c.stage]}
            </Record>
            {c.window_id && c.number && c.ends_on ? (
              <Link
                href={`/ventana/${c.window_id}`}
                className="text-[15px] font-medium underline underline-offset-4"
              >
                Abrir la ventana · {formatThreadLabel({ number: c.number, ends_on: c.ends_on })}
              </Link>
            ) : (
              <div className="text-muted">Todavía no hay una ventana entregada.</div>
            )}
          </div>
        ))}
      </main>
      <PageFooter
        record="Las ventanas llegan los viernes, 4:00 p. m."
        note="Solo ustedes y su tutora ven esta página."
      />
    </FamilyScreen>
  );
}
