import { StaffPageHead } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { ButtonLink, Eyebrow, Record, TextLink, cn } from "@/components/ui";
import { Pill } from "@/components/vivo";
import {
  audienceWords,
  groupOf,
  KIND_LABEL,
  type AnnouncementGroup,
  type StaffAnnouncement,
} from "@/lib/announcements/model";
import { loadStaffAnnouncements } from "@/lib/announcements/store";
import type { StaffActor } from "@/lib/auth/guards";
import { addDays, formatDayRange, formatShortDate, limaDateKey, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { AnnouncementCard } from "./AnnouncementCard";
import { AnnouncementForm } from "./AnnouncementForm";
import { ApprovalForm, WithdrawForm } from "./DecisionForm";

const OK: Record<string, string> = {
  enviado: "Enviado a dirección. Ninguna familia lo ve hasta que lo aprueben.",
  guardado: "Borrador guardado.",
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * SW-03 · the school's announcements for the people who prepare them: coordination and
 * leadership at /direccion/comunicados, the office at /admin/comunicados. Leadership sees
 * first what waits for its approval, each drawn exactly as the family will read it.
 */
export async function AnnouncementsPage({
  actor,
  base,
  searchParams,
}: {
  actor: StaffActor;
  base: string;
  searchParams: Promise<{ [k: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const now = (await requestClock()).now();
  const today = limaDateKey(now);
  const all = await loadStaffAnnouncements(actor);
  const editing = all.find((a) => a.id === one(params.editar) && a.status !== "retirado");
  const main = cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER);

  if (editing || one(params.nuevo)) {
    return (
      <main className={main}>
        <StaffPageHead
          icon="aviso"
          eyebrow="Comunicados"
          title={editing ? "Cambiar el texto" : "Nuevo comunicado"}
          lead={
            editing?.status === "aprobado"
              ? "Ya está aprobado. Si lo cambia, deja de mostrarse hasta que dirección apruebe el texto nuevo."
              : "Dirección aprueba el texto exacto antes de que lo vea una familia."
          }
        >
          <TextLink href={base} className="inline-flex min-h-[44px] items-center self-start">
            Volver a los comunicados
          </TextLink>
        </StaffPageHead>
        {editing?.returnNote ? <ReturnNote note={editing.returnNote} /> : null}
        <AnnouncementForm initial={editing} today={today} until={addDays(today, 7)} />
      </main>
    );
  }

  const groups = new Map<AnnouncementGroup, StaffAnnouncement[]>();
  for (const a of all) {
    const g = groupOf(a, today);
    groups.set(g, [...(groups.get(g) ?? []), a]);
  }
  const pending = groups.get("por_aprobar") ?? [];
  const approves = actor.role === "leadership";
  const ok = OK[one(params.ok) ?? ""];

  return (
    <main className={main} data-live-kinds="comunicado comunicado_interno">
      <StaffPageHead
        icon="aviso"
        eyebrow={`Comunicados · ${formatShortDate(today)}`}
        title={
          pending.length === 0
            ? "Nada espera aprobación."
            : pending.length === 1
              ? "Un comunicado espera aprobación."
              : `${numberWord(pending.length, true, "m")} comunicados esperan aprobación.`
        }
        lead="Cada familia lo ve una vez al abrir Familias Paradise, y después lo encuentra en Comunicación."
        meet={{ icon: "comunicacion", words: "Llega a Inicio y queda en Comunicación" }}
      />
      {ok ? (
        <p role="status" className="m-0 rounded-block surface-paper p-4">
          {ok}
        </p>
      ) : null}
      <ButtonLink
        href={`${base}?nuevo=1`}
        variant={approves && pending.length ? "secondary" : "primary"}
        className="self-start tablet:w-auto! tablet:px-8"
      >
        Preparar un comunicado
      </ButtonLink>

      {pending.length ? (
        <section aria-labelledby="por-aprobar" className="flex flex-col gap-6">
          <Eyebrow as="h2">
            <span id="por-aprobar">Por aprobar</span>
          </Eyebrow>
          <ul className="m-0 flex list-none flex-col gap-12 p-0">
            {pending.map((a) => (
              <li
                key={a.id}
                data-pending={a.id}
                className="grid grid-cols-1 gap-6 border-t border-line pt-6 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)] lg:gap-12"
              >
                <AnnouncementCard a={a}>
                  {a.actionLabel ? <p className="m-0 text-14">Botón: «{a.actionLabel}»</p> : null}
                </AnnouncementCard>
                <div className="flex flex-col gap-4">
                  <Facts a={a} />
                  {approves ? (
                    <ApprovalForm id={a.id} version={a.version} title={a.title} />
                  ) : (
                    <p className="m-0 text-muted">Espera la aprobación de dirección.</p>
                  )}
                  <TextLink
                    href={`${base}?editar=${a.id}`}
                    className="inline-flex min-h-[44px] items-center self-start"
                  >
                    Cambiar el texto
                  </TextLink>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <List title="Se muestran ahora" items={groups.get("en_curso")} base={base} />
      <List title="Aprobados para después" items={groups.get("programado")} base={base} />
      <List title="Borradores" items={groups.get("borrador")} base={base} />
      <List title="Anteriores" items={groups.get("anterior")} base={base} closed />
    </main>
  );
}

function Facts({ a }: { a: StaffAnnouncement }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="m-0 font-semibold">{audienceWords(a)}</p>
      <p className="m-0">Se muestra: {formatDayRange(a.from, a.until)}</p>
      <Record>
        Preparado por {a.createdBy}
        {a.version > 1 ? ` · versión ${a.version}` : ""}
        {a.example ? " · Ejemplo" : ""}
      </Record>
    </div>
  );
}

function ReturnNote({ note }: { note: string }) {
  return (
    <div role="note" className="flex flex-col gap-1 rounded-block bg-alert-bg p-4 text-alert-ink">
      <p className="m-0 font-semibold">Dirección pidió un cambio</p>
      <p className="m-0">{note}</p>
    </div>
  );
}

function List({
  title,
  items,
  base,
  closed = false,
}: {
  title: string;
  items?: StaffAnnouncement[];
  base: string;
  closed?: boolean;
}) {
  if (!items?.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <Eyebrow as="h2">{title}</Eyebrow>
      <ul className="m-0 list-none border-b border-line p-0">
        {items.map((a) => (
          <li
            key={a.id}
            className="flex flex-col gap-3 border-t border-line py-4 lg:flex-row lg:items-start lg:justify-between lg:gap-12"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="m-0 text-16 font-semibold">{a.title}</h3>
                <Pill tone="paper">
                  {a.status === "retirado" ? "Retirado" : KIND_LABEL[a.kind]}
                </Pill>
              </div>
              <p className="m-0 max-w-[60ch] text-muted">{a.body}</p>
              <Record>
                {audienceWords(a)} · {formatDayRange(a.from, a.until)}
                {a.approvedBy ? ` · Aprobado por ${a.approvedBy}` : ""}
              </Record>
              {a.returnNote ? <ReturnNote note={a.returnNote} /> : null}
              {a.approvedBy ? (
                <p className="m-0 text-14">
                  {a.seen === 0
                    ? "Todavía nadie lo cerró."
                    : a.seen === 1
                      ? "Una persona ya lo vio."
                      : `${a.seen} personas ya lo vieron.`}
                </p>
              ) : null}
            </div>
            {closed ? null : (
              <div className="flex flex-wrap items-center gap-6">
                <TextLink
                  href={`${base}?editar=${a.id}`}
                  className="inline-flex min-h-[44px] items-center"
                >
                  Cambiar<span className="sr-only">: {a.title}</span>
                </TextLink>
                {a.status === "aprobado" ? (
                  <WithdrawForm id={a.id} version={a.version} title={a.title} />
                ) : null}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
