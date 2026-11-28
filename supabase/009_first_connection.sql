-- Vertex Point 009: First Connection · Free. One saved reveal per account (a guest's reveal is carried into the
-- account at signup). Stores the result only: names, the contact and its interpretation, never birth details.
create table if not exists public.first_reveals (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  person_id uuid references public.people(id) on delete set null, -- the other chart, saved privately to the account
  relationship text,
  result jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.first_reveals enable row level security;
drop policy if exists "own reveal" on public.first_reveals;
create policy "own reveal" on public.first_reveals for select using (auth.uid() = user_id);
