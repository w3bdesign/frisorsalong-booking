import {
  DAY_NAMES,
  osloDateString,
  osloWeekdayAndMinutes,
  startOfNextOsloDay,
  startOfOsloDay,
} from "./time";

const at = (iso: string): Date => new Date(iso);

describe("startOfOsloDay", () => {
  it("uses Oslo midnight in winter (UTC+1)", () => {
    // 00:30 in Oslo on 16 January is still 15 January in UTC.
    expect(startOfOsloDay(at("2026-01-15T23:30:00Z")).toISOString()).toBe("2026-01-15T23:00:00.000Z");
  });

  it("uses Oslo midnight in summer (UTC+2)", () => {
    expect(startOfOsloDay(at("2026-07-01T22:30:00Z")).toISOString()).toBe("2026-07-01T22:00:00.000Z");
  });

  it("treats the last minutes before Oslo midnight as the same day", () => {
    expect(startOfOsloDay(at("2026-01-15T22:59:00Z")).toISOString()).toBe("2026-01-14T23:00:00.000Z");
  });

  it("handles the days the clocks change", () => {
    // Clocks go forward on 29 March 2026 and back on 25 October 2026.
    expect(startOfOsloDay(at("2026-03-29T12:00:00Z")).toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(startOfOsloDay(at("2026-10-25T12:00:00Z")).toISOString()).toBe("2026-10-24T22:00:00.000Z");
  });

  it("defaults to now", () => {
    const start = startOfOsloDay();
    expect(start.getTime()).toBeLessThanOrEqual(Date.now());
    expect(Date.now() - start.getTime()).toBeLessThan(25 * 60 * 60 * 1000);
  });
});

describe("startOfNextOsloDay", () => {
  it("returns the next Oslo midnight, including 23- and 25-hour days", () => {
    expect(startOfNextOsloDay(at("2026-01-15T12:00:00Z")).toISOString()).toBe("2026-01-15T23:00:00.000Z");
    expect(startOfNextOsloDay(at("2026-03-29T12:00:00Z")).toISOString()).toBe("2026-03-29T22:00:00.000Z");
    expect(startOfNextOsloDay(at("2026-10-25T12:00:00Z")).toISOString()).toBe("2026-10-25T23:00:00.000Z");
  });

  it("defaults to now", () => {
    expect(startOfNextOsloDay().getTime()).toBeGreaterThan(Date.now());
  });
});

describe("osloWeekdayAndMinutes", () => {
  it("returns the Oslo weekday and minutes after midnight", () => {
    // Monday 9 February 2026, 08:15 UTC = 09:15 in Oslo.
    expect(osloWeekdayAndMinutes(at("2026-02-09T08:15:00Z"))).toEqual({ weekday: "monday", minutes: 9 * 60 + 15 });
  });

  it("rolls over to the next Oslo day before UTC does", () => {
    // Sunday 23:30 UTC in summer is Monday 01:30 in Oslo.
    expect(osloWeekdayAndMinutes(at("2026-07-05T23:30:00Z"))).toEqual({ weekday: "monday", minutes: 90 });
  });

  it("covers every weekday name", () => {
    const names = Array.from({ length: 7 }, (_, i) =>
      osloWeekdayAndMinutes(at(`2026-02-${String(8 + i).padStart(2, "0")}T12:00:00Z`)).weekday,
    );
    expect(new Set(names)).toEqual(new Set(DAY_NAMES));
  });
});

describe("osloDateString", () => {
  it("uses the Oslo calendar date, which can be a day ahead of UTC", () => {
    expect(osloDateString(at("2026-01-15T22:59:00Z"))).toBe("2026-01-15");
    expect(osloDateString(at("2026-01-15T23:30:00Z"))).toBe("2026-01-16");
    expect(osloDateString(at("2026-07-01T22:30:00Z"))).toBe("2026-07-02");
  });
});
