-- E-Cell MIT Member Operations — PostgreSQL/Supabase schema
create extension if not exists pgcrypto;
create type public.member_tier as enum ('associate', 'executive', 'board');
create type public.session_status as enum ('draft', 'published', 'ongoing', 'completed', 'cancelled');
create type public.attendance_status as enum ('pending', 'present', 'absent', 'excused');

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true
);

-- Preapproved member record is deliberately separate from auth.users.
create table public.members (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  email text not null,
  full_name text not null,
  department_id uuid references public.departments(id),
  tier public.member_tier not null default 'associate',
  team text,
  avatar_url text,
  linkedin_url text,
  active boolean not null default true,
  approved_at timestamptz not null default now(),
  linked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint members_email_normalized check (email = lower(trim(email)))
);
create unique index members_email_unique on public.members (lower(email));
create index members_tier_idx on public.members(tier) where active;
create index members_department_idx on public.members(department_id) where active;

create table public.publicity_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.publicity_sessions (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.publicity_categories(id),
  title text not null,
  description text,
  location text not null,
  reporting_instructions text,
  status public.session_status not null default 'draft',
  fill_opens_at timestamptz not null,
  fill_closes_at timestamptz not null,
  cancellation_closes_at timestamptz,
  created_by uuid not null references public.members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_fill_window check (fill_closes_at > fill_opens_at)
);

create table public.publicity_slots (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.publicity_sessions(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity integer not null check (capacity > 0 and capacity <= 500),
  cancelled_at timestamptz,
  attendance_finalized_at timestamptz,
  attendance_finalized_by uuid references public.members(id),
  created_at timestamptz not null default now(),
  constraint valid_slot_time check (ends_at > starts_at)
);
create index publicity_slots_time_idx on public.publicity_slots(starts_at, ends_at);
create index publicity_slots_session_idx on public.publicity_slots(session_id);

create table public.session_coordinators (
  session_id uuid not null references public.publicity_sessions(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  primary key (session_id, member_id)
);

create table public.slot_fillings (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references public.publicity_slots(id),
  member_id uuid not null references public.members(id),
  active boolean not null default true,
  filled_at timestamptz not null default now(),
  released_at timestamptz,
  released_by uuid references public.members(id),
  created_at timestamptz not null default now()
);
create unique index one_active_filling_per_member_slot on public.slot_fillings(slot_id, member_id) where active;
create index active_fillings_by_member on public.slot_fillings(member_id) where active;
create index active_fillings_by_slot on public.slot_fillings(slot_id) where active;

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references public.publicity_slots(id),
  member_id uuid not null references public.members(id),
  status public.attendance_status not null default 'pending',
  remarks text,
  marked_by uuid references public.members(id),
  marked_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(slot_id, member_id)
);

create table public.attendance_history (
  id bigint generated always as identity primary key,
  attendance_id uuid not null references public.attendance_records(id),
  old_status public.attendance_status,
  new_status public.attendance_status not null,
  changed_by uuid not null references public.members(id),
  remarks text,
  changed_at timestamptz not null default now()
);

-- Publicity is measured by verified occurrences, never by hours.
create view public.member_publicity_counts with (security_invoker = true) as
select a.member_id, c.id as category_id, c.name as category_name, count(*)::integer as times_done
from public.attendance_records a
join public.publicity_slots s on s.id = a.slot_id
join public.publicity_sessions p on p.id = s.session_id
join public.publicity_categories c on c.id = p.category_id
where a.status = 'present'
group by a.member_id, c.id, c.name;

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience_tier public.member_tier,
  published_by uuid not null references public.members(id),
  published_at timestamptz not null default now(),
  expires_at timestamptz
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.members(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);

create or replace function public.current_member_id() returns uuid
language sql stable security definer set search_path = public
as $$ select id from public.members where auth_user_id = auth.uid() and active limit 1 $$;

create or replace function public.current_member_tier() returns public.member_tier
language sql stable security definer set search_path = public
as $$ select tier from public.members where auth_user_id = auth.uid() and active limit 1 $$;

-- Runs after Google OAuth. Only a preapproved, active, verified email can link.
create or replace function public.link_preapproved_member() returns public.members
language plpgsql security definer set search_path = public, auth
as $$
declare result public.members;
declare verified_email text;
declare google_avatar text;
declare is_google boolean;
begin
  select lower(u.email), nullif(u.raw_user_meta_data ->> 'avatar_url', ''),
    exists(select 1 from auth.identities i where i.user_id = u.id and i.provider = 'google')
  into verified_email, google_avatar, is_google
  from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if verified_email is null or not coalesce(is_google, false) then
    raise exception 'A verified Google identity is required';
  end if;
  update public.members set auth_user_id = auth.uid(), linked_at = coalesce(linked_at, now()),
    avatar_url = coalesce(avatar_url, google_avatar), updated_at = now()
  where lower(email) = verified_email and active and (auth_user_id is null or auth_user_id = auth.uid())
  returning * into result;
  if result.id is null then raise exception 'This Google account is not preapproved'; end if;
  return result;
end $$;

-- Capacity and conflict checks are inside the same transaction. The slot row is
-- locked, and the per-member advisory lock serializes simultaneous fill attempts.
create or replace function public.fill_publicity_slot(target_slot uuid) returns public.slot_fillings
language plpgsql security definer set search_path = public
as $$
declare actor uuid := public.current_member_id();
declare target public.publicity_slots;
declare parent public.publicity_sessions;
declare result public.slot_fillings;
declare fill_count integer;
begin
  if actor is null then raise exception 'Approved member access required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 0));
  select * into target from public.publicity_slots where id = target_slot for update;
  if target.id is null or target.cancelled_at is not null then raise exception 'Publicity slot is unavailable'; end if;
  select * into parent from public.publicity_sessions where id = target.session_id;
  if parent.status <> 'published' then raise exception 'Publicity session is not published'; end if;
  if now() < parent.fill_opens_at or now() > parent.fill_closes_at then raise exception 'Slot filling window is closed'; end if;
  if exists(select 1 from public.slot_fillings where slot_id = target_slot and member_id = actor and active) then
    raise exception 'You have already filled this slot';
  end if;
  select count(*) into fill_count from public.slot_fillings where slot_id = target_slot and active;
  if fill_count >= target.capacity then raise exception 'This publicity slot is full'; end if;
  if exists(
    select 1 from public.slot_fillings f join public.publicity_slots s on s.id = f.slot_id
    where f.member_id = actor and f.active and s.cancelled_at is null
      and tstzrange(s.starts_at, s.ends_at, '[)') && tstzrange(target.starts_at, target.ends_at, '[)')
  ) then raise exception 'This publicity slot overlaps another filled slot'; end if;
  insert into public.slot_fillings(slot_id, member_id) values(target_slot, actor) returning * into result;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, after_data)
  values(actor, 'publicity_slot_filled', 'slot_filling', result.id, to_jsonb(result));
  return result;
end $$;

create or replace function public.release_publicity_slot(target_slot uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare actor uuid := public.current_member_id();
begin
  update public.slot_fillings set active = false, released_at = now(), released_by = actor
  where slot_id = target_slot and member_id = actor and active;
  if not found then raise exception 'No active filled slot found'; end if;
end $$;

-- Executives may mark Associates only. Board may mark Executives only.
create or replace function public.mark_attendance(target_slot uuid, target_member uuid, new_status public.attendance_status, note text default null)
returns public.attendance_records language plpgsql security definer set search_path = public
as $$
declare actor uuid := public.current_member_id();
declare actor_tier public.member_tier := public.current_member_tier();
declare subject_tier public.member_tier;
declare result public.attendance_records;
declare old public.attendance_status;
begin
  select tier into subject_tier from public.members where id = target_member and active;
  if actor = target_member then raise exception 'Members cannot mark their own attendance'; end if;
  if actor_tier = 'associate'
    or (actor_tier = 'executive' and subject_tier <> 'associate')
    or (actor_tier = 'board' and subject_tier <> 'executive') then
    raise exception 'You are not authorized to mark this member';
  end if;
  if actor_tier = 'executive' and not exists(
    select 1 from public.publicity_slots s join public.session_coordinators c on c.session_id = s.session_id
    where s.id = target_slot and c.member_id = actor
  ) then raise exception 'You are not a coordinator for this session'; end if;
  if not exists(select 1 from public.slot_fillings where slot_id = target_slot and member_id = target_member and active) then
    raise exception 'Attendance can only be marked for a member who filled this slot';
  end if;
  select status into old from public.attendance_records where slot_id = target_slot and member_id = target_member;
  if exists(select 1 from public.publicity_slots where id = target_slot and attendance_finalized_at is not null)
    and not (old = 'absent' and new_status = 'excused') then
    raise exception 'Closed attendance is final; an absent member can only be changed to excused';
  end if;
  insert into public.attendance_records(slot_id, member_id, status, remarks, marked_by, marked_at)
  values(target_slot, target_member, new_status, note, actor, now())
  on conflict(slot_id, member_id) do update set status = excluded.status, remarks = excluded.remarks,
    marked_by = actor, marked_at = now(), updated_at = now() returning * into result;
  insert into public.attendance_history(attendance_id, old_status, new_status, changed_by, remarks)
  values(result.id, old, new_status, actor, note);
  return result;
end $$;

-- Closing attendance atomically turns every still-unmarked filled member absent.
-- This prevents a no-show from later being changed back to present.
create or replace function public.finalize_slot_attendance(target_slot uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare actor uuid := public.current_member_id();
declare actor_tier public.member_tier := public.current_member_tier();
declare target_session uuid;
declare row_record record;
begin
  if actor_tier = 'associate' then raise exception 'Senior member access required'; end if;
  select session_id into target_session from public.publicity_slots where id = target_slot for update;
  if target_session is null then raise exception 'Publicity slot not found'; end if;
  if actor_tier = 'executive' and not exists(
    select 1 from public.session_coordinators where session_id = target_session and member_id = actor
  ) then raise exception 'You are not a coordinator for this publicity slot'; end if;
  if exists(select 1 from public.publicity_slots where id = target_slot and attendance_finalized_at is not null) then
    raise exception 'Attendance is already closed';
  end if;

  for row_record in
    select f.member_id from public.slot_fillings f
    join public.members m on m.id = f.member_id
    where f.slot_id = target_slot and f.active
      and ((actor_tier = 'board' and m.tier = 'executive')
        or (actor_tier = 'executive' and m.tier = 'associate'))
  loop
    insert into public.attendance_records(slot_id, member_id, status, marked_by, marked_at)
    values(target_slot, row_record.member_id, 'absent', actor, now())
    on conflict(slot_id, member_id) do update
      set status = case when attendance_records.status = 'pending' then 'absent' else attendance_records.status end,
          marked_by = actor, marked_at = now(), updated_at = now();
  end loop;

  update public.publicity_slots set attendance_finalized_at = now(), attendance_finalized_by = actor
  where id = target_slot;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id)
  values(actor, 'attendance_finalized', 'publicity_slot', target_slot);
end $$;

alter table public.members enable row level security;
alter table public.departments enable row level security;
alter table public.publicity_categories enable row level security;
alter table public.publicity_sessions enable row level security;
alter table public.publicity_slots enable row level security;
alter table public.slot_fillings enable row level security;
alter table public.attendance_records enable row level security;
alter table public.attendance_history enable row level security;
alter table public.announcements enable row level security;
alter table public.audit_logs enable row level security;

create policy "approved members read directory" on public.members for select using (public.current_member_id() is not null);
create policy "approved members read departments" on public.departments for select using (public.current_member_id() is not null);
create policy "approved members read categories" on public.publicity_categories for select using (public.current_member_id() is not null);
create policy "approved members read published sessions" on public.publicity_sessions for select using (status <> 'draft' and public.current_member_id() is not null);
create policy "approved members read slots" on public.publicity_slots for select using (public.current_member_id() is not null);
create policy "members read active fillings" on public.slot_fillings for select using (public.current_member_id() is not null);
create policy "own or management attendance" on public.attendance_records for select using (
  member_id = public.current_member_id()
  or (
    public.current_member_tier() = 'executive'
    and exists(select 1 from public.members subject where subject.id = member_id and subject.tier = 'associate')
  )
  or (
    public.current_member_tier() = 'board'
    and exists(select 1 from public.members subject where subject.id = member_id and subject.tier = 'executive')
  )
);
create policy "board reads audit" on public.audit_logs for select using (public.current_member_tier() = 'board');
create policy "members read announcements" on public.announcements for select using (public.current_member_id() is not null);

revoke all on function public.fill_publicity_slot(uuid) from public;
revoke all on function public.release_publicity_slot(uuid) from public;
revoke all on function public.mark_attendance(uuid, uuid, public.attendance_status, text) from public;
revoke all on function public.finalize_slot_attendance(uuid) from public;
revoke all on function public.link_preapproved_member() from public;
grant execute on function public.fill_publicity_slot(uuid) to authenticated;
grant execute on function public.release_publicity_slot(uuid) to authenticated;
grant execute on function public.mark_attendance(uuid, uuid, public.attendance_status, text) to authenticated;
grant execute on function public.finalize_slot_attendance(uuid) to authenticated;
grant execute on function public.link_preapproved_member() to authenticated;
