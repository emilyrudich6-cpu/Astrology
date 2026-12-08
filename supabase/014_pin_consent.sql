-- Vertex Point 014: whether friends may pin you to their profile. Default off; you choose it at sign-up or later.
-- Not applied to production yet: apply it in the Supabase SQL editor before this branch is merged.
alter table public.profiles add column if not exists pin_consent text not null default 'off'
  check (pin_consent in ('off', 'friends'));
