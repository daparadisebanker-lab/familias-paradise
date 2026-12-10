import { env, isDemo } from "@/lib/env";

import { systemClock, offsetClock, type Clock } from "./clock";
import { createClaudeDrafter } from "@/lib/drafting/adapters/claude";

import { createFixtureDrafter, type Drafter } from "./drafter";
import { createLocalMediaStore, type MediaStore } from "./media";
import { createDatabaseMediaStore } from "./media-database";
import { createFixtureMessenger, type Messenger } from "./messenger";
import { createLiveMessenger } from "@/lib/delivery/adapters/live";
import { createFixtureTranscriber, type Transcriber } from "./transcriber";

export type { Clock } from "./clock";
export type { Drafter, DraftInput, DraftResult } from "./drafter";
export type { MediaStore, StoredObject } from "./media";
export type { Messenger, SendInput, SendResult, TemplateName } from "./messenger";
export type { Transcriber, TranscribeInput, TranscribeResult } from "./transcriber";
export type { Monitor } from "./monitor";
export { getMonitor, setMonitor } from "./monitor";

/**
 * Port registry. Adapters are chosen by env (TRANSCRIBER, DRAFTER, MESSENGER, MEDIA_STORE,
 * MONITOR) and created once per process. Tests and scripts replace any of them with
 * setPorts(). Only fixture/local adapters exist today; adding a real one means a new
 * factory here and a new enum value in src/lib/env.ts.
 */
export interface Ports {
  clock: Clock;
  transcriber: Transcriber;
  drafter: Drafter;
  messenger: Messenger;
  media: MediaStore;
}

let ports: Ports | null = null;

function buildDrafter(e: ReturnType<typeof env>): Drafter {
  if (e.DRAFTER !== "claude") return createFixtureDrafter();
  if (!e.ANTHROPIC_API_KEY) throw new Error("DRAFTER=claude requires ANTHROPIC_API_KEY.");
  return createClaudeDrafter({
    apiKey: e.ANTHROPIC_API_KEY,
    model: e.DRAFTER_MODEL,
    effort: e.DRAFTER_EFFORT,
    timeoutMs: e.DRAFTER_TIMEOUT_MS,
  });
}

function build(): Ports {
  const e = env();
  const media =
    e.MEDIA_STORE === "database" ? createDatabaseMediaStore() : createLocalMediaStore(e.MEDIA_DIR);
  return {
    clock: isDemo(e) && e.FAMILIAS_DEMO_NOW ? offsetClock(e.FAMILIAS_DEMO_NOW) : systemClock,
    media,
    transcriber: createFixtureTranscriber(media),
    drafter: buildDrafter(e),
    messenger: e.MESSENGER === "live" ? liveMessenger(e) : createFixtureMessenger(),
  };
}

/** MESSENGER=live (Delivery, E5): each channel is on only when its variables are set. */
function liveMessenger(e: ReturnType<typeof env>): Messenger {
  return createLiveMessenger({
    whatsapp:
      e.WHATSAPP_PHONE_NUMBER_ID && e.WHATSAPP_ACCESS_TOKEN
        ? {
            phoneNumberId: e.WHATSAPP_PHONE_NUMBER_ID,
            accessToken: e.WHATSAPP_ACCESS_TOKEN,
            apiVersion: e.WHATSAPP_API_VERSION,
            languageCode: e.WHATSAPP_TEMPLATE_LANGUAGE,
          }
        : null,
    email:
      e.EMAIL_PROVIDER && e.EMAIL_API_KEY && e.EMAIL_FROM
        ? {
            provider: e.EMAIL_PROVIDER,
            apiKey: e.EMAIL_API_KEY,
            from: e.EMAIL_FROM,
            replyTo: e.EMAIL_REPLY_TO,
          }
        : null,
  });
}

export function getPorts(): Ports {
  ports ??= build();
  return ports;
}

export function setPorts(overrides: Partial<Ports> | null): void {
  ports = overrides ? { ...getPorts(), ...overrides } : null;
}

export const getClock = (): Clock => getPorts().clock;
export const getMediaStore = (): MediaStore => getPorts().media;
export const getMessenger = (): Messenger => getPorts().messenger;
export const getTranscriber = (): Transcriber => getPorts().transcriber;
export const getDrafter = (): Drafter => getPorts().drafter;
