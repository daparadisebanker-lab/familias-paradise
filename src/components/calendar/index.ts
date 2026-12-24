/**
 * The illustrated calendar (owner's brief §4): the date block, the month view, «Lo que
 * viene» and the next Momento. Data model and helpers in `@/lib/calendar`. The gallery at
 * /dev/galeria/calendario shows every state.
 */
export { Agenda } from "./Agenda";
export { Chronicle } from "./Chronicle";
export {
  DateBlock,
  type DateBlockProps,
  type DateBlockSize,
  type DateBlockSurface,
} from "./DateBlock";
export { KindLegend, KindMark } from "./KindMark";
export { MonthView, type MonthViewProps } from "./MonthView";
export { NextMomento } from "./NextMomento";
export { ActivityList, ActivityStrip } from "./Activities";
