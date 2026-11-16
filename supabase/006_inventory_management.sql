-- Secure inventory movement entry from management UI.

create or replace function public.record_stock_movement(
  p_item_id uuid,
  p_movement_type public.stock_movement_type,
  p_quantity_delta numeric,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_balance numeric;
begin
  if not public.is_management() then
    raise exception 'Management permission required';
  end if;

  if p_quantity_delta is null or p_quantity_delta = 0 then
    raise exception 'Quantity cannot be zero';
  end if;

  if p_movement_type = 'delivery' and p_quantity_delta < 0 then
    raise exception 'Delivery quantity must be positive';
  end if;

  if p_movement_type = 'return' and p_quantity_delta < 0 then
    raise exception 'Return quantity must be positive';
  end if;

  if p_movement_type in ('job_use', 'damage') and p_quantity_delta > 0 then
    raise exception 'Usage/damage quantity must be negative';
  end if;

  perform 1 from public.inventory_items where id = p_item_id and active = true for update;
  if not found then raise exception 'Inventory item not found'; end if;

  select coalesce(sum(quantity_delta), 0)
  into v_balance
  from public.stock_movements
  where item_id = p_item_id;

  if v_balance + p_quantity_delta < 0 then
    raise exception 'Movement would make stock negative';
  end if;

  insert into public.stock_movements(
    item_id,
    movement_type,
    quantity_delta,
    notes,
    created_by
  ) values (
    p_item_id,
    p_movement_type,
    p_quantity_delta,
    nullif(trim(coalesce(p_notes, '')), ''),
    auth.uid()
  ) returning id into v_id;

  insert into public.audit_log(actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'stock_movement_created',
    'stock_movement',
    v_id::text,
    jsonb_build_object(
      'item_id', p_item_id,
      'movement_type', p_movement_type,
      'quantity_delta', p_quantity_delta
    )
  );

  return v_id;
end;
$$;

revoke all on function public.record_stock_movement(uuid, public.stock_movement_type, numeric, text) from public;
grant execute on function public.record_stock_movement(uuid, public.stock_movement_type, numeric, text) to authenticated;
