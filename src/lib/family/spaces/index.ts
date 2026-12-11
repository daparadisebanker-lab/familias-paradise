import "server-only";

import type { Actor } from "@/lib/db";
import { errorCode, log } from "@/lib/log";

import { loadAprendizajesPanel } from "./aprendizajes";
import { loadBienestarPanel } from "./bienestar";
import { loadComunicacionPanel } from "./comunicacion";
import { loadComunidadPanel } from "./comunidad";
import { loadFuturoPanel } from "./futuro";
import { loadMapaPanel } from "./mapa";
import { loadResumenPanel } from "./resumen";
import { loadRutaPanel } from "./ruta";
import type { SpaceChild } from "./child";
import { SPACE_KEYS, unavailablePanel, type SpaceKey, type SpacePanelData } from "./types";

/**
 * The eight panels of one child for Inicio. One small loader per space, each its own read as
 * the guardian (withActor: row-level security decides). A loader that fails gives its panel
 * a plain «No disponible ahora» state instead of taking Inicio down; the log carries the
 * space and an error code, never content.
 */
type Loader = (actor: Actor, studentId: string, now: Date) => Promise<SpacePanelData | null>;

export const SPACE_LOADERS: Record<SpaceKey, Loader> = {
  bienestar: loadBienestarPanel,
  aprendizajes: loadAprendizajesPanel,
  mapa: loadMapaPanel,
  futuro: loadFuturoPanel,
  comunicacion: loadComunicacionPanel,
  resumen: loadResumenPanel,
  ruta: loadRutaPanel,
  comunidad: loadComunidadPanel,
};

export async function loadSpacePanels(
  actor: Actor,
  child: Pick<SpaceChild, "id" | "stage">,
  now: Date,
): Promise<SpacePanelData[]> {
  const settled = await Promise.allSettled(
    SPACE_KEYS.map((key) => SPACE_LOADERS[key](actor, child.id, now)),
  );
  return settled.flatMap((r, i) => {
    const key = SPACE_KEYS[i]!;
    if (r.status === "fulfilled") return r.value ? [r.value] : [];
    log.warn("family.space_failed", { space: key, code: errorCode(r.reason) });
    return [unavailablePanel(key, child)];
  });
}

export type { SpaceChild } from "./child";
export { loadSpaceChildren, loadSpaceChild } from "./child";
