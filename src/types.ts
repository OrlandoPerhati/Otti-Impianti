export type UserRole = 'worker' | 'supervisor' | 'admin';

export type AppUser = {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  mustChangePassword: boolean;
  active: boolean;
};

export type JobSite = {
  id: string;
  name: string;
  clientName: string;
  city: string;
  address: string;
  status: 'planned' | 'active' | 'completed';
  totalHours?: number;
  materialCost?: number;
  workers?: number;
};

export type InventoryItem = {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  minStock: number;
  purchasePrice: number;
};

export type Worker = {
  id: string;
  fullName: string;
  roleLabel: string;
  phone: string;
  siteName: string;
  hoursThisMonth: number;
  reportsThisMonth: number;
};
