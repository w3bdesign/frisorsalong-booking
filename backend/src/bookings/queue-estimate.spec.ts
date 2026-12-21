import { estimateQueue, waitForNewCustomer } from "./queue-estimate";

const now = new Date("2026-02-09T10:00:00Z");
const minutesAgo = (minutes: number): Date => new Date(now.getTime() - minutes * 60_000);

describe("estimateQueue", () => {
  it("keeps a separate line per employee", () => {
    const { waits, lineMinutes } = estimateQueue(
      [
        { employeeId: "ola", startTime: now, duration: 20 },
        { employeeId: "kari", startTime: now, duration: 30 },
        { employeeId: "ola", startTime: now, duration: 45 },
        { employeeId: "ola", startTime: now, duration: 15 },
      ],
      new Map(),
      now,
    );
    expect(waits).toEqual([0, 0, 20, 65]);
    expect(lineMinutes).toEqual(new Map([["ola", 80], ["kari", 30]]));
  });

  it("subtracts the time already spent in the chair, never below zero", () => {
    const { waits, lineMinutes } = estimateQueue(
      [
        { employeeId: "ola", startTime: minutesAgo(12), duration: 20 },
        { employeeId: "ola", startTime: minutesAgo(5), duration: 30 },
        { employeeId: "kari", startTime: minutesAgo(90), duration: 30 },
      ],
      new Map(),
      now,
    );
    expect(waits).toEqual([0, 8, 0]);
    expect(lineMinutes.get("kari")).toBe(0);
  });

  it("starts the clock when the previous customer was finished, if that was later", () => {
    const { lineMinutes } = estimateQueue(
      [{ employeeId: "ola", startTime: minutesAgo(40), duration: 20 }],
      new Map([["ola", minutesAgo(5)]]),
      now,
    );
    expect(lineMinutes.get("ola")).toBe(15);
  });

  it("ignores an older finish time", () => {
    const { lineMinutes } = estimateQueue(
      [{ employeeId: "ola", startTime: minutesAgo(5), duration: 20 }],
      new Map([["ola", minutesAgo(60)]]),
      now,
    );
    expect(lineMinutes.get("ola")).toBe(15);
  });

  it("does not count time before a booking that starts later", () => {
    const later = new Date(now.getTime() + 30 * 60_000);
    expect(estimateQueue([{ employeeId: "ola", startTime: later, duration: 20 }], new Map(), now).lineMinutes.get("ola")).toBe(20);
  });
});

describe("waitForNewCustomer", () => {
  const estimate = estimateQueue(
    [
      { employeeId: "ola", startTime: minutesAgo(10), duration: 25 },
      { employeeId: "kari", startTime: now, duration: 30 },
    ],
    new Map(),
    now,
  );

  it("is the shortest line among the staff working, rounded up", () => {
    expect(waitForNewCustomer(estimate, ["ola", "kari"])).toBe(15);
  });

  it("is zero when someone working has nobody in line", () => {
    expect(waitForNewCustomer(estimate, ["ola", "per"])).toBe(0);
  });

  it("is null when nobody is working", () => {
    expect(waitForNewCustomer(estimate, [])).toBeNull();
  });
});
