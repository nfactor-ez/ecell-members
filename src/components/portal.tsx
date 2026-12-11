"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  Bell, CalendarDays, Check, CheckCircle2,
  ClipboardCheck, Clock3, Copy, Download, FileSpreadsheet, Home,
  LayoutGrid, Lock, LogOut, MapPin, Megaphone, Menu, MessageCircle, Plus, Search, Settings2, ShieldCheck,
  Target, Users, X, UserRound,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Brand } from "./logo";
import { currentMemberId, initialAttendance, initialSlots, members as demoMembers } from "@/lib/demo-data";
import { validateBooking } from "@/lib/booking";
import { createClient } from "@/lib/supabase/client";
import type { PortalIdentity } from "@/lib/auth-types";
import type { Announcement, AttendanceRow, AttendanceStatus, AuditEntry, Category, Member, PortalData, Role, Slot } from "@/lib/types";

const nav = [
  { id: "dashboard", label: "Overview", icon: Home },
  { id: "book", label: "Fill publicity slot", icon: Megaphone, publicity: true },
  { id: "bookings", label: "My filled slots", icon: CalendarDays, publicity: true },
  { id: "attendance", label: "Associate attendance", icon: ClipboardCheck, executive: true },
  { id: "members", label: "Member directory", icon: Users },
  { id: "admin", label: "Board admin", icon: ShieldCheck, board: true },
];

const sectionNames: Record<string, string> = {
  dashboard: "Good evening, Aarav", book: "Fill publicity slot", bookings: "My filled slots",
  attendance: "Attendance desk",
  members: "Member directory", admin: "Operations control",
};

const fmtTime = (value: string) => {
  const [h, m] = value.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

const formatDate = (value: string) => {
  const parsed = new Date(`${value}T12:00:00+05:30`);
  return Number.isNaN(parsed.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(parsed);
};
const formatTimestampDate = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Date unavailable" : parsed.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });
};

export function Portal({ initialView, member, demoMode = false, initialData }: { initialView: string; member: PortalIdentity | null; demoMode?: boolean; initialData?: PortalData | null }) {
  const router = useRouter();
  const normalized = nav.some((item) => item.id === initialView) ? initialView : "dashboard";
  const [view, setView] = useState(normalized);
  const [role, setRole] = useState<Role>(member?.role ?? "executive");
  const [slots, setSlots] = useState<Slot[]>(demoMode ? initialSlots : initialData?.slots ?? []);
  const [storageReady, setStorageReady] = useState(!demoMode);
  const [attendance, setAttendance] = useState<AttendanceRow[]>(demoMode ? initialAttendance : initialData?.attendance ?? []);
  const [memberRecords] = useState<Member[]>(demoMode ? demoMembers : initialData?.members ?? []);
  const announcements = demoMode ? [] : initialData?.announcements ?? [];
  const auditLogs = demoMode ? [] : initialData?.auditLogs ?? [];
  const todayDate = initialData?.todayDate || slots.map((slot) => slot.date).sort()[0] || "";
  const [sidebar, setSidebar] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [notifications, setNotifications] = useState(false);

  useEffect(() => {
    if (!demoMode) return;
    const stored = localStorage.getItem("ecell-demo-slots");
    // Restore only after hydration so the server and first client render match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored) setSlots(JSON.parse(stored));
    setStorageReady(true);
  }, [demoMode]);

  useEffect(() => {
    if (!demoMode) return;
    const storedRole = localStorage.getItem("ecell-demo-role") as Role | null;
    // Demo-only role switcher persistence across App Router pages.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (storedRole && ["associate", "executive", "board"].includes(storedRole)) setRole(storedRole);
  }, [demoMode]);

  useEffect(() => {
    if (demoMode && storageReady) localStorage.setItem("ecell-demo-slots", JSON.stringify(slots));
  }, [demoMode, slots, storageReady]);

  const go = (id: string) => {
    setView(id); setSidebar(false); router.push(id === "dashboard" ? "/" : `/${id}`);
  };

  const changeRole = (nextRole: Role) => {
    if (!demoMode) return;
    localStorage.setItem("ecell-demo-role", nextRole);
    setRole(nextRole);
    setView("dashboard");
    router.push("/");
  };

  const signOut = async () => {
    if (demoMode) return showToast("Demo mode has no Google session.");
    const { error } = await createClient().auth.signOut();
    if (error) return showToast("Could not sign out. Please try again.");
    router.replace("/login");
    router.refresh();
  };

  const showToast = (message: string) => {
    setToast(message); window.setTimeout(() => setToast(null), 2600);
  };

  const join = async (slotId: string) => {
    const result = validateBooking(slots, slotId, activeMemberId);
    if (!result.ok) return showToast(result.message);
    if (!demoMode) {
      const { error } = await createClient().rpc("fill_publicity_slot", { target_slot: slotId });
      if (error) return showToast(error.message);
    }
    setSlots((current) => current.map((slot) => slot.id === slotId ? { ...slot, participantIds: [...slot.participantIds, activeMemberId] } : slot));
    showToast("You’re in — publicity slot filled.");
  };

  const cancel = async (slotId: string) => {
    if (!demoMode) {
      const { error } = await createClient().rpc("release_publicity_slot", { target_slot: slotId });
      if (error) return showToast(error.message);
    }
    setSlots((current) => current.map((slot) => slot.id === slotId ? { ...slot, participantIds: slot.participantIds.filter((id) => id !== activeMemberId) } : slot));
    showToast("Slot released. The seat is available again.");
  };

  const activeMemberId = member?.id ?? currentMemberId;
  const visibleNav = nav.filter((item) => (!item.executive || role !== "associate") && (!item.board || role === "board") && !(item.publicity && role === "board"));
  const canAccess = visibleNav.some((item) => item.id === view);
  const fallbackProfile = role === "board" ? { name: "Board Admin", meta: "Board · Administrator", initials: "BA" } : role === "associate" ? { name: "Diya Nair", meta: "Public Relations · Associate", initials: "DN" } : { name: "Aarav Mehta", meta: "Technical · Executive", initials: "AM" };
  const roleProfile = member ? {
    name: member.name,
    meta: `${member.department || "E-Cell MIT"} · ${role[0].toUpperCase()}${role.slice(1)}`,
    initials: member.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "EC",
  } : fallbackProfile;

  return (
    <div className="portal-shell">
      <aside className={`sidebar ${sidebar ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand"><Brand /><button className="icon-btn mobile-only" onClick={() => setSidebar(false)}><X size={18} /></button></div>
        <div className="workspace-pill"><span className="avatar avatar-small">{roleProfile.initials}</span><span><b>{roleProfile.name}</b><small>{roleProfile.meta}</small></span></div>
        <p className="nav-label">Workspace</p>
        <nav className="side-nav">
          {visibleNav.map((item) => <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => go(item.id)}><item.icon size={18} /><span>{item.id === "attendance" && role === "board" ? "Executive attendance" : item.label}</span></button>)}
        </nav>
        <div className="sidebar-foot">
          {role !== "board" && <PublicityTarget memberId={activeMemberId} attendance={attendance} />}
          <button className="settings-link" onClick={member ? signOut : undefined}>{member ? <LogOut size={17} /> : <Settings2 size={17} />}{member ? "Sign out" : "Settings & profile"}</button>
        </div>
      </aside>
      {sidebar && <button className="scrim" aria-label="Close menu" onClick={() => setSidebar(false)} />}

      <main className="main-area">
        <header className="topbar">
          <button className="icon-btn mobile-only" onClick={() => setSidebar(true)}><Menu size={20} /></button>
          <div><p className="eyebrow">E-CELL MIT · MEMBER OPERATIONS</p><h1>{view === "dashboard" ? `Good evening, ${roleProfile.name.split(" ")[0]}` : sectionNames[view] || "Member portal"}</h1></div>
          <div className="top-actions">
            {demoMode ? <label className="role-switcher"><span>View as</span><select value={role} onChange={(e) => changeRole(e.target.value as Role)}><option value="associate">Associate</option><option value="executive">Executive</option><option value="board">Board · Admin</option></select></label> : <span className="authenticated-role"><ShieldCheck size={15}/>{role === "board" ? "Board · Admin" : role[0].toUpperCase() + role.slice(1)}</span>}
            <button className="icon-btn notification-btn" onClick={() => setNotifications(!notifications)}><Bell size={19} /><i /></button>
            {member && <button className="icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={19} /></button>}
            <span className="avatar">{roleProfile.initials}</span>
          </div>
          {notifications && <NotificationPanel announcements={announcements} onClose={() => setNotifications(false)} />}
        </header>

        <div className="page-content">
          {!canAccess ? <AccessDenied onBack={() => go("dashboard")} /> : (
            <div key={view}>
                {view === "dashboard" && <Dashboard slots={slots} attendance={attendance} members={memberRecords} announcements={announcements} go={go} join={join} role={role} memberId={activeMemberId} todayDate={todayDate} />}
                {view === "book" && <BookingPage slots={slots} members={memberRecords} join={join} cancel={cancel} memberId={activeMemberId} todayDate={todayDate} />}
                {view === "bookings" && <MyBookings slots={slots} cancel={cancel} memberId={activeMemberId} />}
                {view === "attendance" && <AttendancePage slots={slots} members={memberRecords} attendance={attendance} setAttendance={setAttendance} showToast={showToast} role={role} demoMode={demoMode} todayDate={todayDate} />}
                {view === "members" && <MembersPage members={memberRecords} role={role} attendance={attendance} />}
                {view === "admin" && <AdminPage showToast={showToast} slots={slots} setSlots={setSlots} members={memberRecords} attendance={attendance} auditLogs={auditLogs} demoMode={demoMode} />}
            </div>
          )}
        </div>
      </main>
      <MobileNav view={view} go={go} role={role} />
      <AnimatePresence>{toast && <motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}><CheckCircle2 size={18} />{toast}</motion.div>}</AnimatePresence>
    </div>
  );
}

function Dashboard({ slots, attendance, members, announcements, go, join, role, memberId, todayDate }: { slots: Slot[]; attendance: AttendanceRow[]; members: Member[]; announcements: Announcement[]; go: (id: string) => void; join: (id: string) => void; role: Role; memberId: string; todayDate: string }) {
  const twoDaySlots = slots.filter((slot) => isWithinTwoDayWindow(slot.date, todayDate));
  const mine = slots.filter((s) => s.participantIds.includes(memberId));
  const verified = attendance.filter((record) => record.memberId === memberId && record.status === "present");
  const resolved = attendance.filter((record) => record.memberId === memberId && record.status !== "pending" && record.status !== "excused");
  const counts = (["SP Publicity", "Classroom Publicity", "MAHE Publicity"] as Category[]).map((category) => verified.filter((record) => slots.find((slot) => slot.id === record.slotId)?.category === category).length);
  const rate = resolved.length ? Math.round(verified.length / resolved.length * 100) : 0;
  if (role === "board") return <BoardOverview slots={slots} attendance={attendance} members={members} go={go} />;
  return <>
    <div className="welcome-row"><div><p>Here’s what’s happening across publicity today.</p></div><button className="primary-btn" onClick={() => go("book")}><Plus size={17} /> Fill a slot</button></div>
    <section className="stat-grid">
      <Stat icon={Megaphone} label="Publicity done" value={`${verified.length} times`} delta="Verified present attendance" />
      <Stat icon={CheckCircle2} label="SP publicity" value={`${counts[0]} times`} delta="Verified SP publicity" />
      <Stat icon={CheckCircle2} label="Attendance rate" value={`${rate}%`} delta="Excused and pending excluded" />
      <Stat icon={CalendarDays} label="Filled slots" value={String(mine.length)} delta={mine[0] ? `Next at ${fmtTime(mine[0].start)}` : "Nothing upcoming"} />
    </section>
    <div className="dashboard-grid">
      <section className="panel wide"><PanelHeader kicker="UP NEXT" title="Your evening at a glance" action="View my slots" onAction={() => go("bookings")} />
        {mine.length ? mine.map((slot) => <div className="timeline-row" key={slot.id}><div className="time-block"><b>{fmtTime(slot.start)}</b><span>{formatDate(slot.date)}</span></div><i /><div className="timeline-main"><span className={`category-dot ${categoryClass(slot.category)}`} /> <b>{slot.category}</b><p>{slot.title} · {slot.location}</p></div><span className="status success">Filled</span></div>) : <Empty title="No slots filled yet" text="Pick a publicity slot that works for you." />}
      </section>
      <section className="panel"><PanelHeader kicker="PUBLICITY DONE" title="Completed by category" />
        <div className="donut-wrap"><div className="donut publicity-count"><span><b>{verified.length}</b><small>times</small></span></div><ul className="legend"><li><i className="sp" />SP publicity <b>{counts[0]}</b></li><li><i className="classroom" />Classroom <b>{counts[1]}</b></li><li><i className="mahe" />MAHE <b>{counts[2]}</b></li></ul></div>
      </section>
      <section className="panel wide"><PanelHeader kicker="AVAILABLE TODAY" title="Open slots, right now" action="See all" onAction={() => go("book")} />
        <div className="quick-slots">{twoDaySlots.filter((s) => !s.participantIds.includes(memberId) && s.status === "published").slice(0, 3).map((slot) => <QuickSlot key={slot.id} slot={slot} join={join} />)}{!twoDaySlots.length && <Empty title="No publicity slots yet" text="Today and tomorrow’s published slots will appear here." />}</div>
      </section>
      <section className="panel announcement"><PanelHeader kicker="ANNOUNCEMENTS" title="From the board" />
        {announcements.map((item) => <div className="announcement-item" key={item.id}><span><Megaphone size={18} /></span><div><b>{item.title}</b><p>{item.body}</p><small>{formatTimestampDate(item.publishedAt)} · Board</small></div></div>)}
        {!announcements.length && <Empty title="No announcements" text="Board updates will appear here." />}
      </section>
    </div>
  </>;
}

function BoardOverview({ slots, attendance, members, go }: { slots: Slot[]; attendance: AttendanceRow[]; members: Member[]; go: (id: string) => void }) {
  const byRole = { Board: members.filter((m) => m.designation === "Board").length, Executive: members.filter((m) => m.designation === "Executive").length, Associate: members.filter((m) => m.designation === "Associate").length };
  const resolved = attendance.filter((record) => record.status !== "pending").length;
  const attendanceRate = attendance.length ? Math.round(resolved / attendance.length * 100) : 0;
  const lowParticipation = members.filter((member) => member.designation === "Executive" && !attendance.some((record) => record.memberId === member.id && record.status === "present")).length;
  return <>
    <div className="welcome-row"><div><p>Organization-wide publicity and attendance control.</p></div><button className="primary-btn" onClick={() => go("admin")}><Plus size={17} /> Create publicity slots</button></div>
    <section className="stat-grid">
      <Stat icon={Users} label="Total members" value={String(members.length)} delta={`${byRole.Board} Board · ${byRole.Executive} Executives · ${byRole.Associate} Associates`} />
      <Stat icon={Megaphone} label="Open publicity slots" value={String(slots.filter((slot) => slot.status === "published").length)} delta="Across publicity categories" />
      <Stat icon={CheckCircle2} label="Attendance completed" value={`${attendanceRate}%`} delta={`${attendance.filter((record) => record.status === "pending").length} records pending`} />
      <Stat icon={Target} label="Low participation" value={String(lowParticipation)} delta="Executives with no verified publicity" />
    </section>
    <div className="dashboard-grid board-overview">
      <section className="panel wide"><PanelHeader kicker="PUBLICITY CONTROL" title="Upcoming publicity slots" action="Create / manage" onAction={() => go("admin")} />
        {slots.filter((slot) => slot.status === "published").slice(0, 4).map((slot) => <div className="timeline-row" key={slot.id}><div className="time-block"><b>{fmtTime(slot.start)}</b><span>{formatDate(slot.date)}</span></div><i/><div className="timeline-main"><span className={`category-dot ${categoryClass(slot.category)}`}/><b>{slot.category}</b><p>{slot.location} · {slot.participantIds.length}/{slot.capacity} filled</p></div><span className="status success">Published</span></div>)}
      </section>
      <section className="panel"><PanelHeader kicker="MEMBER STRUCTURE" title="Members by designation"/><div className="role-breakdown"><div><span>Board</span><b>{byRole.Board}</b><i style={{width:`${members.length ? byRole.Board / members.length * 100 : 0}%`}}/></div><div><span>Executives</span><b>{byRole.Executive}</b><i style={{width:`${members.length ? byRole.Executive / members.length * 100 : 0}%`}}/></div><div><span>Associates</span><b>{byRole.Associate}</b><i style={{width:`${members.length ? byRole.Associate / members.length * 100 : 0}%`}}/></div></div><button className="secondary-btn full-width" onClick={() => go("members")}>Open member directory</button></section>
    </div>
  </>;
}

function BookingPage({ slots, members, join, cancel, memberId, todayDate }: { slots: Slot[]; members: Member[]; join: (id: string) => void; cancel: (id: string) => void; memberId: string; todayDate: string }) {
  const [date, setDate] = useState("all");
  const openSlots = slots.filter((slot) => slot.status === "published" && isWithinTwoDayWindow(slot.date, todayDate));
  const filtered = openSlots.filter((slot) => date === "all" || slot.date === date);
  const dates = [...new Set(openSlots.map((slot) => slot.date))];
  const mine = openSlots.filter((slot) => slot.participantIds.includes(memberId));
  const categoryOrder: Category[] = ["SP Publicity", "Classroom Publicity", "MAHE Publicity"];
  return <>
    <div className="hero-strip"><div><span className="live-dot" /> PUBLICITY SLOTS ARE LIVE</div><h2>Fill your slot.<br/><em>Make an impact.</em></h2><p>Fill multiple non-overlapping slots. Changes appear instantly for everyone.</p><div className="hero-strip-meta"><span><CalendarDays size={16} /> {slots.length} open slots</span><span><Clock3 size={16} /> Filling closes 15 min before</span></div></div>
    <div className="filterbar category-order-note">
      <p>Slots are arranged category-wise: SP, Classroom, then MAHE.</p>
      <select value={date} onChange={(e) => setDate(e.target.value)}><option value="all">All upcoming dates</option>{dates.map((item) => <option key={item} value={item}>{formatDate(item)}</option>)}</select>
    </div>
    {mine.length > 0 && <section className="my-booking-ribbon"><span><Check size={17} /></span><div><b>{mine.length} upcoming filled {mine.length === 1 ? "slot" : "slots"}</b><p>Next: {fmtTime(mine[0].start)} at {mine[0].location}</p></div><button onClick={() => cancel(mine[0].id)}>Manage</button></section>}
    <div className="date-heading"><div><p>UPCOMING PUBLICITY</p><h3>Available slots</h3></div><span>{filtered.length} slots</span></div>
    <div className="publicity-category-groups">{categoryOrder.map((category, index) => {
      const categorySlots = filtered.filter((slot) => slot.category === category);
      return <section className={`publicity-category-section ${categoryClass(category)}`} key={category}><header><span>0{index + 1}</span><div><p>PUBLICITY CATEGORY</p><h2>{category}</h2></div><em>{categorySlots.length} {categorySlots.length === 1 ? "slot" : "slots"}</em></header><div className="slot-grid">{categorySlots.map((slot) => <SlotCard key={slot.id} slot={slot} members={members} join={join} cancel={cancel} memberId={memberId} />)}</div>{!categorySlots.length && <p className="category-empty">No open slots in this category for the selected date.</p>}</section>;
    })}</div>
    {!filtered.length && <Empty title="No slots match these filters" text="Try another date or publicity type." />}
  </>;
}

function SlotCard({ slot, members, join, cancel, memberId }: { slot: Slot; members: Member[]; join: (id: string) => void; cancel: (id: string) => void; memberId: string }) {
  const booked = slot.participantIds.includes(memberId);
  const full = slot.participantIds.length >= slot.capacity;
  const people = slot.participantIds.map((id) => members.find((m) => m.id === id)!).filter(Boolean);
  return <article className={`slot-card ${booked ? "booked" : ""}`}>
    <div className="slot-card-top"><span className={`category-label ${categoryClass(slot.category)}`}>{slot.category}</span>{booked && <span className="booked-label"><Check size={13} /> FILLED</span>}</div>
    <div className="slot-time"><b>{fmtTime(slot.start)}</b><span>— {fmtTime(slot.end)}</span></div>
    <h3>{slot.title}</h3>
    <p className="location"><MapPin size={15} />{slot.location}</p>
    <div className="capacity-row"><span>{slot.participantIds.length}/{slot.capacity} spots taken</span><span>{full ? "Full" : `${slot.capacity - slot.participantIds.length} left`}</span></div>
    <div className="capacity-bar"><i style={{ width: `${Math.min(100, slot.participantIds.length / slot.capacity * 100)}%` }} /></div>
    <div className="filled-members"><div className="filled-members-heading"><span>FILLED BY</span><b>{people.length} {people.length === 1 ? "MEMBER" : "MEMBERS"}</b></div>{people.length ? <div className="filled-member-list">{people.map((person) => <div key={person.id}><i className="avatar avatar-tiny">{person.initials}</i><span><b>{person.name}</b><small>{person.designation} · {person.department}</small></span></div>)}</div> : <p>Be the first member to fill this slot.</p>}</div>
    {booked ? <button className="secondary-btn full-width" onClick={() => cancel(slot.id)}>Slot filled <Check size={16} /><span>· Release</span></button> : <button disabled={full} className="primary-btn full-width" onClick={() => join(slot.id)}>{full ? "Slot full" : "Fill this slot"}{!full && <Plus size={16} />}</button>}
  </article>;
}

function QuickSlot({ slot, join }: { slot: Slot; join: (id: string) => void }) {
  const full = slot.participantIds.length >= slot.capacity;
  return <div className="quick-slot"><div><span className={`category-dot ${categoryClass(slot.category)}`} /><b>{fmtTime(slot.start)}</b><small>{slot.category} · {slot.location}</small></div><button disabled={full} onClick={() => join(slot.id)}>{full ? "Full" : "Join"}</button></div>;
}

function MyBookings({ slots, cancel, memberId }: { slots: Slot[]; cancel: (id: string) => void; memberId: string }) {
  const mine = slots.filter((s) => s.participantIds.includes(memberId));
  return <section className="panel standalone"><PanelHeader kicker="UPCOMING" title={`${mine.length} filled publicity slots`} />{mine.map((s) => <div className="booking-list-row" key={s.id}><div className="calendar-tile"><b>{s.date.split("-")[2]}</b><span>{formatDate(s.date).split(" ").at(-1)}</span></div><div><span className={`category-label ${categoryClass(s.category)}`}>{s.category}</span><h3>{s.title}</h3><p><Clock3 size={14} /> {fmtTime(s.start)} – {fmtTime(s.end)} <MapPin size={14} /> {s.location}</p>{s.status === "cancelled" && <span className="status cancelled">Cancelled by Board</span>}</div>{s.status === "published" && <button className="text-btn danger" onClick={() => cancel(s.id)}>Release slot</button>}</div>)}{!mine.length && <Empty title="No upcoming filled slots" text="Open Fill publicity slot to add your name." />}</section>;
}

function AttendancePage({ slots, members, attendance, setAttendance, showToast, role, demoMode, todayDate }: { slots: Slot[]; members: Member[]; attendance: AttendanceRow[]; setAttendance: React.Dispatch<React.SetStateAction<AttendanceRow[]>>; showToast: (s: string) => void; role: Role; demoMode: boolean; todayDate: string }) {
  const visibleSlots = slots.filter((slot) => isWithinTwoDayWindow(slot.date, todayDate));
  const [selectedSlotId, setSelectedSlotId] = useState(visibleSlots.find((slot) => slot.id === "s2")?.id || visibleSlots[0]?.id || "");
  const publicitySlot = visibleSlots.find((slot) => slot.id === selectedSlotId) || visibleSlots[0];
  const [copied, setCopied] = useState(false);
  const [messageType, setMessageType] = useState<"before" | "after">("before");
  const [finalizedSlots, setFinalizedSlots] = useState<Set<string>>(() => new Set(slots.filter((slot) => slot.attendanceFinalized).map((slot) => slot.id)));
  if (!publicitySlot) return <Empty title="No publicity slots" text="Create a publicity slot before marking attendance." />;
  const finalized = finalizedSlots.has(publicitySlot.id);
  const attendanceTier = role === "board" ? "Executive" : "Associate";
  const rows = publicitySlot.participantIds.flatMap((id) => {
    const foundMember = members.find((listedMember) => listedMember.id === id);
    if (!foundMember) return [];
    return [{ member: foundMember, status: attendance.find((record) => record.memberId === id && record.slotId === publicitySlot.id)?.status || "pending" as AttendanceStatus }];
  }).filter((row) => row.member.designation === attendanceTier);
  const mark = async (memberId: string, status: AttendanceStatus) => {
    const current = rows.find((row) => row.member.id === memberId)?.status;
    if (finalized && !(current === "absent" && status === "excused")) return showToast("Closed attendance cannot be changed back. An absent member can only be excused.");
    if (!demoMode) {
      const { error } = await createClient().rpc("mark_attendance", { target_slot: publicitySlot.id, target_member: memberId, new_status: status, note: null });
      if (error) return showToast(error.message);
    }
    setAttendance((all) => [...all.filter((a) => !(a.memberId === memberId && a.slotId === publicitySlot.id)), { memberId, slotId: publicitySlot.id, status }]);
  };
  const markAllPresent = async () => {
    if (finalized) return;
    if (!demoMode) {
      const results = await Promise.all(rows.map((row) => createClient().rpc("mark_attendance", { target_slot: publicitySlot.id, target_member: row.member.id, new_status: "present", note: null })));
      const failed = results.find((result) => result.error);
      if (failed?.error) return showToast(failed.error.message);
    }
    const ids = new Set(rows.map((row) => row.member.id));
    setAttendance((all) => {
      const existing = new Set(all.filter((record) => record.slotId === publicitySlot.id).map((record) => record.memberId));
      return [...all.map((record) => record.slotId === publicitySlot.id && ids.has(record.memberId) ? { ...record, status: "present" as const } : record), ...rows.filter((row) => !existing.has(row.member.id)).map((row) => ({ memberId: row.member.id, slotId: publicitySlot.id, status: "present" as const }))];
    });
  };
  const closeAttendance = async () => {
    if (finalized) return;
    if (!demoMode) {
      const { error } = await createClient().rpc("finalize_slot_attendance", { target_slot: publicitySlot.id });
      if (error) return showToast(error.message);
    }
    const ids = new Set(rows.map((row) => row.member.id));
    setAttendance((all) => {
      const existing = new Set(all.filter((record) => record.slotId === publicitySlot.id).map((record) => record.memberId));
      const closedExisting = all.map((record) => record.slotId === publicitySlot.id && ids.has(record.memberId) && record.status === "pending" ? { ...record, status: "absent" as const } : record);
      const missing = rows.filter((row) => !existing.has(row.member.id)).map((row) => ({ memberId: row.member.id, slotId: publicitySlot.id, status: row.status === "pending" ? "absent" as const : row.status }));
      return [...closedExisting, ...missing];
    });
    setFinalizedSlots((current) => new Set(current).add(publicitySlot.id));
    setMessageType("after");
    showToast(`${attendanceTier} attendance closed. Every unmarked member is now absent.`);
  };
  const filledNames = rows.map((row) => row.member.name);
  const present = rows.filter((r) => r.status === "present").map((r) => r.member.name);
  const absent = rows.filter((r) => r.status === "absent" || (finalized && r.status === "pending")).map((r) => r.member.name);
  const excused = rows.filter((r) => r.status === "excused").map((r) => r.member.name);
  const beforeMessage = `*E-Cell MIT — ${publicitySlot.category}*\n📅 ${formatDate(publicitySlot.date)} | ${fmtTime(publicitySlot.start)}–${fmtTime(publicitySlot.end)}\n📍 ${publicitySlot.location}\n\n📋 *${attendanceTier}s who filled this slot (${filledNames.length})*\n${filledNames.map((name, index) => `${index + 1}. ${name}`).join("\n") || "—"}\n\n_Please report on time._`;
  const afterMessage = `*E-Cell MIT — ${publicitySlot.category} Attendance*\n📅 ${formatDate(publicitySlot.date)} | ${fmtTime(publicitySlot.start)}–${fmtTime(publicitySlot.end)}\n📍 ${publicitySlot.location}\n\n✅ *Present (${present.length})*\n${present.length ? present.map((n, i) => `${i + 1}. ${n}`).join("\n") : "—"}\n\n❌ *Absent (${absent.length})*\n${absent.length ? absent.map((n, i) => `${i + 1}. ${n}`).join("\n") : "—"}${excused.length ? `\n\n🟡 *Excused (${excused.length})*\n${excused.map((n, i) => `${i + 1}. ${n}`).join("\n")}` : ""}\n\n_Attendance verified via E-Cell Member Operations_`;
  const message = messageType === "before" ? beforeMessage : afterMessage;
  const copy = async () => { await navigator.clipboard.writeText(message); setCopied(true); setTimeout(() => setCopied(false), 2000); };
  return <div className="attendance-layout">
    <section className="attendance-slot-picker"><div><span>{role === "board" ? "BOARD · EXECUTIVE ATTENDANCE" : "EXECUTIVE · ASSOCIATE ATTENDANCE"}</span><h2>Choose by category and timing</h2><p>Showing today and tomorrow only. You can mark attendance for {attendanceTier}s.</p></div><label><span>Category · date · timing</span><select value={publicitySlot.id} onChange={(event) => { setSelectedSlotId(event.target.value); setMessageType("before"); setCopied(false); }}>{visibleSlots.map((slot) => <option key={slot.id} value={slot.id}>{slot.category} · {formatDate(slot.date)} · {fmtTime(slot.start)}–{fmtTime(slot.end)}</option>)}</select></label></section>
    <section className="panel attendance-main"><div className="slot-heading"><div><span className={`category-label ${categoryClass(publicitySlot.category)}`}>{publicitySlot.category}</span><h2>{publicitySlot.title}</h2><p><Clock3 size={15} /> {fmtTime(publicitySlot.start)}–{fmtTime(publicitySlot.end)} <MapPin size={15} /> {publicitySlot.location}</p></div><span className={`status ${finalized ? "success" : "warning"}`}>{finalized ? "Attendance closed" : "In progress"}</span></div>
      <div className="attendance-rule"><Lock size={17}/><p><b>Final attendance rule</b>Mark who was present. When attendance is closed, every unmarked filled member becomes absent. After that, absent can only be changed to excused.</p></div>
      <div className="bulkbar"><span>{rows.length} filled {attendanceTier} members</span><div><button disabled={finalized || !rows.length} onClick={markAllPresent}><CheckCircle2 size={15} /> Mark all present</button><button disabled={finalized || !rows.length} onClick={closeAttendance}><ShieldCheck size={15} /> Close attendance</button></div></div>
      <div className="attendance-table"><div className="attendance-head"><span>Member</span><span>Department</span><span>Status</span></div>{rows.map(({ member, status }) => <div className="attendance-row" key={member.id}><span className="member-cell"><i className="avatar avatar-small">{member.initials}</i><span><b>{member.name}</b><small>{member.designation}</small></span></span><span className="department-cell">{member.department}</span><span className="attendance-actions">{finalized ? <>{status === "absent" ? <button className="excuse-action" onClick={() => mark(member.id, "excused")}><Clock3 size={14}/> Excuse</button> : <span className={`attendance-locked ${status}`}><Lock size={13}/>{status}</span>}</> : <><button className={status === "present" ? "present" : ""} onClick={() => mark(member.id, "present")}><Check size={14}/>Present</button><button className={status === "excused" ? "excused" : ""} onClick={() => mark(member.id, "excused")}><Clock3 size={14}/>Excused</button></>}</span></div>)}{!rows.length && <Empty title={`No ${attendanceTier}s filled this slot`} text="Select another category or timing to mark attendance." />}</div>
    </section>
    <aside className="panel whatsapp-card"><div className="whatsapp-heading"><span><MessageCircle size={20} /></span><div><p>WHATSAPP MESSAGES</p><h3>Before and after</h3></div></div><div className="message-tabs"><button className={messageType === "before" ? "active" : ""} onClick={() => { setMessageType("before"); setCopied(false); }}>Before · Filled list</button><button className={messageType === "after" ? "active" : ""} onClick={() => { setMessageType("after"); setCopied(false); }}>After · Attendance</button></div><div className="message-preview"><pre>{message}</pre></div><button className="primary-btn full-width whatsapp" onClick={copy}>{copied ? <Check size={17} /> : <Copy size={17} />}{copied ? "Copied to clipboard" : `Copy ${messageType} message`}</button><p className="helper">The first message lists everyone who filled the slot. The second shares verified present, absent and excused lists.</p></aside>
  </div>;
}

function MembersPage({ members, role, attendance }: { members: Member[]; role: Role; attendance: AttendanceRow[] }) {
  const [query, setQuery] = useState("");
  const filtered = members.filter((m) => `${m.name} ${m.department} ${m.designation}`.toLowerCase().includes(query.toLowerCase()));
  const performanceTier = role === "board" ? "Executive" : role === "executive" ? "Associate" : null;
  const performanceMembers = performanceTier ? filtered.filter((member) => member.designation === performanceTier).map((member) => ({
    ...member,
    publicityDone: attendance.filter((record) => record.memberId === member.id && record.status === "present").length,
  })).sort((a, b) => b.publicityDone - a.publicityDone || a.name.localeCompare(b.name)) : [];
  const groups = [
    { title: "Board", members: filtered.filter((m) => m.designation === "Board") },
    { title: "Executives", members: filtered.filter((m) => m.designation === "Executive") },
    { title: "Associates", members: filtered.filter((m) => m.designation === "Associate") },
  ];
  return <>
    <div className="directory-bar"><label><Search size={17}/><input placeholder="Search name, department or designation" value={query} onChange={(e) => setQuery(e.target.value)}/></label><span>{members.length} approved members</span></div>
    {performanceTier && <section className="performance-overview"><header><div><p>{role === "board" ? "BOARD VISIBILITY" : "EXECUTIVE VISIBILITY"}</p><h2>{performanceTier} publicity counts</h2><span>Verified present attendance only—filled slots are not counted.</span></div><em>{performanceMembers.length} {performanceTier}s</em></header><div className="performance-grid">{performanceMembers.map((member, index) => <article key={member.id}><span className="performance-rank">{String(index + 1).padStart(2, "0")}</span><i className="avatar">{member.initials}</i><div><b>{member.name}</b><small>{member.department} · {member.designation}</small></div><strong>{member.publicityDone}<small>publicity done</small></strong></article>)}</div>{!performanceMembers.length && <Empty title={`No matching ${performanceTier}s`} text="Try a different name or department." />}</section>}
    <div className="directory-summary">{groups.map((group) => <span key={group.title}><b>{group.members.length}</b> {group.title}</span>)}</div>
    <div className="member-groups">{groups.map((group, groupIndex) => <section key={group.title} className="member-group"><header><span>0{groupIndex + 1}</span><div><p>MEMBER CATEGORY</p><h2>{group.title}</h2></div><em>{group.members.length} members</em></header><div className="member-grid">{group.members.map((m) => <article className="member-card" key={m.id}><div className="member-photo">{m.photoUrl ? <Image src={m.photoUrl} alt={m.name} width={72} height={72} unoptimized/> : <span>{m.initials}</span>}<i><UserRound size={12}/></i></div><div><h3>{m.name}</h3><p>{m.department}</p><span>{m.designation}</span></div></article>)}</div>{!group.members.length && <p className="category-empty">No matching {group.title.toLowerCase()}.</p>}</section>)}</div>
  </>;
}

function AdminPage({ showToast, slots, setSlots, members, attendance, auditLogs, demoMode }: { showToast: (s: string) => void; slots: Slot[]; setSlots: React.Dispatch<React.SetStateAction<Slot[]>>; members: Member[]; attendance: AttendanceRow[]; auditLogs: AuditEntry[]; demoMode: boolean }) {
  const emptyForm = { category: "SP Publicity" as Category, title: "", date: "", start: "18:30", end: "19:30", location: "Student Plaza", capacity: 10 };
  const [form, setForm] = useState(emptyForm);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const createSlot = async (event: React.FormEvent) => {
    event.preventDefault();
    const slotTitle = form.title.trim() || form.category;
    if (editingSlotId) {
      if (!demoMode) {
        const { error } = await createClient().rpc("update_publicity_slot", { target_slot: editingSlotId, category_name: form.category, slot_title: slotTitle, slot_date: form.date, start_time: form.start, end_time: form.end, slot_location: form.location, max_members: Number(form.capacity) });
        if (error) return showToast(error.message);
      }
      setSlots((current) => current.map((slot) => slot.id === editingSlotId ? { ...slot, category: form.category, title: slotTitle, date: form.date, start: form.start, end: form.end, location: form.location, capacity: Number(form.capacity) } : slot));
      setEditingSlotId(null);
      setForm(emptyForm);
      showToast("Publicity slot updated.");
      return;
    }
    let id = `slot-${Date.now()}`;
    if (!demoMode) {
      const { data, error } = await createClient().rpc("create_publicity_slot", { category_name: form.category, slot_title: slotTitle, slot_date: form.date, start_time: form.start, end_time: form.end, slot_location: form.location, max_members: Number(form.capacity) }).single();
      if (error) return showToast(error.message);
      id = (data as { id: string }).id;
    }
    const newSlot: Slot = { id, category: form.category, title: slotTitle, date: form.date, start: form.start, end: form.end, location: form.location, capacity: Number(form.capacity), participantIds: [], bookingClosesAt: `${form.date}T${form.start}:00+05:30`, status: "published" };
    setSlots((current) => [...current, newSlot]);
    showToast(`${form.category} slot created and published.`);
  };
  const startEditing = (slot: Slot) => {
    setEditingSlotId(slot.id);
    setForm({ category: slot.category, title: slot.title, date: slot.date, start: slot.start, end: slot.end, location: slot.location, capacity: slot.capacity });
    showToast("Slot loaded into the editor above.");
  };
  const cancelSlot = async (slot: Slot) => {
    if (!window.confirm(`Cancel ${slot.category} on ${formatDate(slot.date)} at ${fmtTime(slot.start)}? Filled-member history will be preserved.`)) return;
    if (!demoMode) {
      const { error } = await createClient().rpc("cancel_publicity_slot", { target_slot: slot.id });
      if (error) return showToast(error.message);
    }
    setSlots((current) => current.map((item) => item.id === slot.id ? { ...item, status: "cancelled" } : item));
    showToast("Publicity slot cancelled. Members can no longer fill it.");
  };
  return <>
    <section className="admin-hero"><div><p>BOARD ADMIN WORKSPACE</p><h2>Create and control<br/>publicity slots.</h2></div><span>{slots.filter((slot) => slot.status === "published").length} slots currently published</span></section>
    <section className="panel create-slot-panel"><PanelHeader kicker={editingSlotId ? "EDIT EXISTING SLOT" : "CREATE NEW SLOT"} title={editingSlotId ? "Update publicity slot" : "Publish a publicity slot"}/><form onSubmit={createSlot} className="create-slot-form"><label>Category<select value={form.category} onChange={(e) => setForm({...form, category:e.target.value as Category})}><option>SP Publicity</option><option>Classroom Publicity</option><option>MAHE Publicity</option></select></label><label>Title<input placeholder={form.category} value={form.title} onChange={(e) => setForm({...form,title:e.target.value})}/></label><label>Date<input required type="date" value={form.date} onChange={(e) => setForm({...form,date:e.target.value})}/></label><label>Start time<input required type="time" value={form.start} onChange={(e) => setForm({...form,start:e.target.value})}/></label><label>End time<input required type="time" value={form.end} onChange={(e) => setForm({...form,end:e.target.value})}/></label><label className="location-field">Location<input required value={form.location} onChange={(e) => setForm({...form,location:e.target.value})}/></label><label>Maximum members<input type="number" min="1" max="100" value={form.capacity} onChange={(e) => setForm({...form,capacity:Number(e.target.value)})}/></label><button className="primary-btn" type="submit">{editingSlotId ? <Settings2 size={16}/> : <Plus size={16}/>} {editingSlotId ? "Update slot" : "Create and publish"}</button>{editingSlotId && <button className="secondary-btn" type="button" onClick={() => { setEditingSlotId(null); setForm(emptyForm); }}>Stop editing</button>}</form></section>
    <section className="panel slot-management"><PanelHeader kicker="SCHEDULE" title="Published and cancelled slots"/><div>{slots.slice(0, 30).map((slot) => <article key={slot.id}><span className={`category-dot ${categoryClass(slot.category)}`}/><div><b>{slot.category}</b><p>{formatDate(slot.date)} · {fmtTime(slot.start)}–{fmtTime(slot.end)} · {slot.location} · {slot.participantIds.length}/{slot.capacity} filled</p></div><span className={`status ${slot.status === "cancelled" ? "cancelled" : "success"}`}>{slot.status}</span>{slot.status === "published" && <span className="slot-admin-actions"><button className="edit-slot" onClick={() => startEditing(slot)}><Settings2 size={14}/> Edit</button><button className="cancel-slot" onClick={() => cancelSlot(slot)}><X size={14}/> Cancel</button></span>}</article>)}{!slots.length && <Empty title="No publicity slots" text="Daily SP slots appear automatically after the schedule migration is applied." />}</div></section>
    <section className="admin-actions"><button disabled><span><FileSpreadsheet size={21}/></span><div><b>Assign members by email</b><p>CSV import will unlock when the full roster arrives</p></div></button><button disabled><span><Download size={21}/></span><div><b>Export publicity report</b><p>Export controls are being prepared</p></div></button><button disabled><span><ShieldCheck size={21}/></span><div><b>Manage permissions</b><p>Roles are enforced through the approved member database</p></div></button></section>
    <div className="dashboard-grid"><section className="panel wide"><PanelHeader kicker="OPERATIONS" title="Live system health"/><div className="health-grid"><Health value={String(members.length)} label="Active members"/><Health value={String(slots.filter((slot) => slot.status === "published").length)} label="Open publicity slots"/><Health value={attendance.length ? `${Math.round(attendance.filter((record) => record.status !== "pending").length / attendance.length * 100)}%` : "0%"} label="Attendance marked"/><Health value="0" label="Slot conflicts" good/></div></section><section className="panel"><PanelHeader kicker="AUDIT" title="Recent activity"/><div className="audit-list">{auditLogs.map((entry) => <p key={entry.id}><i/>{entry.action.replaceAll("_", " ")} <span>{formatTimestampDate(entry.createdAt)}</span></p>)}{!auditLogs.length && <Empty title="No audit activity" text="Administrative changes will appear here." />}</div></section></div>
  </>;
}

function Stat({ icon: Icon, label, value, delta }: { icon: typeof Home; label: string; value: string; delta: string }) { return <article className="stat-card"><span><Icon size={19}/></span><p>{label}</p><b>{value}</b><small>{delta}</small></article> }
function PanelHeader({ kicker, title, action, onAction }: { kicker: string; title: string; action?: string; onAction?: () => void }) { return <header className="panel-header"><div><p>{kicker}</p><h2>{title}</h2></div>{action && <button onClick={onAction}>{action} →</button>}</header> }
function Empty({ title, text }: { title: string; text: string }) { return <div className="empty"><LayoutGrid size={26}/><b>{title}</b><p>{text}</p></div> }
function Health({ value, label, good }: { value: string; label: string; good?: boolean }) { return <div><span className={good ? "good" : ""}>{value}</span><p>{label}</p></div> }
function AccessDenied({ onBack }: { onBack: () => void }) { return <div className="access-denied"><span><ShieldCheck size={30}/></span><h2>This area needs a higher role</h2><p>Your permissions are checked on every request, not only in the navigation.</p><button className="primary-btn" onClick={onBack}>Back to dashboard</button></div> }
function PublicityTarget({ memberId, attendance }: { memberId: string; attendance: AttendanceRow[] }) { const done = attendance.filter((record) => record.memberId === memberId && record.status === "present").length; const target = 15; const left = Math.max(0, target - done); return <div className="impact-card"><span><Target size={17} /> Publicity target</span><b>{done} / {target} times done</b><div><i style={{ width: `${Math.min(100, done / target * 100)}%` }} /></div><small>{left ? `${left} more to complete your target` : "Target completed"}</small></div> }
function NotificationPanel({ announcements, onClose }: { announcements: Announcement[]; onClose: () => void }) { return <aside className="notification-panel"><header><div><p>NOTIFICATIONS</p><h3>What’s new</h3></div><button onClick={onClose}><X size={17}/></button></header>{announcements.map((item) => <div key={item.id}><span className="notice-icon"><Megaphone size={16}/></span><p><b>{item.title}</b>{item.body}<small>{formatTimestampDate(item.publishedAt)}</small></p></div>)}{!announcements.length && <Empty title="You’re all caught up" text="Board notifications will appear here." />}</aside> }
function MobileNav({ view, go, role }: { view: string; go: (v: string) => void; role: Role }) { const items = role === "board" ? [{ id: "dashboard", icon: Home, label: "Home" }, { id: "admin", icon: Plus, label: "Create" }, { id: "attendance", icon: ClipboardCheck, label: "Attend" }, { id: "members", icon: Users, label: "Members" }] : [{ id: "dashboard", icon: Home, label: "Home" }, { id: "book", icon: Megaphone, label: "Fill slot" }, { id: "bookings", icon: CalendarDays, label: "My slots" }, role === "associate" ? { id: "members", icon: Users, label: "Members" } : { id: "attendance", icon: ClipboardCheck, label: "Attend" }]; return <nav className="mobile-nav">{items.map((item) => <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => go(item.id)}><item.icon size={19}/><span>{item.label}</span></button>)}</nav> }
const categoryClass = (category: Category) => category === "SP Publicity" ? "sp" : category === "Classroom Publicity" ? "classroom" : "mahe";
const isWithinTwoDayWindow = (date: string, todayDate: string) => {
  if (!todayDate) return true;
  const start = new Date(`${todayDate}T00:00:00+05:30`).getTime();
  const value = new Date(`${date}T00:00:00+05:30`).getTime();
  return Number.isFinite(value) && value >= start && value < start + 2 * 86400000;
};
