-- Vertex Point 011: natal context in Full Synastry.
-- 1. A separate, opt-in permission: may this friend's Synastry with me use my natal chart context (chart ruler,
--    planets on angles, natal patterns)? Off by default, apart from compare_allowed, and reversible at any time.
alter table public.friend_settings add column if not exists natal_context_allowed boolean not null default false;

-- 2. Refreshing a saved Synastry's interpretation: which context version it was written with, and a short claim so
--    two refresh requests can't both start writing. The report itself stays readable throughout.
alter table public.readings add column if not exists context_key text;
alter table public.readings add column if not exists refresh_started_at timestamptz;
