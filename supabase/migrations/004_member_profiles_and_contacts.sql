create table if not exists public.member_private_contacts (
  member_id uuid primary key references public.members(id) on delete cascade,
  phone text,
  updated_at timestamptz not null default now()
);

alter table public.member_private_contacts enable row level security;

create policy "members read own private contact" on public.member_private_contacts
for select using (member_id = public.current_member_id());

create policy "board reads private contacts" on public.member_private_contacts
for select using (public.current_member_tier() = 'board');

