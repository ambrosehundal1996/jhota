-- Optional calorie display. Off by default; protein stays the primary metric.
alter table public.protein_tracker_profiles
  add column if not exists show_calories boolean not null default false;
