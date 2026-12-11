import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  capitalise,
  choseToShare,
  talkToTutor,
  tutorByName,
  tutorRoleLine,
  whoCanSee,
  writesThisWeek,
  type Addressing,
} from "@/lib/family/addressing";
import {
  clampWidth,
  familyMediaUrl,
  imageSrcSet,
  isMediaKind,
  MEDIA_TTL_SECONDS,
  negotiateFormat,
  privateMediaHeaders,
  renderImage,
  verifyFamilyMediaUrl,
} from "@/lib/family/media";
import { audioLooksValid, baseAudioType, replyFormSchema } from "@/lib/family/replies";
import { formatArrival, nextArrival, weekAt, type WeekInfo } from "@/lib/family/week";

const valentina: Addressing = { firstName: "Valentina", pronoun: "ella", tutorTitle: "tutora" };
const mateo: Addressing = { firstName: "Mateo", pronoun: "el", tutorTitle: "tutor" };
const unknown: Addressing = { firstName: "Alex", pronoun: null, tutorTitle: null };

describe("addressing: gendered words come from data, with neutral fallbacks", () => {
  it("tutor role, hard-week action and the window footer", () => {
    expect(tutorRoleLine("tutora")).toBe("su tutora");
    expect(tutorRoleLine(null)).toBe("su tutoría");
    expect(talkToTutor("tutora")).toBe("Hablar con su tutora esta semana");
    expect(talkToTutor(null)).toBe("Pedir una conversación esta semana");
    expect(whoCanSee(valentina, { studentSeesIt: false, hardWeek: false })).toBe(
      "Solo ustedes y su tutora ven esta página.",
    );
    expect(whoCanSee(mateo, { studentSeesIt: true, hardWeek: false })).toBe(
      "Solo ustedes, Mateo y su tutor ven esta página.",
    );
    expect(whoCanSee(valentina, { studentSeesIt: false, hardWeek: true })).toMatch(/Psicología/);
  });
  it("pronouns", () => {
    expect(writesThisWeek(mateo)).toBe("Esta semana lo escribe él");
    expect(writesThisWeek(unknown)).toBe("Esta semana lo escribe Alex");
    expect(choseToShare(valentina, 9)).toBe("Valentina, 9 años · ella eligió compartirlo");
    expect(choseToShare(unknown, null)).toBe("Alex · eligió compartirlo");
  });
  it("names and capitals", () => {
    expect(tutorByName("Prof. Lucía M.", "tutora")).toBe("La Prof. Lucía M.");
    expect(tutorByName(null, "maestra")).toBe("Su maestra");
    expect(capitalise("árbol")).toBe("Árbol");
  });
});

const lima = (iso: string) => new Date(`${iso}-05:00`);
const fa = (at: Date, now: Date) => formatArrival(at, now).replace(/\u00a0/g, " ");
const week = (n: number, starts: string, holiday = false): WeekInfo => ({
  id: `w${n}`,
  number: n,
  school_year: 2027,
  starts_on: starts,
  ends_on: starts,
  send_at: lima(
    `${starts.slice(0, 8)}${String(Number(starts.slice(8)) + 4).padStart(2, "0")}T16:00:00`,
  ),
  is_holiday: holiday,
  holiday_label: holiday ? "Feriado" : null,
});

describe("week helpers", () => {
  const weeks = [week(12, "2027-05-17"), week(13, "2027-05-24"), week(14, "2027-05-31", true)];
  it("finds the week of a Lima day, Monday to Sunday", () => {
    expect(weekAt(weeks, lima("2027-05-27T10:00:00"))?.number).toBe(13);
    expect(weekAt(weeks, lima("2027-05-30T23:30:00"))?.number).toBe(13);
    expect(weekAt(weeks, lima("2027-07-01T10:00:00"))).toBeNull();
  });
  it("the next arrival skips holidays and past sends", () => {
    expect(nextArrival(weeks, lima("2027-05-27T10:00:00"))).toEqual(lima("2027-05-28T16:00:00"));
    expect(nextArrival(weeks, lima("2027-05-29T10:00:00"))).toBeNull();
  });
  it("formats the arrival in the family's words", () => {
    const now = lima("2027-05-27T10:00:00");
    expect(fa(lima("2027-05-28T16:00:00"), now)).toBe("el viernes 28, 4:00 p. m.");
    expect(fa(lima("2027-06-04T16:00:00"), now)).toBe("el viernes 4 de junio, 4:00 p. m.");
    expect(fa(lima("2027-05-27T16:00:00"), now)).toBe("hoy, 4:00 p. m.");
    expect(formatArrival(lima("2027-05-27T16:00:00"), now)).not.toMatch(/\d p\. m/);
  });
});

describe("private media URLs", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  const now = new Date("2027-05-27T15:00:00Z");
  const parse = (url: string) => {
    const u = new URL(url, "http://x");
    return { exp: Number(u.searchParams.get("exp")), sig: u.searchParams.get("sig") ?? "" };
  };
  it("a signature is bound to the window, the kind and a short expiry", () => {
    const { exp, sig } = parse(familyMediaUrl(id, "foto", now));
    expect(exp - Math.floor(now.getTime() / 1000)).toBe(MEDIA_TTL_SECONDS);
    expect(verifyFamilyMediaUrl(id, "foto", exp, sig, now)).toBe(true);
    expect(verifyFamilyMediaUrl(other, "foto", exp, sig, now)).toBe(false);
    expect(verifyFamilyMediaUrl(id, "dibujo", exp, sig, now)).toBe(false);
    expect(verifyFamilyMediaUrl(id, "foto", exp + 60, sig, now)).toBe(false);
    const later = new Date(now.getTime() + (MEDIA_TTL_SECONDS + 1) * 1000);
    expect(verifyFamilyMediaUrl(id, "foto", exp, sig, later)).toBe(false);
  });
  it("kinds, widths and formats", () => {
    expect(isMediaKind("foto")).toBe(true);
    expect(isMediaKind(`respuesta-${id}`)).toBe(true);
    expect(isMediaKind("../secreto")).toBe(false);
    expect(clampWidth(null)).toBe(780);
    expect(clampWidth(375)).toBe(390);
    expect(clampWidth(5000)).toBe(1120);
    expect(imageSrcSet("/a?x=1")).toContain("/a?x=1&w=390 390w");
    expect(negotiateFormat("image/avif,image/webp,*/*")).toBe("avif");
    expect(negotiateFormat("image/webp,*/*")).toBe("webp");
    expect(negotiateFormat(null)).toBe("jpeg");
  });
  it("responses are private: no shared cache, no index, inline", () => {
    const h = privateMediaHeaders("image/avif", 10);
    expect(h.get("Cache-Control")).toBe("private, no-store, max-age=0");
    expect(h.get("X-Robots-Tag")).toMatch(/noindex/);
    expect(h.get("Content-Disposition")).toBe("inline");
  });
  it("renders a smaller image in the negotiated format, without metadata", async () => {
    const source = await sharp({
      create: { width: 1600, height: 1200, channels: 3, background: "#e34b50" },
    })
      .withMetadata({ exif: { IFD0: { Copyright: "x" } } })
      .jpeg()
      .toBuffer();
    const out = await renderImage("test/a.jpg", new Uint8Array(source), 390, "webp");
    expect(out.contentType).toBe("image/webp");
    const meta = await sharp(out.bytes).metadata();
    expect(meta.width).toBe(390);
    expect(meta.exif).toBeUndefined();
  });
});

describe("reply input", () => {
  it("accepts text up to the limit and voice up to 60 s", () => {
    expect(
      replyFormSchema.safeParse({ kind: "texto", text: "Gracias.", mapa: false }).success,
    ).toBe(true);
    expect(
      replyFormSchema.safeParse({ kind: "texto", text: "x".repeat(1001), mapa: false }).success,
    ).toBe(false);
    expect(replyFormSchema.safeParse({ kind: "voz", seconds: 60, mapa: true }).success).toBe(true);
    expect(replyFormSchema.safeParse({ kind: "voz", seconds: 75, mapa: true }).success).toBe(false);
    expect(replyFormSchema.safeParse({ kind: "video", mapa: true }).success).toBe(false);
  });
  it("checks the audio bytes, not only the declared type", () => {
    expect(baseAudioType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(baseAudioType("video/webm")).toBeNull();
    expect(audioLooksValid("audio/webm", new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0]))).toBe(true);
    expect(audioLooksValid("audio/webm", new Uint8Array([0x3c, 0x68, 0x74, 0x6d]))).toBe(false);
    expect(audioLooksValid("audio/ogg", new TextEncoder().encode("OggS...."))).toBe(true);
    expect(audioLooksValid("audio/mp4", new TextEncoder().encode("\0\0\0 ftypM4A "))).toBe(true);
  });
});
