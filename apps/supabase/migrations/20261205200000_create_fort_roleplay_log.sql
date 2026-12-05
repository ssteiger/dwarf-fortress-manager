-- The player's role play log for one fortress: scenes played, what the
-- dwarves said, and what happened in the player's own telling.
create table if not exists public.fort_roleplay_log (
  id serial not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The fortress as the chronicle keys it: "save_dir:site_id".
  fort_key text not null,
  -- The game date the entry was written on, when the game had one.
  game_year integer,
  game_tick integer,
  kind text not null default 'note',
  title text not null default '',
  body text not null default '',
  -- The units the entry is about.
  unit_ids integer[] not null default '{}',
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint fort_roleplay_log_pkey primary key (id)
);

create index if not exists fort_roleplay_log_fort_idx
  on public.fort_roleplay_log (user_id, fort_key, created_at);

-- Only the author sees or changes an entry when going through the API roles.
alter table public.fort_roleplay_log enable row level security;

create policy "fort_roleplay_log_select_own" on public.fort_roleplay_log
  for select using ((select auth.uid()) = user_id);
create policy "fort_roleplay_log_insert_own" on public.fort_roleplay_log
  for insert with check ((select auth.uid()) = user_id);
create policy "fort_roleplay_log_update_own" on public.fort_roleplay_log
  for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "fort_roleplay_log_delete_own" on public.fort_roleplay_log
  for delete using ((select auth.uid()) = user_id);
