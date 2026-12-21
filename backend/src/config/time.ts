/**
 * The salon runs on Norwegian time, whatever time zone the server uses (Docker
 * containers default to UTC). Anything that means "today", a weekday or a time
 * of day must go through these helpers instead of Date#getHours/getDay or
 * `new Date(y, m, d)`, which use the server's own time zone.
 */
export const SALON_TIME_ZONE = "Europe/Oslo";

export const DAY_NAMES = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;
export type DayName = (typeof DAY_NAMES)[number];

interface OsloParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: DayName;
}

const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: SALON_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  weekday: "long",
  hourCycle: "h23",
});

const MINUTE_MS = 60_000;

function osloParts(date: Date): OsloParts {
  const parts = new Map(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  const number = (type: Intl.DateTimeFormatPartTypes): number => Number(parts.get(type));
  return {
    year: number("year"),
    month: number("month"),
    day: number("day"),
    hour: number("hour"),
    minute: number("minute"),
    weekday: String(parts.get("weekday")).toLowerCase() as DayName,
  };
}

/** Minutes Oslo is ahead of UTC at this instant (60 in winter, 120 in summer). */
function osloOffsetMinutes(date: Date): number {
  const { year, month, day, hour, minute } = osloParts(date);
  const wholeMinute = Math.floor(date.getTime() / MINUTE_MS) * MINUTE_MS;
  return (Date.UTC(year, month - 1, day, hour, minute) - wholeMinute) / MINUTE_MS;
}

/** Midnight in Oslo at the start of the Oslo calendar day that contains `date`. */
export function startOfOsloDay(date: Date = new Date()): Date {
  const { year, month, day } = osloParts(date);
  const midnightAsUtc = Date.UTC(year, month - 1, day);
  // DST never changes at midnight in Norway, so the offset at "midnight as UTC" is the offset at midnight.
  return new Date(midnightAsUtc - osloOffsetMinutes(new Date(midnightAsUtc)) * MINUTE_MS);
}

/** Midnight in Oslo at the start of the next Oslo day (days are 23–25 hours long). */
export function startOfNextOsloDay(date: Date = new Date()): Date {
  const start = startOfOsloDay(date);
  return startOfOsloDay(new Date(start.getTime() + 26 * 60 * MINUTE_MS));
}

/** The Oslo calendar date as YYYY-MM-DD (for closed days). */
export function osloDateString(date: Date): string {
  const { year, month, day } = osloParts(date);
  return `${String(year)}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The Oslo weekday and the minutes since Oslo midnight, for opening-hour checks. */
export function osloWeekdayAndMinutes(date: Date): { weekday: DayName; minutes: number } {
  const { weekday, hour, minute } = osloParts(date);
  return { weekday, minutes: hour * 60 + minute };
}
