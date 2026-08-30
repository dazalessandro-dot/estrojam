alter table public.collective_image_settings
add column if not exists live_image_path text,
add column if not exists live_frame_number integer not null default 0,
add column if not exists live_image_updated_at timestamptz,
add column if not exists processed_contribution_ids uuid[] not null default '{}',
add column if not exists processed_feedback_ids uuid[] not null default '{}',
add column if not exists processed_field_submission_ids uuid[] not null default '{}';

alter table public.collective_image_versions
add column if not exists storage_path text,
add column if not exists frame_number integer;

alter table public.collective_image_generation_logs
add column if not exists provider text,
add column if not exists total_latency_ms integer,
add column if not exists semantic_latency_ms integer,
add column if not exists provider_latency_ms integer;

alter table public.collective_image_versions
drop constraint if exists collective_image_generation_kind;

alter table public.collective_image_versions
add constraint collective_image_generation_kind
check (generation_kind in ('initial', 'evolve', 'placeholder', 'generation', 'edit'));

alter table public.collective_image_generation_logs
drop constraint if exists collective_image_log_kind;

alter table public.collective_image_generation_logs
add constraint collective_image_log_kind
check (generation_kind in ('initial', 'evolve', 'placeholder', 'generation', 'edit'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'collective-image',
  'collective-image',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "members can read collective image files" on storage.objects;
create policy "members can read collective image files"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'collective-image'
  and public.is_room_member((storage.foldername(name))[1]::uuid)
);
