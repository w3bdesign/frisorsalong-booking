import { worksAt } from "./working-hours";

// Monday 9 February 2026; Oslo is UTC+1.
const mondayAt = (oslo: string): Date => new Date(`2026-02-09T${oslo}:00+01:00`);
const weekdays = { monday: [{ start: "09:00", end: "12:00" }, { start: "13:00", end: "17:00" }] };

describe("worksAt", () => {
  it("follows the schedule, including breaks, in Oslo time", () => {
    expect(worksAt(weekdays, mondayAt("09:00"))).toBe(true);
    expect(worksAt(weekdays, mondayAt("12:30"))).toBe(false);
    expect(worksAt(weekdays, mondayAt("16:59"))).toBe(true);
    expect(worksAt(weekdays, mondayAt("17:00"))).toBe(false);
  });

  it("is off on days without slots", () => {
    expect(worksAt(weekdays, new Date("2026-02-10T10:00:00+01:00"))).toBe(false);
  });

  it("treats an employee without a schedule as working whenever the salon is open", () => {
    expect(worksAt(null, mondayAt("10:00"))).toBe(true);
    expect(worksAt(undefined, mondayAt("10:00"))).toBe(true);
    expect(worksAt({ monday: [], tuesday: undefined }, mondayAt("10:00"))).toBe(true);
  });
});
