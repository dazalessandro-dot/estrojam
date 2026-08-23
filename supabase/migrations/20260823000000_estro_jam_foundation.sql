create extension if not exists pgcrypto;

do $$
begin
  create type public.jam_phase as enum (
    'lobby',
    'solo',
    'remix_1',
    'remix_2',
    'remix_3',
    'shape',
    'gallery',
    'pick',
    'result',
    'ended'
  );
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.duration_mode as enum ('5_min', '10_min', '15_min');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  create type public.participant_role as enum ('host', 'participant');
exception
  when duplicate_object then null;
end $$;

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  challenge text not null,
  phase public.jam_phase not null default 'lobby',
  phase_version integer not null default 0,
  phase_started_at timestamptz,
  phase_ends_at timestamptz,
  is_paused boolean not null default false,
  host_user_id uuid not null references auth.users(id) on delete cascade,
  duration_mode public.duration_mode not null default '10_min',
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint rooms_code_shape check (code ~ '^[A-HJ-NP-Z2-9]{4}$'),
  constraint rooms_challenge_length check (char_length(trim(challenge)) between 4 and 500)
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null,
  role public.participant_role not null default 'participant',
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz,
  constraint participants_nickname_length check (char_length(trim(nickname)) between 1 and 40),
  unique (room_id, user_id)
);

create table if not exists public.contributions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  phase public.jam_phase not null,
  text text not null,
  move_id text,
  parent_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint contributions_text_length check (char_length(trim(text)) between 1 and 1200)
);

create table if not exists public.directions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  title text not null,
  summary text not null,
  source_contribution_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint directions_title_length check (char_length(trim(title)) between 1 and 120),
  constraint directions_summary_length check (char_length(trim(summary)) between 1 and 800)
);

create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  direction_id uuid not null references public.directions(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (room_id, participant_id, direction_id)
);

create table if not exists public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  type text not null,
  status text not null,
  input_snapshot jsonb,
  output_snapshot jsonb,
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint ai_runs_type check (type in ('remix_assignment', 'synthesis')),
  constraint ai_runs_status check (status in ('queued', 'running', 'succeeded', 'failed'))
);

create index if not exists rooms_code_idx on public.rooms (code);
create index if not exists participants_room_id_idx on public.participants (room_id);
create index if not exists participants_user_id_idx on public.participants (user_id);
create index if not exists contributions_room_id_idx on public.contributions (room_id);
create index if not exists directions_room_id_idx on public.directions (room_id);
create index if not exists votes_room_participant_idx on public.votes (room_id, participant_id);
create index if not exists ai_runs_room_id_idx on public.ai_runs (room_id);

create or replace function public.is_room_member(target_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.participants
    where participants.room_id = target_room_id
      and participants.user_id = auth.uid()
  );
$$;

create or replace function public.is_room_host(target_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.rooms
    where rooms.id = target_room_id
      and rooms.host_user_id = auth.uid()
  );
$$;

revoke execute on function public.is_room_member(uuid) from public;
revoke execute on function public.is_room_host(uuid) from public;
grant execute on function public.is_room_member(uuid) to authenticated;
grant execute on function public.is_room_host(uuid) to authenticated;

create or replace function public.enforce_three_votes_per_participant()
returns trigger
language plpgsql
security invoker
as $$
begin
  if (
    select count(*)
    from public.votes
    where room_id = new.room_id
      and participant_id = new.participant_id
  ) >= 3 then
    raise exception 'A participant can only keep three directions per Jam.';
  end if;

  return new;
end;
$$;

drop trigger if exists votes_three_pick_limit on public.votes;
create trigger votes_three_pick_limit
before insert on public.votes
for each row
execute function public.enforce_three_votes_per_participant();

alter table public.rooms enable row level security;
alter table public.participants enable row level security;
alter table public.contributions enable row level security;
alter table public.directions enable row level security;
alter table public.votes enable row level security;
alter table public.ai_runs enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update on public.rooms to authenticated;
grant select, insert, update on public.participants to authenticated;
grant select, insert on public.contributions to authenticated;
grant select on public.directions to authenticated;
grant select, insert on public.votes to authenticated;
grant select on public.ai_runs to authenticated;

drop policy if exists "room members can read rooms" on public.rooms;
create policy "room members can read rooms"
on public.rooms
for select
to authenticated
using (public.is_room_member(rooms.id));

drop policy if exists "hosts can create rooms" on public.rooms;
create policy "hosts can create rooms"
on public.rooms
for insert
to authenticated
with check (host_user_id = (select auth.uid()));

drop policy if exists "hosts can update rooms" on public.rooms;
create policy "hosts can update rooms"
on public.rooms
for update
to authenticated
using (host_user_id = (select auth.uid()))
with check (host_user_id = (select auth.uid()));

drop policy if exists "members can read participants in their rooms" on public.participants;
create policy "members can read participants in their rooms"
on public.participants
for select
to authenticated
using (public.is_room_member(participants.room_id));

drop policy if exists "users can add themselves as participants" on public.participants;
create policy "participants are added through server validated joins"
on public.participants
for insert
to authenticated
with check (false);

drop policy if exists "users can update their participant row" on public.participants;
create policy "users can update their participant row"
on public.participants
for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "members can read contributions in their rooms" on public.contributions;
create policy "members can read contributions in their rooms"
on public.contributions
for select
to authenticated
using (public.is_room_member(contributions.room_id));

drop policy if exists "participants can add their contributions" on public.contributions;
create policy "participants can add their contributions"
on public.contributions
for insert
to authenticated
with check (
  exists (
    select 1
    from public.participants
    where participants.id = contributions.participant_id
      and participants.room_id = contributions.room_id
      and participants.user_id = (select auth.uid())
      and participants.role = 'participant'
  )
);

drop policy if exists "members can read directions in their rooms" on public.directions;
create policy "members can read directions in their rooms"
on public.directions
for select
to authenticated
using (public.is_room_member(directions.room_id));

drop policy if exists "members can read votes in their rooms" on public.votes;
create policy "members can read votes in their rooms"
on public.votes
for select
to authenticated
using (public.is_room_member(votes.room_id));

drop policy if exists "participants can add their own votes" on public.votes;
create policy "participants can add their own votes"
on public.votes
for insert
to authenticated
with check (
  exists (
    select 1
    from public.participants
    where participants.id = votes.participant_id
      and participants.room_id = votes.room_id
      and participants.user_id = (select auth.uid())
      and participants.role = 'participant'
  )
);

drop policy if exists "hosts can read ai runs in their rooms" on public.ai_runs;
create policy "hosts can read ai runs in their rooms"
on public.ai_runs
for select
to authenticated
using (public.is_room_host(ai_runs.room_id));
