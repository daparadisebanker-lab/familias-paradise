import "server-only";

import { notFound } from "next/navigation";

import { isDemo } from "@/lib/env";

/** Every /dev page and action calls this: layouts alone do not guard server actions. */
export function requireDemo(): void {
  if (!isDemo()) notFound();
}
