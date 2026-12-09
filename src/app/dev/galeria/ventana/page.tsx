import { getMediaStore } from "@/lib/ports";
import { SEED_MEDIA } from "@/seed/media";

import { requireDemo } from "../../guard";
import { V01Window } from "../V01Window";

export const metadata = { title: "Galería · V01" };

/** V01 alone, for visual comparison. ?foto=0 renders it without a photo (no window). */
export default async function V01Page({
  searchParams,
}: {
  searchParams: Promise<{ foto?: string }>;
}) {
  requireDemo();
  const { foto } = await searchParams;
  return (
    <V01Window
      photoSrc={foto === "0" ? null : getMediaStore().signedUrl(SEED_MEDIA.valentinaGraph)}
    />
  );
}
