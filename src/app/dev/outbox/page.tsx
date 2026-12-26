import Link from "next/link";

import { Button, Eyebrow, Page, Record } from "@/components/ui";
import { asSystem } from "@/lib/db";
import {
  renderEmail,
  renderWhatsApp,
  type RenderedEmail,
  type RenderedWhatsApp,
} from "@/lib/delivery/messages";
import { formatDateTime } from "@/lib/format";
import { TEMPLATES, type TemplateName } from "@/lib/ports/messenger";

import { requireDemo } from "../guard";
import { runDeliveryNow } from "./actions";

export const metadata = { title: "Bandeja de prueba" };

type Row = {
  id: string;
  channel: string;
  to_address: string;
  template: string;
  payload: Record<string, string>;
  created_at: Date;
};

/** Same-origin path of an absolute link, so it works on whatever port the demo runs. */
function localPath(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}`;
  } catch {
    return null;
  }
}

/**
 * What the fixture Messenger "sent", rendered exactly as the family would see it: the
 * WhatsApp template bubble and the e-mail (HTML and plain text). Newest first.
 */
export default async function Outbox({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  requireDemo();
  const sp = await searchParams;
  const rows = await asSystem("dev.outbox.read", (tx) =>
    tx.query<Row>(
      "select id, channel, to_address, template, payload, created_at from public.outbox order by created_at desc limit 50",
    ),
  );
  return (
    <Page>
      {/* Each message stays a direct child section of main: the e2e outbox reader expects it. */}
      <main className="grid min-w-0 grid-cols-1 content-start gap-x-12 gap-y-12 py-12 lg:grid-cols-2">
        <div className="flex max-w-[720px] flex-col gap-4 lg:col-span-2">
          <Eyebrow as="h1">Bandeja de prueba · nada sale de este equipo</Eyebrow>
          <p className="m-0 text-muted">
            Cada mensaje se muestra como lo vería la familia. Los enlaces abren en este equipo.
          </p>
          <form action={runDeliveryNow} className="flex flex-wrap items-center gap-4">
            <Button type="submit" variant="secondary">
              Enviar los Momentos aprobados
            </Button>
            <Link
              href="/dev"
              className="flex min-h-[44px] items-center text-14 underline underline-offset-4"
            >
              Volver a la demo
            </Link>
          </form>
          {typeof sp.enviados === "string" ? (
            <Record>
              Enviados {sp.enviados} · sin canal {String(sp.sin_canal ?? "0")} · pendientes{" "}
              {String(sp.pendientes ?? "0")}
            </Record>
          ) : null}
        </div>
        {rows.length === 0 ? (
          <p className="m-0 text-muted lg:col-span-2">
            Todavía no hay mensajes. Pida un código en «Entrar» o envíe los Momentos aprobados.
          </p>
        ) : null}
        {rows.map((r) => (
          <Message key={r.id} row={r} />
        ))}
      </main>
    </Page>
  );
}

function Message({ row }: { row: Row }) {
  const known = row.template in TEMPLATES;
  const template = row.template as TemplateName;
  const path = localPath(row.payload.url);
  let rendered:
    | { kind: "whatsapp"; m: RenderedWhatsApp }
    | { kind: "email"; e: RenderedEmail }
    | { kind: "raw" };
  try {
    if (!known) throw new Error("unknown_template");
    rendered =
      row.channel === "whatsapp"
        ? { kind: "whatsapp", m: renderWhatsApp(template, row.payload) }
        : { kind: "email", e: renderEmail(template, row.payload) };
  } catch {
    rendered = { kind: "raw" };
  }
  return (
    <section className="flex min-w-0 flex-col gap-3 border-t border-line pt-4">
      <Record>
        {row.channel === "whatsapp" ? "WhatsApp" : "Correo"} · {row.template} · {row.to_address} ·{" "}
        {formatDateTime(row.created_at)}
      </Record>
      {rendered.kind === "whatsapp" ? (
        <WhatsAppBubble m={rendered.m} path={path} />
      ) : rendered.kind === "email" ? (
        <EmailPreview e={rendered.e} />
      ) : (
        <code className="type-record text-14 break-all">{JSON.stringify(row.payload)}</code>
      )}
      {path ? (
        <Link href={path} className="self-start text-14 underline underline-offset-4">
          Abrir el enlace como la familia: {path}
        </Link>
      ) : null}
    </section>
  );
}

/** A plain approximation of WhatsApp's template bubble (light theme). */
function WhatsAppBubble({ m, path }: { m: RenderedWhatsApp; path: string | null }) {
  return (
    <div className="w-full max-w-[340px] bg-[#e7f0e4] p-3">
      <div className="bg-white flex flex-col gap-2 p-3 text-[15px] leading-[1.4] text-[#111b21]">
        <p className="m-0 whitespace-pre-wrap">{m.body}</p>
        {m.footer ? <p className="m-0 text-[13px] text-[#667781]">{m.footer}</p> : null}
        {m.button ? (
          <div className="border-t border-[#e9edef] pt-2 text-center text-[15px] font-medium text-[#027eb5]">
            {path ? <Link href={path}>{m.button.text}</Link> : m.button.text}
          </div>
        ) : null}
      </div>
      <Record className="mt-2 block">Plantilla de Meta: {m.templateName}</Record>
    </div>
  );
}

/** The e-mail as sent: HTML in a sandboxed frame (no scripts), and the plain-text part. */
function EmailPreview({ e }: { e: RenderedEmail }) {
  return (
    <div className="flex flex-col gap-3">
      <Record>
        Asunto: {e.subject} · vista previa: {e.preheader}
      </Record>
      <iframe
        title={`Correo: ${e.subject}`}
        srcDoc={e.html}
        sandbox="allow-popups allow-popups-to-escape-sandbox"
        className="bg-white h-[560px] w-full max-w-[640px] border border-line"
      />
      <details>
        <summary className="cursor-pointer text-14">Versión de texto plano</summary>
        <pre className="m-0 mt-2 type-record text-12 whitespace-pre-wrap">{e.text}</pre>
      </details>
    </div>
  );
}
