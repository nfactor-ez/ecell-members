export type Role = "associate" | "executive" | "board";
export type Category = "SP Publicity" | "Classroom Publicity" | "MAHE Publicity";
export type AttendanceStatus = "present" | "absent" | "excused" | "pending";

export interface Member {
  id: string;
  name: string;
  email: string;
  department: string;
  designation: string;
  initials: string;
  photoUrl?: string;
  linkedinUrl?: string;
}

export interface Slot {
  id: string;
  category: Category;
  title: string;
  date: string;
  start: string;
  end: string;
  location: string;
  capacity: number;
  participantIds: string[];
  bookingClosesAt: string;
  status: "published" | "ongoing" | "completed" | "cancelled";
  attendanceFinalized?: boolean;
}

export interface AttendanceRow {
  memberId: string;
  slotId: string;
  status: AttendanceStatus;
  remarks?: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  createdAt: string;
}

export interface PortalData {
  todayDate: string;
  members: Member[];
  slots: Slot[];
  attendance: AttendanceRow[];
  announcements: Announcement[];
  auditLogs: AuditEntry[];
}
