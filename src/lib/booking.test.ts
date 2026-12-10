import { describe, expect, it } from "vitest";
import { validateBooking } from "./booking";
import type { Slot } from "./types";

const base: Slot = { id: "a", category: "SP Publicity", title: "Test", date: "2026-11-26", start: "18:00", end: "19:00", location: "SP", capacity: 2, participantIds: [], bookingClosesAt: "", status: "published" };

describe("booking rules", () => {
  it("prevents duplicate registrations", () => expect(validateBooking([{ ...base, participantIds: ["m1"] }], "a", "m1").ok).toBe(false));
  it("prevents overbooking", () => expect(validateBooking([{ ...base, participantIds: ["m2", "m3"] }], "a", "m1").message).toContain("filled"));
  it("prevents overlaps", () => {
    const existing = { ...base, id: "b", start: "18:30", end: "19:30", participantIds: ["m1"] };
    expect(validateBooking([base, existing], "a", "m1").message).toContain("overlaps");
  });
  it("allows adjacent slots", () => {
    const existing = { ...base, id: "b", start: "19:00", end: "20:00", participantIds: ["m1"] };
    expect(validateBooking([base, existing], "a", "m1").ok).toBe(true);
  });
});
