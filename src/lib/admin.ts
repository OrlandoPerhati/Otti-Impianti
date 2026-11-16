import { supabase } from '@/lib/supabase';

export type ManagedJobStatus = 'planned' | 'active' | 'completed';

export type ManagedJobSite = {
  id: string;
  name: string;
  clientName: string;
  address: string;
  city: string;
  status: ManagedJobStatus;
  startDate: string | null;
  endDate: string | null;
  notes: string | null;
};

export type ManagedWorker = {
  id: string;
  fullName: string;
  phone: string;
  role: 'worker' | 'supervisor';
};

export type JobSiteManagementData = {
  site: ManagedJobSite;
  assignedWorkers: ManagedWorker[];
  availableWorkers: ManagedWorker[];
};

function normalizeSite(row: any): ManagedJobSite {
  return {
    id: row.id,
    name: row.name,
    clientName: row.client_name,
    address: row.address,
    city: row.city,
    status:
      row.status === 'active'
        ? 'active'
        : row.status === 'completed'
          ? 'completed'
          : 'planned',
    startDate: row.start_date,
    endDate: row.end_date,
    notes: row.notes
  };
}

function normalizeWorker(row: any): ManagedWorker {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone || '—',
    role: row.role === 'supervisor' ? 'supervisor' : 'worker'
  };
}

export async function createJobSite(input: {
  name: string;
  clientName: string;
  address: string;
  city: string;
  status: ManagedJobStatus;
  startDate?: string | null;
  notes?: string | null;
}) {
  const {
    data: { user },
    error: userError
  } = await supabase.auth.getUser();

  if (userError) throw userError;
  if (!user) throw new Error('Not authenticated');

  const { data, error } = await supabase
    .from('job_sites')
    .insert({
      name: input.name.trim(),
      client_name: input.clientName.trim(),
      address: input.address.trim(),
      city: input.city.trim(),
      status: input.status,
      start_date: input.startDate || null,
      notes: input.notes?.trim() || null,
      created_by: user.id
    })
    .select('id')
    .single();

  if (error) throw error;
  return data.id as string;
}

export async function updateJobSite(
  jobSiteId: string,
  input: {
    name: string;
    clientName: string;
    address: string;
    city: string;
    status: ManagedJobStatus;
    startDate?: string | null;
    endDate?: string | null;
    notes?: string | null;
  }
) {
  const { error } = await supabase
    .from('job_sites')
    .update({
      name: input.name.trim(),
      client_name: input.clientName.trim(),
      address: input.address.trim(),
      city: input.city.trim(),
      status: input.status,
      start_date: input.startDate || null,
      end_date: input.endDate || null,
      notes: input.notes?.trim() || null
    })
    .eq('id', jobSiteId)
    .select('id')
    .single();

  if (error) throw error;
}

export async function fetchJobSiteManagement(
  jobSiteId: string
): Promise<JobSiteManagementData> {
  const [
    { data: siteRow, error: siteError },
    { data: assignmentRows, error: assignmentError },
    { data: workerRows, error: workerError }
  ] = await Promise.all([
    supabase
      .from('job_sites')
      .select(
        'id, name, client_name, address, city, status, start_date, end_date, notes'
      )
      .eq('id', jobSiteId)
      .single(),

    supabase
      .from('job_assignments')
      .select(`
        worker:profiles!job_assignments_worker_id_fkey(
          id,
          full_name,
          phone,
          role
        )
      `)
      .eq('job_site_id', jobSiteId)
      .eq('active', true),

    supabase
      .from('profiles')
      .select('id, full_name, phone, role')
      .in('role', ['worker', 'supervisor'])
      .eq('active', true)
      .order('full_name')
  ]);

  if (siteError) throw siteError;
  if (assignmentError) throw assignmentError;
  if (workerError) throw workerError;

  const assignedWorkers = (assignmentRows || [])
    .map((row: any) => row.worker)
    .filter(Boolean)
    .map(normalizeWorker);

  const assignedIds = new Set(assignedWorkers.map((worker) => worker.id));

  const availableWorkers = (workerRows || [])
    .map(normalizeWorker)
    .filter((worker) => !assignedIds.has(worker.id));

  return {
    site: normalizeSite(siteRow),
    assignedWorkers,
    availableWorkers
  };
}

export async function assignWorkerToJobSite(
  jobSiteId: string,
  workerId: string
) {
  const { error } = await supabase.rpc('assign_worker_to_job_site', {
    p_job_site_id: jobSiteId,
    p_worker_id: workerId
  });

  if (error) throw error;
}

export async function removeWorkerFromJobSite(
  jobSiteId: string,
  workerId: string
) {
  const { error } = await supabase.rpc('remove_worker_from_job_site', {
    p_job_site_id: jobSiteId,
    p_worker_id: workerId
  });

  if (error) throw error;
}
