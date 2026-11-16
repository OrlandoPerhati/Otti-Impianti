import { supabase } from '@/lib/supabase';

export type StockMovementType = 'delivery' | 'job_use' | 'return' | 'damage' | 'adjustment';

export type InventoryDetail = {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  minStock: number;
  purchasePrice: number;
  active: boolean;
  quantity: number;
  stockValue: number;
  movements: Array<{
    id: string;
    type: StockMovementType;
    quantityDelta: number;
    notes: string | null;
    createdAt: string;
    siteName: string | null;
    workerName: string | null;
  }>;
};

export async function createInventoryItem(input: { sku: string; name: string; category: string; unit: string; minStock: number; purchasePrice: number }) {
  const { data, error } = await supabase.from('inventory_items').insert({
    sku: input.sku.trim().toUpperCase(),
    name: input.name.trim(),
    category: input.category.trim(),
    unit: input.unit.trim(),
    min_stock: input.minStock,
    purchase_price: input.purchasePrice
  }).select('id').single();
  if (error) throw error;
  return data.id as string;
}

export async function fetchInventoryDetail(itemId: string): Promise<InventoryDetail> {
  const [balanceRes, movementRes] = await Promise.all([
    supabase.from('inventory_balance').select('id, sku, name, category, unit, min_stock, purchase_price, active, quantity, stock_value').eq('id', itemId).single(),
    supabase.from('stock_movements').select(`
      id, movement_type, quantity_delta, notes, created_at,
      job_sites(name),
      profiles!stock_movements_worker_id_fkey(full_name)
    `).eq('item_id', itemId).order('created_at', { ascending: false }).limit(100)
  ]);
  if (balanceRes.error) throw balanceRes.error;
  if (movementRes.error) throw movementRes.error;
  const b: any = balanceRes.data;
  return {
    id: b.id, sku: b.sku, name: b.name, category: b.category, unit: b.unit,
    minStock: Number(b.min_stock || 0), purchasePrice: Number(b.purchase_price || 0), active: Boolean(b.active),
    quantity: Number(b.quantity || 0), stockValue: Number(b.stock_value || 0),
    movements: (movementRes.data || []).map((m: any) => ({ id: m.id, type: m.movement_type, quantityDelta: Number(m.quantity_delta || 0), notes: m.notes, createdAt: m.created_at, siteName: m.job_sites?.name || null, workerName: m.profiles?.full_name || null }))
  };
}

export async function updateInventoryItem(itemId: string, input: { name: string; category: string; unit: string; minStock: number; purchasePrice: number; active: boolean }) {
  const { error } = await supabase.from('inventory_items').update({ name: input.name.trim(), category: input.category.trim(), unit: input.unit.trim(), min_stock: input.minStock, purchase_price: input.purchasePrice, active: input.active }).eq('id', itemId);
  if (error) throw error;
}

export async function recordStockMovement(itemId: string, type: StockMovementType, quantityDelta: number, notes?: string) {
  const { data, error } = await supabase.rpc('record_stock_movement', { p_item_id: itemId, p_movement_type: type, p_quantity_delta: quantityDelta, p_notes: notes?.trim() || null });
  if (error) throw error;
  return data as string;
}
