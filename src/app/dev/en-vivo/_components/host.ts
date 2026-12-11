import "server-only";

import { networkInterfaces } from "node:os";

import { headers } from "next/headers";

/**
 * The address a phone on the same network can open: the host the presenter used, or, when
 * that is the laptop's own name (localhost), the laptop's first network address with the
 * same port. `reachable` is false when no such address exists (then the page says so).
 */
export async function phoneBase(): Promise<{ base: string; reachable: boolean }> {
  const h = await headers();
  const raw = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const host = /^[\w.\-:[\]]{1,255}$/.test(raw) ? raw : "localhost";
  const proto = h.get("x-forwarded-proto") === "https" ? "https" : "http";
  const m = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(host);
  const name = m?.[1] ?? host;
  const port = m?.[2];
  if (!/^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(name)) {
    return { base: `${proto}://${host}`, reachable: true };
  }
  const lan = Object.values(networkInterfaces())
    .flat()
    .find((a) => a && a.family === "IPv4" && !a.internal)?.address;
  if (!lan) return { base: `${proto}://${host}`, reachable: false };
  return { base: `http://${lan}${port ? `:${port}` : ""}`, reachable: true };
}
