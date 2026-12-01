-- BisiGo Supabase Schema & Row Level Security (RLS)
-- Paste and run once in Supabase Dashboard -> SQL Editor.

create table if not exists public.learner_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Sahabat BISINDO',
  language text not null default 'id' check (language in ('id', 'en')),
  theme text not null default 'light' check (theme in ('light', 'dark')),
  streak integer not null default 0 check (streak >= 0),
  last_completed_date text check (last_completed_date is null or last_completed_date ~ '^\d{4}-\d{2}-\d{2}$'),
  completed_dates text[] not null default '{}',
  xp integer not null default 0 check (xp >= 0),
  daily_xp integer not null default 0 check (daily_xp >= 0),
  daily_xp_date text check (daily_xp_date is null or daily_xp_date ~ '^\d{4}-\d{2}-\d{2}$'),
  current_combo integer not null default 0 check (current_combo >= 0),
  best_combo integer not null default 0 check (best_combo >= 0 and best_combo >= current_combo),
  perfect_lessons integer not null default 0 check (perfect_lessons >= 0),
  unlocked_levels text[] not null default array['1.1', '2.1', '3.1', '4.1'],
  completed_levels text[] not null default '{}',
  character_mastery jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Keep updated_at current on every update
create or replace function public.set_learner_progress_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_learner_progress_updated_at on public.learner_progress;
create trigger trg_learner_progress_updated_at
before update on public.learner_progress
for each row execute function public.set_learner_progress_updated_at();

-- Auto-create an empty progress row whenever a new user signs up
create or replace function public.handle_new_bisigo_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.learner_progress (user_id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Sahabat BISINDO'
    )
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_bisigo on auth.users;
create trigger on_auth_user_created_bisigo
after insert on auth.users
for each row execute function public.handle_new_bisigo_user();

-- Row Level Security: each learner can only read/write their own row
alter table public.learner_progress enable row level security;

drop policy if exists "Users read own progress" on public.learner_progress;
create policy "Users read own progress"
  on public.learner_progress
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users insert own progress" on public.learner_progress;
create policy "Users insert own progress"
  on public.learner_progress
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users update own progress" on public.learner_progress;
create policy "Users update own progress"
  on public.learner_progress
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own progress" on public.learner_progress;
create policy "Users delete own progress"
  on public.learner_progress
  for delete
  using (auth.uid() = user_id);
