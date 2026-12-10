-- Board members supplied for production access on 11 December 2026.
-- Safe to run repeatedly; existing accounts are updated rather than duplicated.
insert into public.departments(name) values ('Board')
on conflict(name) do update set active = true;

insert into public.members(email, full_name, department_id, tier, active)
values
  ('vyadaditya@gmail.com', 'Aditya Vyas', (select id from public.departments where name = 'Board'), 'board', true),
  ('divyasai1237@gmail.com', 'Divya Sai', (select id from public.departments where name = 'Board'), 'board', true),
  ('drishtich1308@gmail.com', 'Drishti', (select id from public.departments where name = 'Board'), 'board', true),
  ('ishansonkule@gmail.com', 'Ishan Sonkule', (select id from public.departments where name = 'Board'), 'board', true),
  ('nagpalnikunj16@gmail.com', 'Nikunj Nagpal', (select id from public.departments where name = 'Board'), 'board', true),
  ('pratham.pg04@gmail.com', 'Pratham', (select id from public.departments where name = 'Board'), 'board', true),
  ('raiyaan.apps@gmail.com', 'Raiyaan', (select id from public.departments where name = 'Board'), 'board', true),
  ('sarahgupta2005@gmail.com', 'Sarah', (select id from public.departments where name = 'Board'), 'board', true),
  ('siddharthpareek21@gmail.com', 'Siddharth Pareek', (select id from public.departments where name = 'Board'), 'board', true),
  ('vedikasingh0611@gmail.com', 'Vedika Singh', (select id from public.departments where name = 'Board'), 'board', true),
  ('y.khanumar701@gmail.com', 'Yusuf', (select id from public.departments where name = 'Board'), 'board', true)
on conflict ((lower(email))) do update set
  full_name = excluded.full_name,
  department_id = excluded.department_id,
  tier = excluded.tier,
  active = true,
  updated_at = now();
