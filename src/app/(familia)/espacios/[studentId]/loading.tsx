import { WorldPanelsSkeleton } from "./Panels";

/**
 * Under the layout (the guard, the world and its threshold, which the door morphs into), so
 * while the child's records load the world is already there: the panels' shapes on the
 * world's surfaces, no words.
 */
export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Cargando"
      className="mx-auto flex w-full max-w-(--container-page) flex-col gap-12 px-6 pt-8 pb-8 tablet:px-8 lg:px-12 lg:pt-12"
      data-skeleton
    >
      <span className="fp-panel block h-[192px] w-full" />
      <WorldPanelsSkeleton />
    </div>
  );
}
