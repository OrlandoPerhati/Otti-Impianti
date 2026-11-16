import { demoMode, supabase } from "@/lib/supabase";
import { signedReportPhotoUrl } from "@/lib/photos";

export type ReportStatus = "draft" | "submitted" | "approved" | "rejected";

export type ReportListItem = {
  id: string;
  siteId: string;
  workerId: string;
  materialNotes?: string;
  workKind?: string;
  workerName: string;
  siteName: string;
  city: string;
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  hours: number;
  description: string;
  status: ReportStatus;
  materialCount: number;
  materialReviewPending?: boolean;
};

export type ReportDetail = {
  id: string;
  materialNotes?: string;
  workKind?: string;
  workerName: string;
  siteName: string;
  city: string;
  address: string;
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  hours: number;
  description: string;
  problems: string | null;
  notes: string | null;
  status: ReportStatus;
  submittedAt: string | null;
  approvedAt: string | null;
  approverName: string | null;
  rejectionNote: string | null;
  materials: Array<{
    itemId: string;
    name: string;
    quantity: number;
    unit: string;
  }>;
  photos: Array<{
    id: string;
    phase: "before" | "during" | "after";
    path: string;
    url: string;
  }>;
};

function calculateHours(start: string, end: string, breakMinutes = 0) {
  const [sh, sm] = start.slice(0, 5).split(":").map(Number);
  const [eh, em] = end.slice(0, 5).split(":").map(Number);
  const total = eh * 60 + em - (sh * 60 + sm) - breakMinutes;
  return Math.max(0, total / 60);
}

function demoDetail(id = "demo-report-1"): ReportDetail {
  return {
    id,
    workerName: "Luca Bianchi",
    siteName: "Residenza Aurora",
    city: "Milano",
    address: "Via Torino 24",
    workDate: "2026-09-22",
    startTime: "08:00",
    endTime: "17:00",
    breakMinutes: 60,
    hours: 8,
    description:
      "Installed cable trays and completed wiring on the second floor.",
    problems: null,
    notes: null,
    status: "approved",
    submittedAt: "2026-09-22T17:10:00+00:00",
    approvedAt: "2026-09-22T17:20:00+00:00",
    approverName: "Owner",
    rejectionNote: null,
    materials: [
      { itemId: "demo-cable", name: "Cavo NYM 3x2,5", quantity: 45, unit: "m" },
      { itemId: "demo-box", name: "Scatola 503", quantity: 12, unit: "pz" },
      {
        itemId: "demo-tube",
        name: "Tubo corrugato Ø20",
        quantity: 30,
        unit: "m",
      },
    ],
    photos: [],
  };
}

export async function fetchAllReports(month?: { start: string; end: string }): Promise<ReportListItem[]> {
  if (demoMode) {
    const report = demoDetail();
    if (month && (report.workDate < month.start || report.workDate >= month.end)) return [];
    return [
      {
        id: report.id,
        siteId: "site-aurora",
        workerId: "worker-luca",
        workKind: "cantiere",
        workerName: report.workerName,
        siteName: report.siteName,
        city: report.city,
        workDate: report.workDate,
        startTime: report.startTime,
        endTime: report.endTime,
        breakMinutes: report.breakMinutes,
        hours: report.hours,
        description: report.description,
        status: report.status,
        materialCount: report.materials.length,
        materialReviewPending: true,
        materialNotes: "Demo receipt awaiting review",
      },
    ];
  }

  const result: ReportListItem[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    let query = supabase
      .from("daily_reports")
      .select(
        `
        id, worker_id,
        work_kind, intervention_title, material_notes, material_reviewed_at,
        work_date,
        start_time,
        end_time,
        break_minutes,
        description,
        status,
        worker:profiles!daily_reports_worker_id_fkey(full_name),
        site:job_sites!daily_reports_job_site_id_fkey(id, name, city),
        report_materials(id)
      `,
      )
      .is("deleted_at", null)
      .order("work_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id");
    if (month) query = query.gte("work_date", month.start).lt("work_date", month.end);
    const { data, error } = await query.range(offset, offset + pageSize - 1);

    if (error) throw error;

    const page = (data || []).map((row: any) => ({
      id: row.id,
      workerId: row.worker_id,
      workKind: row.work_kind || "cantiere",
      siteId: row.site?.id || "",
      workerName: row.worker?.full_name || "—",
      siteName: row.site?.name || row.intervention_title || row.work_kind || "—",
      city: row.site?.city || "",
      workDate: row.work_date,
      startTime: row.start_time?.slice(0, 5) || "",
      endTime: row.end_time?.slice(0, 5) || "",
      breakMinutes: Number(row.break_minutes || 0),
      hours: calculateHours(
        row.start_time || "00:00",
        row.end_time || "00:00",
        Number(row.break_minutes || 0),
      ),
      description: row.description || "",
      status: row.status as ReportStatus,
      materialReviewPending:
        row.status === "approved" &&
        !row.material_reviewed_at &&
        ["cantiere", "intervento"].includes(row.work_kind),
      materialCount: Array.isArray(row.report_materials)
        ? row.report_materials.length
        : 0,
    }));
    result.push(...page);
    if (page.length < pageSize) return result;
  }
}

export async function fetchReportDetail(
  reportId: string,
): Promise<ReportDetail> {
  if (demoMode) return demoDetail(reportId);

  const { data, error } = await supabase
    .from("daily_reports")
    .select(
      `
      id,
      work_kind, intervention_title, material_notes, material_reviewed_at,
      work_date,
      start_time,
      end_time,
      break_minutes,
      description,
      problems,
      notes,
      status,
      submitted_at,
      approved_at,
      rejection_note,
      worker:profiles!daily_reports_worker_id_fkey(full_name),
      site:job_sites!daily_reports_job_site_id_fkey(name, city, address),
      approver:profiles!daily_reports_approved_by_fkey(full_name),
      report_materials(
        quantity,
        item:inventory_items(id, name, unit)
      ),
      report_photos(id, storage_path, phase)
    `,
    )
    .eq("id", reportId)
    .is("deleted_at", null)
    .single();

  if (error) throw error;

  const photoRows = ((data as any).report_photos || []) as Array<{
    id: string;
    storage_path: string;
    phase: "before" | "during" | "after";
  }>;
  const photos = await Promise.all(
    photoRows.map(async (photo) => ({
      id: photo.id,
      phase: photo.phase,
      path: photo.storage_path,
      url: await signedReportPhotoUrl(photo.storage_path).catch(() => ""),
    })),
  );

  return {
    id: data.id,
    workerName: (data as any).worker?.full_name || "—",
    materialNotes: data.material_notes,
    workKind: data.work_kind,
    siteName:
      (data as any).site?.name ||
      data.intervention_title ||
      data.work_kind ||
      "—",
    city: (data as any).site?.city || "",
    address: (data as any).site?.address || "",
    workDate: data.work_date,
    startTime: data.start_time?.slice(0, 5) || "",
    endTime: data.end_time?.slice(0, 5) || "",
    breakMinutes: Number(data.break_minutes || 0),
    hours: calculateHours(
      data.start_time || "00:00",
      data.end_time || "00:00",
      Number(data.break_minutes || 0),
    ),
    description: data.description || "",
    problems: data.problems,
    notes: data.notes,
    status: data.status as ReportStatus,
    submittedAt: data.submitted_at,
    approvedAt: data.approved_at,
    approverName: (data as any).approver?.full_name || null,
    rejectionNote: data.rejection_note,
    materials: ((data as any).report_materials || []).map((rm: any) => ({
      itemId: rm.item?.id || "",
      name: rm.item?.name || "—",
      quantity: Number(rm.quantity || 0),
      unit: rm.item?.unit || "",
    })),
    photos,
  };
}

export async function deleteDailyReport(reportId: string) {
  if (demoMode) return;

  const { error } = await supabase.rpc("delete_daily_report", {
    p_report_id: reportId,
  });

  if (error) throw error;
}
