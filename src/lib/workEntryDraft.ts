import { displayDateToISO, displayTimeToHHMM } from "./date";
import { emptyForm, newEntry, WorkEntry, WorkKind } from "./workEntries";

/**
 * The report form keeps a copy of what the worker typed on their phone, so nothing is
 * lost when the app closes or the signal drops. These rules decide what that copy means
 * later: whether it is a real draft, which day it is for, and what to do when the saved
 * report was sent or deleted from somewhere else.
 */

const formFields = Object.keys(emptyForm) as Array<keyof typeof emptyForm>;

export const isLeave = (kind: WorkKind) => ["permesso", "ferie", "malattia"].includes(kind);
export const isSent = (entry: WorkEntry) => entry.status === "submitted" || entry.status === "approved";

function fieldValue(entry: WorkEntry, field: keyof typeof emptyForm) {
  const value = entry[field];
  // The database answers 07:30:00 where the form holds 07:30.
  if (field === "start_time" || field === "end_time") return displayTimeToHHMM(String(value)) ?? value;
  return value ?? "";
}

function sameForm(a: Partial<WorkEntry>, b: Partial<WorkEntry>) {
  return formFields.every((field) => fieldValue(a as WorkEntry, field) === fieldValue(b as WorkEntry, field));
}

/** Nobody has filled in anything yet. The day does not count: it must follow the calendar. */
export function isUntouched(entry: WorkEntry) {
  return !entry.revision && entry.status === "draft" && sameForm(entry, emptyForm);
}

export type Draft = {
  entry: WorkEntry;
  /** The form holds changes that are not in the saved report yet. */
  unsaved: boolean;
};

/** What to keep on the phone. Null for an empty form: an old copy of it would bring back an old day. */
export function draftToStore({ entry, unsaved }: Draft): string | null {
  return isUntouched(entry) ? null : JSON.stringify({ ...entry, unsaved });
}

/** The form to show when the app opens: the unfinished report, or a new one for today. */
export function restoreDraft(stored: string | null, today: string): Draft {
  const fresh = () => ({ entry: newEntry(), unsaved: false });
  let copy: (WorkEntry & { unsaved?: boolean }) | null;
  try {
    copy = JSON.parse(stored || "null");
  } catch {
    return fresh();
  }
  if (!copy?.id || !copy.work_date) return fresh();
  const { unsaved, ...entry } = copy;
  if (isSent(entry)) return entry.work_date === today ? { entry, unsaved: false } : fresh();
  if (isUntouched(entry)) return fresh();
  // Older versions could store a break that was not a number.
  if (!Number.isFinite(entry.break_minutes)) entry.break_minutes = isLeave(entry.work_kind) ? 0 : emptyForm.break_minutes;
  // They also did not say whether a saved draft had new changes: assume it does, until the server is asked.
  return { entry, unsaved: unsaved ?? entry.revision > 0 };
}

/** The form with its day and times written in full, or null when one of them is not valid. */
export function readyToSave(entry: WorkEntry): WorkEntry | null {
  const work_date = displayDateToISO(entry.work_date);
  const start_time = displayTimeToHHMM(entry.start_time);
  const end_time = displayTimeToHHMM(entry.end_time);
  if (!work_date || !start_time || !end_time || !Number.isInteger(entry.break_minutes)) return null;
  return { ...entry, work_date, start_time, end_time };
}

/**
 * Compares the form with the saved report, which may have been sent, sent back or deleted
 * from another page or phone. Text and photos that were not saved are never dropped here:
 * `problem` tells the screen what to explain instead.
 */
export function compareWithSaved(
  { entry, unsaved }: Draft,
  photosWaiting: boolean,
  saved: WorkEntry | null,
  today: string,
): Draft & { problem?: "deleted" | "sent" } {
  const edited = unsaved && !(saved && saved.work_date === displayDateToISO(entry.work_date) && sameForm(entry, saved));
  if (!saved) {
    if (!edited && !photosWaiting) return { entry: newEntry(), unsaved: false, problem: "deleted" };
    // The saved report is gone, so what is in the form can only become a new one.
    const form = Object.fromEntries(formFields.map((field) => [field, entry[field]]));
    return { entry: { ...newEntry(), ...form, work_date: entry.work_date }, unsaved: true, problem: "deleted" };
  }
  if (isSent(saved)) {
    if (edited || photosWaiting) return { entry, unsaved: edited, problem: "sent" };
    return { entry: saved.work_date === today ? saved : newEntry(), unsaved: false };
  }
  return edited ? { entry, unsaved } : { entry: saved, unsaved: false };
}
