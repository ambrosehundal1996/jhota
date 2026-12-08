-- Optional daily calorie target. Null means the person has not set one.
alter table public.protein_tracker_profiles
  add column if not exists calorie_goal integer
  check (calorie_goal is null or (calorie_goal > 0 and calorie_goal <= 20000));
