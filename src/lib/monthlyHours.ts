import type { ReportListItem } from "./reports";
import type { Worker } from "../types";

export function monthBoundary(month: string, shift: number) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + shift, 1)).toISOString().slice(0, 10);
}

export function monthlyRows(workers: Worker[], reports: ReportListItem[]) {
  function row(id: string, name: string) {
    return { id, name, approved: 0, pending: 0, leave: 0, pendingLeave: 0, entries: [] as ReportListItem[] };
  }
  const rows = new Map(workers.map(w => [w.id, row(w.id, w.fullName)]));
  for (const report of reports) {
    if (report.status !== "approved" && report.status !== "submitted") continue;
    const worker = rows.get(report.workerId) || row(report.workerId, report.workerName);
    rows.set(worker.id, worker);
    const minutes = Math.round(report.hours * 60);
    const work = ["cantiere", "intervento"].includes(report.workKind || "cantiere");
    if (report.status === "approved") worker[work ? "approved" : "leave"] += minutes;
    else worker[work ? "pending" : "pendingLeave"] += minutes;
    worker.entries.push(report);
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function duration(minutes: number) {
  const rest = minutes % 60;
  return Math.floor(minutes / 60) + " h" + (rest ? " " + rest + " min" : "");
}
