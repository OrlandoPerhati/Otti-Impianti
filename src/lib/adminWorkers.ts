import { supabase } from "@/lib/supabase";
import { UserRole } from "@/types";

export type AdminWorkerSummary = {
  id: string;
  fullName: string;
  phone: string;
  role: UserRole;
  active: boolean;
  deletionRequestedAt: string | null;
  deletedAt: string | null;
  currentSite: string | null;
  reportCount: number;
  approvedReports: number;
  approvedHours: number;
  reports: Array<{
    id: string;
    siteName: string;
    city: string;
    workDate: string;
    status: "draft" | "submitted" | "approved" | "rejected";
    hours: number;
    description: string;
  }>;
};

function hours(start: string, end: string, breakMinutes: number) {
  const [sh, sm] = start.slice(0, 5).split(":").map(Number);
  const [eh, em] = end.slice(0, 5).split(":").map(Number);
  return Math.max(
    0,
    (eh * 60 + em - sh * 60 - sm - Number(breakMinutes || 0)) / 60,
  );
}

export async function inviteWorker(input: {
  fullName: string;
  email: string;
  phone?: string;
  role: "worker" | "supervisor";
  employmentLevel?: string;
  temporaryPassword: string;
  jobSiteId?: string | null;
}) {
  const { data, error } = await supabase.functions.invoke("create-worker", {
    body: input,
  });
  if (error) {
    let message = error.message;
    const response = error.context;

    if (response && typeof response.json === "function") {
      try {
        const details = await response.json();
        message = details.error || details.message || message;
      } catch {}
    }

    throw new Error(message);
  }
  if (data?.error) throw new Error(data.error);
  return data as { id: string; email: string };
}

export async function fetchAdminWorkerSummary(
  workerId: string,
): Promise<AdminWorkerSummary> {
  const [profileRes, assignmentRes, reportRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, phone, role, active, account_deletion_requested_at, account_deleted_at")
      .eq("id", workerId)
      .single(),
    supabase
      .from("job_assignments")
      .select("job_sites(name)")
      .eq("worker_id", workerId)
      .eq("active", true)
      .order("assigned_on", { ascending: false }),
    supabase
      .from("daily_reports")
      .select(
        `
        id, work_kind, intervention_title, work_date, start_time, end_time, break_minutes, description, status,
        job_sites(name, city)
      `,
      )
      .eq("worker_id", workerId)
      .is("deleted_at", null)
      .order("work_date", { ascending: false }),
  ]);

  if (profileRes.error) throw profileRes.error;
  if (assignmentRes.error) throw assignmentRes.error;
  if (reportRes.error) throw reportRes.error;

  const reports = (reportRes.data || []).map((row: any) => ({
    id: row.id,
    siteName:
      row.job_sites?.name || row.intervention_title || row.work_kind || "—",
    city: row.job_sites?.city || "",
    workDate: row.work_date,
    status: row.status,
    hours: ["permesso", "ferie", "malattia"].includes(row.work_kind)
      ? 0
      : hours(row.start_time, row.end_time, row.break_minutes),
    description: row.description || "",
  }));
  const approved = reports.filter((r) => r.status === "approved");
  const assignment: any = {
    name: [
      ...new Set(
        (assignmentRes.data || [])
          .map((a: any) => a.job_sites?.name)
          .filter(Boolean),
      ),
    ].join(" · "),
  };

  return {
    id: profileRes.data.id,
    fullName: profileRes.data.full_name,
    phone: profileRes.data.phone || "—",
    role: profileRes.data.role as UserRole,
    active: Boolean(profileRes.data.active),
    deletionRequestedAt: profileRes.data.account_deletion_requested_at,
    deletedAt: profileRes.data.account_deleted_at,
    currentSite: assignment?.name || null,
    reportCount: reports.length,
    approvedReports: approved.length,
    approvedHours: approved.reduce((sum, r) => sum + r.hours, 0),
    reports,
  };
}

export async function setWorkerActive(workerId: string, active: boolean) {
  const { error } = await supabase.rpc("set_worker_active", {
    p_worker_id: workerId,
    p_active: active,
  });
  if (error) throw error;
}

export async function setWorkerRole(
  workerId: string,
  role: Extract<UserRole, "worker" | "supervisor">,
) {
  const { error } = await supabase.rpc("set_worker_role", {
    p_worker_id: workerId,
    p_role: role,
  });
  if (error) throw error;
}

/** Why a temporary password was refused, so the screen can explain it in the chosen language. */
export type TemporaryPasswordProblem =
  | "weak_password"
  | "invalid_password"
  | "account_unavailable"
  | "not_deployed"
  | "failed";

export class TemporaryPasswordError extends Error {
  constructor(readonly problem: TemporaryPasswordProblem, message: string) {
    super(message);
    this.name = "TemporaryPasswordError";
  }
}

const reportedProblems: TemporaryPasswordProblem[] = ["weak_password", "invalid_password", "account_unavailable"];

/** The owner gives a worker a new temporary password; the worker must replace it at the next login. */
export async function setTemporaryPassword(workerId: string, temporaryPassword: string) {
  const { data, error } = await supabase.functions.invoke("reset-worker-password", {
    body: { workerId, temporaryPassword },
  });
  if (error) {
    const response = (error as { context?: { status?: unknown; json?: () => Promise<any> } }).context;
    let details: { error?: string; code?: string } | undefined;
    if (typeof response?.json === "function") {
      try { details = await response.json(); } catch {}
    }
    const reported = reportedProblems.find((problem) => problem === details?.code);
    // 404 comes from Supabase itself: the function has not been deployed yet.
    const problem = reported || (response?.status === 404 ? "not_deployed" : "failed");
    throw new TemporaryPasswordError(problem, details?.error || error.message);
  }
  if (!data?.updated) throw new TemporaryPasswordError("failed", data?.error || "The new password could not be confirmed");
}

export async function deleteWorker(workerId: string) {
  const { data, error } = await supabase.functions.invoke("delete-worker", {
    body: { workerId },
  });
  if (error) {
    let message = error.message;
    try {
      const details = await error.context?.json();
      message = details?.error || message;
    } catch {}
    throw new Error(message);
  }
  if (!data?.deleted) throw new Error(data?.error || "Deletion could not be confirmed");
}
