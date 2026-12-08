-- Optional weekly adaptive protein range. Off by default.
alter table public.protein_tracker_profiles
  add column if not exists adaptive_range boolean not null default false;
