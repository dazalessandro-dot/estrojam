create table if not exists public.collective_image_settings (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  enabled boolean not null default false,
  paused boolean not null default false,
  visible_on_stage boolean not null default true,
  status text not null default 'waiting',
  current_version_id uuid,
  visual_state jsonb not null default jsonb_build_object(
    'coreIdea', null,
    'setting', jsonb_build_array(),
    'actors', jsonb_build_array(),
    'objects', jsonb_build_array(),
    'actions', jsonb_build_array(),
    'spatialQualities', jsonb_build_array(),
    'materials', jsonb_build_array(),
    'atmosphere', jsonb_build_array(),
    'emergingThemes', jsonb_build_array(),
    'tensions', jsonb_build_array(),
    'desiredChanges', jsonb_build_array(),
    'thingsToAvoid', jsonb_build_array(),
    'ambiguities', jsonb_build_array(),
    'lastUpdatedAt', null
  ),
  last_error text,
  last_generation_at timestamptz,
  processing_started_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint collective_image_status check (status in ('waiting', 'ready', 'processing', 'error'))
);

create table if not exists public.collective_image_versions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  version_number integer not null,
  image_url text not null,
  visual_state_snapshot jsonb not null,
  visual_delta jsonb not null default '{}'::jsonb,
  source_contribution_ids uuid[] not null default '{}',
  source_feedback_ids uuid[] not null default '{}',
  model text not null,
  generation_kind text not null,
  latency_ms integer,
  created_at timestamptz not null default now(),
  constraint collective_image_versions_number_positive check (version_number > 0),
  constraint collective_image_generation_kind check (generation_kind in ('generation', 'edit', 'placeholder')),
  unique (room_id, version_number)
);

create table if not exists public.collective_image_feedback (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  action text not null,
  text text not null,
  region jsonb,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint collective_image_feedback_action check (action in ('ADD', 'REMOVE', 'MORE', 'LESS', 'WRONG_DIRECTION')),
  constraint collective_image_feedback_text_length check (char_length(trim(text)) between 1 and 280)
);

create table if not exists public.collective_image_generation_logs (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  version_number integer,
  generation_kind text not null,
  model text not null,
  status text not null,
  latency_ms integer,
  represented_contribution_count integer not null default 0,
  represented_feedback_count integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint collective_image_log_kind check (generation_kind in ('generation', 'edit', 'placeholder')),
  constraint collective_image_log_status check (status in ('started', 'succeeded', 'failed', 'skipped'))
);

create index if not exists collective_image_versions_room_idx on public.collective_image_versions (room_id, version_number desc);
create index if not exists collective_image_feedback_room_idx on public.collective_image_feedback (room_id, processed_at, created_at);
create index if not exists collective_image_generation_logs_room_idx on public.collective_image_generation_logs (room_id, created_at desc);

alter table public.collective_image_settings enable row level security;
alter table public.collective_image_versions enable row level security;
alter table public.collective_image_feedback enable row level security;
alter table public.collective_image_generation_logs enable row level security;

grant select, insert, update on public.collective_image_settings to authenticated;
grant select on public.collective_image_versions to authenticated;
grant select, insert on public.collective_image_feedback to authenticated;
grant select on public.collective_image_generation_logs to authenticated;

drop policy if exists "members can read collective image settings" on public.collective_image_settings;
create policy "members can read collective image settings"
on public.collective_image_settings
for select
to authenticated
using (public.is_room_member(collective_image_settings.room_id));

drop policy if exists "hosts can create collective image settings" on public.collective_image_settings;
create policy "hosts can create collective image settings"
on public.collective_image_settings
for insert
to authenticated
with check (public.is_room_host(collective_image_settings.room_id));

drop policy if exists "hosts can update collective image settings" on public.collective_image_settings;
create policy "hosts can update collective image settings"
on public.collective_image_settings
for update
to authenticated
using (public.is_room_host(collective_image_settings.room_id))
with check (public.is_room_host(collective_image_settings.room_id));

drop policy if exists "members can read collective image versions" on public.collective_image_versions;
create policy "members can read collective image versions"
on public.collective_image_versions
for select
to authenticated
using (public.is_room_member(collective_image_versions.room_id));

drop policy if exists "hosts can read collective image feedback" on public.collective_image_feedback;
create policy "hosts can read collective image feedback"
on public.collective_image_feedback
for select
to authenticated
using (public.is_room_host(collective_image_feedback.room_id));

drop policy if exists "participants can add collective image feedback" on public.collective_image_feedback;
create policy "participants can add collective image feedback"
on public.collective_image_feedback
for insert
to authenticated
with check (
  exists (
    select 1
    from public.participants
    where participants.id = collective_image_feedback.participant_id
      and participants.room_id = collective_image_feedback.room_id
      and participants.user_id = (select auth.uid())
      and participants.role = 'participant'
  )
);

drop policy if exists "hosts can read collective image generation logs" on public.collective_image_generation_logs;
create policy "hosts can read collective image generation logs"
on public.collective_image_generation_logs
for select
to authenticated
using (public.is_room_host(collective_image_generation_logs.room_id));
