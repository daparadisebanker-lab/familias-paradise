/**
 * The device's capture queue (E2-02). Client only: IndexedDB through `idb`.
 *
 * Every capture is written here first, with a client-generated id, and only then sent. A
 * reload, a crash or a lost signal leaves it in IndexedDB; the uploader sends it when the
 * connection returns. The id makes retries idempotent on the server, so an upload that
 * succeeded but whose answer was lost is never stored twice.
 *
 * Items remember the staff id they were recorded under; the uploader sends only the signed-in
 * teacher's items, so a shared phone never files one teacher's moment under another's name.
 */
import { openDB, type DBSchema, type IDBPDatabase } from "idb";

import {
  classifyUpload,
  nextAttemptDelay,
  type QueueState,
  type UploadOutcome,
} from "./queue-policy";

export interface QueuedCapture {
  clientId: string;
  staffId: string;
  studentId: string;
  /** "Renata C." for the queue list on this device only. */
  studentName: string;
  recordedAt: string;
  audio: Blob | null;
  audioMime: string;
  audioSeconds: number;
  photo: Blob | null;
  photoConfirmed: boolean;
  childAudio: Blob | null;
  childAudioMime: string | null;
  childAudioSeconds: number | null;
  drawing: Blob | null;
  drawingConfirmed: boolean;
  dictation: string | null;
  state: QueueState;
  attempts: number;
  lastCode: string | null;
  nextAttemptAt: number;
  createdAt: number;
}

interface QueueDb extends DBSchema {
  capturas: { key: string; value: QueuedCapture; indexes: { by_created: number } };
}

const DB_NAME = "familias-captura";
let dbPromise: Promise<IDBPDatabase<QueueDb>> | null = null;

function db(): Promise<IDBPDatabase<QueueDb>> {
  dbPromise ??= openDB<QueueDb>(DB_NAME, 1, {
    upgrade(database) {
      const store = database.createObjectStore("capturas", { keyPath: "clientId" });
      store.createIndex("by_created", "createdAt");
    },
  });
  return dbPromise;
}

export function queueAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

export async function enqueue(item: QueuedCapture): Promise<void> {
  await (await db()).put("capturas", item);
}

export async function listQueue(): Promise<QueuedCapture[]> {
  return (await db()).getAllFromIndex("capturas", "by_created");
}

export async function removeFromQueue(clientId: string): Promise<void> {
  await (await db()).delete("capturas", clientId);
}

async function patch(clientId: string, changes: Partial<QueuedCapture>): Promise<void> {
  const database = await db();
  const tx = database.transaction("capturas", "readwrite");
  const current = await tx.store.get(clientId);
  if (current) await tx.store.put({ ...current, ...changes });
  await tx.done;
}

/** Put a failed item back in line now (the teacher pressed "Reintentar"). */
export async function retryNow(clientId: string): Promise<void> {
  await patch(clientId, { state: "pendiente", nextAttemptAt: 0, lastCode: null });
}

function formFor(item: QueuedCapture): FormData {
  const form = new FormData();
  form.set(
    "meta",
    JSON.stringify({
      clientId: item.clientId,
      studentId: item.studentId,
      staffId: item.staffId,
      recordedAt: item.recordedAt,
      audioSeconds: item.audioSeconds,
      audioMime: item.audioMime,
      photoConfirmed: item.photoConfirmed,
      childAudioSeconds: item.childAudioSeconds ?? undefined,
      childAudioMime: item.childAudioMime ?? undefined,
      drawingConfirmed: item.drawingConfirmed,
      dictation: item.dictation ?? undefined,
    }),
  );
  if (item.audio) form.set("audio", item.audio, "voz");
  if (item.photo) form.set("photo", item.photo, "foto");
  if (item.childAudio) form.set("childAudio", item.childAudio, "sus-palabras");
  if (item.drawing) form.set("drawing", item.drawing, "dibujo");
  return form;
}

export interface UploaderEvents {
  /** The queue changed (an item was added, sent, retried or failed). */
  onChange(items: QueuedCapture[]): void;
  /** One item reached the server. */
  onSaved?(item: QueuedCapture, outcome: Extract<UploadOutcome, { kind: "saved" }>): void;
}

export const UPLOAD_URL = "/docente/captura/subir";

/**
 * Sends queued captures one at a time for the given staff member. Triggers: a new item,
 * the `online` event, the page becoming visible again, and a periodic tick while items
 * wait. Never runs two sends at once.
 */
export function createUploader(staffId: string, events: UploaderEvents) {
  let running = false;
  let again = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const emit = async () => events.onChange(await listQueue());

  async function sendOne(item: QueuedCapture): Promise<void> {
    await patch(item.clientId, { state: "enviando" });
    await emit();
    let outcome: UploadOutcome;
    try {
      const response = await fetch(UPLOAD_URL, {
        method: "POST",
        body: formFor(item),
        credentials: "same-origin",
        cache: "no-store",
      });
      const body: unknown = await response.json().catch(() => null);
      outcome = classifyUpload(response.status, body);
    } catch {
      outcome = classifyUpload(0, null);
    }
    if (outcome.kind === "saved") {
      await removeFromQueue(item.clientId);
      events.onSaved?.(item, outcome);
    } else if (outcome.kind === "failed") {
      await patch(item.clientId, {
        state: "fallido",
        lastCode: outcome.code,
        attempts: item.attempts + 1,
      });
    } else {
      const attempts = item.attempts + 1;
      await patch(item.clientId, {
        state: "pendiente",
        lastCode: outcome.code,
        attempts,
        nextAttemptAt: Date.now() + nextAttemptDelay(attempts),
      });
    }
  }

  function schedule(ms: number) {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void kick(), ms);
  }

  async function kick(): Promise<void> {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        const items = await listQueue();
        await emit();
        if (typeof navigator !== "undefined" && navigator.onLine === false) break;
        const now = Date.now();
        const due = items.filter(
          (i) => i.staffId === staffId && i.state !== "fallido" && i.nextAttemptAt <= now,
        );
        for (const item of due) {
          if (stopped) break;
          await sendOne(item);
          if (typeof navigator !== "undefined" && navigator.onLine === false) break;
        }
      } while (again && !stopped);
      const left = (await listQueue()).filter(
        (i) => i.staffId === staffId && i.state === "pendiente",
      );
      await emit();
      if (left.length > 0) {
        const soonest = Math.min(...left.map((i) => i.nextAttemptAt)) - Date.now();
        schedule(Math.max(1_000, Math.min(60_000, soonest)));
      }
    } finally {
      running = false;
    }
  }

  const onOnline = () => {
    // The connection is back: everything waiting is due now.
    void (async () => {
      for (const i of await listQueue()) {
        if (i.staffId === staffId && i.state === "pendiente") {
          await patch(i.clientId, { nextAttemptAt: 0 });
        }
      }
      await kick();
    })();
  };
  const onOffline = () => void emit();
  const onVisible = () => {
    if (document.visibilityState === "visible") void kick();
  };
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  document.addEventListener("visibilitychange", onVisible);

  return {
    kick,
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    },
  };
}
