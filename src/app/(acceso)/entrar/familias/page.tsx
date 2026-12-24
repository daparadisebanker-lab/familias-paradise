import { SignInDoor } from "../DoorPage";

export const metadata = { title: "Entrar" };

/** SW-01 · the door of families and students. */
export default function Page() {
  return <SignInDoor door="familias" />;
}
