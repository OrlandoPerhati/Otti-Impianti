import { supabase } from "@/lib/supabase";

export type ActivityEntry = {
  id: number;
  /** null when no signed-in person did it (a database script); the screen then shows a translated label. */
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  subjectName: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export async function fetchActivityLog(limit = 100, accountsOnly = false, offset = 0): Promise<ActivityEntry[]> {
  let query = supabase.from("audit_log").select(`
    id, action, entity_type, entity_id, metadata, created_at,
    actor:profiles!audit_log_actor_id_fkey(full_name)
  `);
  if (accountsOnly) query = query.in("action", ["worker_deactivated", "worker_deleted", "worker_deletion_requested"]);
  const { data, error } = await query.order("created_at", { ascending: false })
    .order("id", { ascending: false }).range(offset, offset + limit - 1);
  if (error) throw error;
  const ids = [...new Set((data || [])
    .filter(row => row.entity_type === "profile" && /^[0-9a-f-]{36}$/i.test(row.entity_id || ""))
    .map(row => row.entity_id as string))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: profiles, error: profileError } = await supabase.from("profiles")
      .select("id, full_name").in("id", ids);
    if (profileError) throw profileError;
    for (const profile of profiles || []) names.set(profile.id, profile.full_name);
  }
  return (data || []).map((row: any) => ({
    id: row.id,
    actorName: row.actor?.full_name || null,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    subjectName: row.metadata?.full_name || names.get(row.entity_id) || null,
    metadata: row.metadata || {},
    createdAt: row.created_at,
  }));
}
