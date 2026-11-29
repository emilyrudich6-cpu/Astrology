-- Vertex Point 010: "Hear your chart as a podcast" ($25 add-on to a completed Synastry chart). 15 spots, enforced here.
-- A spot is held by a 'reserved' order while its checkout is open, becomes 'paid' on payment, and goes back to the pool
-- ('expired') if checkout is abandoned or its time runs out. Repeated payment events never take a second spot.
create table if not exists public.podcast_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reading_id uuid not null references public.readings(id) on delete cascade,
  status text not null default 'reserved' check (status in ('reserved', 'paid', 'expired', 'refunded')),
  phone text not null,
  sms_consent boolean not null default false,          -- agreed to one text when this order's audio is ready
  stripe_session_id text unique,
  reserved_until timestamptz not null default now() + interval '35 minutes',
  audio_url text,                                       -- attached by hand for the first batch
  texted_at timestamptz,                                -- the one audio-ready text, sent once
  created_at timestamptz not null default now()
);
create unique index if not exists podcast_one_open_per_chart on public.podcast_orders (reading_id) where status in ('reserved', 'paid');

alter table public.podcast_orders enable row level security;
drop policy if exists "own podcast orders" on public.podcast_orders;
create policy "own podcast orders" on public.podcast_orders for select using (auth.uid() = user_id);

-- Hold one spot, or return null when all spots are taken. A transaction lock makes concurrent checkouts take turns.
create or replace function public.reserve_podcast_spot(p_user uuid, p_reading uuid, p_phone text, p_limit int)
returns uuid language plpgsql security definer set search_path = public as $$
declare taken int; oid uuid;
begin
  perform pg_advisory_xact_lock(hashtext('podcast_spots'));
  update podcast_orders set status = 'expired' where status = 'reserved' and reserved_until < now();
  select count(*) into taken from podcast_orders where status in ('reserved', 'paid');
  if taken >= p_limit then return null; end if;
  insert into podcast_orders (user_id, reading_id, phone, sms_consent) values (p_user, p_reading, p_phone, true) returning id into oid;
  return oid;
exception when unique_violation then return null; -- this chart already has an open or paid order
end $$;
revoke all on function public.reserve_podcast_spot(uuid, uuid, text, int) from public, anon, authenticated;
