-- Vertex Point 013: My Charts by person. Each viewer's own pin / hide choices for the people they've compared with.
-- person_key is a stable id, never a name: "person:<saved chart id>" or "friend:<their account id>", so two people
-- with the same display name stay separate. Hiding only tidies the dashboard: no chart, note or purchase is removed.
create table if not exists public.chart_prefs (
  user_id uuid not null references public.profiles(id) on delete cascade,
  person_key text not null check (person_key ~ '^(person|friend):[0-9a-f-]{36}$'),
  pinned boolean not null default false,
  pinned_at timestamptz,
  hidden boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, person_key)
);
alter table public.chart_prefs enable row level security;
drop policy if exists "own chart prefs" on public.chart_prefs;
create policy "own chart prefs" on public.chart_prefs for select using (auth.uid() = user_id);
