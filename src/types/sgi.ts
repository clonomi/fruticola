export type UserRole = 'bodega' | 'supervisor' | 'trazabilidad_rol' | 'gerente';

export type AppView =
  | 'login'
  | 'registro'
  | 'stock'
  | 'rutas'
  | 'trazabilidad'
  | 'reportes';

export type FruitSpecies = 'Uvas' | 'Cerezas' | 'Manzanas' | 'Kiwis';

export type FifoPriority = 'Prioridad Alta' | 'Media' | 'Normal';

export type LotStatus =
  | 'En Cámara'
  | 'Priorizado a Packing'
  | 'En Línea de Packing'
  | 'Cargado en Contenedor';

export interface SgiUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  roleTitle: string;
  active: boolean;
  lastAccess: string;
}

export interface TimelineStage {
  step: number;
  title: string;
  detail: string;
  timestamp: string;
  completed: boolean;
  isCurrent?: boolean;
}

export interface AuditEntry {
  id: string;
  lotId: string;
  timestamp: string;
  userName: string;
  userRole: string;
  action: string;
  syncStatus: string;
  pendingSync?: boolean;
}

export interface Lot {
  id: string;
  rfid: string;
  species: FruitSpecies;
  variety: string;
  weightKg: number;
  producer: string;
  cuartel: string;
  harvestDate: string; // YYYY-MM-DD
  quality: string;
  chamberId: string;
  chamberName: string;
  rack: string;
  priority: FifoPriority;
  status: LotStatus;
  containerId?: string;
  timeline: TimelineStage[];
}

export interface ColdChamber {
  id: string;
  name: string;
  speciesLabel: string;
  temperatureC: number;
  occupancyPct: number;
  capacityKg: number;
  racks: string[];
  alertState: 'normal' | 'warning';
}

export interface UrgentAlert {
  id: string;
  lotId: string;
  severity: 'critical' | 'warning' | 'info';
  badgeLabel: string;
  title: string;
  subtitle: string;
  chamberName: string;
  targetLine?: string;
}

export interface ApiConnector {
  id: string;
  name: string;
  description: string;
  status: 'En línea' | 'Sincronizando' | 'Degradado';
  lastSync: string;
  latencyMs: number;
}

export type RouteStatus =
  | 'Ruta Planificada'
  | 'Enviada a Bodega'
  | 'En Tránsito'
  | 'Recibida en Packing'
  | 'Despachada a Contenedor';

export interface ExportTruck {
  id: string;
  name: string;
  plate: string;
  driverName: string;
  capacityKg: number;
  status: 'Disponible' | 'En Ruta';
  currentLotId?: string;
  currentDestination?: string;
}

export interface TransferRoute {
  id: string;
  lotId: string;
  weightKg?: number;
  truckId: string;
  truckName: string;
  originChamberId: string;
  originChamberName: string;
  originRack: string;
  destination: string;
  corridorPath: string;
  distanceMeters: number;
  estimatedMinutes: number;
  status: RouteStatus;
  assignedBodega: string;
  assignedSupervisor: string;
  updatedAt: string;
  fifoScore: number;
}

export type RouteRequestStatus = 'Pendiente' | 'Aceptada' | 'Rechazada';

export interface RouteRequest {
  id: string;
  lotId: string;
  rfid: string;
  species: FruitSpecies;
  variety: string;
  weightKg: number;
  truckId: string;
  truckName: string;
  chamberId: string;
  chamberName: string;
  rack: string;
  destination: string;
  notes?: string;
  requestedBy: string;
  requestedAt: string;
  status: RouteRequestStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
}
