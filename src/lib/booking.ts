import type { Slot } from "./types";

const toMinutes = (value: string) => {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
};

export const slotsOverlap = (a: Slot, b: Slot) =>
  a.date === b.date && toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end);

export function validateBooking(slots: Slot[], targetId: string, memberId: string) {
  const target = slots.find((slot) => slot.id === targetId);
  if (!target) return { ok: false, message: "This slot no longer exists." };
  if (target.status !== "published") return { ok: false, message: "This publicity slot is not open." };
  if (target.participantIds.includes(memberId)) return { ok: false, message: "You have already filled this slot." };
  if (target.participantIds.length >= target.capacity) return { ok: false, message: "This slot has just filled up." };
  const conflict = slots.find((slot) => slot.participantIds.includes(memberId) && slotsOverlap(slot, target));
  if (conflict) return { ok: false, message: `This overlaps with your ${conflict.start} publicity slot.` };
  return { ok: true, message: "Publicity slot filled." };
}
