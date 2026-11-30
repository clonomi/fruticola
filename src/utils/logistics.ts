import { ExportTruck, Lot, RouteStatus, TransferRoute } from '../types/sgi';

export const MAX_SIMULTANEOUS_EXPORTS = 10;
export const TRUCK_LOAD_UNIT_KG = 1500;

export const ACTIVE_ROUTE_STATUSES: ReadonlySet<RouteStatus> = new Set([
  'Enviada a Bodega',
  'En Tránsito',
  'Recibida en Packing',
]);

export function isRouteActive(status: RouteStatus): boolean {
  return ACTIVE_ROUTE_STATUSES.has(status);
}

export function calculateRequiredTruckUnits(weightKg: number): number {
  const safeWeight = Number.isFinite(weightKg) && weightKg > 0 ? weightKg : 1000;
  return Math.max(1, Math.min(4, Math.ceil(safeWeight / TRUCK_LOAD_UNIT_KG)));
}

export function getAvailableTrucks(trucks: ExportTruck[]): ExportTruck[] {
  return trucks.filter((t) => t.status === 'Disponible');
}

export function getActiveRoutesCount(routes: TransferRoute[]): number {
  return routes.filter((r) => isRouteActive(r.status)).length;
}

export function allocateTrucksForExport(
  trucks: ExportTruck[],
  activeRoutesCount: number,
  desiredUnits: number,
  preferredTruckId?: string
): { allowed: boolean; allocated: ExportTruck[]; reason?: string } {
  const available = getAvailableTrucks(trucks);
  const remainingSlots = Math.max(0, MAX_SIMULTANEOUS_EXPORTS - activeRoutesCount);

  if (available.length === 0 || remainingSlots === 0) {
    return {
      allowed: false,
      allocated: [],
      reason:
        'Límite máximo alcanzado: los 10 camiones de la empresa ya están en exportación simultánea (10/10). Finalice una ruta activa para liberar flota.',
    };
  }

  const count = Math.max(1, Math.min(desiredUnits, available.length, remainingSlots));
  const ordered = [
    ...available.filter((t) => t.id === preferredTruckId),
    ...available.filter((t) => t.id !== preferredTruckId),
  ].slice(0, count);

  return { allowed: true, allocated: ordered };
}

export function computeOptimalCorridor(
  chamberName: string,
  rack: string,
  destination: string,
  truckName = 'Camión 02'
): { corridorPath: string; distanceMeters: number; estimatedMinutes: number } {
  const shortCam = chamberName.replace('Cámara ', 'Cám. ');
  const destLower = destination.toLowerCase();

  let distanceKm = 112;
  let estimatedMinutes = 90;
  if (destLower.includes('san antonio')) {
    distanceKm = 132;
    estimatedMinutes = 105;
  } else if (destLower.includes('valparaíso') || destLower.includes('valparaiso')) {
    distanceKm = 118;
    estimatedMinutes = 95;
  } else if (
    destLower.includes('aeropuerto') ||
    destLower.includes('scl') ||
    destLower.includes('santiago')
  ) {
    distanceKm = 48;
    estimatedMinutes = 42;
  } else if (destLower.includes('coronel') || destLower.includes('talcahuano')) {
    distanceKm = 485;
    estimatedMinutes = 340;
  } else if (destLower.includes('coquimbo')) {
    distanceKm = 430;
    estimatedMinutes = 310;
  }

  const cleanDest = destination.trim() || 'Destino Externo';
  const corridorPath = `Planta Packing (${shortCam} · ${rack.replace('Rack ', '')}) → ${truckName} → ${cleanDest}`;
  return { corridorPath, distanceMeters: distanceKm, estimatedMinutes };
}

export function computeFifoScore(lot: Lot): number {
  const priorityBonus =
    lot.priority === 'Prioridad Alta' ? 35 : lot.priority === 'Media' ? 20 : 5;
  const dayNum = Number(lot.harvestDate.split('-')[2] || '28');
  const ageBonus = Math.max(0, 35 - dayNum) * 2;
  return Math.min(100, priorityBonus + ageBonus);
}

export function computeChamberAlertState(
  temperatureC: number,
  occupancyPct: number
): 'normal' | 'warning' {
  return temperatureC >= 1.2 || occupancyPct >= 88 ? 'warning' : 'normal';
}

export function releaseTruckAndSyncRoutes(
  trucks: ExportTruck[],
  routes: TransferRoute[],
  truckId: string,
  timestamp: string
): { trucks: ExportTruck[]; routes: TransferRoute[]; releasedTruckName: string } {
  const targetTruck = trucks.find((t) => t.id === truckId);
  const releasedTruckName = targetTruck?.name || truckId;

  const nextTrucks = trucks.map((t) =>
    t.id === truckId
      ? {
          ...t,
          status: 'Disponible' as const,
          currentLotId: undefined,
          currentDestination: undefined,
        }
      : t
  );

  const nextRoutes = routes.map((r) =>
    r.truckId === truckId && isRouteActive(r.status)
      ? {
          ...r,
          status: 'Despachada a Contenedor' as const,
          updatedAt: timestamp,
        }
      : r
  );

  return { trucks: nextTrucks, routes: nextRoutes, releasedTruckName };
}
