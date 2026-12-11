import { describe, expect, it } from "vitest";

import {
  momentoEvents,
  nextFridayDelivery,
  nextMomento,
  nextMomentoDate,
  type MomentoWeek,
} from "@/lib/calendar";
import { nextArrival, type WeekInfo } from "@/lib/family/week";
import { addDays, formatDateTime, limaDateKey } from "@/lib/format";
import { fixedClock, offsetClock } from "@/lib/ports/clock";
import { sendAt } from "@/seed/calendar";
import { DEMO_NOW, HOLIDAY_WEEK, WEEK_COUNT, YEAR_STARTS_ON } from "@/seed/data";

/** The seed's 40 weeks, as public.weeks holds them. */
function weeks(): WeekInfo[] {
  return Array.from({ length: WEEK_COUNT }, (_, i) => {
    const starts_on = addDays(YEAR_STARTS_ON, i * 7);
    const holiday = i + 1 === HOLIDAY_WEEK.number;
    return {
      id: `w${i + 1}`,
      number: i + 1,
      school_year: 2027,
      starts_on,
      ends_on: addDays(starts_on, 4),
      send_at: sendAt(i + 1),
      is_holiday: holiday,
      holiday_label: holiday ? HOLIDAY_WEEK.label : null,
    };
  });
}

const at = (iso: string) => new Date(iso);

describe("the next Momento", () => {
  it("with the demo clock (Thu 27 May 2027, 10:00) it is Fri 28 May, 4:00 p. m.", () => {
    const now = offsetClock(DEMO_NOW).now();
    const next = nextMomento(weeks(), now)!;
    expect(formatDateTime(next)).toBe("Vie 28 may · 4:00 p. m.");
    expect(next.toISOString()).toBe("2027-05-28T21:00:00.000Z");
    expect(nextFridayDelivery(now).toISOString()).toBe(next.toISOString());
  });

  it("agrees with the family screens' nextArrival at every edge of a week", () => {
    const w = weeks();
    const moments = [
      DEMO_NOW,
      "2027-05-28T15:59:59-05:00", // a second before
      "2027-05-28T16:00:00-05:00", // the instant itself: already gone
      "2027-05-28T16:00:01-05:00",
      "2027-05-29T09:00:00-05:00", // Saturday
      "2027-05-30T23:59:00-05:00", // Sunday night
      "2027-03-18T12:00:00-05:00", // the week before the holiday week
      "2027-03-26T17:00:00-05:00", // inside the holiday week
      "2027-02-01T08:00:00-05:00", // before the year
      "2027-12-03T16:00:00-05:00", // the year's last delivery has gone
      "2027-12-24T10:00:00-05:00",
    ];
    for (const m of moments) {
      const now = fixedClock(m).now();
      expect(nextMomento(w, now)?.toISOString() ?? null, m).toBe(
        nextArrival(w, now)?.toISOString() ?? null,
      );
    }
  });

  it("at 4:00 p. m. sharp on a Friday the next one is a week later", () => {
    expect(limaDateKey(nextMomento(weeks(), at("2027-05-28T16:00:00-05:00"))!)).toBe("2027-06-04");
    expect(limaDateKey(nextMomento(weeks(), at("2027-05-28T15:59:00-05:00"))!)).toBe("2027-05-28");
  });

  it("skips the holiday week: from 19 March it is 2 April, not 26 March", () => {
    expect(limaDateKey(nextMomento(weeks(), at("2027-03-19T17:00:00-05:00"))!)).toBe("2027-04-02");
  });

  it("is null once the year's last Momento has gone", () => {
    expect(nextMomento(weeks(), at("2027-12-03T16:00:00-05:00"))).toBeNull();
    expect(nextMomentoDate(weeks(), at("2027-12-10T10:00:00-05:00"))).toBeNull();
  });

  it("without weeks, the Friday rule answers (and says so)", () => {
    const r = nextMomentoDate([], at("2027-05-29T10:00:00-05:00"))!;
    expect(r.from).toBe("regla");
    expect(r.at.toISOString()).toBe("2027-06-04T21:00:00.000Z");
    expect(nextMomentoDate(weeks(), at(DEMO_NOW))!.from).toBe("semanas");
  });

  it("the Friday rule works across a month and a year, and skips days with no cycle", () => {
    expect(limaDateKey(nextFridayDelivery(at("2027-12-31T16:30:00-05:00")))).toBe("2028-01-07");
    expect(limaDateKey(nextFridayDelivery(at("2027-04-29T08:00:00-05:00")))).toBe("2027-04-30");
    // Late Thursday night in Lima is already Friday in UTC: the Lima day decides.
    expect(limaDateKey(nextFridayDelivery(at("2027-05-27T23:30:00-05:00")))).toBe("2027-05-28");
    expect(
      limaDateKey(nextFridayDelivery(at(DEMO_NOW), new Set(["2027-05-28", "2027-06-04"]))),
    ).toBe("2027-06-11");
  });

  it("follows a send time the school changed (the weeks table wins over the rule)", () => {
    const w: MomentoWeek[] = [
      {
        starts_on: "2027-05-24",
        ends_on: "2027-05-28",
        send_at: "2027-05-28T17:30:00-05:00",
        is_holiday: false,
      },
    ];
    expect(nextMomento(w, at(DEMO_NOW))!.toISOString()).toBe("2027-05-28T22:30:00.000Z");
  });
});

describe("momentoEvents", () => {
  const events = momentoEvents(weeks());

  it("one date per week: a Momento on Friday at 16:00, a notice for the holiday week", () => {
    expect(events).toHaveLength(WEEK_COUNT);
    expect(events[12]).toMatchObject({
      id: "momento:2027-05-28",
      date: "2027-05-28",
      time: "16:00",
      kind: "momento",
      title: "Momento de la semana · Sem 13",
      audience: { scope: "all" },
      source: { kind: "app", origin: "semanas" },
    });
    expect(events[3]).toMatchObject({
      id: "semana-sin-momento:2027-03-26",
      kind: "aviso",
      title: "Semana sin Momento: feriado largo",
    });
    expect(events.filter((e) => e.kind === "momento")).toHaveLength(WEEK_COUNT - 1);
  });
});
