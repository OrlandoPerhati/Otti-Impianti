-- 010_before_after_report_photos.sql
-- New worker-report photo rule:
--   - only "before" and "after"
--   - at most one photo of each phase per report
--
-- Existing historical "during" rows are left untouched so old reports remain readable.
-- This function blocks new "during" uploads going forward.

drop function if exists public.register_report_photo(uuid, text, text);

create function public.register_report_photo(
  p_report_id uuid,
  p_storage_path text,
  p_phase text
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
  if p_phase not in ('before', 'after') then
    raise exception 'Only before and after report photos are allowed';
  end if;

  -- Lock the report row so two concurrent uploads cannot register the same phase.
  select worker_id
  into v_worker_id
  from public.daily_reports
  where id = p_report_id
  for update;

  if v_worker_id is null then
    raise exception 'Report not found';
  end if;

  if auth.uid() <> v_worker_id and not public.is_management() then
    raise exception 'Not allowed';
  end if;

  if
    auth.uid() = v_worker_id
    and split_part(p_storage_path, '/', 1) <> auth.uid()::text
  then
    raise exception 'Invalid storage path';
  end if;

  if exists (
    select 1
    from public.report_photos
    where report_id = p_report_id
      and phase = p_phase
  ) then
    raise exception 'A % photo is already attached to this report', p_phase;
  end if;

  insert into public.report_photos(
    report_id,
    storage_path,
    phase
  )
  values (
    p_report_id,
    p_storage_path,
    p_phase
  )
  returning id into v_id;

  insert into public.audit_log(
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    auth.uid(),
    'report_photo_added',
    'daily_report',
    p_report_id::text,
    jsonb_build_object(
      'photo_id',
      v_id,
      'phase',
      p_phase
    )
  );

  return v_id;
end;
$$;

revoke all on function public.register_report_photo(uuid, text, text) from public;
grant execute on function public.register_report_photo(uuid, text, text) to authenticated;
