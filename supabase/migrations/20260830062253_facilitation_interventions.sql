alter table public.contributions
add column if not exists source_type text not null default 'jam',
add column if not exists source_intervention_id uuid;

alter table public.collective_image_versions
add column if not exists source_field_submission_ids uuid[] not null default '{}';

do $$
begin
  alter table public.contributions
  add constraint contributions_source_type
  check (source_type in ('jam', 'bias_breaker'));
exception
  when duplicate_object then null;
end $$;

create table if not exists public.facilitation_interventions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  type text not null,
  status text not null default 'draft',
  detected_bias_label text,
  detected_bias_explanation text,
  evidence_summary text,
  options jsonb not null default '[]'::jsonb,
  selected_option jsonb,
  configuration jsonb not null default '{}'::jsonb,
  context_snapshot jsonb not null default '{}'::jsonb,
  created_by_user_id uuid not null references auth.users(id) on delete cascade,
  duration_seconds integer not null default 120,
  created_at timestamptz not null default now(),
  launched_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  constraint facilitation_interventions_type check (type in ('bias_breaker', 'field_inject')),
  constraint facilitation_interventions_status check (status in ('draft', 'ready', 'active', 'completed', 'cancelled')),
  constraint facilitation_interventions_duration check (duration_seconds between 30 and 900)
);

create unique index if not exists facilitation_one_active_per_room_idx
on public.facilitation_interventions (room_id)
where status = 'active';

create index if not exists facilitation_interventions_room_idx
on public.facilitation_interventions (room_id, created_at desc);

do $$
begin
  alter table public.contributions
  add constraint contributions_source_intervention_fk
  foreign key (source_intervention_id)
  references public.facilitation_interventions(id)
  on delete set null;
exception
  when duplicate_object then null;
end $$;

create table if not exists public.field_inject_submissions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  intervention_id uuid not null references public.facilitation_interventions(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  storage_path text not null,
  explanation text not null,
  creative_principle jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint field_inject_explanation_length check (char_length(trim(explanation)) between 1 and 800)
);

create index if not exists field_inject_submissions_room_idx
on public.field_inject_submissions (room_id, created_at desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'field-inject',
  'field-inject',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.facilitation_interventions enable row level security;
alter table public.field_inject_submissions enable row level security;

grant select, insert, update on public.facilitation_interventions to authenticated;
grant select, insert on public.field_inject_submissions to authenticated;

drop policy if exists "members can read facilitation interventions" on public.facilitation_interventions;
create policy "members can read facilitation interventions"
on public.facilitation_interventions
for select
to authenticated
using (public.is_room_member(facilitation_interventions.room_id));

drop policy if exists "hosts can create facilitation interventions" on public.facilitation_interventions;
create policy "hosts can create facilitation interventions"
on public.facilitation_interventions
for insert
to authenticated
with check (
  public.is_room_host(facilitation_interventions.room_id)
  and created_by_user_id = (select auth.uid())
);

drop policy if exists "hosts can update facilitation interventions" on public.facilitation_interventions;
create policy "hosts can update facilitation interventions"
on public.facilitation_interventions
for update
to authenticated
using (public.is_room_host(facilitation_interventions.room_id))
with check (public.is_room_host(facilitation_interventions.room_id));

drop policy if exists "members can read field inject submissions" on public.field_inject_submissions;
create policy "members can read field inject submissions"
on public.field_inject_submissions
for select
to authenticated
using (public.is_room_member(field_inject_submissions.room_id));

drop policy if exists "participants can create field inject submissions" on public.field_inject_submissions;
create policy "participants can create field inject submissions"
on public.field_inject_submissions
for insert
to authenticated
with check (
  exists (
    select 1
    from public.participants
    where participants.id = field_inject_submissions.participant_id
      and participants.room_id = field_inject_submissions.room_id
      and participants.user_id = (select auth.uid())
      and participants.role = 'participant'
  )
);

drop policy if exists "members can read field inject objects" on storage.objects;
create policy "members can read field inject objects"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'field-inject'
  and public.is_room_member((storage.foldername(name))[1]::uuid)
);
