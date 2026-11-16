import { demoMode, supabase } from '@/lib/supabase';

export type JobSiteWorkerReport = {
  id: string;
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  hours: number;
  description: string;
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  materialCount: number;
};

export type JobSiteWorkerDetail = {
  worker: {
    id: string;
    fullName: string;
    phone: string;
    role: string;
  };
  site: {
    id: string;
    name: string;
    city: string;
  };
  reports: JobSiteWorkerReport[];
  totals: {
    reportCount: number;
    approvedReportCount: number;
    approvedHours: number;
  };
};

function calculateHours(start: string, end: string, breakMinutes = 0) {
  const [sh, sm] = start.slice(0, 5).split(':').map(Number);
  const [eh, em] = end.slice(0, 5).split(':').map(Number);
  const total =
    eh * 60 + em -
    (sh * 60 + sm) -
    Number(breakMinutes || 0);

  return Math.max(0, total / 60);
}

export async function fetchJobSiteWorkerDetail(
  workerId: string,
  jobSiteId: string
): Promise<JobSiteWorkerDetail> {
  if (demoMode) {
    const reports: JobSiteWorkerReport[] = [
      {
        id: 'demo-worker-report-1',
        workDate: '2026-09-22',
        startTime: '08:00',
        endTime: '17:00',
        breakMinutes: 60,
        hours: 8,
        description: 'Installed cable trays and completed wiring on the second floor.',
        status: 'approved',
        materialCount: 3
      },
      {
        id: 'demo-worker-report-2',
        workDate: '2026-09-21',
        startTime: '08:00',
        endTime: '16:30',
        breakMinutes: 30,
        hours: 8,
        description: 'Prepared conduits and junction boxes.',
        status: 'submitted',
        materialCount: 2
      }
    ];

    return {
      worker: {
        id: workerId,
        fullName: 'Luca Bianchi',
        phone: '+39 300 000 0001',
        role: 'Electrician'
      },
      site: {
        id: jobSiteId,
        name: 'Residenza Aurora',
        city: 'Milano'
      },
      reports,
      totals: {
        reportCount: reports.length,
        approvedReportCount: reports.filter((report) => report.status === 'approved').length,
        approvedHours: reports
          .filter((report) => report.status === 'approved')
          .reduce((sum, report) => sum + report.hours, 0)
      }
    };
  }

  const [
    { data: workerRow, error: workerError },
    { data: siteRow, error: siteError },
    { data: reportRows, error: reportError }
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, phone, role')
      .eq('id', workerId)
      .single(),

    supabase
      .from('job_sites')
      .select('id, name, city')
      .eq('id', jobSiteId)
      .single(),

    supabase
      .from('daily_reports')
      .select(`
        id,
        work_date,
        start_time,
        end_time,
        break_minutes,
        description,
        status,
        report_materials(id)
      `)
      .eq('worker_id', workerId)
      .eq('job_site_id', jobSiteId)
      .is('deleted_at', null)
      .order('work_date', { ascending: false })
      .order('created_at', { ascending: false })
  ]);

  if (workerError) throw workerError;
  if (siteError) throw siteError;
  if (reportError) throw reportError;

  const reports: JobSiteWorkerReport[] = (reportRows || []).map((row: any) => ({
    id: row.id,
    workDate: row.work_date,
    startTime: row.start_time?.slice(0, 5) || '',
    endTime: row.end_time?.slice(0, 5) || '',
    breakMinutes: Number(row.break_minutes || 0),
    hours: calculateHours(
      row.start_time || '00:00',
      row.end_time || '00:00',
      Number(row.break_minutes || 0)
    ),
    description: row.description || '',
    status: row.status,
    materialCount: Array.isArray(row.report_materials)
      ? row.report_materials.length
      : 0
  }));

  const approvedReports = reports.filter(
    (report) => report.status === 'approved'
  );

  return {
    worker: {
      id: workerRow.id,
      fullName: workerRow.full_name,
      phone: workerRow.phone || '—',
      role:
        workerRow.role === 'supervisor'
          ? 'Supervisor'
          : workerRow.role === 'admin'
            ? 'Admin'
            : 'Electrician'
    },
    site: {
      id: siteRow.id,
      name: siteRow.name,
      city: siteRow.city
    },
    reports,
    totals: {
      reportCount: reports.length,
      approvedReportCount: approvedReports.length,
      approvedHours: approvedReports.reduce(
        (sum, report) => sum + report.hours,
        0
      )
    }
  };
}
