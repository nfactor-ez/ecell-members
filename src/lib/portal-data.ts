import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { AttendanceStatus, Category, PortalData, Role } from "@/lib/types";

const categoryNames = new Set<Category>(["SP Publicity", "Classroom Publicity", "MAHE Publicity"]);
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "EC";
const istParts = (value: unknown) => {
  if (typeof value !== "string" && typeof value !== "number" && !(value instanceof Date)) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(parsed).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
};

export async function loadPortalData(role: Role): Promise<PortalData> {
  const supabase = await createClient();
  const [memberResult, categoryResult, sessionResult, slotResult, fillingResult, attendanceResult, announcementResult, auditResult] = await Promise.all([
    supabase.from("members").select("id,email,full_name,tier,team,avatar_url,department:departments(name)").eq("active", true).order("full_name"),
    supabase.from("publicity_categories").select("id,name").eq("active", true),
    supabase.from("publicity_sessions").select("id,category_id,title,location,status,fill_closes_at").neq("status", "draft"),
    supabase.from("publicity_slots").select("id,session_id,starts_at,ends_at,capacity,cancelled_at,attendance_finalized_at").order("starts_at"),
    supabase.from("slot_fillings").select("slot_id,member_id").eq("active", true),
    supabase.from("attendance_records").select("slot_id,member_id,status,remarks"),
    supabase.from("announcements").select("id,title,body,published_at").order("published_at", { ascending: false }).limit(8),
    role === "board" ? supabase.from("audit_logs").select("id,action,created_at").order("created_at", { ascending: false }).limit(8) : Promise.resolve({ data: [], error: null }),
  ]);

  for (const [source, result] of Object.entries({ members: memberResult, categories: categoryResult, sessions: sessionResult, slots: slotResult, fillings: fillingResult, attendance: attendanceResult, announcements: announcementResult, audit: auditResult })) {
    if (result.error) console.error(`Could not load portal ${source}`, result.error);
  }

  const categories = new Map((categoryResult.error ? [] : categoryResult.data ?? []).map((category) => [category.id, category.name]));
  const sessions = new Map((sessionResult.error ? [] : sessionResult.data ?? []).map((session) => [session.id, session]));
  const fillings = new Map<string, string[]>();
  for (const filling of fillingResult.error ? [] : fillingResult.data ?? []) fillings.set(filling.slot_id, [...(fillings.get(filling.slot_id) ?? []), filling.member_id]);

  const today = istParts(new Date());
  return {
    todayDate: today ? `${today.year}-${today.month}-${today.day}` : "",
    members: (memberResult.error ? [] : memberResult.data ?? []).map((row) => {
      const relation = row.department as { name?: string } | { name?: string }[] | null;
      const department = Array.isArray(relation) ? relation[0]?.name : relation?.name;
      const designation = row.tier === "board" ? "Board" : row.tier === "executive" ? "Executive" : "Associate";
      return { id: row.id, name: row.full_name, email: row.email, department: department ?? row.team ?? "E-Cell MIT", designation, initials: initials(row.full_name), photoUrl: row.avatar_url ?? undefined };
    }),
    slots: (slotResult.error ? [] : slotResult.data ?? []).flatMap((row) => {
      const session = sessions.get(row.session_id);
      if (!session) return [];
      const rawCategory = categories.get(session.category_id);
      if (!rawCategory || !categoryNames.has(rawCategory as Category)) return [];
      const start = istParts(row.starts_at);
      const end = istParts(row.ends_at);
      if (!start || !end) {
        console.error("Skipping publicity slot with an invalid timestamp", { slotId: row.id, startsAt: row.starts_at, endsAt: row.ends_at });
        return [];
      }
      return [{
        id: row.id, category: rawCategory as Category, title: session.title,
        date: `${start.year}-${start.month}-${start.day}`, start: `${start.hour}:${start.minute}`, end: `${end.hour}:${end.minute}`,
        location: session.location, capacity: row.capacity, participantIds: fillings.get(row.id) ?? [], bookingClosesAt: session.fill_closes_at,
        status: row.cancelled_at ? "cancelled" as const : session.status, attendanceFinalized: Boolean(row.attendance_finalized_at),
      }];
    }),
    attendance: (attendanceResult.error ? [] : attendanceResult.data ?? []).map((row) => ({ memberId: row.member_id, slotId: row.slot_id, status: row.status as AttendanceStatus, remarks: row.remarks ?? undefined })),
    announcements: (announcementResult.error ? [] : announcementResult.data ?? []).map((row) => ({ id: row.id, title: row.title, body: row.body, publishedAt: row.published_at })),
    auditLogs: (auditResult.error ? [] : auditResult.data ?? []).map((row) => ({ id: String(row.id), action: row.action, createdAt: row.created_at })),
  };
}
