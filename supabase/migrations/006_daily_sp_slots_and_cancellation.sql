-- Rolling daily SP schedule plus Board cancellation controls.
alter table public.publicity_sessions add column if not exists recurrence_key text;
create unique index if not exists publicity_sessions_recurrence_key_unique
  on public.publicity_sessions(recurrence_key) where recurrence_key is not null;

create or replace function public.ensure_daily_sp_slots(days_ahead integer default 30)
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
    for template in
      select * from (values
        (1, time '18:30', time '19:30'),
        (2, time '19:30', time '20:30'),
        (3, time '20:30', time '21:30')
      ) as daily(slot_number, start_time, end_time)
    loop
      starts_at := (local_day + day_offset + template.start_time) at time zone 'Asia/Kolkata';
      ends_at := (local_day + day_offset + template.end_time) at time zone 'Asia/Kolkata';
      if starts_at <= now() + interval '15 minutes' then continue; end if;
      recurrence := 'daily-sp-' || to_char(local_day + day_offset, 'YYYY-MM-DD') || '-' || template.slot_number;

      insert into public.publicity_sessions(
        category_id, title, location, status, fill_opens_at, fill_closes_at,
        cancellation_closes_at, created_by, recurrence_key
      ) values (
        sp_category, 'Daily SP Publicity · Slot ' || template.slot_number,
        'Student Plaza', 'published', now(), starts_at - interval '15 minutes',
        starts_at - interval '15 minutes', board_actor, recurrence
      )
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

create or replace function public.cancel_publicity_slot(target_slot uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare
  actor uuid := public.current_member_id();
  target_session uuid;
begin
  if public.current_member_tier() <> 'board' then raise exception 'Board access required'; end if;
  select session_id into target_session from public.publicity_slots where id = target_slot for update;
  if target_session is null then raise exception 'Publicity slot not found'; end if;
  if exists(select 1 from public.publicity_slots where id = target_slot and cancelled_at is not null) then
    raise exception 'Publicity slot is already cancelled';
  end if;
  update public.publicity_slots set cancelled_at = now() where id = target_slot;
  if not exists(select 1 from public.publicity_slots where session_id = target_session and cancelled_at is null) then
    update public.publicity_sessions set status = 'cancelled', updated_at = now() where id = target_session;
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id)
  values(actor, 'publicity_slot_cancelled', 'publicity_slot', target_slot);
end $$;

revoke all on function public.ensure_daily_sp_slots(integer) from public;
revoke all on function public.cancel_publicity_slot(uuid) from public;
grant execute on function public.cancel_publicity_slot(uuid) to authenticated;

select public.ensure_daily_sp_slots(30);

create extension if not exists pg_cron;
do $$
declare existing_job bigint;
begin
  select jobid into existing_job from cron.job where jobname = 'ecell-daily-sp-slots';
  if existing_job is not null then perform cron.unschedule(existing_job); end if;
  perform cron.schedule('ecell-daily-sp-slots', '35 18 * * *', 'select public.ensure_daily_sp_slots(30);');
end $$;
