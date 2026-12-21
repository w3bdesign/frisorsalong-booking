/** One booking in today's queue, in queue order. */
export interface QueuedBooking {
  employeeId: string;
  /** When the customer joined (walk-ins) or was booked for. */
  startTime: Date;
  /** Service length in minutes. */
  duration: number;
}

export interface QueueEstimate {
  /** Minutes each booking waits, in the same order as the input. */
  waits: number[];
  /** Minutes until each employee with a line is free again. */
  lineMinutes: Map<string, number>;
}

const MINUTE_MS = 60_000;

/**
 * Every walk-in is assigned to one employee, so the queue is one line per
 * employee. The first customer in a line is in the chair: their service began
 * when the employee finished the previous customer (or when they arrived, if
 * later), and the time already spent is subtracted. Everyone behind waits for
 * the rest of that service plus the services ahead of them in the same line.
 *
 * @param lastFinished when each employee last completed a booking today
 */
export function estimateQueue(
  queue: QueuedBooking[],
  lastFinished: ReadonlyMap<string, Date>,
  now: Date,
): QueueEstimate {
  const lineMinutes = new Map<string, number>();
  const waits = queue.map((booking) => {
    const ahead = lineMinutes.get(booking.employeeId);
    if (ahead === undefined) {
      // First in line: in the chair now.
      const finished = lastFinished.get(booking.employeeId);
      const started = finished && finished > booking.startTime ? finished : booking.startTime;
      const elapsed = Math.max(0, (now.getTime() - started.getTime()) / MINUTE_MS);
      lineMinutes.set(booking.employeeId, Math.max(0, booking.duration - elapsed));
      return 0;
    }
    lineMinutes.set(booking.employeeId, ahead + booking.duration);
    return Math.ceil(ahead);
  });
  return { waits, lineMinutes };
}

/** A new customer goes to the employee who is free first; null when nobody is working. */
export function waitForNewCustomer(estimate: QueueEstimate, staffIds: readonly string[]): number | null {
  if (staffIds.length === 0) return null;
  return Math.ceil(Math.min(...staffIds.map((id) => estimate.lineMinutes.get(id) ?? 0)));
}
