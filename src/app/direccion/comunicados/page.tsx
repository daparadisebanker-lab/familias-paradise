import { AnnouncementsPage } from "@/components/comunicados/AnnouncementsPage";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

export const metadata = { title: "Comunicados" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ [k: string]: string | string[] | undefined }>;
}) {
  const actor = await requireStaff(AREA_ROLES.direccion);
  return (
    <AnnouncementsPage actor={actor} base="/direccion/comunicados" searchParams={searchParams} />
  );
}
