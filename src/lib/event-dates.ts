// Pure date rules for rescheduling an event (no DB, no email) — see
// event-reschedule.ts for where they're applied.

// Postgres hands back "timestamp without time zone" as a Date built in the
// server's zone (or a string); turn either into the same "YYYY-MM-DDTHH:mm"
// local form the forms send, so an unchanged date compares equal.
export function toLocalMinute(value: Date | string): string {
  if (typeof value === "string") return value.replace(" ", "T").slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

export function datesChanged(
  current: { startDateTime: Date | string; endDateTime: Date | string },
  next: { startDateTime?: string | null; endDateTime?: string | null },
): boolean {
  return (
    (next.startDateTime != null && toLocalMinute(next.startDateTime) !== toLocalMinute(current.startDateTime)) ||
    (next.endDateTime != null && toLocalMinute(next.endDateTime) !== toLocalMinute(current.endDateTime))
  );
}

export type RescheduleError = "cancelled" | "end_before_start" | "start_in_past";

// Same rules postponeEvent always applied. The "start must be in the
// future" rule only applies when the start itself moves (pass the old start),
// so extending the end of an event that already started is still allowed.
export function validateReschedule(
  status: string,
  newStartDateTime: string,
  newEndDateTime: string,
  oldStartDateTime?: Date | string,
  now: Date = new Date(),
): RescheduleError | null {
  if (status === "cancelled") return "cancelled";
  if (new Date(newEndDateTime) <= new Date(newStartDateTime)) return "end_before_start";
  const startMoved = oldStartDateTime === undefined || toLocalMinute(newStartDateTime) !== toLocalMinute(oldStartDateTime);
  if (startMoved && new Date(newStartDateTime) < now) return "start_in_past";
  return null;
}
