import {
  STAGE_ICON_GROUPS,
  STAGE_ICON_LABEL,
  STAGE_WORLDS,
  StageIcon,
  StageScope,
} from "@/components/stage";
import { STAGES, type Stage } from "@/lib/domain/enums";

/**
 * The icon set, one sheet per stage, each on its own world's surface (so Global Secondary is
 * cream on night). Every name at 20 px (the smallest size it is drawn for) and 48 px.
 */
export function IconSheet({ stages = STAGES }: { stages?: readonly Stage[] }) {
  return (
    <div className="flex flex-col gap-6">
      {stages.map((stage) => (
        <StageScope
          key={stage}
          stage={stage}
          as="section"
          aria-label={`Íconos · ${STAGE_WORLDS[stage].label}`}
          className="flex flex-col gap-6 rounded-panel p-6 lg:p-8"
          data-icon-sheet={STAGE_WORLDS[stage].attr}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="m-0 font-voice text-30 leading-[1.1] font-semibold">
              {STAGE_WORLDS[stage].label}
            </h3>
            <p className="fp-muted m-0 font-mono text-11 tracking-[0.08em] uppercase">
              {inflection(stage)}
            </p>
          </div>
          {STAGE_ICON_GROUPS.map((g) => (
            <div key={g.title} className="flex flex-col gap-3">
              <p className="fp-muted m-0 font-mono text-11 tracking-[0.1em] uppercase">{g.title}</p>
              <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-4 p-0 tablet:grid-cols-4 lg:grid-cols-6">
                {g.names.map((name) => (
                  <li key={name} className="flex min-w-0 flex-col gap-2">
                    <span className="flex items-end gap-3">
                      <StageIcon name={name} stage={stage} size={48} />
                      <StageIcon name={name} stage={stage} size={20} />
                    </span>
                    <span className="text-12 leading-[1.3]">{STAGE_ICON_LABEL[name]}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </StageScope>
      ))}
    </div>
  );
}

function inflection(stage: Stage) {
  return {
    early_years: "Redondo y lleno · trazo 2,25 px",
    global_primary: "Construido en módulos · trazo 2 px",
    global_secondary: "Lineal y preciso · trazo 1,5 px",
  }[stage];
}
