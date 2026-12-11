-- Ten-member daily SP slots and secure Board editing for existing slots.
update public.publicity_slots slot
set capacity = 10
from public.publicity_sessions session
where slot.session_id = session.id
  and session.recurrence_key like 'daily-sp-%'
  and slot.cancelled_at is null;

create or replace function public.ensure_daily_sp_slots(days_ahead integer default 1)
returns integer language plpgsql security definer set search_path = public
as $$
declare
  board_actor uuid;
  sp_category uuid;
  local_day date;
  day_offset integer;
  template record;
  session_id uuid;
  starts_at timestamptz;
  ends_at timestamptz;
  created_count integer := 0;
  recurrence text;
begin
  if days_ahead < 0 or days_ahead > 90 then raise exception 'days_ahead must be between 0 and 90'; end if;
  select id into board_actor from public.members where tier = 'board' and active order by approved_at limit 1;
  if board_actor is null then raise exception 'At least one active Board member is required'; end if;
  select id into sp_category from public.publicity_categories where name = 'SP Publicity' and active;
  if sp_category is null then raise exception 'SP Publicity category is missing'; end if;
  local_day := (now() at time zone 'Asia/Kolkata')::date;

  for day_offset in 0..days_ahead loop
    for template in select * from (values
      (1, time '18:30', time '19:30'),
      (2, time '19:30', time '20:30'),
      (3, time '20:30', time '21:30')
    ) as daily(slot_number, start_time, end_time)
    loop
      starts_at := (local_day + day_offset + template.start_time) at time zone 'Asia/Kolkata';
      ends_at := (local_day + day_offset + template.end_time) at time zone 'Asia/Kolkata';
      if starts_at <= now() + interval '15 minutes' then continue; end if;
      recurrence := 'daily-sp-' || to_char(local_day + day_offset, 'YYYY-MM-DD') || '-' || template.slot_number;
      insert into public.publicity_sessions(category_id, title, location, status, fill_opens_at, fill_closes_at, cancellation_closes_at, created_by, recurrence_key)
      values(sp_category, 'Daily SP Publicity · Slot ' || template.slot_number, 'Student Plaza', 'published', now(), starts_at - interval '15 minutes', starts_at - interval '15 minutes', board_actor, recurrence)
      on conflict (recurrence_key) where recurrence_key is not null do nothing
      returning id into session_id;
      if session_id is not null then
        insert into public.publicity_slots(session_id, starts_at, ends_at, capacity)
        values(session_id, starts_at, ends_at, 10);
        created_count := created_count + 1;
      end if;
      session_id := null;
    end loop;
  end loop;
  return created_count;
end $$;

create or replace function public.update_publicity_slot(
  target_slot uuid,
  category_name text,
  slot_title text,
  slot_date date,
  start_time time,
  end_time time,
  slot_location text,
  max_members integer
) returns public.publicity_slots
language plpgsql security definer set search_path = public
as $$
declare
  actor uuid := public.current_member_id();
  target public.publicity_slots;
  target_category_id uuid;
  new_starts_at timestamptz := (slot_date + start_time) at time zone 'Asia/Kolkata';
  new_ends_at timestamptz := (slot_date + end_time) at time zone 'Asia/Kolkata';
  filled_count integer;
begin
  if public.current_member_tier() <> 'board' then raise exception 'Board access required'; end if;
  select * into target from public.publicity_slots where id = target_slot for update;
  if target.id is null then raise exception 'Publicity slot not found'; end if;
  if target.cancelled_at is not null then raise exception 'Cancelled slots cannot be edited'; end if;
  if new_starts_at <= now() + interval '15 minutes' or new_ends_at <= new_starts_at then raise exception 'Choose a valid time range at least 15 minutes in the future'; end if;
  if max_members < 1 or max_members > 500 then raise exception 'Capacity must be between 1 and 500'; end if;
  select count(*) into filled_count from public.slot_fillings where slot_id = target_slot and active;
  if max_members < filled_count then raise exception 'Capacity cannot be lower than the existing filled-member count'; end if;
  select id into target_category_id from public.publicity_categories where name = category_name and active;
  if target_category_id is null then raise exception 'Unknown publicity category'; end if;
  if nullif(trim(slot_location), '') is null then raise exception 'Location is required'; end if;

  update public.publicity_sessions set
    category_id = target_category_id,
    title = coalesce(nullif(trim(slot_title), ''), category_name),
    location = trim(slot_location),
    fill_closes_at = new_starts_at - interval '15 minutes',
    cancellation_closes_at = new_starts_at - interval '15 minutes',
    updated_at = now()
  where id = target.session_id;

  update public.publicity_slots set starts_at = new_starts_at,
    ends_at = new_ends_at, capacity = max_members
  where id = target_slot returning * into target;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, after_data)
  values(actor, 'publicity_slot_updated', 'publicity_slot', target_slot, to_jsonb(target));
  return target;
end $$;

revoke all on function public.update_publicity_slot(uuid, text, text, date, time, time, text, integer) from public;
grant execute on function public.update_publicity_slot(uuid, text, text, date, time, time, text, integer) to authenticated;
