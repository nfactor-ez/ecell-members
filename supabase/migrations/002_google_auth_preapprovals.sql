-- Initial real Google-auth preapprovals. Safe to run repeatedly.
-- Roles and departments remain controlled by Board/database administrators.
insert into public.departments(name) values ('Board'), ('Technical')
on conflict(name) do update set active = true;

insert into public.members(email, full_name, department_id, tier, active)
values
  ('sarthakchaddha1096@gmail.com', 'Sarthak Chaddha', (select id from public.departments where name = 'Board'), 'board', true),
  ('vedikasingh0611@gmail.com', 'Vedika Singh', (select id from public.departments where name = 'Board'), 'board', true),
  ('ecellmit.techdept@gmail.com', 'E-Cell MIT Technical Department', (select id from public.departments where name = 'Technical'), 'executive', true)
on conflict ((lower(email))) do update set
  full_name = excluded.full_name,
  department_id = excluded.department_id,
  tier = excluded.tier,
  active = true,
  updated_at = now();

-- Require the authenticated Supabase identity to have a verified Google identity.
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

  update public.members
  set auth_user_id = auth.uid(), linked_at = coalesce(linked_at, now()),
      avatar_url = coalesce(avatar_url, google_avatar), updated_at = now()
  where lower(email) = verified_email
    and active
    and (auth_user_id is null or auth_user_id = auth.uid())
  returning * into result;

  if result.id is null then raise exception 'This Google account is not preapproved'; end if;
  return result;
end $$;

revoke all on function public.link_preapproved_member() from public;
grant execute on function public.link_preapproved_member() to authenticated;

