-- Private report-photo storage and registration.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'report-photos',
  'report-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Worker uploads only inside their own top-level folder. Management may upload too.
drop policy if exists report_photos_storage_insert on storage.objects;
create policy report_photos_storage_insert
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'report-photos'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_management()
  )
);

drop policy if exists report_photos_storage_select on storage.objects;
create policy report_photos_storage_select
on storage.objects for select
to authenticated
using (
  bucket_id = 'report-photos'
  and (
    owner_id = auth.uid()::text
    or public.is_management()
  )
);

drop policy if exists report_photos_storage_delete on storage.objects;
create policy report_photos_storage_delete
on storage.objects for delete
to authenticated
using (
  bucket_id = 'report-photos'
  and (
    owner_id = auth.uid()::text
    or public.is_management()
  )
);

create or replace function public.register_report_photo(
  p_report_id uuid,
  p_storage_path text,
  p_phase text default 'during'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_worker_id uuid;
begin
  if p_phase not in ('before', 'during', 'after') then
    raise exception 'Invalid photo phase';
  end if;

  select worker_id into v_worker_id
  from public.daily_reports
  where id = p_report_id;

  if v_worker_id is null then
    raise exception 'Report not found';
  end if;

  if auth.uid() <> v_worker_id and not public.is_management() then
    raise exception 'Not allowed';
  end if;

  if auth.uid() = v_worker_id and split_part(p_storage_path, '/', 1) <> auth.uid()::text then
    raise exception 'Invalid storage path';
  end if;

  insert into public.report_photos(report_id, storage_path, phase)
  values (p_report_id, p_storage_path, p_phase)
  returning id into v_id;

  insert into public.audit_log(actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'report_photo_added',
    'daily_report',
    p_report_id::text,
    jsonb_build_object('photo_id', v_id, 'phase', p_phase)
  );

  return v_id;
end;
$$;

revoke all on function public.register_report_photo(uuid, text, text) from public;
grant execute on function public.register_report_photo(uuid, text, text) to authenticated;
