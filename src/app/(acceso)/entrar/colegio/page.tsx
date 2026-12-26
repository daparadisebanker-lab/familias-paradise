import { STAFF_METADATA, staffTitle } from "@/lib/brand";

import { SignInDoor } from "../DoorPage";

export const metadata = { ...STAFF_METADATA, title: staffTitle("Entrar") };

/** SW-01 · the door of the school's staff. */
export default function Page() {
  return <SignInDoor door="colegio" />;
}
