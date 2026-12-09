/**
 * Pure rules of the offline queue (E2-02), kept apart from IndexedDB and fetch so they can
 * be unit-tested: what a server answer means for a queued item, and when to try again.
 */
import { isPermanent } from "./errors";

export type QueueState = "pendiente" | "enviando" | "fallido";

export type UploadOutcome =
  | { kind: "saved"; duplicate: boolean; photoDropped: boolean; drawingDropped: boolean }
  | { kind: "retry"; code: string }
  | { kind: "failed"; code: string };

/** Interpret an upload response (or a network failure, `status` 0). */
export function classifyUpload(status: number, body: unknown): UploadOutcome {
  const b = (body ?? {}) as {
    ok?: boolean;
    code?: string;
    retry?: boolean;
    duplicate?: boolean;
    photoDropped?: boolean;
    drawingDropped?: boolean;
  };
  if (status === 200 && b.ok) {
    return {
      kind: "saved",
      duplicate: Boolean(b.duplicate),
      photoDropped: Boolean(b.photoDropped),
      drawingDropped: Boolean(b.drawingDropped),
    };
  }
  if (status === 0) return { kind: "retry", code: "upload_failed" };
  const code = typeof b.code === "string" ? b.code : "upload_failed";
  // A signed-out session is permanent for this attempt but not for the item: keep it and
  // retry once the teacher signs in again.
  if (code === "not_signed_in") return { kind: "retry", code };
  if (status >= 500 || status === 408 || status === 429) return { kind: "retry", code };
  if (b.retry === false || isPermanent(code)) return { kind: "failed", code };
  return { kind: "retry", code };
}

/** Exponential backoff with a ceiling: 2 s, 4 s, 8 s … up to 60 s. */
export function nextAttemptDelay(attempts: number): number {
  return Math.min(60_000, 2_000 * 2 ** Math.max(0, attempts - 1));
}
