import { demoInventory, demoJobSites, demoWorkers } from "@/lib/mock";
import { demoMode, supabase } from "@/lib/supabase";
import { InventoryItem, JobSite, Worker } from "@/types";
import { signedReportPhotoUrl } from "@/lib/photos";
import {
  businessDateISO,
  businessMonthStartISO,
  businessYesterdayISO,
} from "@/lib/date";

export type WorkerHomeData = {
  site: JobSite | null;
  sites?: JobSite[];
  recentReports: Array<{
    id: string;
    workDate: string;
    hours: number;
    description: string;
    status: "draft" | "submitted" | "approved" | "rejected";
  }>;
};

export type PendingReport = {
  id: string;
  workerName: string;
  siteName: string;
  city: string;
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  hours: number;
  description: string;
  problems: string | null;
  status: "submitted" | "approved" | "rejected" | "draft";
  materials: Array<{ name: string; quantity: number; unit: string }>;
};

export type JobSiteDetail = {
  site: JobSite & {
    startDate: string | null;
    endDate: string | null;
    notes: string | null;
  };
  workers: Array<{
    id: string;
    fullName: string;
    phone: string;
    role: string;
  }>;
  reports: Array<{
    id: string;
    workerName: string;
    workDate: string;
    hours: number;
    description: string;
    status: "draft" | "submitted" | "approved" | "rejected";
  }>;
  materials: Array<{
    itemId: string;
    name: string;
    unit: string;
    quantity: number;
    cost: number;
  }>;
  photos: Array<{
    id: string;
    reportId: string;
    workerName: string;
    workDate: string;
    path: string;
    phase: "before" | "during" | "after";
    url: string;
  }>;
  totals: {
    approvedHours: number;
    materialCost: number;
    workerCount: number;
    reportCount: number;
    photoCount: number;
  };
};

export type DashboardMetrics = {
  activeSites: number;
  techniciansToday: number;
  hoursToday: number;
  materialsToday: number;
  lowStockCount: number;
};

function calculateHours(start: string, end: string, breakMinutes = 0) {
  const [sh, sm] = start.slice(0, 5).split(":").map(Number);
  const [eh, em] = end.slice(0, 5).split(":").map(Number);
  const total = eh * 60 + em - (sh * 60 + sm) - breakMinutes;
  return Math.max(0, total / 60);
}

export function readableSupabaseError(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (error && typeof error === "object") {
    const candidate = error as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
    };

    const parts = [
      typeof candidate.message === "string" ? candidate.message : null,
      typeof candidate.details === "string" ? candidate.details : null,
      typeof candidate.hint === "string" ? candidate.hint : null,
    ].filter(Boolean);

    if (parts.length) {
      return parts.join("\n");
    }
  }

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  return fallback;
}

export async function fetchWorkerTodayReport(
  workerId: string,
  jobSiteId: string,
  workDate = businessDateISO(),
): Promise<{
  id: string;
  status: "draft" | "submitted" | "approved" | "rejected";
} | null> {
  if (demoMode) return null;

  const { data, error } = await supabase
    .from("daily_reports")
    .select("id, status")
    .eq("worker_id", workerId)
    .eq("job_site_id", jobSiteId)
    .eq("work_date", workDate)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;

  return data
    ? {
        id: data.id,
        status: data.status as "draft" | "submitted" | "approved" | "rejected",
      }
    : null;
}

export async function fetchJobSites(): Promise<JobSite[]> {
  if (demoMode) return demoJobSites;

  const { data, error } = await supabase
    .from("job_sites")
    .select("id, name, client_name, city, address, status")
    .neq("status", "cancelled")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data || []).map((row: any) => ({
    id: row.id,
    name: row.name,
    clientName: row.client_name,
    city: row.city,
    address: row.address,
    status:
      row.status === "active"
        ? "active"
        : row.status === "completed"
          ? "completed"
          : "planned",
  }));
}

export async function fetchInventory(): Promise<InventoryItem[]> {
  if (demoMode) return demoInventory;

  const { data, error } = await supabase.rpc("inventory_catalog");
  if (error) throw error;

  return (data || []).map((row: any) => ({
    id: row.id,
    sku: row.sku,
    name: row.name,
    category: row.category,
    unit: row.unit,
    quantity: Number(row.quantity || 0),
    minStock: Number(row.min_stock || 0),
    purchasePrice: Number(row.purchase_price || 0),
  }));
}

export async function fetchWorkers(): Promise<Worker[]> {
  if (demoMode) return demoWorkers;

  const monthStartText = businessMonthStartISO();

  const [profilesRes, assignmentsRes, reportsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, phone, role, employment_level")
      .in("role", ["worker", "supervisor"])
      .eq("active", true)
      .order("full_name"),
    supabase
      .from("job_assignments")
      .select("worker_id, active, job_sites(name)")
      .eq("active", true),
    supabase
      .from("daily_reports")
      .select("worker_id, start_time, end_time, break_minutes, status")
      .in("work_kind", ["cantiere", "intervento"])
      .gte("work_date", monthStartText)
      .in("status", ["submitted", "approved"]),
  ]);

  if (profilesRes.error) throw profilesRes.error;
  if (assignmentsRes.error) throw assignmentsRes.error;
  if (reportsRes.error) throw reportsRes.error;

  const siteByWorker = new Map<string, string>();
  for (const assignment of assignmentsRes.data || []) {
    const site: any = assignment.job_sites;
    if (site?.name) {
      const old = siteByWorker.get(assignment.worker_id);
      if (!old?.includes(site.name))
        siteByWorker.set(
          assignment.worker_id,
          old ? `${old} · ${site.name}` : site.name,
        );
    }
  }

  const stats = new Map<string, { hours: number; reports: number }>();
  for (const report of reportsRes.data || []) {
    const current = stats.get(report.worker_id) || { hours: 0, reports: 0 };
    current.hours += calculateHours(
      report.start_time,
      report.end_time,
      report.break_minutes,
    );
    current.reports += 1;
    stats.set(report.worker_id, current);
  }

  return (profilesRes.data || []).map((row: any) => ({
    id: row.id,
    fullName: row.full_name,
    roleLabel: row.employment_level?.replace("_", " · ") || "Operaio",
    phone: row.phone || "—",
    siteName: siteByWorker.get(row.id) || "—",
    hoursThisMonth: stats.get(row.id)?.hours || 0,
    reportsThisMonth: stats.get(row.id)?.reports || 0,
  }));
}

export async function fetchWorkerHome(
  workerId: string,
): Promise<WorkerHomeData> {
  if (demoMode) {
    return {
      site: demoJobSites[0],
      recentReports: [
        {
          id: "demo-r1",
          workDate: businessYesterdayISO(),
          hours: 7.5,
          description: "Floor 1 electrical panel",
          status: "approved",
        },
        {
          id: "demo-r2",
          workDate: "2026-09-19",
          hours: 8,
          description: "Conduit layout",
          status: "approved",
        },
      ],
    };
  }

  const { data: assignmentData, error: assignmentError } = await supabase
    .from("job_assignments")
    .select("job_sites(id, name, client_name, city, address, status)")
    .eq("worker_id", workerId)
    .eq("active", true)
    .order("assigned_on", { ascending: false });

  if (assignmentError) throw assignmentError;

  const allSites: JobSite[] = [
    ...new Map(
      (assignmentData || [])
        .map((a: any) => a.job_sites)
        .filter(Boolean)
        .map((s: any) => [
          s.id,
          {
            id: s.id,
            name: s.name,
            clientName: s.client_name,
            city: s.city,
            address: s.address,
            status: s.status,
          },
        ]),
    ).values(),
  ] as JobSite[];
  const rawSite: any = assignmentData?.[0]?.job_sites;
  const site: JobSite | null = rawSite
    ? {
        id: rawSite.id,
        name: rawSite.name,
        clientName: rawSite.client_name,
        city: rawSite.city,
        address: rawSite.address,
        status:
          rawSite.status === "active"
            ? "active"
            : rawSite.status === "completed"
              ? "completed"
              : "planned",
      }
    : null;

  const { data: reports, error: reportError } = await supabase
    .from("daily_reports")
    .select(
      "id, work_date, start_time, end_time, break_minutes, description, status",
    )
    .eq("worker_id", workerId)
    .order("work_date", { ascending: false })
    .limit(5);

  if (reportError) throw reportError;

  return {
    site,
    sites: allSites,
    recentReports: (reports || []).map((row: any) => ({
      id: row.id,
      workDate: row.work_date,
      hours: calculateHours(row.start_time, row.end_time, row.break_minutes),
      description: row.description,
      status: row.status,
    })),
  };
}

export async function submitDailyReport(input: {
  workerId: string;
  jobSiteId: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  description: string;
  problems?: string;
  materials?: Array<{
    itemId: string;
    quantity: number;
  }>;
  workDate?: string;
}) {
  if (demoMode) return { id: "demo-report", demo: true };

  const materials = (input.materials || [])
    .filter(
      (material) =>
        Boolean(material.itemId) &&
        Number.isFinite(material.quantity) &&
        material.quantity > 0,
    )
    .map((material) => ({
      item_id: material.itemId,
      quantity: material.quantity,
    }));

  const { data, error } = await supabase.rpc("create_and_submit_daily_report", {
    p_job_site_id: input.jobSiteId,
    p_work_date: input.workDate || businessDateISO(),
    p_start_time: input.startTime,
    p_end_time: input.endTime,
    p_break_minutes: input.breakMinutes,
    p_description: input.description.trim(),
    p_problems: input.problems?.trim() || null,
    p_notes: null,
    p_materials: materials,
  });

  if (error) throw error;
  return { id: data as string, demo: false };
}

export async function fetchPendingReports(): Promise<PendingReport[]> {
  if (demoMode) {
    return [
      {
        id: "demo-pending-1",
        workerName: "Luca Bianchi",
        siteName: "Residenza Aurora",
        city: "Milano",
        workDate: businessDateISO(),
        startTime: "08:00",
        endTime: "17:00",
        breakMinutes: 60,
        hours: 8,
        description: "Installed conduits and wired electrical panel Q3.",
        problems: null,
        status: "submitted",
        materials: [{ name: "Cavo NYM 3x2,5", quantity: 45, unit: "m" }],
      },
    ];
  }

  const { data, error } = await supabase
    .from("daily_reports")
    .select(
      `
      id,
      work_kind, intervention_title,
      work_date,
      start_time,
      end_time,
      break_minutes,
      description,
      problems,
      status,
      worker:profiles!daily_reports_worker_id_fkey(full_name),
      site:job_sites!daily_reports_job_site_id_fkey(name, city),
      report_materials(
        quantity,
        item:inventory_items(name, unit)
      )
    `,
    )
    .eq("status", "submitted")
    .order("work_date", { ascending: true });

  if (error) throw error;

  return (data || []).map((row: any) => ({
    id: row.id,
    workerName: row.worker?.full_name || "—",
    siteName: row.site?.name || row.intervention_title || row.work_kind || "—",
    city: row.site?.city || "",
    workDate: row.work_date,
    startTime: row.start_time?.slice(0, 5) || "",
    endTime: row.end_time?.slice(0, 5) || "",
    breakMinutes: row.break_minutes || 0,
    hours: calculateHours(row.start_time, row.end_time, row.break_minutes),
    description: row.description,
    problems: row.problems,
    status: row.status,
    materials: (row.report_materials || []).map((rm: any) => ({
      name: rm.item?.name || "—",
      quantity: Number(rm.quantity),
      unit: rm.item?.unit || "",
    })),
  }));
}

export async function approveDailyReport(reportId: string) {
  if (demoMode) return;
  const { error } = await supabase.rpc("approve_daily_report", {
    p_report_id: reportId,
  });
  if (error) throw error;
}

export async function rejectDailyReport(reportId: string, reason: string) {
  if (demoMode) return;
  const { error } = await supabase.rpc("reject_daily_report", {
    p_report_id: reportId,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function fetchDashboardMetrics(): Promise<DashboardMetrics> {
  if (demoMode) {
    return {
      activeSites: 6,
      techniciansToday: 14,
      hoursToday: 96,
      materialsToday: 1200,
      lowStockCount: 1,
    };
  }

  const { data, error } = await supabase.rpc("management_dashboard_metrics");
  if (error) throw error;

  const row: any = Array.isArray(data) ? data[0] : data;
  return {
    activeSites: Number(row?.active_sites || 0),
    techniciansToday: Number(row?.technicians_today || 0),
    hoursToday: Number(row?.hours_today || 0),
    materialsToday: Number(row?.materials_today || 0),
    lowStockCount: Number(row?.low_stock_count || 0),
  };
}

export async function fetchJobSiteDetail(
  jobSiteId: string,
): Promise<JobSiteDetail> {
  if (demoMode) {
    const demoSite =
      demoJobSites.find((site) => site.id === jobSiteId) || demoJobSites[0];
    return {
      site: {
        ...demoSite,
        startDate: "2026-09-01",
        endDate: null,
        notes: "Electrical installation and finishing works.",
      },
      workers: demoWorkers.slice(0, demoSite.workers || 3).map((worker) => ({
        id: worker.id,
        fullName: worker.fullName,
        phone: worker.phone,
        role: worker.roleLabel,
      })),
      reports: [
        {
          id: "demo-detail-report-1",
          workerName: "Luca Bianchi",
          workDate: businessDateISO(),
          hours: 8,
          description: "Installed conduits and wired electrical panel Q3.",
          status: "approved",
        },
      ],
      materials: [
        {
          itemId: "inv-cable",
          name: "Cavo NYM 3x2,5",
          unit: "m",
          quantity: 45,
          cost: 103.5,
        },
      ],
      photos: [],
      totals: {
        approvedHours: demoSite.totalHours || 0,
        materialCost: demoSite.materialCost || 0,
        workerCount: demoSite.workers || 0,
        reportCount: 1,
        photoCount: 0,
      },
    };
  }

  const { data: siteRow, error: siteError } = await supabase
    .from("job_sites")
    .select(
      "id, name, client_name, city, address, status, start_date, end_date, notes",
    )
    .eq("id", jobSiteId)
    .single();

  if (siteError) throw siteError;

  const { data: assignmentRows, error: assignmentError } = await supabase
    .from("job_assignments")
    .select(
      `
      worker:profiles!job_assignments_worker_id_fkey(id, full_name, phone, role)
    `,
    )
    .eq("job_site_id", jobSiteId)
    .eq("active", true);

  if (assignmentError) throw assignmentError;

  const { data: reportRows, error: reportError } = await supabase
    .from("daily_reports")
    .select(
      `
      id,
      work_kind, intervention_title,
      work_date,
      start_time,
      end_time,
      break_minutes,
      description,
      status,
      worker:profiles!daily_reports_worker_id_fkey(full_name),
      report_materials(
        quantity,
        item:inventory_items(id, name, unit, purchase_price)
      ),
      report_photos(id, storage_path, phase)
    `,
    )
    .eq("job_site_id", jobSiteId)
    .order("work_date", { ascending: false });

  if (reportError) throw reportError;

  const workers = (assignmentRows || [])
    .map((row: any) => row.worker)
    .filter(Boolean)
    .map((worker: any) => ({
      id: worker.id,
      fullName: worker.full_name,
      phone: worker.phone || "—",
      role: worker.role === "supervisor" ? "Supervisor" : "Electrician",
    }));

  const reports = (reportRows || []).map((row: any) => ({
    id: row.id,
    workerName: row.worker?.full_name || "—",
    workDate: row.work_date,
    hours: calculateHours(row.start_time, row.end_time, row.break_minutes || 0),
    description: row.description,
    status: row.status,
  }));

  const approvedRows = (reportRows || []).filter(
    (row: any) => row.status === "approved",
  );
  const materialMap = new Map<
    string,
    {
      itemId: string;
      name: string;
      unit: string;
      quantity: number;
      cost: number;
    }
  >();

  for (const report of approvedRows as any[]) {
    for (const material of report.report_materials || []) {
      const item = material.item;
      if (!item) continue;
      const quantity = Number(material.quantity || 0);
      const purchasePrice = Number(item.purchase_price || 0);
      const existing = materialMap.get(item.id) || {
        itemId: item.id,
        name: item.name,
        unit: item.unit,
        quantity: 0,
        cost: 0,
      };
      existing.quantity += quantity;
      existing.cost += quantity * purchasePrice;
      materialMap.set(item.id, existing);
    }
  }

  const approvedHours = approvedRows.reduce(
    (sum: number, row: any) =>
      sum +
      calculateHours(row.start_time, row.end_time, row.break_minutes || 0),
    0,
  );

  const materials = Array.from(materialMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const materialCost = materials.reduce((sum, item) => sum + item.cost, 0);

  const photoInputs: Array<{
    id: string;
    reportId: string;
    workerName: string;
    workDate: string;
    phase: "before" | "during" | "after";
    path: string;
  }> = [];
  for (const report of (reportRows || []) as any[]) {
    for (const photo of report.report_photos || []) {
      photoInputs.push({
        id: photo.id,
        reportId: report.id,
        workerName: report.worker?.full_name || "—",
        workDate: report.work_date,
        phase: photo.phase,
        path: photo.storage_path,
      });
    }
  }
  const photos = await Promise.all(
    photoInputs.map(async (photo) => ({
      ...photo,
      url: await signedReportPhotoUrl(photo.path),
    })),
  );

  return {
    site: {
      id: siteRow.id,
      name: siteRow.name,
      clientName: siteRow.client_name,
      city: siteRow.city,
      address: siteRow.address,
      status:
        siteRow.status === "active"
          ? "active"
          : siteRow.status === "completed"
            ? "completed"
            : "planned",
      startDate: siteRow.start_date,
      endDate: siteRow.end_date,
      notes: siteRow.notes,
    },
    workers,
    reports,
    materials,
    photos,
    totals: {
      approvedHours,
      materialCost,
      workerCount: workers.length,
      reportCount: reports.length,
      photoCount: photos.length,
    },
  };
}
