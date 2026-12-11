import type { TutorTitle } from "@/lib/family/addressing";
import type {
  BehindKind,
  DraftedBy,
  PdpQuestion,
  Stage,
  StageVariant,
  WindowCheck,
  WindowStatus,
} from "@/lib/domain/enums";

import type { ListCheck } from "./checks";

/**
 * What the review screen needs, as plain serialisable data (dates as ISO strings), so the
 * interactive board (a client component) can swap rows without a server round trip.
 */
export type CheckState = "pass" | "fail" | "na";

/** Where a row stands for the tutor, in the words of the screen. */
export type ReviewState =
  | "lista" // passes the three checks, waiting for approval
  | "por_revisar" // open flags
  | "la_escribe_usted" // hard week
  | "aprobada" // approved and scheduled
  | "aprobar_de_nuevo" // edited after approval: the approval no longer matches
  | "en_borrador" // drafting has not finished (capturado / transcrito / borrador)
  | "sin_momento"
  | "ausente"
  | "descartada"
  | "entregada";

export interface ReviewFlag {
  id: string;
  check: WindowCheck;
  message: string;
  suggestion: string | null;
}

export interface ReviewBehind {
  position: number;
  kind: BehindKind;
  label: string;
  text: string;
}

export interface ReviewGoal {
  id: string;
  question: PdpQuestion;
  text: string;
}

export interface ReviewRow {
  windowId: string;
  studentId: string;
  weekId: string;
  weekNumber: number;
  /** A window from an earlier week that was not approved in time (rolled to Monday). */
  carried: boolean;
  firstName: string;
  shortName: string;
  /** "9 años" */
  age: string | null;
  sectionName: string;
  stage: Stage;
  stageVariant: StageVariant;
  status: WindowStatus;
  state: ReviewState;
  draftedBy: DraftedBy | null;
  moment: string | null;
  contextLine: string | null;
  childWords: string | null;
  childAgreed: boolean;
  question: string | null;
  guidance: string | null;
  tutorLine: string | null;
  observedOn: string | null;
  authorName: string | null;
  photo: { url: string; alt: string } | null;
  drawing: { url: string; alt: string } | null;
  childAudio: { url: string; seconds: number } | null;
  /** What the teacher said, from the capture ("Lo que usted dijo"). */
  transcript: string | null;
  captureSeconds: number | null;
  behind: ReviewBehind[];
  flags: ReviewFlag[];
  checks: Record<ListCheck, CheckState>;
  /** Content hash shown to the tutor; an approval must carry exactly this. */
  hash: string;
  approval: { at: string; by: string; bulk: boolean } | null;
  scheduledFor: string | null;
  referral: { at: string; acknowledged: boolean } | null;
  rerecordRequested: boolean;
  /**
   * Global Secondary, this week: the student declined to share ("Esta semana prefiero no
   * compartir") and whether they let the tutor send their own line alone. Null otherwise.
   */
  studentChoice: { declined: true; tutorMaySendLine: boolean } | null;
  goals: ReviewGoal[];
  discardReason: string | null;
}

export interface ReviewSectionOption {
  id: string;
  name: string;
  stage: Stage;
  capacity: "tutor" | "delegate";
}

export interface LateSection {
  sectionId: string;
  sectionName: string;
  tutorName: string | null;
  pending: number;
  flagged: number;
  hard: number;
  approved: number;
  delegated: boolean;
}

export interface ReviewData {
  now: string;
  week: {
    id: string;
    number: number;
    label: string;
    sendAt: string;
    captureClosesAt: string;
    isHoliday: boolean;
    holidayLabel: string | null;
    pastSend: boolean;
  };
  sections: ReviewSectionOption[];
  section: ReviewSectionOption | null;
  tutorName: string | null;
  /** How families address the section's tutor (sections.tutor_title), for the preview. */
  tutorTitle?: TutorTitle;
  enrolled: number;
  rows: ReviewRow[];
  counts: { ready: number; flagged: number; hard: number; approved: number; pending: number };
  /** Coordinator / leadership: sections still unapproved after the send time. */
  late: LateSection[] | null;
}
