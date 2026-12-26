"use client";

import { Button } from "@/components/ui/Button";

export function PrintButton({ children }: { children: string }) {
  return <Button onClick={() => window.print()}>{children}</Button>;
}
