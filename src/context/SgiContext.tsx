import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  INITIAL_ALERTS,
  INITIAL_AUDIT_LOGS,
  INITIAL_CHAMBERS,
  INITIAL_CONNECTORS,
  INITIAL_LOTS,
  INITIAL_ROUTES,
  INITIAL_ROUTE_REQUESTS,
  INITIAL_TRUCKS,
  INITIAL_USERS,
} from '../data/initialData';
import {
  ApiConnector,
  AppView,
  AuditEntry,
  ColdChamber,
  ExportTruck,
  FifoPriority,
  FruitSpecies,
  Lot,
  LotStatus,
  RouteRequest,
  RouteStatus,
  SgiUser,
  TransferRoute,
  UrgentAlert,
  UserRole,
} from '../types/sgi';
import {
  allocateTrucksForExport,
  calculateRequiredTruckUnits,
  computeChamberAlertState,
  computeFifoScore,
  computeOptimalCorridor,
  getActiveRoutesCount,
  MAX_SIMULTANEOUS_EXPORTS,
  releaseTruckAndSyncRoutes,
  TRUCK_LOAD_UNIT_KG,
} from '../utils/logistics';

export { computeOptimalCorridor, MAX_SIMULTANEOUS_EXPORTS };

const STORAGE_KEY = 'sgi_fruticola_state_v1';

interface PersistedState {
  lots: Lot[];
  chambers: ColdChamber[];
  alerts: UrgentAlert[];
  auditLogs: AuditEntry[];
  users: SgiUser[];
  connectors: ApiConnector[];
  routes: TransferRoute[];
  routeRequests: RouteRequest[];
  trucks: ExportTruck[];
}

export interface RegisterMovementInput {
  mode: 'ingreso' | 'salida';
  lotId: string;
  rfid: string;
  species: FruitSpecies;
  variety: string;
  weightKg: number;
  producer: string;
  harvestDate: string;
  chamberId: string;
  rack: string;
  targetLineOrContainer?: string;
}

interface SgiContextValue {
  currentUser: SgiUser | null;
  currentView: AppView;
  activeAnchor: string | null;
  selectedLotId: string;
  isOnline: boolean;
  pendingSyncCount: number;
  lots: Lot[];
  chambers: ColdChamber[];
  alerts: UrgentAlert[];
  auditLogs: AuditEntry[];
  users: SgiUser[];
  connectors: ApiConnector[];
  routes: TransferRoute[];
  routeRequests: RouteRequest[];
  trucks: ExportTruck[];
  loginWithRole: (role: UserRole, emailInput?: string) => void;
  logout: () => void;
  navigateTo: (view: AppView, anchor?: string, lotId?: string) => void;
  setSelectedLotId: (lotId: string) => void;
  toggleOnlineMode: () => void;
  registerMovement: (input: RegisterMovementInput) => {
    success: boolean;
    message: string;
    lotId: string;
  };
  prioritizeLot: (lotId: string) => void;
  createOrOptimizeRoute: (lotId: string, destination: string, truckId?: string) => string;
  advanceRouteStage: (routeId: string) => string;
  recalculateFifoRoutes: () => void;
  submitRouteRequest: (input: {
    lotId: string;
    rfid: string;
    species: FruitSpecies;
    variety: string;
    weightKg: number;
    truckId: string;
    chamberId: string;
    rack: string;
    destination: string;
    notes?: string;
  }) => string;
  acceptRouteRequest: (requestId: string) => string;
  rejectRouteRequest: (requestId: string, reason?: string) => string;
  adminUpdateChamber: (
    chamberId: string,
    temperatureC: number,
    occupancyPct: number
  ) => string;
  adminCorrectLot: (
    lotId: string,
    updates: {
      chamberId: string;
      rack: string;
      priority: FifoPriority;
      status: LotStatus;
      weightKg: number;
      containerId?: string;
    }
  ) => string;
  adminReleaseTruck: (truckId: string) => string;
  adminReopenRouteRequest: (requestId: string) => string;
  adminResolveAlert: (alertId: string) => string;
  adminForceSyncAll: () => string;
  updateUserRole: (userId: string, newRole: UserRole) => void;
  toggleUserActive: (userId: string) => void;
  pingConnector: (connectorId: string) => void;
  resetDemoData: () => void;
}

const SgiContext = createContext<SgiContextValue | undefined>(undefined);

function formatNowTimestamp(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function formatDateDotTime(): string {
  return formatNowTimestamp().replace(' ', ' · ');
}

function getRoleTitle(role: UserRole): string {
  switch (role) {
    case 'bodega':
      return 'Encargado de Bodega';
    case 'supervisor':
      return 'Supervisor de Packing';
    case 'trazabilidad_rol':
      return 'Encargado de Trazabilidad';
    case 'gerente':
      return 'Gerente de Operaciones / Administrador';
  }
}

function getDefaultViewForRole(role: UserRole): AppView {
  switch (role) {
    case 'bodega':
      return 'registro';
    case 'supervisor':
      return 'stock';
    case 'trazabilidad_rol':
      return 'rutas';
    case 'gerente':
      return 'reportes';
  }
}

function isViewAllowedForRole(role: UserRole, view: AppView): boolean {
  if (view === 'login') return true;
  if (role === 'gerente') return true;
  if (role === 'supervisor') {
    return view === 'stock' || view === 'trazabilidad';
  }
  if (role === 'trazabilidad_rol') {
    return view === 'rutas' || view === 'trazabilidad';
  }
  if (role === 'bodega') {
    return view === 'registro';
  }
  return false;
}

function loadInitialPersisted(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (parsed && Array.isArray(parsed.lots) && Array.isArray(parsed.chambers)) {
        const usersWithTrace =
          Array.isArray(parsed.users) &&
          parsed.users.some((u) => u.role === 'trazabilidad_rol')
            ? parsed.users
            : [...(parsed.users || INITIAL_USERS), INITIAL_USERS[3]].filter(
                (u, idx, arr) => arr.findIndex((x) => x.id === u.id) === idx
              );

        return {
          lots: parsed.lots,
          chambers: parsed.chambers,
          alerts: parsed.alerts || INITIAL_ALERTS,
          auditLogs: parsed.auditLogs || INITIAL_AUDIT_LOGS,
          users: usersWithTrace,
          connectors: parsed.connectors || INITIAL_CONNECTORS,
          routes:
            Array.isArray(parsed.routes) && parsed.routes.length > 0
              ? parsed.routes.map((r, i) => ({
                  ...r,
                  truckId: r.truckId || `TRK-0${(i % 10) + 1}`,
                  truckName: r.truckName || `Camión 0${(i % 10) + 1}`,
                }))
              : INITIAL_ROUTES,
          routeRequests:
            Array.isArray(parsed.routeRequests) && parsed.routeRequests.length > 0
              ? parsed.routeRequests.map((rq) => ({
                  ...rq,
                  truckId: rq.truckId || 'TRK-02',
                  truckName: rq.truckName || 'Camión 02',
                }))
              : INITIAL_ROUTE_REQUESTS,
          trucks:
            Array.isArray(parsed.trucks) && parsed.trucks.length === 10
              ? parsed.trucks
              : INITIAL_TRUCKS,
        };
      }
    }
  } catch {
    // Fallback to seed data
  }
  return {
    lots: INITIAL_LOTS,
    chambers: INITIAL_CHAMBERS,
    alerts: INITIAL_ALERTS,
    auditLogs: INITIAL_AUDIT_LOGS,
    users: INITIAL_USERS,
    connectors: INITIAL_CONNECTORS,
    routes: INITIAL_ROUTES,
    routeRequests: INITIAL_ROUTE_REQUESTS,
    trucks: INITIAL_TRUCKS,
  };
}

export function SgiProvider({ children }: { children: React.ReactNode }) {
  const [persisted, setPersisted] = useState<PersistedState>(loadInitialPersisted);
  const [currentUser, setCurrentUser] = useState<SgiUser | null>(null);
  const [currentView, setCurrentView] = useState<AppView>('login');
  const [activeAnchor, setActiveAnchor] = useState<string | null>(null);
  const [selectedLotId, setSelectedLotId] = useState<string>('LOT-2026-0482');
  const [isOnline, setIsOnline] = useState<boolean>(true);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Ignore storage quota errors
    }
  }, [persisted]);

  const pendingSyncCount = useMemo(
    () => persisted.auditLogs.filter((a) => a.pendingSync).length,
    [persisted.auditLogs]
  );

  const loginWithRole = useCallback(
    (role: UserRole, emailInput?: string) => {
      const normalizedEmail = emailInput?.trim().toLowerCase();
      const matched =
        persisted.users.find(
          (u) =>
            u.active &&
            normalizedEmail &&
            u.email.toLowerCase() === normalizedEmail &&
            u.role === role
        ) ||
        persisted.users.find((u) => u.active && u.role === role) ||
        persisted.users[0];

      const sessionUser: SgiUser = {
        ...matched,
        role,
        roleTitle: getRoleTitle(role),
        lastAccess: formatNowTimestamp(),
      };

      setCurrentUser(sessionUser);
      setCurrentView(getDefaultViewForRole(role));
      setActiveAnchor(null);
    },
    [persisted.users]
  );

  const logout = useCallback(() => {
    setCurrentUser(null);
    setCurrentView('login');
    setActiveAnchor(null);
  }, []);

  const navigateTo = useCallback(
    (view: AppView, anchor?: string, lotId?: string) => {
      if (lotId) {
        setSelectedLotId(lotId);
      }
      if (!currentUser) {
        setCurrentView('login');
        return;
      }
      if (!isViewAllowedForRole(currentUser.role, view)) {
        setCurrentView(getDefaultViewForRole(currentUser.role));
        return;
      }
      setCurrentView(view);
      setActiveAnchor(anchor ?? null);
    },
    [currentUser]
  );

  const toggleOnlineMode = useCallback(() => {
    setIsOnline((prev) => {
      const next = !prev;
      if (next) {
        setPersisted((curr) => ({
          ...curr,
          auditLogs: curr.auditLogs.map((log) =>
            log.pendingSync
              ? {
                  ...log,
                  pendingSync: false,
                  syncStatus: log.syncStatus.replace('Cola Offline', 'Sincronizado (OK)'),
                }
              : log
          ),
        }));
      }
      return next;
    });
  }, []);

  const registerMovement = useCallback(
    (input: RegisterMovementInput) => {
      const chamber =
        persisted.chambers.find((c) => c.id === input.chamberId) || persisted.chambers[1];
      const nowStr = formatNowTimestamp();
      const nowDot = formatDateDotTime();
      const actorName = currentUser?.name || 'Carlos Méndez';
      const actorRole = currentUser?.roleTitle || 'Encargado de Bodega';
      const syncLabel = isOnline
        ? 'Inventario Central · Ventas (OK)'
        : 'Cola Offline (Pendiente)';

      if (input.mode === 'ingreso') {
        const existingIndex = persisted.lots.findIndex((l) => l.id === input.lotId);
        const newLot: Lot = {
          id: input.lotId,
          rfid: input.rfid,
          species: input.species,
          variety: input.variety || (input.species === 'Cerezas' ? 'Lapins' : 'Exportación'),
          weightKg: input.weightKg,
          producer: input.producer,
          cuartel: 'Cuartel Norte 4',
          harvestDate: input.harvestDate,
          quality: 'Cat. 1 · Firme',
          chamberId: chamber.id,
          chamberName: chamber.name,
          rack: input.rack,
          priority: 'Normal',
          status: 'En Cámara',
          timeline: [
            {
              step: 1,
              title: 'Origen / Productor',
              detail: `${input.producer} · Cuartel Norte 4`,
              timestamp: `${input.harvestDate.split('-').reverse().join('/')} · 07:30`,
              completed: true,
            },
            {
              step: 2,
              title: 'Recepción Packing',
              detail: `Lectura ${input.rfid} · Control calidad`,
              timestamp: nowDot,
              completed: true,
            },
            {
              step: 3,
              title: 'Cámara de Frío',
              detail: `${chamber.name} · ${input.rack} (${chamber.temperatureC.toFixed(1).replace('.', ',')} °C)`,
              timestamp: nowDot,
              completed: true,
              isCurrent: true,
            },
            {
              step: 4,
              title: 'Salida FIFO',
              detail: 'En cola de rotación FIFO',
              timestamp: 'Pendiente',
              completed: false,
            },
            {
              step: 5,
              title: 'Despacho Export.',
              detail: 'Pendiente asignación contenedor',
              timestamp: 'Pendiente',
              completed: false,
            },
          ],
        };

        const nextLots =
          existingIndex >= 0
            ? persisted.lots.map((l, i) => (i === existingIndex ? newLot : l))
            : [newLot, ...persisted.lots];

        const nextChambers = persisted.chambers.map((c) => {
          if (c.id !== chamber.id) return c;
          const deltaPct = Math.max(1, Math.round((input.weightKg / c.capacityKg) * 100));
          const updatedPct = Math.min(99, c.occupancyPct + deltaPct);
          return {
            ...c,
            occupancyPct: updatedPct,
            alertState: updatedPct >= 88 ? ('warning' as const) : ('normal' as const),
          };
        });

        const optimal = computeOptimalCorridor(
          chamber.name,
          input.rack,
          'Puerto de Valparaíso · Terminal TPS',
          'Camión 02'
        );
        const routeExists = persisted.routes.some((r) => r.lotId === input.lotId);
        const suggestedRoute: TransferRoute = {
          id: `RUT-${String(persisted.routes.length + 1).padStart(2, '0')}`,
          lotId: input.lotId,
          weightKg: input.weightKg,
          truckId: 'TRK-02',
          truckName: 'Camión 02',
          originChamberId: chamber.id,
          originChamberName: chamber.name,
          originRack: input.rack,
          destination: 'Puerto de Valparaíso · Terminal TPS',
          corridorPath: optimal.corridorPath,
          distanceMeters: optimal.distanceMeters,
          estimatedMinutes: optimal.estimatedMinutes,
          status: 'Ruta Planificada',
          assignedBodega: actorName,
          assignedSupervisor: 'Valeria Soto',
          updatedAt: nowStr,
          fifoScore: computeFifoScore(newLot),
        };

        const nextRoutes = routeExists
          ? persisted.routes.map((r) =>
              r.lotId === input.lotId
                ? {
                    ...r,
                    originChamberId: chamber.id,
                    originChamberName: chamber.name,
                    originRack: input.rack,
                    corridorPath: optimal.corridorPath,
                    distanceMeters: optimal.distanceMeters,
                    estimatedMinutes: optimal.estimatedMinutes,
                    updatedAt: nowStr,
                  }
                : r
            )
          : [suggestedRoute, ...persisted.routes];

        const newAudit1: AuditEntry = {
          id: `aud-${Date.now()}-1`,
          lotId: input.lotId,
          timestamp: nowStr,
          userName: actorName,
          userRole: actorRole,
          action: `Ubicación en ${chamber.name} · ${input.rack} (${input.weightKg.toLocaleString('es-CL')} kg)`,
          syncStatus: isOnline ? 'Inventario Central (OK)' : 'Cola Offline',
          pendingSync: !isOnline,
        };
        const newAudit2: AuditEntry = {
          id: `aud-${Date.now()}-2`,
          lotId: input.lotId,
          timestamp: nowStr,
          userName: actorName,
          userRole: actorRole,
          action: `Recepción y lectura ${input.rfid}`,
          syncStatus: syncLabel,
          pendingSync: !isOnline,
        };

        const latestInfoAlert: UrgentAlert = {
          id: `alt-${Date.now()}`,
          lotId: input.lotId,
          severity: 'info',
          badgeLabel: isOnline ? 'Sincronizado' : 'Cola Offline',
          title: `Último movimiento: Ingreso ${input.weightKg.toLocaleString('es-CL')} kg`,
          subtitle: `${nowStr} · ${chamber.name} · ${input.rack}`,
          chamberName: chamber.name,
        };

        setPersisted((curr) => ({
          ...curr,
          lots: nextLots,
          chambers: nextChambers,
          routes: nextRoutes,
          auditLogs: [newAudit1, newAudit2, ...curr.auditLogs],
          alerts: [
            ...curr.alerts.filter((a) => a.severity !== 'info'),
            latestInfoAlert,
          ],
        }));

        return {
          success: true,
          message: isOnline
            ? `Ingreso de ${input.lotId} (${input.weightKg.toLocaleString('es-CL')} kg) confirmado y sincronizado en ${chamber.name}.`
            : `Ingreso de ${input.lotId} guardado en cola local offline para sincronización diferida.`,
          lotId: input.lotId,
        };
      } else {
        const targetLot = persisted.lots.find((l) => l.id === input.lotId);
        const containerOrLine = input.targetLineOrContainer || 'Línea Packing 1';
        const isContainer = containerOrLine.includes('Contenedor');

        const nextLots = persisted.lots.map((l) => {
          if (l.id !== input.lotId) return l;
          return {
            ...l,
            status: isContainer
              ? ('Cargado en Contenedor' as const)
              : ('En Línea de Packing' as const),
            containerId: isContainer
              ? containerOrLine.replace('Contenedor ', '')
              : l.containerId,
            priority: 'Prioridad Alta' as const,
            timeline: l.timeline.map((stage) => {
              if (stage.step === 3) {
                return { ...stage, isCurrent: false };
              }
              if (stage.step === 4) {
                return {
                  ...stage,
                  completed: true,
                  isCurrent: !isContainer,
                  detail: `Retiro de ${l.chamberName} · Enviado a ${containerOrLine}`,
                  timestamp: nowDot,
                };
              }
              if (stage.step === 5 && isContainer) {
                return {
                  ...stage,
                  completed: true,
                  isCurrent: true,
                  detail: `Cargado en ${containerOrLine}`,
                  timestamp: nowDot,
                };
              }
              return stage;
            }),
          };
        });

        const nextChambers = persisted.chambers.map((c) => {
          if (c.id !== (targetLot?.chamberId || chamber.id)) return c;
          const deltaPct = Math.max(1, Math.round((input.weightKg / c.capacityKg) * 100));
          const updatedPct = Math.max(12, c.occupancyPct - deltaPct);
          return {
            ...c,
            occupancyPct: updatedPct,
            alertState: updatedPct >= 88 ? ('warning' as const) : ('normal' as const),
          };
        });

        const nextRouteStatus: RouteStatus = isContainer
          ? 'Despachada a Contenedor'
          : 'Recibida en Packing';
        const routeExists = persisted.routes.some((r) => r.lotId === input.lotId);
        const optimal = computeOptimalCorridor(
          targetLot?.chamberName || chamber.name,
          targetLot?.rack || input.rack,
          containerOrLine
        );
        const nextRoutes = routeExists
          ? persisted.routes.map((r) =>
              r.lotId === input.lotId
                ? {
                    ...r,
                    destination: containerOrLine,
                    corridorPath: optimal.corridorPath,
                    distanceMeters: optimal.distanceMeters,
                    estimatedMinutes: optimal.estimatedMinutes,
                    status: nextRouteStatus,
                    assignedBodega: actorName,
                    updatedAt: nowStr,
                  }
                : r
            )
          : [
              {
                id: `RUT-${String(persisted.routes.length + 1).padStart(2, '0')}`,
                lotId: input.lotId,
                weightKg: input.weightKg,
                truckId: 'TRK-02',
                truckName: 'Camión 02',
                originChamberId: targetLot?.chamberId || chamber.id,
                originChamberName: targetLot?.chamberName || chamber.name,
                originRack: targetLot?.rack || input.rack,
                destination: containerOrLine,
                corridorPath: optimal.corridorPath,
                distanceMeters: optimal.distanceMeters,
                estimatedMinutes: optimal.estimatedMinutes,
                status: nextRouteStatus,
                assignedBodega: actorName,
                assignedSupervisor: 'Valeria Soto',
                updatedAt: nowStr,
                fifoScore: 95,
              },
              ...persisted.routes,
            ];

        const newAudit: AuditEntry = {
          id: `aud-${Date.now()}-out`,
          lotId: input.lotId,
          timestamp: nowStr,
          userName: actorName,
          userRole: actorRole,
          action: `Salida de cámara hacia ${containerOrLine} (${input.weightKg.toLocaleString('es-CL')} kg)`,
          syncStatus: isOnline ? 'Logística/Despacho · Rutas (OK)' : 'Cola Offline',
          pendingSync: !isOnline,
        };

        const latestInfoAlert: UrgentAlert = {
          id: `alt-${Date.now()}`,
          lotId: input.lotId,
          severity: 'info',
          badgeLabel: isOnline ? 'Sincronizado' : 'Cola Offline',
          title: `Último movimiento: Salida ${input.weightKg.toLocaleString('es-CL')} kg`,
          subtitle: `${nowStr} · ${targetLot?.chamberName || chamber.name}`,
          chamberName: targetLot?.chamberName || chamber.name,
        };

        setPersisted((curr) => ({
          ...curr,
          lots: nextLots,
          chambers: nextChambers,
          routes: nextRoutes,
          auditLogs: [newAudit, ...curr.auditLogs],
          alerts: [
            ...curr.alerts.filter((a) => a.lotId !== input.lotId && a.severity !== 'info'),
            latestInfoAlert,
          ],
        }));

        return {
          success: true,
          message: isOnline
            ? `Salida de ${input.lotId} (${input.weightKg.toLocaleString('es-CL')} kg) confirmada y sincronizada con inventario de bodega.`
            : `Salida de ${input.lotId} registrada en modo offline con sincronización diferida.`,
          lotId: input.lotId,
        };
      }
    },
    [currentUser, isOnline, persisted.chambers, persisted.lots, persisted.routes]
  );

  const prioritizeLot = useCallback(
    (lotId: string) => {
      const nowStr = formatNowTimestamp();
      const nowDot = formatDateDotTime();
      const actorName = currentUser?.name || 'Valeria Soto';
      const actorRole = currentUser?.roleTitle || 'Supervisor de Packing';

      setPersisted((curr) => {
        const targetLot = curr.lots.find((l) => l.id === lotId);
        const routeExists = curr.routes.some((r) => r.lotId === lotId);
        const optimal = targetLot
          ? computeOptimalCorridor(targetLot.chamberName, targetLot.rack, 'Línea Packing 1')
          : null;

        const nextRoutes: TransferRoute[] = routeExists
          ? curr.routes.map((r) =>
              r.lotId === lotId
                ? {
                    ...r,
                    fifoScore: 99,
                    status: r.status === 'Ruta Planificada' ? 'Enviada a Bodega' : r.status,
                    assignedSupervisor: actorName,
                    updatedAt: nowStr,
                  }
                : r
            )
            : targetLot && optimal
              ? [
                  {
                    id: `RUT-${String(curr.routes.length + 1).padStart(2, '0')}`,
                    lotId,
                    weightKg: targetLot.weightKg,
                    truckId: 'TRK-02',
                    truckName: 'Camión 02',
                    originChamberId: targetLot.chamberId,
                    originChamberName: targetLot.chamberName,
                    originRack: targetLot.rack,
                    destination: 'Puerto de Valparaíso · Terminal TPS',
                    corridorPath: optimal.corridorPath,
                    distanceMeters: optimal.distanceMeters,
                    estimatedMinutes: optimal.estimatedMinutes,
                    status: 'Enviada a Bodega',
                    assignedBodega: 'Carlos Méndez',
                    assignedSupervisor: actorName,
                    updatedAt: nowStr,
                    fifoScore: 99,
                  },
                  ...curr.routes,
                ]
              : curr.routes;

        return {
          ...curr,
          lots: curr.lots.map((l) => {
            if (l.id !== lotId) return l;
            return {
              ...l,
              priority: 'Prioridad Alta',
              status: l.status === 'Cargado en Contenedor' ? l.status : 'Priorizado a Packing',
              timeline: l.timeline.map((stage) =>
                stage.step === 4 && !stage.completed
                  ? {
                      ...stage,
                      detail: 'Priorizado para salida inmediata a Línea Packing 1',
                      timestamp: nowDot,
                    }
                  : stage
              ),
            };
          }),
          routes: nextRoutes,
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              lotId,
              timestamp: nowStr,
              userName: actorName,
              userRole: actorRole,
              action: 'Priorización FIFO inmediata hacia Línea de Packing',
              syncStatus: isOnline ? 'Logística/Despacho · Trazabilidad (OK)' : 'Cola Offline',
              pendingSync: !isOnline,
            },
            ...curr.auditLogs,
          ],
        };
      });
    },
    [currentUser, isOnline]
  );

  const createOrOptimizeRoute = useCallback(
    (lotId: string, destination: string, truckId?: string) => {
      const nowStr = formatNowTimestamp();
      const nowDot = formatDateDotTime();
      const actorName = currentUser?.name || 'Daniela Lagos';
      const actorRole = currentUser?.roleTitle || 'Encargado de Trazabilidad';

      const activeCount = getActiveRoutesCount(persisted.routes);
      const allocation = allocateTrucksForExport(
        persisted.trucks,
        activeCount,
        1,
        truckId
      );

      if (!allocation.allowed || allocation.allocated.length === 0) {
        return (
          allocation.reason ||
          'Límite máximo alcanzado: 10/10 camiones en exportación simultánea. Finalice una ruta activa para liberar flota.'
        );
      }

      const chosenTruck = allocation.allocated[0];
      const cleanDestination = destination.trim() || 'Puerto de Valparaíso · Terminal TPS';

      const targetLot = persisted.lots.find((l) => l.id === lotId) || persisted.lots[0];
      const optimal = computeOptimalCorridor(
        targetLot.chamberName,
        targetLot.rack,
        cleanDestination,
        chosenTruck.name
      );
      const score = Math.max(85, computeFifoScore(targetLot));

      setPersisted((curr) => {
        const cleanedRoutes = curr.routes.filter(
          (r) => !(r.lotId === targetLot.id && r.status === 'Ruta Planificada')
        );
        const newRoute: TransferRoute = {
          id: `RUT-${String(curr.routes.length + 1).padStart(2, '0')}`,
          lotId: targetLot.id,
          weightKg: targetLot.weightKg,
          truckId: chosenTruck.id,
          truckName: chosenTruck.name,
          originChamberId: targetLot.chamberId,
          originChamberName: targetLot.chamberName,
          originRack: targetLot.rack,
          destination: cleanDestination,
          corridorPath: optimal.corridorPath,
          distanceMeters: optimal.distanceMeters,
          estimatedMinutes: optimal.estimatedMinutes,
          status: 'Enviada a Bodega',
          assignedBodega: 'Carlos Méndez',
          assignedSupervisor: 'Valeria Soto',
          updatedAt: nowStr,
          fifoScore: score,
        };

        const routeAlert: UrgentAlert = {
          id: `alt-route-${Date.now()}`,
          lotId: targetLot.id,
          severity: 'warning',
          badgeLabel: `${chosenTruck.name}`,
          title: `${targetLot.species.replace(/s$/, '')} ${targetLot.variety} · ${targetLot.weightKg.toLocaleString('es-CL')} kg`,
          subtitle: `Despacho en ${chosenTruck.name} → ${cleanDestination}`,
          chamberName: targetLot.chamberName,
          targetLine: cleanDestination,
        };

        return {
          ...curr,
          routes: [newRoute, ...cleanedRoutes],
          trucks: curr.trucks.map((t) =>
            t.id === chosenTruck.id
              ? {
                  ...t,
                  status: 'En Ruta',
                  currentLotId: targetLot.id,
                  currentDestination: cleanDestination,
                }
              : t
          ),
          alerts: [routeAlert, ...curr.alerts.filter((a) => a.lotId !== targetLot.id)],
          lots: curr.lots.map((l) =>
            l.id === targetLot.id
              ? {
                  ...l,
                  timeline: l.timeline.map((st) =>
                    st.step === 4 && !st.completed
                      ? {
                          ...st,
                          detail: `Ruta exportación (${chosenTruck.name} · ${optimal.distanceMeters} km) → ${cleanDestination}`,
                          timestamp: nowDot,
                        }
                      : st
                  ),
                }
              : l
          ),
          auditLogs: [
            {
              id: `aud-${Date.now()}-rt`,
              lotId: targetLot.id,
              timestamp: nowStr,
              userName: actorName,
              userRole: actorRole,
              action: `Ruta externa asignada (${chosenTruck.name} → ${cleanDestination})`,
              syncStatus: isOnline ? 'Bodega · Packing · Trazabilidad (OK)' : 'Cola Offline',
              pendingSync: !isOnline,
            },
            ...curr.auditLogs,
          ],
        };
      });

      return `Ruta de exportación para ${targetLot.id} en ${chosenTruck.name} hacia "${cleanDestination}" activada y sincronizada.`;
    },
    [currentUser, isOnline, persisted.lots, persisted.routes, persisted.trucks]
  );

  const advanceRouteStage = useCallback(
    (routeId: string) => {
      const nowStr = formatNowTimestamp();
      const nowDot = formatDateDotTime();
      const actorName = currentUser?.name || 'Daniela Lagos';
      const actorRole = currentUser?.roleTitle || 'Encargado de Trazabilidad';

      const targetRoute = persisted.routes.find((r) => r.id === routeId);
      if (!targetRoute) return '';

      const order: RouteStatus[] = [
        'Ruta Planificada',
        'Enviada a Bodega',
        'En Tránsito',
        'Recibida en Packing',
        'Despachada a Contenedor',
      ];
      const idx = order.indexOf(targetRoute.status);
      const nextStatus = order[Math.min(order.length - 1, idx + 1)];

      let assignedTruck = persisted.trucks.find((t) => t.id === targetRoute.truckId);
      if (targetRoute.status === 'Ruta Planificada' && nextStatus === 'Enviada a Bodega') {
        const activeCount = getActiveRoutesCount(persisted.routes);
        const allocation = allocateTrucksForExport(
          persisted.trucks,
          activeCount,
          1,
          targetRoute.truckId
        );
        if (!allocation.allowed || allocation.allocated.length === 0) {
          return (
            allocation.reason ||
            'Límite máximo alcanzado: 10/10 camiones en exportación simultánea. Finalice una ruta activa para liberar flota.'
          );
        }
        assignedTruck = allocation.allocated[0];
      }

      const effectiveTruckId = assignedTruck?.id || targetRoute.truckId;
      const effectiveTruckName = assignedTruck?.name || targetRoute.truckName;

      setPersisted((curr) => {
        const lot = curr.lots.find((l) => l.id === targetRoute.lotId);
        const isStartingExport =
          targetRoute.status === 'Ruta Planificada' && nextStatus === 'Enviada a Bodega';
        const isLeavingChamber = nextStatus === 'En Tránsito' || nextStatus === 'Recibida en Packing';
        const isContainer = nextStatus === 'Despachada a Contenedor';
        const containerCode = 'EXP-8854';

        return {
          ...curr,
          routes: curr.routes.map((r) => {
            if (r.id !== routeId) return r;
            const opt = isStartingExport
              ? computeOptimalCorridor(
                  r.originChamberName,
                  r.originRack,
                  r.destination,
                  effectiveTruckName
                )
              : null;
            return {
              ...r,
              truckId: effectiveTruckId,
              truckName: effectiveTruckName,
              corridorPath: opt ? opt.corridorPath : r.corridorPath,
              status: nextStatus,
              updatedAt: nowStr,
            };
          }),
          trucks: isContainer
            ? curr.trucks.map((t) =>
                t.id === effectiveTruckId
                  ? {
                      ...t,
                      status: 'Disponible',
                      currentLotId: undefined,
                      currentDestination: undefined,
                    }
                  : t
              )
            : isStartingExport
              ? curr.trucks.map((t) =>
                  t.id === effectiveTruckId
                    ? {
                        ...t,
                        status: 'En Ruta',
                        currentLotId: targetRoute.lotId,
                        currentDestination: targetRoute.destination,
                      }
                    : t
                )
              : curr.trucks,
          chambers:
            nextStatus === 'Recibida en Packing' && lot
              ? curr.chambers.map((c) => {
                  if (c.id !== lot.chamberId) return c;
                  const delta = Math.max(1, Math.round((lot.weightKg / c.capacityKg) * 100));
                  const pct = Math.max(15, c.occupancyPct - delta);
                  return {
                    ...c,
                    occupancyPct: pct,
                    alertState: pct >= 88 ? ('warning' as const) : ('normal' as const),
                  };
                })
              : curr.chambers,
          lots: curr.lots.map((l) => {
            if (l.id !== targetRoute.lotId) return l;
            return {
              ...l,
              status: isContainer
                ? 'Cargado en Contenedor'
                : nextStatus === 'Recibida en Packing'
                  ? 'En Línea de Packing'
                  : isLeavingChamber
                    ? 'Priorizado a Packing'
                    : l.status,
              containerId: isContainer ? containerCode : l.containerId,
              timeline: l.timeline.map((st) => {
                if (st.step === 3 && (nextStatus === 'Recibida en Packing' || isContainer)) {
                  return { ...st, isCurrent: false };
                }
                if (st.step === 4 && (nextStatus === 'Recibida en Packing' || isContainer)) {
                  return {
                    ...st,
                    completed: true,
                    isCurrent: !isContainer,
                    detail: `Despacho en ${effectiveTruckName} → ${targetRoute.destination}`,
                    timestamp: nowDot,
                  };
                }
                if (st.step === 5 && isContainer) {
                  return {
                    ...st,
                    completed: true,
                    isCurrent: true,
                    detail: `Entregado en ${targetRoute.destination} (${effectiveTruckName})`,
                    timestamp: nowDot,
                  };
                }
                return st;
              }),
            };
          }),
          auditLogs: [
            {
              id: `aud-${Date.now()}-adv`,
              lotId: targetRoute.lotId,
              timestamp: nowStr,
              userName: actorName,
              userRole: actorRole,
              action: `Ruta ${targetRoute.id} (${effectiveTruckName}) actualizada a "${nextStatus}" → ${targetRoute.destination}`,
              syncStatus: isOnline ? 'Bodega · Packing · Trazabilidad (OK)' : 'Cola Offline',
              pendingSync: !isOnline,
            },
            ...curr.auditLogs,
          ],
        };
      });

      return nextStatus === 'Despachada a Contenedor'
        ? `Ruta ${targetRoute.id} completada en ${targetRoute.destination}. ${effectiveTruckName} liberado y disponible nuevamente.`
        : `Ruta ${targetRoute.id} (${targetRoute.lotId} · ${effectiveTruckName}) actualizada a "${nextStatus}" y sincronizada.`;
    },
    [currentUser, isOnline, persisted.routes, persisted.trucks]
  );

  const recalculateFifoRoutes = useCallback(() => {
    const nowStr = formatNowTimestamp();
    setPersisted((curr) => {
      const updated = curr.routes
        .map((r) => {
          const lot = curr.lots.find((l) => l.id === r.lotId);
          if (!lot) return r;
          const opt = computeOptimalCorridor(
            lot.chamberName,
            lot.rack,
            r.destination,
            r.truckName
          );
          return {
            ...r,
            originChamberId: lot.chamberId,
            originChamberName: lot.chamberName,
            originRack: lot.rack,
            corridorPath: opt.corridorPath,
            distanceMeters: opt.distanceMeters,
            estimatedMinutes: opt.estimatedMinutes,
            fifoScore:
              r.status === 'Despachada a Contenedor' ? 100 : computeFifoScore(lot),
            updatedAt: nowStr,
          };
        })
        .sort((a, b) => b.fifoScore - a.fifoScore);

      return {
        ...curr,
        routes: updated,
      };
    });
  }, []);

  const submitRouteRequest = useCallback(
    (input: {
      lotId: string;
      rfid: string;
      species: FruitSpecies;
      variety: string;
      weightKg: number;
      truckId: string;
      chamberId: string;
      rack: string;
      destination: string;
      notes?: string;
    }) => {
      const nowStr = formatNowTimestamp();
      const actorName = currentUser?.name || 'Carlos Méndez';
      const actorRole = currentUser?.roleTitle || 'Encargado de Bodega';
      const chamber =
        persisted.chambers.find((c) => c.id === input.chamberId) || persisted.chambers[0];
      const truck =
        persisted.trucks.find((t) => t.id === input.truckId) ||
        persisted.trucks.find((t) => t.status === 'Disponible') ||
        persisted.trucks[0];
      const reqId = `SOL-${String(persisted.routeRequests.length + 1).padStart(2, '0')}`;

      const newReq: RouteRequest = {
        id: reqId,
        lotId: input.lotId,
        rfid: input.rfid,
        species: input.species,
        variety: input.variety,
        weightKg: input.weightKg,
        truckId: truck.id,
        truckName: truck.name,
        chamberId: chamber.id,
        chamberName: chamber.name,
        rack: input.rack,
        destination: input.destination.trim(),
        notes: input.notes?.trim() || undefined,
        requestedBy: actorName,
        requestedAt: nowStr,
        status: 'Pendiente',
      };

      setPersisted((curr) => ({
        ...curr,
        routeRequests: [newReq, ...curr.routeRequests],
        auditLogs: [
          {
            id: `aud-${Date.now()}-req`,
            lotId: input.lotId,
            timestamp: nowStr,
            userName: actorName,
            userRole: actorRole,
            action: `Solicitud ${reqId} (${truck.name} → ${input.destination.trim()} · ${input.weightKg.toLocaleString('es-CL')} kg)`,
            syncStatus: isOnline ? 'Bodega → Trazabilidad (Pendiente)' : 'Cola Offline',
            pendingSync: !isOnline,
          },
          ...curr.auditLogs,
        ],
      }));

      return `Solicitud ${reqId} (${truck.name} → ${input.destination.trim()}) enviada al Encargado de Trazabilidad.`;
    },
    [currentUser, isOnline, persisted.chambers, persisted.routeRequests.length, persisted.trucks]
  );

  const acceptRouteRequest = useCallback(
    (requestId: string) => {
      const nowStr = formatNowTimestamp();
      const nowDot = formatDateDotTime();
      const actorName = currentUser?.name || 'Daniela Lagos';
      const actorRole = currentUser?.roleTitle || 'Encargado de Trazabilidad';

      const targetReq = persisted.routeRequests.find((r) => r.id === requestId);
      if (!targetReq || targetReq.status !== 'Pendiente') return '';

      const activeCount = getActiveRoutesCount(persisted.routes);
      const desiredUnits = calculateRequiredTruckUnits(targetReq.weightKg);
      const allocation = allocateTrucksForExport(
        persisted.trucks,
        activeCount,
        desiredUnits,
        targetReq.truckId
      );

      if (!allocation.allowed || allocation.allocated.length === 0) {
        return (
          allocation.reason ||
          'Límite alcanzado: los 10 camiones de la empresa ya están en exportación simultánea (10/10). Finalice una ruta activa para liberar un camión.'
        );
      }

      const orderedTrucks = allocation.allocated;
      const routeUnits = orderedTrucks.length;

      setPersisted((curr) => {
        const targetLot = curr.lots.find((l) => l.id === targetReq.lotId);
        const baseScore = targetLot ? Math.max(88, computeFifoScore(targetLot)) : 90;

        const cleanedRoutes = curr.routes.filter(
          (r) => !(r.lotId === targetReq.lotId && r.status === 'Ruta Planificada')
        );

        let remainingKg = targetReq.weightKg;
        const createdRoutes: TransferRoute[] = [];
        const assignedTruckIds = new Set<string>();

        for (let i = 0; i < orderedTrucks.length; i++) {
          const truck = orderedTrucks[i];
          assignedTruckIds.add(truck.id);
          const chunkKg =
            i === orderedTrucks.length - 1 ? remainingKg : Math.min(TRUCK_LOAD_UNIT_KG, remainingKg);
          remainingKg -= chunkKg;
          const nextIdx = curr.routes.length + i + 1;
          const optimal = computeOptimalCorridor(
            targetReq.chamberName,
            targetReq.rack,
            targetReq.destination,
            truck.name
          );
          createdRoutes.push({
            id: `RUT-${String(nextIdx).padStart(2, '0')}`,
            lotId: targetReq.lotId,
            weightKg: chunkKg,
            truckId: truck.id,
            truckName: truck.name,
            originChamberId: targetReq.chamberId,
            originChamberName: targetReq.chamberName,
            originRack: targetReq.rack,
            destination: targetReq.destination,
            corridorPath: optimal.corridorPath,
            distanceMeters: optimal.distanceMeters,
            estimatedMinutes: optimal.estimatedMinutes,
            status: 'Enviada a Bodega',
            assignedBodega: targetReq.requestedBy,
            assignedSupervisor: 'Valeria Soto',
            updatedAt: nowStr,
            fifoScore: baseScore,
          });
        }

        const acceptedAlert: UrgentAlert = {
          id: `alt-acc-${Date.now()}`,
          lotId: targetReq.lotId,
          severity: 'warning',
          badgeLabel: 'Export. Aceptada',
          title: `${targetReq.species.replace(/s$/, '')} ${targetReq.variety} · ${targetReq.weightKg.toLocaleString('es-CL')} kg`,
          subtitle: `${orderedTrucks.map((t) => t.name).join(', ')} → ${targetReq.destination}`,
          chamberName: targetReq.chamberName,
          targetLine: targetReq.destination,
        };

        return {
          ...curr,
          routeRequests: curr.routeRequests.map((req) =>
            req.id === requestId
              ? {
                  ...req,
                  status: 'Aceptada',
                  reviewedBy: actorName,
                  reviewedAt: nowStr,
                }
              : req
          ),
          routes: [...createdRoutes, ...cleanedRoutes],
          trucks: curr.trucks.map((t) => {
            if (!assignedTruckIds.has(t.id)) return t;
            return {
              ...t,
              status: 'En Ruta',
              currentLotId: targetReq.lotId,
              currentDestination: targetReq.destination,
            };
          }),
          alerts: [acceptedAlert, ...curr.alerts.filter((a) => a.lotId !== targetReq.lotId)],
          lots: curr.lots.map((l) =>
            l.id === targetReq.lotId
              ? {
                  ...l,
                  priority: 'Prioridad Alta',
                  status:
                    l.status === 'Cargado en Contenedor'
                      ? l.status
                      : 'Priorizado a Packing',
                  timeline: l.timeline.map((st) =>
                    st.step === 4 && !st.completed
                      ? {
                          ...st,
                          detail: `Despacho aprobado (${orderedTrucks.map((t) => t.name).join(', ')} · ${targetReq.weightKg.toLocaleString('es-CL')} kg) → ${targetReq.destination}`,
                          timestamp: nowDot,
                        }
                      : st
                  ),
                }
              : l
          ),
          auditLogs: [
            {
              id: `aud-${Date.now()}-acc`,
              lotId: targetReq.lotId,
              timestamp: nowStr,
              userName: actorName,
              userRole: actorRole,
              action: `Solicitud ${targetReq.id} aceptada: +${routeUnits} exportación(es) (${orderedTrucks.map((t) => t.name).join(', ')}) → ${targetReq.destination}`,
              syncStatus: isOnline ? 'Bodega · Packing · Trazabilidad (OK)' : 'Cola Offline',
              pendingSync: !isOnline,
            },
            ...curr.auditLogs,
          ],
        };
      });

      return `Solicitud ${targetReq.id} aceptada: +${routeUnits} ${
        routeUnits === 1 ? 'ruta activa' : 'rutas activas'
      } (${orderedTrucks.map((t) => t.name).join(', ')}) hacia ${targetReq.destination}.`;
    },
    [currentUser, isOnline, persisted.routeRequests, persisted.routes, persisted.trucks]
  );

  const rejectRouteRequest = useCallback(
    (requestId: string, reason?: string) => {
      const nowStr = formatNowTimestamp();
      const actorName = currentUser?.name || 'Daniela Lagos';
      const actorRole = currentUser?.roleTitle || 'Encargado de Trazabilidad';

      const targetReq = persisted.routeRequests.find((r) => r.id === requestId);
      if (!targetReq || targetReq.status !== 'Pendiente') return '';

      const finalReason =
        reason?.trim() || 'Reprogramada por prioridad FIFO de cámara o capacidad en línea';

      setPersisted((curr) => ({
        ...curr,
        routeRequests: curr.routeRequests.map((req) =>
          req.id === requestId
            ? {
                ...req,
                status: 'Rechazada',
                reviewedBy: actorName,
                reviewedAt: nowStr,
                rejectionReason: finalReason,
              }
            : req
        ),
        auditLogs: [
          {
            id: `aud-${Date.now()}-rej`,
            lotId: targetReq.lotId,
            timestamp: nowStr,
            userName: actorName,
            userRole: actorRole,
            action: `Solicitud ${targetReq.id} rechazada (${finalReason})`,
            syncStatus: isOnline ? 'Bodega · Trazabilidad (OK)' : 'Cola Offline',
            pendingSync: !isOnline,
          },
          ...curr.auditLogs,
        ],
      }));

      return `Solicitud ${targetReq.id} (${targetReq.lotId}) rechazada y notificada al Encargado de Bodega.`;
    },
    [currentUser, isOnline, persisted.routeRequests]
  );

  const adminUpdateChamber = useCallback(
    (chamberId: string, temperatureC: number, occupancyPct: number) => {
      const nowStr = formatNowTimestamp();
      const actorName = currentUser?.name || 'Rodrigo Vial';
      const actorRole = currentUser?.roleTitle || 'Gerente de Operaciones / Administrador';
      const clampedOcc = Math.max(0, Math.min(100, Math.round(occupancyPct)));
      const roundedTemp = Math.round(temperatureC * 10) / 10;
      const target = persisted.chambers.find((c) => c.id === chamberId);
      if (!target) return '';

      setPersisted((curr) => ({
        ...curr,
        chambers: curr.chambers.map((c) =>
          c.id === chamberId
            ? {
                ...c,
                temperatureC: roundedTemp,
                occupancyPct: clampedOcc,
                alertState: computeChamberAlertState(roundedTemp, clampedOcc),
              }
            : c
        ),
        auditLogs: [
          {
            id: `aud-${Date.now()}-adm-cam`,
            lotId: 'CAMARA-GLOBAL',
            timestamp: nowStr,
            userName: actorName,
            userRole: actorRole,
            action: `Ajuste maestro en ${target.name}: ${roundedTemp.toFixed(1).replace('.', ',')} °C · ${clampedOcc}% ocupación`,
            syncStatus: 'Controlador Total · Cámaras (OK)',
          },
          ...curr.auditLogs,
        ],
      }));

      return `Corrección aplicada en ${target.name}: ${roundedTemp.toFixed(1).replace('.', ',')} °C y ${clampedOcc}% de ocupación sincronizados.`;
    },
    [currentUser, persisted.chambers]
  );

  const adminCorrectLot = useCallback(
    (
      lotId: string,
      updates: {
        chamberId: string;
        rack: string;
        priority: FifoPriority;
        status: LotStatus;
        weightKg: number;
        containerId?: string;
      }
    ) => {
      const nowStr = formatNowTimestamp();
      const actorName = currentUser?.name || 'Rodrigo Vial';
      const actorRole = currentUser?.roleTitle || 'Gerente de Operaciones / Administrador';
      const chamber =
        persisted.chambers.find((c) => c.id === updates.chamberId) || persisted.chambers[0];
      const safeWeight = Math.max(1, Math.round(updates.weightKg));
      const cleanContainer = updates.containerId?.trim() || undefined;

      setPersisted((curr) => ({
        ...curr,
        lots: curr.lots.map((l) => {
          if (l.id !== lotId) return l;
          return {
            ...l,
            chamberId: chamber.id,
            chamberName: chamber.name,
            rack: updates.rack,
            priority: updates.priority,
            status: updates.status,
            weightKg: safeWeight,
            containerId: cleanContainer,
          };
        }),
        routes: curr.routes.map((r) => {
          if (r.lotId !== lotId) return r;
          const opt = computeOptimalCorridor(
            chamber.name,
            updates.rack,
            r.destination,
            r.truckName
          );
          return {
            ...r,
            originChamberId: chamber.id,
            originChamberName: chamber.name,
            originRack: updates.rack,
            corridorPath: opt.corridorPath,
            updatedAt: nowStr,
          };
        }),
        auditLogs: [
          {
            id: `aud-${Date.now()}-adm-lot`,
            lotId,
            timestamp: nowStr,
            userName: actorName,
            userRole: actorRole,
            action: `Corrección administrativa de lote: ${chamber.name} (${updates.rack}) · ${safeWeight.toLocaleString('es-CL')} kg · ${updates.priority} · ${updates.status}`,
            syncStatus: 'Controlador Total · Todas las vistas (OK)',
          },
          ...curr.auditLogs,
        ],
      }));

      return `Lote ${lotId} corregido en ${chamber.name} (${updates.rack}), ${safeWeight.toLocaleString('es-CL')} kg y sincronizado con Bodega, Packing y Trazabilidad.`;
    },
    [currentUser, persisted.chambers]
  );

  const adminReleaseTruck = useCallback(
    (truckId: string) => {
      const nowStr = formatNowTimestamp();
      const actorName = currentUser?.name || 'Rodrigo Vial';
      const actorRole = currentUser?.roleTitle || 'Gerente de Operaciones / Administrador';
      const targetTruck = persisted.trucks.find((t) => t.id === truckId);
      if (!targetTruck) return '';

      setPersisted((curr) => {
        const res = releaseTruckAndSyncRoutes(curr.trucks, curr.routes, truckId, nowStr);
        return {
          ...curr,
          trucks: res.trucks,
          routes: res.routes,
          auditLogs: [
            {
              id: `aud-${Date.now()}-adm-trk`,
              lotId: targetTruck.currentLotId || 'FLOTA-GLOBAL',
              timestamp: nowStr,
              userName: actorName,
              userRole: actorRole,
              action: `Liberación administrativa de ${targetTruck.name} (${targetTruck.plate}) a estado Disponible`,
              syncStatus: 'Controlador Total · Flota y Rutas (OK)',
            },
            ...curr.auditLogs,
          ],
        };
      });

      return `${targetTruck.name} (${targetTruck.plate}) liberado administrativamente y disponible para nuevas exportaciones.`;
    },
    [currentUser, persisted.trucks]
  );

  const adminReopenRouteRequest = useCallback(
    (requestId: string) => {
      const nowStr = formatNowTimestamp();
      const actorName = currentUser?.name || 'Rodrigo Vial';
      const actorRole = currentUser?.roleTitle || 'Gerente de Operaciones / Administrador';
      const target = persisted.routeRequests.find((r) => r.id === requestId);
      if (!target) return '';

      setPersisted((curr) => ({
        ...curr,
        routeRequests: curr.routeRequests.map((req) =>
          req.id === requestId
            ? {
                ...req,
                status: 'Pendiente',
                reviewedBy: undefined,
                reviewedAt: undefined,
                rejectionReason: undefined,
              }
            : req
        ),
        auditLogs: [
          {
            id: `aud-${Date.now()}-adm-reopen`,
            lotId: target.lotId,
            timestamp: nowStr,
            userName: actorName,
            userRole: actorRole,
            action: `Solicitud ${requestId} reabierta a Pendiente por Gerencia`,
            syncStatus: 'Controlador Total · Bodega ↔ Trazabilidad (OK)',
          },
          ...curr.auditLogs,
        ],
      }));

      return `Solicitud ${requestId} (${target.lotId}) reabierta a estado Pendiente para nueva revisión.`;
    },
    [currentUser, persisted.routeRequests]
  );

  const adminResolveAlert = useCallback(
    (alertId: string) => {
      const nowStr = formatNowTimestamp();
      const actorName = currentUser?.name || 'Rodrigo Vial';
      const actorRole = currentUser?.roleTitle || 'Gerente de Operaciones / Administrador';
      const target = persisted.alerts.find((a) => a.id === alertId);
      if (!target) return '';

      setPersisted((curr) => ({
        ...curr,
        alerts: curr.alerts.filter((a) => a.id !== alertId),
        auditLogs: [
          {
            id: `aud-${Date.now()}-adm-alt`,
            lotId: target.lotId,
            timestamp: nowStr,
            userName: actorName,
            userRole: actorRole,
            action: `Alerta "${target.badgeLabel}: ${target.title}" resuelta/descartada por Gerencia`,
            syncStatus: 'Controlador Total · Alertas (OK)',
          },
          ...curr.auditLogs,
        ],
      }));

      return `Alerta de ${target.lotId} marcada como resuelta y removida de las bandejas operativas.`;
    },
    [currentUser, persisted.alerts]
  );

  const adminForceSyncAll = useCallback(() => {
    const nowStr = formatNowTimestamp();
    setIsOnline(true);
    setPersisted((curr) => ({
      ...curr,
      auditLogs: curr.auditLogs.map((log) =>
        log.pendingSync
          ? {
              ...log,
              pendingSync: false,
              syncStatus: log.syncStatus.replace('Cola Offline', 'Sincronizado (OK)'),
            }
          : log
      ),
      connectors: curr.connectors.map((c) => ({
        ...c,
        status: 'En línea',
        lastSync: nowStr,
        latencyMs: Math.floor(26 + Math.random() * 25),
      })),
    }));
    return 'Sincronización global forzada: cola offline vaciada y conectores API verificados.';
  }, []);

  const updateUserRole = useCallback((userId: string, newRole: UserRole) => {
    setPersisted((curr) => ({
      ...curr,
      users: curr.users.map((u) =>
        u.id === userId ? { ...u, role: newRole, roleTitle: getRoleTitle(newRole) } : u
      ),
    }));
  }, []);

  const toggleUserActive = useCallback((userId: string) => {
    setPersisted((curr) => ({
      ...curr,
      users: curr.users.map((u) =>
        u.id === userId ? { ...u, active: !u.active } : u
      ),
    }));
  }, []);

  const pingConnector = useCallback((connectorId: string) => {
    const nowStr = formatNowTimestamp();
    setPersisted((curr) => ({
      ...curr,
      connectors: curr.connectors.map((c) =>
        c.id === connectorId
          ? {
              ...c,
              status: 'En línea',
              lastSync: nowStr,
              latencyMs: Math.floor(28 + Math.random() * 35),
            }
          : c
      ),
    }));
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh: PersistedState = {
      lots: INITIAL_LOTS,
      chambers: INITIAL_CHAMBERS,
      alerts: INITIAL_ALERTS,
      auditLogs: INITIAL_AUDIT_LOGS,
      users: INITIAL_USERS,
      connectors: INITIAL_CONNECTORS,
      routes: INITIAL_ROUTES,
      routeRequests: INITIAL_ROUTE_REQUESTS,
      trucks: INITIAL_TRUCKS,
    };
    setPersisted(fresh);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  }, []);

  const value: SgiContextValue = {
    currentUser,
    currentView,
    activeAnchor,
    selectedLotId,
    isOnline,
    pendingSyncCount,
    lots: persisted.lots,
    chambers: persisted.chambers,
    alerts: persisted.alerts,
    auditLogs: persisted.auditLogs,
    users: persisted.users,
    connectors: persisted.connectors,
    routes: persisted.routes,
    routeRequests: persisted.routeRequests,
    trucks: persisted.trucks,
    loginWithRole,
    logout,
    navigateTo,
    setSelectedLotId,
    toggleOnlineMode,
    registerMovement,
    prioritizeLot,
    createOrOptimizeRoute,
    advanceRouteStage,
    recalculateFifoRoutes,
    submitRouteRequest,
    acceptRouteRequest,
    rejectRouteRequest,
    adminUpdateChamber,
    adminCorrectLot,
    adminReleaseTruck,
    adminReopenRouteRequest,
    adminResolveAlert,
    adminForceSyncAll,
    updateUserRole,
    toggleUserActive,
    pingConnector,
    resetDemoData,
  };

  return <SgiContext.Provider value={value}>{children}</SgiContext.Provider>;
}

export function useSgi() {
  const ctx = useContext(SgiContext);
  if (!ctx) {
    throw new Error('useSgi must be used within SgiProvider');
  }
  return ctx;
}
