-- Vertex Point 012: a private journal inside a saved Full Synastry.
-- Notes and the reflection belong to the reading's author only. The other person (a friend on Vertex Point or a saved
-- chart) never sees them, and they're never part of a share. The report body itself is never changed by the journal.
create table if not exists public.synastry_notes (
  id uuid primary key default gen_random_uuid(),
  reading_id uuid not null references public.readings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  happened_on date not null,
  body text not null check (char_length(body) between 1 and 2000),
  revision int not null default 1,       -- goes up on every edit, so an old reflection can't stand for a changed note
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists synastry_notes_by_reading on public.synastry_notes (reading_id, user_id, happened_on desc);
alter table public.synastry_notes enable row level security;
drop policy if exists "own synastry notes" on public.synastry_notes;
create policy "own synastry notes" on public.synastry_notes for select using (auth.uid() = user_id);

-- One reflection per author per reading: "What your notes bring into focus". input_key = author + report version +
-- the included notes' ids and revisions; text_key is the input it was written from (shown only while they match).
create table if not exists public.synastry_reflections (
  reading_id uuid not null references public.readings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'idle' check (status in ('idle', 'pending', 'ready', 'failed')),
  input_key text,
  started_at timestamptz,
  text jsonb,
  text_key text,
  notes_used jsonb,                       -- [{ id, revision }] behind text, so editing or deleting one clears it
  updated_at timestamptz not null default now(),
  primary key (reading_id, user_id)
);
alter table public.synastry_reflections enable row level security;
drop policy if exists "own synastry reflections" on public.synastry_reflections;
create policy "own synastry reflections" on public.synastry_reflections for select using (auth.uid() = user_id);
