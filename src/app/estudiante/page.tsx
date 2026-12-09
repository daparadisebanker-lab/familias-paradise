import { Placeholder } from "@/components/shell/Placeholder";
import { requireStudent } from "@/lib/auth/guards";

export const metadata = { title: "Mi semana" };

export default async function StudentHome() {
  await requireStudent();
  return <Placeholder title="Esta semana la escribe usted." tickets="E9-01 · E9-03 · E9-04" />;
}
