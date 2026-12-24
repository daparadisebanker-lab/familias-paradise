import { StageIcon } from "@/components/stage/icons/StageIcon";

import { FamilyDock, type DockItem } from "./FamilyDock";

const DOCK: DockItem[] = (
  [
    ["/", "Inicio", "momento"],
    ["/horario", "Horario", "resumen"],
    ["/calendario", "Calendario", "calendario"],
    ["/comunicacion", "Mensajes", "comunicacion"],
    ["/cuenta", "Cuenta", "estudiante"],
  ] as const
).map(([href, label, icon]) => ({
  href,
  label,
  icon: <StageIcon name={icon} stage="host" size={24} />,
}));

/** The family's dock with its five places, for the family area and for «Cuenta». */
export function FamilyNav() {
  return <FamilyDock items={DOCK} />;
}
