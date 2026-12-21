import { DAY_NAMES, DayName, osloDateString, osloWeekdayAndMinutes, startOfOsloDay } from "../config/time";

/** Opening and closing time ("HH:MM", Oslo time) for one weekday. */
export interface DayHours {
  open: string;
  close: string;
}

/** Hours per weekday; null means closed all day. */
export type OpeningHours = Record<DayName, DayHours | null>;

export interface OpeningSettings {
  openingHours: OpeningHours;
  /** Extra closed days (holidays, vacation) as YYYY-MM-DD in Oslo. */
  closedDates: string[];
  /** Walk-ins stop this many minutes before closing, so the last customer can be finished. */
  lastJoinMinutesBeforeClose: number;
}

export interface OpeningStatus {
  isOpen: boolean;
  /** Open, and not too close to closing time to join the queue. */
  acceptsWalkIns: boolean;
  /** Today's closing time ("HH:MM") when open today, else null. */
  closesAt: string | null;
  /** The last time ("HH:MM") to join the queue today, when open today. */
  joinUntil: string | null;
  /** The next time the salon opens, when it is not open now. */
  nextOpening: { date: string; weekday: DayName; time: string } | null;
}

export const DEFAULT_OPENING_HOURS: OpeningHours = {
  monday: { open: "09:00", close: "17:00" },
  tuesday: { open: "09:00", close: "17:00" },
  wednesday: { open: "09:00", close: "17:00" },
  thursday: { open: "09:00", close: "17:00" },
  friday: { open: "09:00", close: "17:00" },
  saturday: { open: "10:00", close: "15:00" },
  sunday: null,
};

/** Norwegian weekday names for messages and the admin page. */
export const DAY_LABELS: Readonly<Record<DayName, string>> = {
  monday: "Mandag",
  tuesday: "Tirsdag",
  wednesday: "Onsdag",
  thursday: "Torsdag",
  friday: "Fredag",
  saturday: "Lørdag",
  sunday: "Søndag",
};

/** How far ahead to look for the next opening (two weeks covers holidays). */
const LOOKAHEAD_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function toTime(minutes: number): string {
  const clamped = Math.max(0, minutes);
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

/** The hours that apply on the Oslo day containing `date`, or null when closed that day. */
function hoursOn(settings: OpeningSettings, date: Date): DayHours | null {
  if (settings.closedDates.includes(osloDateString(date))) return null;
  return settings.openingHours[osloWeekdayAndMinutes(date).weekday];
}

/** Whether the salon is open at `now`, and when it opens next if not. */
export function openingStatus(settings: OpeningSettings, now: Date = new Date()): OpeningStatus {
  const { minutes } = osloWeekdayAndMinutes(now);
  const today = hoursOn(settings, now);

  if (today) {
    const open = toMinutes(today.open);
    const close = toMinutes(today.close);
    const joinUntil = close - settings.lastJoinMinutesBeforeClose;
    const isOpen = minutes >= open && minutes < close;
    if (minutes < close) {
      return {
        isOpen,
        acceptsWalkIns: isOpen && minutes < joinUntil,
        closesAt: today.close,
        joinUntil: toTime(joinUntil),
        nextOpening: isOpen
          ? null
          : { date: osloDateString(now), weekday: osloWeekdayAndMinutes(now).weekday, time: today.open },
      };
    }
  }

  // Closed for the rest of today: find the next day with opening hours. Noon
  // is used to step through days so a DST change cannot skip or repeat one.
  const noonToday = startOfOsloDay(now).getTime() + 12 * 60 * 60 * 1000;
  let nextOpening: OpeningStatus["nextOpening"] = null;
  for (let day = 1; day <= LOOKAHEAD_DAYS && !nextOpening; day++) {
    const date = new Date(noonToday + day * DAY_MS);
    const hours = hoursOn(settings, date);
    if (hours) {
      nextOpening = { date: osloDateString(date), weekday: osloWeekdayAndMinutes(date).weekday, time: hours.open };
    }
  }
  return { isOpen: false, acceptsWalkIns: false, closesAt: null, joinUntil: null, nextOpening };
}

/** Checks that every day's opening time is before its closing time; returns the first bad day. */
export function invalidDay(openingHours: OpeningHours): DayName | null {
  return DAY_NAMES.find((day) => {
    const hours = openingHours[day];
    return hours !== null && toMinutes(hours.open) >= toMinutes(hours.close);
  }) ?? null;
}
