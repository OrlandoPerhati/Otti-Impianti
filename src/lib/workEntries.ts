import { randomUUID } from "expo-crypto";
import { supabase, demoMode } from "./supabase";
import { businessDateISO } from "./date";
import { errorMeaning } from "./errorMessages";
export type WorkKind =
  "cantiere" | "intervento" | "permesso" | "ferie" | "malattia";
export type MaterialLine = {
  item_id: string;
  quantity: number;
  kind: "warehouse" | "purchase" | "return" | "direct";
};
export type WorkEntry = {
  id: string;
  worker_id?: string;
  job_site_id: string | null;
  work_kind: WorkKind;
  intervention_title: string;
  work_date: string;
  start_time: string;
  end_time: string;
  break_minutes: number;
  description: string;
  problems: string;
  material_notes: string;
  revision: number;
  status: "draft" | "submitted" | "approved" | "rejected";
  rejection_note?: string;
  material_review?: MaterialLine[];
  material_reviewed_at?: string | null;
};
/** What a new report form holds, apart from its day. */
export const emptyForm: Pick<
  WorkEntry,
  | "job_site_id"
  | "work_kind"
  | "intervention_title"
  | "start_time"
  | "end_time"
  | "break_minutes"
  | "description"
  | "problems"
  | "material_notes"
> = {
  job_site_id: null,
  work_kind: "cantiere",
  intervention_title: "",
  start_time: "08:00",
  end_time: "17:00",
  break_minutes: 60,
  description: "",
  problems: "",
  material_notes: "",
};
export function newEntry(): WorkEntry {
  return {
    ...emptyForm,
    id: randomUUID(),
    work_date: businessDateISO(),
    revision: 0,
    status: "draft",
  };
}
export function entryHours(
  e: Pick<WorkEntry, "start_time" | "end_time" | "break_minutes">,
) {
  const mins = (t: string) =>
    Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return Math.max(
    0,
    (mins(e.end_time) - mins(e.start_time) - e.break_minutes) / 60,
  );
}
export async function saveEntry(
  entry: WorkEntry,
  submit = false,
): Promise<WorkEntry> {
  if (demoMode) throw new Error("Demo mode: sign in to save reports.");
  const { data, error } = await supabase.rpc("save_work_entry", {
    p_entry: entry,
    p_submit: submit,
  });
  if (error) throw error;
  return (Array.isArray(data) ? data[0] : data) as WorkEntry;
}
/**
 * Saves the form as a draft. On a weak signal a save can arrive while its answer gets lost,
 * and the next try is then refused as "changed in the meantime". Only that lost save can
 * have changed a report this phone never saw saved, so carry on from it.
 */
export async function saveDraft(
  entry: WorkEntry,
  userId: string,
): Promise<WorkEntry> {
  try {
    return await saveEntry(entry, false);
  } catch (e) {
    if (entry.revision || errorMeaning(e)?.key !== "errors.reportChanged")
      throw e;
    const earlier = await findEntry(entry.id, userId);
    if (!earlier) throw e;
    return saveEntry({ ...entry, revision: earlier.revision }, false);
  }
}
/** The saved report, or null when it has been deleted. */
export async function findEntry(
  id: string,
  userId: string,
): Promise<WorkEntry | null> {
  const { data, error } = await supabase
    .from("daily_reports")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  if (data) return data;
  // An expired sign-in can read nothing at all, and that must not look like a deleted
  // report. It is deleted only if this same sign-in can still read its own account.
  const { data: self, error: selfError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (selfError) throw selfError;
  if (!self) throw new Error("Not authenticated");
  return null;
}
export async function getEntry(id: string): Promise<WorkEntry> {
  const { data, error } = await supabase
    .from("daily_reports")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .single();
  if (error) throw error;
  return data;
}
export async function listEntries(
  workerId: string,
  date: string,
): Promise<WorkEntry[]> {
  if (demoMode) return [];
  const { data, error } = await supabase
    .from("daily_reports")
    .select("*")
    .eq("worker_id", workerId)
    .eq("work_date", date)
    .is("deleted_at", null)
    .order("start_time");
  if (error) throw error;
  return data || [];
}
export const kindLabel = (k: string, it: boolean) =>
  ({
    cantiere: it ? "Cantiere" : "Job site",
    intervento: it ? "Intervento" : "Service call",
    permesso: it ? "Permesso" : "Time off",
    ferie: it ? "Ferie" : "Annual leave",
    malattia: it ? "Malattia" : "Sick leave",
  })[k] || k;
