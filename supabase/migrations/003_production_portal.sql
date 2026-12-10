insert into public.publicity_categories(name, slug, description)
values
  ('SP Publicity', 'sp-publicity', 'Publicity activities at Student Plaza and approved SP locations.'),
  ('Classroom Publicity', 'classroom-publicity', 'Publicity conducted in approved classrooms.'),
  ('MAHE Publicity', 'mahe-publicity', 'Publicity conducted across MAHE institutions and campus locations.')
on conflict (slug) do update set name = excluded.name, description = excluded.description, active = true;

create or replace function public.create_publicity_slot(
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
  category_id uuid;
  session_id uuid;
  result public.publicity_slots;
  starts_at timestamptz := (slot_date + start_time) at time zone 'Asia/Kolkata';
  ends_at timestamptz := (slot_date + end_time) at time zone 'Asia/Kolkata';
begin
  if public.current_member_tier() <> 'board' then raise exception 'Board access required'; end if;
  if actor is null then raise exception 'Approved member access required'; end if;
  if starts_at <= now() + interval '15 minutes' or ends_at <= starts_at then raise exception 'Choose a valid time range at least 15 minutes in the future'; end if;
  if max_members < 1 or max_members > 500 then raise exception 'Capacity must be between 1 and 500'; end if;
  if nullif(trim(slot_location), '') is null then raise exception 'Location is required'; end if;
  select id into category_id from public.publicity_categories where name = category_name and active;
  if category_id is null then raise exception 'Unknown publicity category'; end if;

  insert into public.publicity_sessions(category_id, title, location, status, fill_opens_at, fill_closes_at, cancellation_closes_at, created_by)
  values(category_id, coalesce(nullif(trim(slot_title), ''), category_name), trim(slot_location), 'published', now(), starts_at - interval '15 minutes', starts_at - interval '15 minutes', actor)
  returning id into session_id;

  insert into public.publicity_slots(session_id, starts_at, ends_at, capacity)
  values(session_id, starts_at, ends_at, max_members)
  returning * into result;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, after_data)
  values(actor, 'publicity_slot_created', 'publicity_slot', result.id, to_jsonb(result));
  return result;
end $$;

revoke all on function public.create_publicity_slot(text, text, date, time, time, text, integer) from public;
grant execute on function public.create_publicity_slot(text, text, date, time, time, text, integer) to authenticated;
