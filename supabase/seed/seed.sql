insert into public.departments(name) values
  ('Technical'), ('Public Relations'), ('Management'), ('Design'), ('Research'), ('Operations');

insert into public.publicity_categories(name, slug, description) values
  ('SP Publicity', 'sp-publicity', 'Student Plaza outreach'),
  ('Classroom Publicity', 'classroom-publicity', 'Classroom campaign visits'),
  ('MAHE Publicity', 'mahe-publicity', 'Cross-institution MAHE outreach');

-- Fictional preapproved accounts only. Replace or bulk-import through the Board console.
insert into public.members(email, full_name, department_id, tier)
select 'aarav@example.com', 'Aarav Mehta', id, 'executive' from public.departments where name = 'Technical';
insert into public.members(email, full_name, department_id, tier)
select 'diya@example.com', 'Diya Nair', id, 'associate' from public.departments where name = 'Public Relations';
insert into public.members(email, full_name, department_id, tier)
select 'kabir@example.com', 'Kabir Rao', id, 'board' from public.departments where name = 'Management';
