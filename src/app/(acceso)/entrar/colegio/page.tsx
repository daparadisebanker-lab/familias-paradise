import { SignInDoor } from "../DoorPage";

export const metadata = { title: "Entrar" };

/** SW-01 · the door of the school's staff. */
export default function Page() {
  return <SignInDoor door="colegio" />;
}
