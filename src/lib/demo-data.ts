import type { AttendanceRow, Member, Slot } from "./types";

export const currentMemberId = "m1";

export const members: Member[] = [
  { id: "m1", name: "Aarav Mehta", email: "aarav@example.com", department: "Technical", designation: "Executive", initials: "AM" },
  { id: "m2", name: "Diya Nair", email: "diya@example.com", department: "Public Relations", designation: "Associate", initials: "DN" },
  { id: "m3", name: "Kabir Rao", email: "kabir@example.com", department: "Management", designation: "Board", initials: "KR" },
  { id: "m4", name: "Meera Iyer", email: "meera@example.com", department: "Design", designation: "Executive", initials: "MI" },
  { id: "m5", name: "Rohan Shah", email: "rohan@example.com", department: "Research", designation: "Associate", initials: "RS" },
  { id: "m6", name: "Anika Bose", email: "anika@example.com", department: "Operations", designation: "Executive", initials: "AB" },
  { id: "m7", name: "Vivaan Joshi", email: "vivaan@example.com", department: "Technical", designation: "Associate", initials: "VJ" },
  { id: "m8", name: "Sara Khan", email: "sara@example.com", department: "Public Relations", designation: "Associate", initials: "SK" },
];

export const initialSlots: Slot[] = [
  { id: "s1", category: "SP Publicity", title: "SP Evening Outreach", date: "2026-11-26", start: "18:30", end: "19:30", location: "Student Plaza", capacity: 4, participantIds: ["m2", "m3", "m4"], bookingClosesAt: "2026-11-26T18:15:00+05:30", status: "published" },
  { id: "s2", category: "SP Publicity", title: "SP Evening Outreach", date: "2026-11-26", start: "19:30", end: "20:30", location: "Student Plaza", capacity: 5, participantIds: ["m1", "m5", "m2", "m7"], bookingClosesAt: "2026-11-26T19:15:00+05:30", status: "published" },
  { id: "s3", category: "Classroom Publicity", title: "First-year Classroom Run", date: "2026-11-27", start: "10:00", end: "11:00", location: "AB5 · Block 1", capacity: 6, participantIds: ["m6", "m7"], bookingClosesAt: "2026-11-27T09:00:00+05:30", status: "published" },
  { id: "s4", category: "MAHE Publicity", title: "MAHE Campus Circuit", date: "2026-11-28", start: "16:00", end: "18:00", location: "KMC Greens", capacity: 8, participantIds: ["m2", "m4", "m8"], bookingClosesAt: "2026-11-28T14:00:00+05:30", status: "published" },
  { id: "s5", category: "SP Publicity", title: "SP Late Evening", date: "2026-11-26", start: "20:30", end: "21:30", location: "Student Plaza", capacity: 4, participantIds: ["m6", "m7", "m8", "m5"], bookingClosesAt: "2026-11-26T20:15:00+05:30", status: "published" },
];

export const initialAttendance: AttendanceRow[] = [
  { memberId: "m1", slotId: "s2", status: "pending" },
  { memberId: "m5", slotId: "s2", status: "pending" },
  { memberId: "m2", slotId: "s2", status: "present" },
  { memberId: "m7", slotId: "s2", status: "pending" },
  { memberId: "m4", slotId: "s1", status: "present" },
  { memberId: "m4", slotId: "s4", status: "present" },
  { memberId: "m6", slotId: "s3", status: "present" },
  { memberId: "m6", slotId: "s5", status: "present" },
  { memberId: "m2", slotId: "s1", status: "present" },
  { memberId: "m2", slotId: "s4", status: "present" },
  { memberId: "m5", slotId: "s5", status: "present" },
  { memberId: "m7", slotId: "s3", status: "present" },
  { memberId: "m8", slotId: "s4", status: "present" },
  { memberId: "m8", slotId: "s5", status: "present" },
];

