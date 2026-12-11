/**
 * Pure data shaping for the figures in src/components/viz (docs/VISUAL_VISION.md §7).
 * Server code builds the props with these; the components only draw.
 */
export type {
  AxisWeek,
  Count,
  KnotVariant,
  Lane,
  QuestionCounts,
  StageAttr,
  ThreadKnot,
  WeekCount,
  WeekState,
} from "./types";
export { formatWeekRun, weekAxis, type WeekRowLike } from "./weeks";
export {
  CENTRE,
  cutHolidays,
  DRAW_MS,
  drawEase,
  FADE_MS,
  knotName,
  laneIndex,
  LANES,
  layoutThread,
  placeKnots,
  spokenWeek,
  todayColumn,
  verticalThread,
  type HorizontalThread,
  type PlacedKnot,
  type SegmentStyle,
  type ThreadPiece,
  type ThreadPoint,
  type VerticalFuture,
  type VerticalItem,
  type VerticalKnotRow,
  type VerticalLink,
  type VerticalToday,
} from "./thread";
export { countNoun, fillFraction, scaleMax, seriesByWeek, tallyBy, tallyByQuestion } from "./tally";
export { threadKnots } from "./knots";
