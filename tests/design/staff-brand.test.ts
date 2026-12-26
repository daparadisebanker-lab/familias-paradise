// «Staff Paradise» (DESIGN_GUIDE §2, Wordmark): every role has a team subtitle, and the
// team's installed app stands apart from the families' one.
import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import familyManifest from "@/app/manifest";
import { GET } from "@/app/staff.webmanifest/route";
import { STAFF_TEAM } from "@/lib/brand";

describe("Staff Paradise", () => {
  it("names the team of every role", () => {
    expect(STAFF_TEAM).toEqual({
      teacher: "Docentes",
      tutor: "Docentes",
      coordinator: "Coordinación",
      psychology: "Bienestar",
      leadership: "Dirección",
      admin: "Administración",
      honest_manager: "Honest",
      kitchen: "Honest · Cocina",
      distribution: "Honest · Entrega",
    });
  });

  it("installs as its own app, through the team's door, with icons that exist", async () => {
    const res = GET();
    expect(res.headers.get("content-type")).toBe("application/manifest+json");
    const m = await res.json();
    expect(m.name).toBe("Staff Paradise");
    expect(m.start_url).toBe("/entrar/colegio");
    expect(m.id).not.toBe(familyManifest().start_url);
    for (const icon of m.icons as { src: string }[])
      expect(existsSync(join(import.meta.dirname, "../../public", icon.src))).toBe(true);
  });
});
