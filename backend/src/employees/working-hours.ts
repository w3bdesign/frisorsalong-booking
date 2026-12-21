import { DayName, osloWeekdayAndMinutes } from "../config/time";
import { toMinutes } from "../shops/opening-hours";

export type WeeklySchedule = Partial<Record<DayName, { start: string; end: string }[]>>;

/**
 * Whether an employee works at `now` (Oslo time) by their weekly schedule. An
 * employee with no schedule at all works whenever the salon is open.
 */
export function worksAt(schedule: WeeklySchedule | null | undefined, now: Date): boolean {
  // Stored as JSON, so a day can be missing, null or empty whatever the type says.
  const days = Object.values(schedule ?? {}).filter((slots) => Array.isArray(slots) && slots.length > 0);
  if (days.length === 0) return true;
  const { weekday, minutes } = osloWeekdayAndMinutes(now);
  return (schedule?.[weekday] ?? []).some(
    (slot) => toMinutes(slot.start) <= minutes && minutes < toMinutes(slot.end),
  );
}
