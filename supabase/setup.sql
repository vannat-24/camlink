-- Anonymous uploads are required for visitor opt-in; add CAPTCHA/rate limiting before public launch.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'visitor-captures',
  'visitor-captures',
  false,
  5242880,
  array['image/jpeg']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.app_admins
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_app_admin() from public;
grant execute on function public.is_app_admin() to authenticated;

drop policy if exists "Visitors can upload consented photos" on storage.objects;
create policy "Visitors can upload consented photos"
on storage.objects
for insert
to anon
with check (
  bucket_id = 'visitor-captures'
  and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$'
);

drop policy if exists "Admins can view visitor photos" on storage.objects;
create policy "Admins can view visitor photos"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'visitor-captures'
  and public.is_app_admin()
);

drop policy if exists "Admins can delete visitor photos" on storage.objects;
create policy "Admins can delete visitor photos"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'visitor-captures'
  and public.is_app_admin()
);
