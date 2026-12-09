import { Eyebrow, ListRow, Record } from "@/components/ui";
import { asSystem } from "@/lib/db";
import { formatDateTime } from "@/lib/format";

import { requireDemo } from "../guard";

export const metadata = { title: "Bandeja de prueba" };

/** What the fixture Messenger "sent": sign-in codes, window links. Newest first. */
export default async function Outbox() {
  requireDemo();
  const rows = await asSystem("dev.outbox.read", (tx) =>
    tx.query<{
      id: string;
      channel: string;
      to_address: string;
      template: string;
      payload: Record<string, string>;
      created_at: Date;
    }>(
      "select id, channel, to_address, template, payload, created_at from public.outbox order by created_at desc limit 100",
    ),
  );
  return (
    <main className="mx-auto flex max-w-[880px] flex-col gap-6 px-6 py-12">
      <Eyebrow as="h1">Bandeja de prueba · nada sale de este equipo</Eyebrow>
      {rows.length === 0 ? <p className="m-0 text-muted">Todavía no hay mensajes.</p> : null}
      <div>
        {rows.map((r) => (
          <ListRow key={r.id} columns="minmax(0,1fr) auto">
            <div className="flex flex-col gap-1">
              <Record>
                {r.channel} · {r.template} · {r.to_address}
              </Record>
              <code className="font-mono text-14 break-all">{JSON.stringify(r.payload)}</code>
            </div>
            <Record>{formatDateTime(r.created_at)}</Record>
          </ListRow>
        ))}
      </div>
    </main>
  );
}
