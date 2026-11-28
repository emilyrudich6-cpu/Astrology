-- Vertex Point 008: friends (invites, friendships, per-friend permissions) and friend synastry readings.
-- Apply this BEFORE deploying the Friends / Today code. Everything is additive and safe to re-run.

-- One row per friendship, stored once per pair (user_a < user_b). Accepting an invite creates it; ending it deletes it.
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint friendships_ordered check (user_a < user_b),
  constraint friendships_pair unique (user_a, user_b)
);
create index if not exists friendships_b on public.friendships (user_b);

-- What each person allows each friend to do with THEIR chart. Both choices are separate and reversible.
--   compare_allowed: the friend may open a synastry reading with this person's chart
--   share_today:     the friend may see this person's Today card ("You two today"; behind FEATURE_FRIEND_TODAY)
create table if not exists public.friend_settings (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  compare_allowed boolean not null default false,
  share_today boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner_id, friend_id)
);

-- Friend synastry readings: the friend's chart comes from their own profile, never copied into "people".
-- Deleting either account deletes the reading. chart_key identifies both charts + relationship so a reading is reused.
alter table public.readings add column if not exists friend_id uuid references public.profiles(id) on delete cascade;
alter table public.readings add column if not exists relationship text;
alter table public.readings add column if not exists chart_key text;
create index if not exists readings_friend on public.readings (user_id, friend_id) where friend_id is not null;

-- The server reads and writes these with the service role; members can see only rows about themselves.
alter table public.friendships enable row level security;
alter table public.friend_settings enable row level security;
drop policy if exists "own friendships" on public.friendships;
create policy "own friendships" on public.friendships for select using (auth.uid() = user_a or auth.uid() = user_b);
drop policy if exists "own friend settings" on public.friend_settings;
create policy "own friend settings" on public.friend_settings for select using (auth.uid() = owner_id);
