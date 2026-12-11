/**
 * The figures (docs/VISUAL_VISION.md §7, DESIGN_GUIDE §12). Server components with plain,
 * serialisable props; build the data with the helpers in `@/lib/viz`. The gallery at
 * /dev/galeria/figuras shows each one with fictional data.
 */
export { Figure, type FigureProps, type FigureTable } from "./Figure";
export { YearThread, type YearThreadProps } from "./YearThread";
export {
  Loom,
  type LoomAsideCell,
  type LoomAsideColumn,
  type LoomCell,
  type LoomKnotCell,
  type LoomProps,
  type LoomRow,
  type LoomShareCell,
  type LoomStateCell,
} from "./Loom";
export { QuestionTally, type QuestionTallyProps } from "./QuestionTally";
export { Tally, type TallyItem, type TallyProps } from "./Tally";
export { Steps, type Step, type StepState, type StepsProps } from "./Steps";
export { SmallMultiples, type Series, type SmallMultiplesProps } from "./SmallMultiples";
export { Legend, type LegendItem, type LegendMark } from "./Legend";
export { TELA_LEGEND, TELAR_LEGEND, THREAD_LEGEND, WEEKS_LEGEND } from "./legends";
export {
  CasaMark,
  Knot,
  PresenceMark,
  ShareSquare,
  STATE_LABEL,
  StateMark,
  type StateMarkKind,
} from "./marks";
