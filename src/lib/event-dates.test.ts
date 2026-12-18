import { describe, expect, it } from "vitest";
import { datesChanged, toLocalMinute, validateReschedule } from "./event-dates";

describe("toLocalMinute", () => {
  it("normalizes form strings, Postgres strings and Dates to the same minute", () => {
    expect(toLocalMinute("2027-03-01T10:00")).toBe("2027-03-01T10:00");
    expect(toLocalMinute("2027-03-01 10:00:00")).toBe("2027-03-01T10:00");
    expect(toLocalMinute(new Date(2027, 2, 1, 10, 0, 0))).toBe("2027-03-01T10:00");
  });
});

describe("datesChanged (editing dates = rescheduling)", () => {
  const current = { startDateTime: new Date(2027, 2, 1, 10, 0), endDateTime: new Date(2027, 2, 1, 12, 0) };
  it("is false when the form sends the same dates back", () => {
    expect(datesChanged(current, { startDateTime: "2027-03-01T10:00", endDateTime: "2027-03-01T12:00" })).toBe(false);
  });
  it("is true when the start or the end moves", () => {
    expect(datesChanged(current, { startDateTime: "2027-03-08T10:00", endDateTime: "2027-03-08T12:00" })).toBe(true);
    expect(datesChanged(current, { startDateTime: "2027-03-01T10:00", endDateTime: "2027-03-01T13:00" })).toBe(true);
  });
  it("ignores fields that weren't sent", () => {
    expect(datesChanged(current, {})).toBe(false);
  });
});

describe("validateReschedule (same rules Postpone had)", () => {
  const now = new Date(2027, 0, 1, 12, 0);
  it("refuses cancelled events", () => {
    expect(validateReschedule("cancelled", "2027-03-01T10:00", "2027-03-01T12:00", undefined, now)).toBe("cancelled");
  });
  it("requires the end after the start", () => {
    expect(validateReschedule("active", "2027-03-01T10:00", "2027-03-01T10:00", undefined, now)).toBe("end_before_start");
  });
  it("requires a moved start to be in the future", () => {
    expect(validateReschedule("active", "2026-12-01T10:00", "2027-03-01T12:00", "2027-02-01T10:00", now)).toBe("start_in_past");
  });
  it("lets an event that already started extend its end", () => {
    expect(validateReschedule("active", "2026-12-31T10:00", "2027-01-02T12:00", "2026-12-31T10:00", now)).toBeNull();
  });
  it("accepts a valid future reschedule", () => {
    expect(validateReschedule("active", "2027-03-08T10:00", "2027-03-08T12:00", "2027-03-01T10:00", now)).toBeNull();
  });
});
