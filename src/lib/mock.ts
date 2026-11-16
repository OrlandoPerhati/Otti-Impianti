import { InventoryItem, JobSite, Worker } from '@/types';

export const demoJobSites: JobSite[] = [
  {
    id: 'site-aurora',
    name: 'Residenza Aurora',
    clientName: 'Immobiliare Nord',
    city: 'Milano',
    address: 'Via Torino 24',
    status: 'active',
    totalHours: 128,
    materialCost: 3140,
    workers: 4
  },
  {
    id: 'site-galleria',
    name: 'Galleria Nord',
    clientName: 'Retail Group',
    city: 'Bergamo',
    address: 'Via Roma 10',
    status: 'planned',
    totalHours: 0,
    materialCost: 0,
    workers: 2
  },
  {
    id: 'site-villa',
    name: 'Villa Rossi',
    clientName: 'Famiglia Rossi',
    city: 'Como',
    address: 'Via Lago 6',
    status: 'completed',
    totalHours: 214,
    materialCost: 4800,
    workers: 3
  }
];

export const demoInventory: InventoryItem[] = [
  {
    id: 'inv-cable',
    sku: 'CAV-NYM-325',
    name: 'Cavo NYM 3x2,5',
    category: 'Cavi',
    unit: 'm',
    quantity: 40,
    minStock: 50,
    purchasePrice: 2.30
  },
  {
    id: 'inv-box',
    sku: 'BOX-503',
    name: 'Scatola 503',
    category: 'Scatole',
    unit: 'pz',
    quantity: 320,
    minStock: 100,
    purchasePrice: 0.70
  },
  {
    id: 'inv-panel',
    sku: 'QDR-12',
    name: 'Quadro 12 moduli',
    category: 'Quadri',
    unit: 'pz',
    quantity: 6,
    minStock: 4,
    purchasePrice: 95
  },
  {
    id: 'inv-tube',
    sku: 'TUB-020',
    name: 'Tubo corrugato Ø20',
    category: 'Tubi',
    unit: 'm',
    quantity: 120,
    minStock: 80,
    purchasePrice: 0.70
  }
];

export const demoWorkers: Worker[] = [
  {
    id: 'worker-luca',
    fullName: 'Luca Bianchi',
    roleLabel: 'Elettricista',
    phone: '+39 300 000 0001',
    siteName: 'Residenza Aurora',
    hoursThisMonth: 42,
    reportsThisMonth: 18
  },
  {
    id: 'worker-sara',
    fullName: 'Sara Conti',
    roleLabel: 'Caposquadra',
    phone: '+39 300 000 0002',
    siteName: 'Galleria Nord',
    hoursThisMonth: 38,
    reportsThisMonth: 18
  },
  {
    id: 'worker-giorgio',
    fullName: 'Giorgio Sala',
    roleLabel: 'Installatore',
    phone: '+39 300 000 0003',
    siteName: 'Residenza Aurora',
    hoursThisMonth: 40,
    reportsThisMonth: 18
  }
];
