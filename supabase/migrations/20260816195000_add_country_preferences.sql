-- Search v3 country preference. Safe, additive migration; intentionally not applied by Preview deployment.
alter table public.profiles
  add column if not exists country_code text,
  add column if not exists country_initialized_at timestamptz,
  add column if not exists language_initialized_at timestamptz;

alter table public.profiles
  drop constraint if exists profiles_country_code_check;

alter table public.profiles
  add constraint profiles_country_code_check
  check (country_code is null or country_code ~ '^[A-Z]{2}$');

-- Mark existing language preferences as established without changing app_language.
-- This prevents a later country selection from auto-changing an existing user's UI language.
update public.profiles
set language_initialized_at = coalesce(language_initialized_at, created_at)
where language_initialized_at is null;
