-- Access groups decide who sees the paywall. Managed from /dev/access (service role only);
-- the app may read its own group but never change it.

create table public.access_groups (
  id text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(name) between 1 and 60),
  show_paywall boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger access_groups_updated_at before update on public.access_groups
  for each row execute function public.set_updated_at();

insert into public.access_groups (id, name, show_paywall) values
  ('free', 'Free access', false),
  ('paywall', 'Sees paywall', true)
on conflict (id) do nothing;

create table public.user_access_groups (
  user_id uuid primary key references auth.users (id) on delete cascade,
  group_id text not null default 'paywall' references public.access_groups (id) on update cascade,
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index user_access_groups_group_idx on public.user_access_groups (group_id);
create trigger user_access_groups_updated_at before update on public.user_access_groups
  for each row execute function public.set_updated_at();

alter table public.access_groups enable row level security;
alter table public.user_access_groups enable row level security;

create policy "read access groups" on public.access_groups
  for select to authenticated using (true);

create policy "read own access group" on public.user_access_groups
  for select to authenticated using (user_id = auth.uid());

-- New accounts (including anonymous installs) start in the paywall group.
create or replace function public.assign_default_access_group()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_access_groups (user_id, group_id)
  values (new.id, 'paywall')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created_access_group
  after insert on auth.users
  for each row execute function public.assign_default_access_group();

-- Everyone who used the app before the paywall existed keeps free access.
insert into public.user_access_groups (user_id, group_id, note)
select u.id, 'free', 'Joined before paywall launch'
from auth.users u
on conflict (user_id) do nothing;

-- Admin listing for /dev/access. Reads auth.users, so it must never be exposed to app clients.
create view public.admin_user_access as
select
  u.id as user_id,
  u.email,
  coalesce(u.is_anonymous, false) as is_anonymous,
  u.created_at as signed_up_at,
  u.last_sign_in_at,
  p.display_name,
  coalesce(p.onboarding_complete, false) as onboarding_complete,
  coalesce(g.group_id, 'paywall') as group_id,
  coalesce(ag.show_paywall, true) as show_paywall,
  g.note,
  g.updated_at as group_updated_at,
  coalesce(s.is_active, false) as subscription_active,
  s.period_type as subscription_period,
  s.expires_at as subscription_expires_at
from auth.users u
left join public.user_access_groups g on g.user_id = u.id
left join public.access_groups ag on ag.id = coalesce(g.group_id, 'paywall')
left join public.protein_tracker_profiles p on p.id = u.id
left join public.subscription_status s on s.user_id = u.id;

revoke all on public.admin_user_access from public, anon, authenticated;
grant select on public.admin_user_access to service_role;
