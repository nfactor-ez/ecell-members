-- Maintain only today and tomorrow as the rolling automatic schedule.
-- Existing future records remain preserved but the application hides them until
-- they enter the two-day window.
do $$
declare existing_job bigint;
begin
  select jobid into existing_job from cron.job where jobname = 'ecell-daily-sp-slots';
  if existing_job is not null then perform cron.unschedule(existing_job); end if;
  perform cron.schedule('ecell-daily-sp-slots', '35 18 * * *', 'select public.ensure_daily_sp_slots(1);');
end $$;

select public.ensure_daily_sp_slots(1);
