import { expect, it } from "vitest";

import { serializeJson } from "@/lib/db/internal/postgres";

it("sends JSON text as is and encodes anything else once (jsonb parameters)", () => {
  expect(serializeJson('[{"code":"A-1"}]')).toBe('[{"code":"A-1"}]');
  expect(serializeJson([{ code: "A-1" }])).toBe('[{"code":"A-1"}]');
  expect(serializeJson({})).toBe("{}");
});
