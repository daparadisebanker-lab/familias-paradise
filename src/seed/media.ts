import sharp from "sharp";

import type { MediaStore } from "@/lib/ports/media";

/**
 * Seed media. Photos are real or absent, never stock (DESIGN_GUIDE §3): these are drawn
 * here as pictures of the child's *work* (a bar chart on paper, a crayon plant), clearly
 * fictional and showing no person.
 */
const GRAPH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
  <rect width="1200" height="1200" fill="#F3EEDF"/>
  <g stroke="#C9C2B0" stroke-width="2">${Array.from({ length: 24 }, (_, i) => `<line x1="0" y1="${50 * i}" x2="1200" y2="${50 * i}"/>`).join("")}</g>
  <line x1="200" y1="980" x2="1080" y2="980" stroke="#28282B" stroke-width="8" stroke-linecap="round"/>
  <line x1="200" y1="980" x2="200" y2="240" stroke="#28282B" stroke-width="8" stroke-linecap="round"/>
  <g fill="#E34B50" stroke="#A82A2F" stroke-width="6">
    <rect x="260" y="560" width="130" height="420"/>
    <rect x="450" y="430" width="130" height="550"/>
    <rect x="640" y="300" width="130" height="680"/>
    <rect x="830" y="640" width="130" height="340"/>
  </g>
  <g fill="#28282B" font-family="Georgia, serif" font-size="44" text-anchor="middle">
    <text x="325" y="1050">1</text><text x="515" y="1050">2</text><text x="705" y="1050">3</text><text x="895" y="1050">4</text>
    <text x="640" y="160" font-size="64" font-style="italic">Plumas (cm)</text>
  </g>
</svg>`;

const PLANT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
  <rect width="1200" height="900" fill="#FAF7EF"/>
  <path d="M470 820 L730 820 L770 600 L430 600 Z" fill="#C8693A" stroke="#7A3A1C" stroke-width="10" stroke-linejoin="round"/>
  <path d="M600 600 C600 480 590 380 610 250" fill="none" stroke="#2F7D55" stroke-width="18" stroke-linecap="round"/>
  <path d="M605 430 C520 380 470 400 430 330 C520 320 580 350 605 430 Z" fill="#75BC9C" stroke="#1F4A38" stroke-width="8"/>
  <path d="M608 340 C690 280 760 300 800 230 C700 220 640 260 608 340 Z" fill="#75BC9C" stroke="#1F4A38" stroke-width="8"/>
  <circle cx="612" cy="230" r="46" fill="#F5B560" stroke="#6B4300" stroke-width="8"/>
  <g stroke="#5AA0D8" stroke-width="10" stroke-linecap="round"><line x1="860" y1="420" x2="860" y2="470"/><line x1="900" y1="460" x2="900" y2="510"/><line x1="940" y1="410" x2="940" y2="460"/></g>
  <circle cx="200" cy="160" r="80" fill="#F5B560"/>
</svg>`;

/** 8 seconds of quiet 8 kHz mono PCM: a playable stand-in for the child's recording. */
function silentWav(seconds: number): Uint8Array {
  const rate = 8000;
  const samples = rate * seconds;
  const buf = Buffer.alloc(44 + samples * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples * 2, 40);
  return new Uint8Array(buf);
}

export const SEED_MEDIA = {
  valentinaGraph: "seed/valentina-grafico-plumas.webp",
  thiagoPlant: "seed/thiago-dibujo-planta.webp",
  thiagoVoice: "seed/thiago-voz-sem12.wav",
} as const;

export async function writeSeedMedia(
  media: MediaStore,
  options: { render?: boolean } = {},
): Promise<void> {
  const render = options.render ?? true;
  const webp = async (svg: string) =>
    render
      ? new Uint8Array(await sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer())
      : new TextEncoder().encode(svg);
  await media.put(
    SEED_MEDIA.valentinaGraph,
    await webp(GRAPH_SVG),
    render ? "image/webp" : "image/svg+xml",
  );
  await media.put(
    SEED_MEDIA.thiagoPlant,
    await webp(PLANT_SVG),
    render ? "image/webp" : "image/svg+xml",
  );
  await media.put(SEED_MEDIA.thiagoVoice, silentWav(8), "audio/wav");
  // A guardian's voice reply (week 12) so the tutor inbox can play it (E7-03).
  await media.put("seed/respuestas/12-rosa_torres.wav", silentWav(21), "audio/wav");
  await media.put(
    `${SEED_MEDIA.thiagoVoice}.transcript.txt`,
    new TextEncoder().encode("La mía ya tomó agüita. Las otras también tenían sed."),
    "text/plain",
  );
}
