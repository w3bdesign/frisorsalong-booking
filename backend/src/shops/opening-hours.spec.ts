import {
  DEFAULT_OPENING_HOURS,
  OpeningSettings,
  invalidDay,
  openingStatus,
  toMinutes,
  toTime,
} from "./opening-hours";

// Oslo is UTC+1 in February: 2026-02-09 is a Monday.
const at = (iso: string): Date => new Date(iso);
const settings = (overrides: Partial<OpeningSettings> = {}): OpeningSettings => ({
  openingHours: DEFAULT_OPENING_HOURS,
  closedDates: [],
  lastJoinMinutesBeforeClose: 30,
  ...overrides,
});

describe("openingStatus", () => {
  it("is open and takes walk-ins during opening hours", () => {
    expect(openingStatus(settings(), at("2026-02-09T09:00:00Z"))).toEqual({
      isOpen: true,
      acceptsWalkIns: true,
      closesAt: "17:00",
      joinUntil: "16:30",
      nextOpening: null,
    });
  });

  it("stops taking walk-ins shortly before closing but stays open", () => {
    expect(openingStatus(settings(), at("2026-02-09T15:45:00Z"))).toMatchObject({
      isOpen: true,
      acceptsWalkIns: false,
    });
  });

  it("says when it opens later today", () => {
    expect(openingStatus(settings(), at("2026-02-09T07:00:00Z"))).toEqual({
      isOpen: false,
      acceptsWalkIns: false,
      closesAt: "17:00",
      joinUntil: "16:30",
      nextOpening: { date: "2026-02-09", weekday: "monday", time: "09:00" },
    });
  });

  it("finds the next day after closing time", () => {
    expect(openingStatus(settings(), at("2026-02-09T16:30:00Z"))).toEqual({
      isOpen: false,
      acceptsWalkIns: false,
      closesAt: null,
      joinUntil: null,
      nextOpening: { date: "2026-02-10", weekday: "tuesday", time: "09:00" },
    });
  });

  it("skips closed weekdays (Saturday evening opens on Monday)", () => {
    expect(openingStatus(settings(), at("2026-02-14T15:00:00Z")).nextOpening).toEqual({
      date: "2026-02-16",
      weekday: "monday",
      time: "09:00",
    });
  });

  it("is closed on closed dates and skips them", () => {
    const status = openingStatus(
      settings({ closedDates: ["2026-02-09", "2026-02-10"] }),
      at("2026-02-09T09:00:00Z"),
    );
    expect(status).toMatchObject({ isOpen: false, acceptsWalkIns: false });
    expect(status.nextOpening).toEqual({ date: "2026-02-11", weekday: "wednesday", time: "09:00" });
  });

  it("has no next opening when every day is closed", () => {
    const allClosed = Object.fromEntries(Object.keys(DEFAULT_OPENING_HOURS).map((day) => [day, null]));
    expect(openingStatus(settings({ openingHours: allClosed as OpeningSettings["openingHours"] }), at("2026-02-09T09:00:00Z")).nextOpening).toBeNull();
  });

  it("defaults to now", () => {
    expect(typeof openingStatus(settings()).isOpen).toBe("boolean");
  });
});

describe("time helpers", () => {
  it("converts between HH:MM and minutes, never going below midnight", () => {
    expect(toMinutes("09:30")).toBe(570);
    expect(toTime(570)).toBe("09:30");
    expect(toTime(-15)).toBe("00:00");
  });
});

describe("invalidDay", () => {
  it("finds a day that closes before it opens", () => {
    expect(invalidDay(DEFAULT_OPENING_HOURS)).toBeNull();
    expect(invalidDay({ ...DEFAULT_OPENING_HOURS, tuesday: { open: "17:00", close: "09:00" } })).toBe("tuesday");
  });
});
