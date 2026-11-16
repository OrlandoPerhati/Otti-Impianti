-- Optional demo business data.
-- Run AFTER 001_schema.sql and AFTER promoting your test owner account to admin.

insert into public.job_sites(name, client_name, address, city, status, start_date)
values
  ('Residenza Aurora', 'Immobiliare Nord', 'Via Torino 24', 'Milano', 'active', current_date - 20),
  ('Galleria Nord', 'Retail Group', 'Via Roma 10', 'Bergamo', 'planned', current_date + 7),
  ('Villa Rossi', 'Famiglia Rossi', 'Via Lago 6', 'Como', 'completed', current_date - 90)
on conflict do nothing;

insert into public.inventory_items(sku, name, category, unit, min_stock, purchase_price)
values
  ('CAV-NYM-325', 'Cavo NYM 3x2,5', 'Cavi', 'm', 50, 2.30),
  ('BOX-503', 'Scatola 503', 'Scatole', 'pz', 100, 0.70),
  ('QDR-12', 'Quadro 12 moduli', 'Quadri', 'pz', 4, 95.00),
  ('TUB-020', 'Tubo corrugato Ø20', 'Tubi', 'm', 80, 0.70)
on conflict (sku) do nothing;

-- Create initial stock through movements, not by editing a stock field.
insert into public.stock_movements(
  item_id, movement_type, quantity_delta, notes, created_by
)
select
  i.id,
  'delivery',
  case i.sku
    when 'CAV-NYM-325' then 40
    when 'BOX-503' then 320
    when 'QDR-12' then 6
    when 'TUB-020' then 120
  end,
  'Initial demo stock',
  auth.uid()
from public.inventory_items i
where i.sku in ('CAV-NYM-325', 'BOX-503', 'QDR-12', 'TUB-020')
  and not exists (
    select 1 from public.stock_movements sm
    where sm.item_id = i.id
  );
