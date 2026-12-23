-- Cached personalized nutrition insights. One Overview insight per user per local calendar day.
-- The API writes with the service role after authenticating the caller. Clients may read their own rows.

create table if not exists public.nutrition_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  insight_date date not null,
  category text,
  headline text not null default '',
  message text not null default '',
  evidence jsonb not null default '[]'::jsonb,
  action_type text,
  tracking_mode text not null check (tracking_mode in ('protein', 'protein_calories')),
  insight_surface text not null default 'overview',
  status text not null check (status in ('success', 'insufficient_data', 'fallback')),
  generated_at timestamptz not null default now(),
  data_version text not null,
  constraint nutrition_insights_one_per_day unique (user_id, insight_date, insight_surface)
);

create index if not exists nutrition_insights_user_generated_idx
  on public.nutrition_insights (user_id, generated_at desc);

alter table public.nutrition_insights enable row level security;

create policy "own nutrition insights read"
  on public.nutrition_insights
  for select
  to authenticated
  using (user_id = auth.uid());
