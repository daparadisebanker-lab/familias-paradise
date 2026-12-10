import { describe, expect, it } from "vitest";

import * as F from "@/lib/format";

// 2027-05-21 is a Friday. 21:00 UTC is 4:00 p. m. in Lima.
const FRI_4PM = "2027-05-21T21:00:00Z";
// Expected strings write the no-break space as "~" (dates, times, weeks, sections).
const nb = (s: string) => s.replaceAll("~", "\u00a0");

describe("es-PE formatting in America/Lima", () => {
  it("short, day-month and long dates", () => {
    expect(F.formatShortDate(FRI_4PM)).toBe(nb("Vie~21~may"));
    expect(F.formatDayMonth(FRI_4PM)).toBe(nb("21~may"));
    expect(F.formatLongDate(FRI_4PM)).toBe("viernes 21 de mayo");
    expect(F.formatLongDate("2027-09-17T15:00:00Z")).toBe("viernes 17 de setiembre");
    expect(F.formatShortDate("2027-09-15T15:00:00Z")).toBe(nb("Mié~15~set"));
  });
  it("uses the Lima calendar day, not UTC's", () => {
    // 02:00 UTC on Saturday is still Friday evening in Lima.
    expect(F.limaDateKey("2027-05-22T02:00:00Z")).toBe("2027-05-21");
    expect(F.formatShortDate("2027-05-22T02:00:00Z")).toBe(nb("Vie~21~may"));
  });
  it("times with a. m. / p. m.", () => {
    expect(F.formatTime(FRI_4PM)).toBe(nb("4:00~p.~m."));
    expect(F.formatTime("2027-05-21T14:05:00Z")).toBe(nb("9:05~a.~m."));
    expect(F.formatTime("2027-05-21T17:00:00Z")).toBe(nb("12:00~p.~m."));
    expect(F.formatTime("2027-05-21T05:00:00Z")).toBe(nb("12:00~a.~m."));
    expect(F.formatDateTime(FRI_4PM)).toBe(nb("Vie~21~may · 4:00~p.~m."));
  });
  it("week labels and ranges", () => {
    expect(F.formatWeekLabel({ number: 12, starts_on: "2027-05-17", ends_on: "2027-05-21" })).toBe(
      nb("Sem~12 · 17–21~may"),
    );
    expect(F.formatDayRange("2027-04-26", "2027-04-30")).toBe(nb("26–30~abr"));
    expect(F.formatDayRange("2027-03-29", "2027-04-02")).toBe(nb("29~mar–2~abr"));
    expect(F.formatThreadLabel({ number: 12, ends_on: "2027-05-21" })).toBe(nb("Sem~12 · 21~may"));
  });
  it("holds sections together", () => {
    expect(F.formatSection("4.º B")).toBe(nb("4.º~B"));
    expect(F.formatSection("Sala de 4 años")).toBe(nb("Sala de~4~años"));
    expect(F.formatSection("1.º A de Global Secondary")).toBe(nb("1.º~A de Global Secondary"));
  });
  it("ties one-letter words to the next word", () => {
    expect(F.tieShortWords("Ciérrela e intente de nuevo y vuelva a tocar o no.")).toBe(
      nb("Ciérrela e~intente de nuevo y~vuelva a~tocar o~no."),
    );
    expect(F.tieShortWords("A los 12, la ventana")).toBe(nb("A~los 12, la ventana"));
    expect(F.tieShortWords("Pregunta y")).toBe("Pregunta y");
  });
  it("date-only strings are read as Lima calendar days", () => {
    expect(F.formatShortDate("2027-05-21")).toBe(nb("Vie~21~may"));
  });
  it("names as families and staff read them", () => {
    expect(
      F.staffDisplayName({ honorific: "Prof.", firstName: "Lucía", lastName: "medina Arce" }),
    ).toBe("Prof. Lucía M.");
    expect(F.staffSignature("Prof. Lucía M.", "su tutora")).toBe("Prof. Lucía M., su tutora");
    expect(F.studentShortName("Valentina", "Quispe Torres")).toBe("Valentina Q.");
  });
  it("ages", () => {
    expect(F.ageOn("2017-09-12", "2027-05-27")).toBe(9);
    expect(F.ageOn("2017-05-27", "2027-05-27")).toBe(10);
    expect(F.formatAge(1)).toBe("1 año");
    expect(F.formatAge(4)).toBe("4 años");
  });
  it("durations and number words", () => {
    expect(F.formatDuration(8)).toBe("0:08");
    expect(F.formatDuration(61.4)).toBe("1:01");
    expect(F.numberWord(11, true)).toBe("Once");
    expect(F.numberWord(18)).toBe("dieciocho");
    expect(F.numberWord(21)).toBe("21");
  });
  it("Lima instants and day arithmetic", () => {
    expect(F.limaInstant("2027-05-21", 16).toISOString()).toBe("2027-05-21T21:00:00.000Z");
    expect(F.addDays("2027-05-28", 4)).toBe("2027-06-01");
    expect(() => F.addDays("28/05/2027", 1)).toThrow(RangeError);
  });
});
