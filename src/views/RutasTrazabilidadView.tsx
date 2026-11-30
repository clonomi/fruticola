import React, { useMemo, useState } from 'react';
import { MAX_SIMULTANEOUS_EXPORTS, useSgi } from '../context/SgiContext';
import { RouteStatus } from '../types/sgi';
import {
  calculateRequiredTruckUnits,
  computeOptimalCorridor,
  getActiveRoutesCount,
  getAvailableTrucks,
} from '../utils/logistics';

const QUICK_EXPORT_DESTINATIONS = [
  'Puerto de Valparaíso · Terminal TPS',
  'Puerto San Antonio · Molo Sur',
  'Aeropuerto SCL · Terminal Carga Frío',
];

const ROUTE_FILTERS: ('Todas' | RouteStatus)[] = [
  'Todas',
  'Ruta Planificada',
  'Enviada a Bodega',
  'En Tránsito',
  'Recibida en Packing',
  'Despachada a Contenedor',
];

export function RutasTrazabilidadView() {
  const {
    lots,
    chambers,
    routes,
    trucks,
    routeRequests,
    auditLogs,
    alerts,
    createOrOptimizeRoute,
    advanceRouteStage,
    recalculateFifoRoutes,
    acceptRouteRequest,
    rejectRouteRequest,
    navigateTo,
  } = useSgi();

  const [selectedLotForRoute, setSelectedLotForRoute] = useState<string>(
    lots[0]?.id || 'LOT-2026-0412'
  );
  const [selectedTruckId, setSelectedTruckId] = useState<string>('TRK-02');
  const [selectedDestination, setSelectedDestination] = useState<string>(
    'Puerto de Valparaíso · Terminal TPS'
  );
  const [statusFilter, setStatusFilter] = useState<'Todas' | RouteStatus>('Todas');
  const [searchTerm, setSearchTerm] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmedDestinations, setConfirmedDestinations] = useState<Record<string, string>>(
    () => {
      try {
        const raw = localStorage.getItem('sgi_trazabilidad_dest_confirm_v1');
        return raw ? (JSON.parse(raw) as Record<string, string>) : {};
      } catch {
        return {};
      }
    }
  );

  const availableTrucks = useMemo(() => getAvailableTrucks(trucks), [trucks]);
  const effectiveTruck = useMemo(() => {
    return availableTrucks.find((t) => t.id === selectedTruckId) || availableTrucks[0] || null;
  }, [availableTrucks, selectedTruckId]);

  const selectedLot = useMemo(
    () => lots.find((l) => l.id === selectedLotForRoute) || lots[0],
    [lots, selectedLotForRoute]
  );

  const selectedChamber = useMemo(
    () => chambers.find((c) => c.id === selectedLot?.chamberId) || chambers[0],
    [chambers, selectedLot]
  );

  const previewOptimal = useMemo(() => {
    const truckLabel = effectiveTruck?.name || 'Sin camión disponible';
    if (!selectedLot) {
      return computeOptimalCorridor(
        'Cámara 02',
        'Rack A1',
        selectedDestination,
        truckLabel
      );
    }
    return computeOptimalCorridor(
      selectedLot.chamberName,
      selectedLot.rack,
      selectedDestination,
      truckLabel
    );
  }, [effectiveTruck?.name, selectedLot, selectedDestination]);

  const enrichedRoutes = useMemo(() => {
    return routes
      .map((route) => {
        const lot = lots.find((l) => l.id === route.lotId);
        return { route, lot };
      })
      .filter(({ route, lot }) => {
        if (statusFilter !== 'Todas' && route.status !== statusFilter) return false;
        if (searchTerm.trim()) {
          const q = searchTerm.trim().toLowerCase();
          const matchLot = route.lotId.toLowerCase().includes(q);
          const matchDest = route.destination.toLowerCase().includes(q);
          const matchTruck = route.truckName.toLowerCase().includes(q);
          const matchSpecies = lot ? lot.species.toLowerCase().includes(q) : false;
          if (!matchLot && !matchDest && !matchTruck && !matchSpecies) return false;
        }
        return true;
      });
  }, [routes, lots, statusFilter, searchTerm]);

  // Rutas activas en ejecución (aceptadas/enviadas/en tránsito/en packing)
  const activeExecutionRoutes = useMemo(
    () =>
      routes.filter(
        (r) =>
          r.status === 'Enviada a Bodega' ||
          r.status === 'En Tránsito' ||
          r.status === 'Recibida en Packing'
      ),
    [routes]
  );

  const activeRoutesCount = useMemo(() => getActiveRoutesCount(routes), [routes]);
  const fleetFull =
    availableTrucks.length === 0 || activeRoutesCount >= MAX_SIMULTANEOUS_EXPORTS;

  const totalActiveKg = useMemo(() => {
    return activeExecutionRoutes.reduce((sum, r) => {
      const lot = lots.find((l) => l.id === r.lotId);
      return sum + (r.weightKg ?? lot?.weightKg ?? 0);
    }, 0);
  }, [activeExecutionRoutes, lots]);

  const pendingRequests = useMemo(
    () => routeRequests.filter((r) => r.status === 'Pendiente'),
    [routeRequests]
  );

  const avgMinutes = useMemo(() => {
    if (routes.length === 0) return '0,0';
    const avg =
      routes.reduce((sum, r) => sum + r.estimatedMinutes, 0) / routes.length;
    return avg.toFixed(1).replace('.', ',');
  }, [routes]);

  const urgentWarehouseCount = useMemo(
    () => alerts.filter((a) => a.severity !== 'info').length,
    [alerts]
  );

  const handleOptimizeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLot) return;
    if (!selectedDestination.trim()) {
      setToastMsg('Ingresa un destino externo de exportación válido.');
      return;
    }
    const msg = createOrOptimizeRoute(
      selectedLot.id,
      selectedDestination.trim(),
      effectiveTruck?.id
    );
    setToastMsg(msg);
  };

  const handleAdvanceRoute = (routeId: string) => {
    const msg = advanceRouteStage(routeId);
    if (msg) setToastMsg(msg);
  };

  const handleConfirmDestination = (
    routeId: string,
    lotId: string,
    destination: string
  ) => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const timeStr = `${hh}:${min}`;

    setConfirmedDestinations((prev) => {
      const next = { ...prev, [routeId]: timeStr };
      try {
        localStorage.setItem('sgi_trazabilidad_dest_confirm_v1', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });

    setToastMsg(`Destino "${destination}" confirmado para ${routeId} (${lotId}).`);
  };

  const handleRecalculateFifo = () => {
    recalculateFifoRoutes();
    setToastMsg(
      'Orden FIFO recalculado automáticamente según fecha de cosecha y prioridad de cámara.'
    );
  };

  const handleAcceptRequest = (reqId: string) => {
    const msg = acceptRouteRequest(reqId);
    if (msg) setToastMsg(msg);
  };

  const handleRejectRequest = (reqId: string) => {
    const msg = rejectRouteRequest(reqId);
    if (msg) setToastMsg(msg);
  };

  const getNextActionLabel = (status: RouteStatus): string | null => {
    switch (status) {
      case 'Ruta Planificada':
        return 'Enviar a Bodega';
      case 'Enviada a Bodega':
        return 'Marcar En Tránsito';
      case 'En Tránsito':
        return 'Confirmar en Packing';
      case 'Recibida en Packing':
        return 'Finalizar en Destino';
      case 'Despachada a Contenedor':
        return null;
    }
  };

  const getStatusBadgeClasses = (status: RouteStatus) => {
    switch (status) {
      case 'Ruta Planificada':
        return 'bg-surface-container text-on-surface border border-outline-variant';
      case 'Enviada a Bodega':
        return 'bg-warning-container text-on-warning-container';
      case 'En Tránsito':
        return 'bg-primary-container text-on-primary-container';
      case 'Recibida en Packing':
        return 'bg-success-container text-on-success-container';
      case 'Despachada a Contenedor':
        return 'bg-success-container text-on-success-container';
    }
  };

  const isErrorToast =
    Boolean(toastMsg) &&
    (toastMsg!.startsWith('Límite') || toastMsg!.startsWith('Ingresa'));

  return (
    <div className="p-gutter-lg flex flex-col gap-gutter-lg">
      {/* Bloque 1: KPIs de Rutas Optimizadas y Flota de Exportación */}
      <section
        aria-labelledby="rutas-kpi-heading"
        className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch"
      >
        <h1 id="rutas-kpi-heading" className="sr-only">
          Indicadores de rutas optimizadas y trazabilidad conectada
        </h1>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm shadow-sm h-full">
          <div className="flex items-start justify-between gap-2">
            <span className="font-label text-label-lg text-on-surface-variant">
              Exportaciones Activas / Flota
            </span>
            <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
              local_shipping
            </span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="font-display text-display-lg text-on-surface tabular-nums">
              {activeRoutesCount} / {MAX_SIMULTANEOUS_EXPORTS}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-md tabular-nums ${
                fleetFull
                  ? 'bg-error-container text-on-error-container'
                  : 'bg-primary-container text-on-primary-container'
              }`}
            >
              <span>
                {availableTrucks.length} camiones disponibles ·{' '}
                {totalActiveKg.toLocaleString('es-CL')} kg en ruta
              </span>
            </span>
          </div>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm shadow-sm h-full">
          <div className="flex items-start justify-between gap-2">
            <span className="font-label text-label-lg text-on-surface-variant">
              Conexión Bodega ↔ Exportación
            </span>
            <span className="material-symbols-outlined text-[22px] text-success" aria-hidden="true">
              sync_alt
            </span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="font-display text-display-lg text-on-surface tabular-nums">
              {pendingRequests.length}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                inbox
              </span>
              <span>
                solicitudes de Bodega pendientes · {urgentWarehouseCount} alertas
              </span>
            </span>
          </div>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm shadow-sm h-full">
          <div className="flex items-start justify-between gap-2">
            <span className="font-label text-label-lg text-on-surface-variant">
              Tiempo Promedio Ruta Exportación
            </span>
            <span className="material-symbols-outlined text-[22px] text-success" aria-hidden="true">
              timer
            </span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="font-display text-display-lg text-on-surface tabular-nums">
              {avgMinutes} min
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
              <span>Corredor frío hacia puerto / aeropuerto</span>
            </span>
          </div>
        </article>
      </section>

      {toastMsg && (
        <div
          role="status"
          className={`p-gutter-md rounded flex items-center justify-between gap-gutter-sm ${
            isErrorToast
              ? 'bg-error-container text-on-error-container'
              : 'bg-success-container text-on-success-container'
          }`}
        >
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {isErrorToast ? 'error' : 'check_circle'}
            </span>
            <span className="font-label text-label-md">{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="hover:opacity-75"
            aria-label="Cerrar notificación"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      )}

      {/* Bloque nuevo: Bandeja de Solicitudes de Envío desde Encargado de Bodega */}
      <section
        id="solicitudes-bodega-section"
        aria-labelledby="solicitudes-bodega-heading"
        className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 pb-gutter-sm border-b border-outline-variant">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
              move_to_inbox
            </span>
            <div>
              <h2 id="solicitudes-bodega-heading" className="font-title text-title-lg text-on-surface">
                Solicitudes de Envío desde Encargado de Bodega
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Acepta para activar rutas según la carga (kg) o rechaza para reprogramar
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-full font-label text-label-md tabular-nums ${
              pendingRequests.length > 0
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-success-container text-on-success-container'
            }`}
          >
            {pendingRequests.length} pendientes por revisar
          </span>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {routeRequests.map((req) => {
            const units = calculateRequiredTruckUnits(req.weightKg);
            const opt = computeOptimalCorridor(
              req.chamberName,
              req.rack,
              req.destination,
              req.truckName
            );
            const isPending = req.status === 'Pendiente';

            return (
              <article
                key={req.id}
                className={`p-gutter-md rounded border flex flex-col justify-between gap-gutter-sm ${
                  isPending
                    ? 'bg-warning-container/35 border-warning/30'
                    : req.status === 'Aceptada'
                      ? 'bg-success-container/35 border-success/25'
                      : 'bg-surface-container-low border-outline-variant'
                }`}
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-mono-sm font-semibold text-on-surface tabular-nums">
                        {req.id}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateTo('trazabilidad', undefined, req.lotId)}
                        className="font-mono text-mono-sm text-primary hover:underline tabular-nums"
                      >
                        {req.lotId}
                      </button>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-label text-label-md ${
                        req.status === 'Aceptada'
                          ? 'bg-success-container text-on-success-container'
                          : req.status === 'Rechazada'
                            ? 'bg-error-container text-on-error-container'
                            : 'bg-warning-container text-on-warning-container'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>

                  <div className="font-title text-title-md text-on-surface">
                    {req.species} · {req.variety} —{' '}
                    <span className="font-mono tabular-nums">
                      {req.weightKg.toLocaleString('es-CL')} kg
                    </span>
                  </div>

                  <p className="font-body text-body-sm text-on-surface-variant">
                    Camión: <strong>{req.truckName}</strong> · Bodega: {req.chamberName} (
                    {req.rack})
                  </p>
                  <p className="font-body text-body-sm text-on-surface">
                    Destino Externo: <strong>{req.destination}</strong>
                  </p>

                  <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {opt.distanceMeters} km · {opt.estimatedMinutes} min · Carga: +{units}{' '}
                    {units === 1 ? 'ruta activa' : 'rutas activas'}
                  </p>

                  {req.notes && (
                    <p className="font-body text-body-sm text-on-surface italic">
                      &ldquo;{req.notes}&rdquo;
                    </p>
                  )}

                  <span className="font-body text-body-sm text-on-surface-variant">
                    Solicitado por {req.requestedBy} · {req.requestedAt}
                  </span>
                </div>

                {isPending ? (
                  <div className="flex items-center gap-gutter-sm pt-gutter-xs">
                    <button
                      type="button"
                      disabled={fleetFull}
                      onClick={() => handleAcceptRequest(req.id)}
                      className="flex-1 min-h-10 inline-flex items-center justify-center gap-1.5 bg-primary text-on-primary px-3 py-2 rounded font-label text-label-md hover:bg-secondary transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        check_circle
                      </span>
                      <span>
                        {fleetFull
                          ? 'Flota 10/10 llena'
                          : `Aceptar (+${units} ${units === 1 ? 'ruta' : 'rutas'})`}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectRequest(req.id)}
                      className="min-h-10 inline-flex items-center justify-center gap-1.5 bg-surface-container-lowest text-error border border-error/40 px-3 py-2 rounded font-label text-label-md hover:bg-error-container transition-colors duration-state-change"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        cancel
                      </span>
                      <span>Rechazar</span>
                    </button>
                  </div>
                ) : (
                  <div className="pt-gutter-xs border-t border-outline-variant/60 font-body text-body-sm text-on-surface-variant">
                    Revisado por {req.reviewedBy} · {req.reviewedAt}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Bloque 2: Planificador de Ruta + Panel de Coordinación en Vivo */}
      <section
        id="coordinacion-section"
        className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch"
      >
        {/* Izquierda: Planificador y Optimizador de Ruta de Exportación */}
        <article className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm h-full">
          <div className="flex flex-col gap-gutter-md">
            <header className="flex flex-wrap items-center justify-between gap-2 pb-gutter-sm border-b border-outline-variant">
              <div>
                <h2 className="font-title text-title-lg text-on-surface">
                  Optimizador de Rutas de Exportación
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Asigna camión disponible y corredor frío FIFO hacia destino externo (máx. 10 simultáneas)
                </p>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  hub
                </span>
                <span>Sincronización en tiempo real</span>
              </span>
            </header>

            <form onSubmit={handleOptimizeSubmit} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">
                    Lote en Inventario (Stock Vivo)
                  </span>
                  <select
                    value={selectedLotForRoute}
                    onChange={(e) => setSelectedLotForRoute(e.target.value)}
                    className="w-full min-h-12 px-3 py-2.5 bg-surface-container-lowest border border-outline-variant rounded font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                  >
                    {lots.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.id} · {l.species} ({l.weightKg.toLocaleString('es-CL')} kg · {l.chamberName})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">
                    Camiones Disponibles ({availableTrucks.length}/{MAX_SIMULTANEOUS_EXPORTS})
                  </span>
                  <select
                    value={effectiveTruck?.id || ''}
                    onChange={(e) => setSelectedTruckId(e.target.value)}
                    disabled={fleetFull}
                    className="w-full min-h-12 px-3 py-2.5 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none disabled:bg-surface-container-low"
                  >
                    {fleetFull ? (
                      <option value="">Sin camiones disponibles (10/10 en ruta)</option>
                    ) : (
                      availableTrucks.map((trk) => (
                        <option key={trk.id} value={trk.id}>
                          {trk.name} · {trk.plate} ({trk.driverName})
                        </option>
                      ))
                    )}
                  </select>
                </label>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">
                    Destino Externo de Exportación
                  </span>
                  <input
                    type="text"
                    required
                    value={selectedDestination}
                    onChange={(e) => setSelectedDestination(e.target.value)}
                    placeholder="Ej. Puerto de Valparaíso · Terminal TPS, Puerto San Antonio..."
                    className="w-full min-h-12 px-3 py-2.5 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_EXPORT_DESTINATIONS.map((dest) => (
                    <button
                      key={dest}
                      type="button"
                      onClick={() => setSelectedDestination(dest)}
                      className="px-2.5 py-1 rounded border border-outline-variant bg-surface-container-low font-body text-body-sm text-on-surface-variant hover:bg-surface-container transition-colors"
                    >
                      {dest}
                    </button>
                  ))}
                </div>
              </div>

              {selectedLot && (
                <div className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-label text-label-md text-primary">
                      Ruta Óptima Calculada
                    </span>
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {previewOptimal.distanceMeters} km · {previewOptimal.estimatedMinutes} min ·{' '}
                      {selectedChamber?.temperatureC.toFixed(1).replace('.', ',')} °C
                    </span>
                  </div>
                  <p className="font-mono text-mono-md text-on-surface">
                    {previewOptimal.corridorPath}
                  </p>
                  <div className="flex flex-wrap items-center gap-gutter-md text-body-sm text-on-surface-variant font-body">
                    <span>Productor: {selectedLot.producer}</span>
                    <span>·</span>
                    <span>Prioridad FIFO: {selectedLot.priority}</span>
                    <span>·</span>
                    <span>Estado actual: {selectedLot.status}</span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-gutter-sm pt-gutter-xs">
                <button
                  type="submit"
                  disabled={fleetFull}
                  className="flex-1 min-h-12 inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary px-gutter-lg py-3 rounded font-label text-label-lg hover:bg-secondary transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    local_shipping
                  </span>
                  <span>
                    {fleetFull
                      ? 'Flota Completa (10/10 en Ruta)'
                      : 'Despachar Exportación y Sincronizar'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    navigateTo('trazabilidad', undefined, selectedLot?.id || 'LOT-2026-0482')
                  }
                  className="min-h-12 inline-flex items-center justify-center gap-gutter-xs bg-surface-container-lowest text-primary border border-outline-variant px-gutter-md py-3 rounded font-label text-label-md hover:bg-secondary-container transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    timeline
                  </span>
                  <span>Ver Lote</span>
                </button>
              </div>
            </form>
          </div>
        </article>

        {/* Derecha: Estado Conectado + Flota de 10 Camiones */}
        <article className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm h-full">
          <div className="flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-2 pb-gutter-sm border-b border-outline-variant">
              <div>
                <h2 className="font-title text-title-md text-on-surface">
                  Coordinación Activa y Flota (10 Camiones)
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Estado sincronizado de Bodega, Packing y Flota Exportadora
                </p>
              </div>
              <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
                groups
              </span>
            </header>

            {/* Tarjetas de enlace operativo */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-primary">Enc. de Bodega</span>
                  <span className="material-symbols-outlined text-[16px] text-success" aria-hidden="true">
                    check_circle
                  </span>
                </div>
                <span className="font-body text-body-sm text-on-surface font-medium">
                  Carlos Méndez
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  {routes.filter((r) => r.status === 'Enviada a Bodega').length} órdenes de retiro activas
                </span>
              </div>

              <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-primary">Sup. de Packing</span>
                  <span className="material-symbols-outlined text-[16px] text-success" aria-hidden="true">
                    check_circle
                  </span>
                </div>
                <span className="font-body text-body-sm text-on-surface font-medium">
                  Valeria Soto
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  {lots.filter((l) => l.priority === 'Prioridad Alta').length} lotes priorizados FIFO
                </span>
              </div>
            </div>

            {/* Flota de 10 camiones */}
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-md text-on-surface-variant">
                  Flota de Exportación (Máx. 10 simultáneas)
                </span>
                <span className="font-mono text-mono-sm text-primary tabular-nums">
                  {availableTrucks.length}/10 disp.
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {trucks.map((trk) => {
                  const busy = trk.status === 'En Ruta';
                  return (
                    <div
                      key={trk.id}
                      title={busy && trk.currentDestination ? `${trk.currentLotId} → ${trk.currentDestination}` : `${trk.plate} · ${trk.driverName}`}
                      className={`px-2.5 py-1.5 rounded border flex items-center justify-between gap-1.5 ${
                        busy
                          ? 'bg-warning-container/45 border-warning/35'
                          : 'bg-surface-container-low border-outline-variant'
                      }`}
                    >
                      <span className="font-mono text-mono-sm text-on-surface truncate">
                        {trk.name}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-label text-[11px] shrink-0 ${
                          busy
                            ? 'bg-warning text-on-warning'
                            : 'bg-success-container text-on-success-container'
                        }`}
                      >
                        {trk.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Ocupación de cámaras en tiempo real */}
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface-variant">
                Cámaras de Frío (Lectura sincronizada)
              </span>
              <div className="grid grid-cols-2 gap-gutter-xs">
                {chambers.map((ch) => (
                  <div
                    key={ch.id}
                    className="p-2.5 rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col">
                      <span className="font-label text-label-md text-on-surface">{ch.name}</span>
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {ch.temperatureC.toFixed(1).replace('.', ',')} °C
                      </span>
                    </div>
                    <span
                      className={`font-mono text-mono-sm font-semibold tabular-nums ${
                        ch.occupancyPct >= 88 ? 'text-warning' : 'text-success'
                      }`}
                    >
                      {ch.occupancyPct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Últimos movimientos sincronizados */}
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface-variant">
                Últimos eventos Bodega / Packing
              </span>
              <ul className="flex flex-col gap-1.5">
                {auditLogs.slice(0, 3).map((ev) => (
                  <li
                    key={ev.id}
                    className="px-2.5 py-2 rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-mono-sm text-primary mr-1.5">
                        {ev.lotId}
                      </span>
                      <span className="font-body text-body-sm text-on-surface truncate block">
                        {ev.action}
                      </span>
                    </div>
                    <span className="font-mono text-mono-sm text-on-surface-variant shrink-0 tabular-nums">
                      {ev.timestamp.split(' ')[1] || ev.timestamp}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </article>
      </section>

      {/* Bloque 3: Tabla Central de Rutas Optimizadas y Flujo Conectado */}
      <section
        id="rutas-tabla-section"
        aria-labelledby="rutas-tabla-heading"
        className="flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h2 id="rutas-tabla-heading" className="font-headline text-title-lg text-on-surface">
              Rutas Optimizadas de Exportación (Bodega → Camión → Destino Externo)
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Los cambios de estado actualizan el inventario, la disponibilidad de camiones (máx. 10) y la trazabilidad del lote
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar lote, camión o destino..."
              aria-label="Filtrar rutas por lote, camión o destino"
              className="min-h-10 px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={handleRecalculateFifo}
              className="min-h-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-md hover:bg-primary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                low_priority
              </span>
              <span>Recalcular Orden FIFO</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-surface-container-lowest p-1 rounded border border-outline-variant w-fit">
          {ROUTE_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded font-label text-label-md transition-colors duration-state-change ${
                statusFilter === st
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:bg-surface-container-low'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant">
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Ruta / Lote
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Camión / Origen
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Destino Externo
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Corredor de Exportación
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Prioridad FIFO
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Estado Sincronizado
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3 font-label text-label-md text-on-surface-variant text-right"
                  >
                    Acción
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {enrichedRoutes.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center font-body text-body-md text-on-surface-variant"
                    >
                      No hay rutas registradas para este filtro.
                    </td>
                  </tr>
                ) : (
                  enrichedRoutes.map(({ route, lot }) => {
                    const nextAction = getNextActionLabel(route.status);
                    const priority = lot?.priority || 'Normal';
                    const isHigh = priority === 'Prioridad Alta';
                    const isMed = priority === 'Media';
                    const displayKg = route.weightKg ?? lot?.weightKg ?? 0;
                    const confirmedAt = confirmedDestinations[route.id];

                    return (
                      <tr
                        key={route.id}
                        className="hover:bg-surface-container-low transition-colors duration-state-change"
                      >
                        <td className="px-3 py-3">
                          <div className="flex flex-col">
                            <button
                              type="button"
                              onClick={() => navigateTo('trazabilidad', undefined, route.lotId)}
                              className="text-left font-mono text-mono-sm font-semibold text-primary hover:underline tabular-nums"
                            >
                              {route.lotId}
                            </button>
                            <span className="font-mono text-mono-sm text-on-surface-variant">
                              {route.id} · {lot ? lot.species : ''} ({displayKg.toLocaleString('es-CL')} kg)
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm text-on-surface">
                          <div className="font-medium text-primary">{route.truckName}</div>
                          <div className="text-on-surface-variant">
                            {lot?.chamberName || route.originChamberName} · {lot?.rack || route.originRack}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm text-on-surface">
                          <div className="font-medium">{route.destination}</div>
                          <div className="text-on-surface-variant">Sup: {route.assignedSupervisor}</div>
                          {confirmedAt && (
                            <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[11px] tabular-nums">
                              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                verified
                              </span>
                              <span>Destino confirmado · {confirmedAt}</span>
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-body text-body-sm text-on-surface">
                            {route.corridorPath}
                          </div>
                          <div className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {route.distanceMeters} km · {route.estimatedMinutes} min · Score FIFO {route.fifoScore}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {isHigh ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-md shrink-0">
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                warning
                              </span>
                              <span>Prioridad Alta</span>
                            </span>
                          ) : isMed ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-md shrink-0">
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                schedule
                              </span>
                              <span>Media</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md shrink-0">
                              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                check_circle
                              </span>
                              <span>Normal</span>
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-md shrink-0 ${getStatusBadgeClasses(
                              route.status
                            )}`}
                          >
                            <span>{route.status}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {confirmedAt ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-success-container text-on-success-container font-label text-label-md">
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  task_alt
                                </span>
                                <span>Destino Confirmado</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleConfirmDestination(
                                    route.id,
                                    route.lotId,
                                    route.destination
                                  )
                                }
                                aria-label={`Confirmar destino de ${route.id} (${route.lotId})`}
                                className="inline-flex items-center justify-center gap-1 bg-success-container text-on-success-container border border-success/30 px-2.5 py-1.5 rounded font-label text-label-md hover:brightness-95 transition-all duration-state-change"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  where_to_vote
                                </span>
                                <span>Confirmar Destino</span>
                              </button>
                            )}

                            {nextAction ? (
                              <button
                                type="button"
                                onClick={() => handleAdvanceRoute(route.id)}
                                className="inline-flex items-center justify-center gap-1 bg-primary text-on-primary px-2.5 py-1.5 rounded font-label text-label-md hover:bg-secondary transition-colors duration-state-change"
                              >
                                {nextAction}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => navigateTo('trazabilidad', undefined, route.lotId)}
                                className="inline-flex items-center justify-center gap-1 bg-surface-container-lowest text-primary border border-outline-variant px-2.5 py-1.5 rounded font-label text-label-md hover:bg-secondary-container transition-colors duration-state-change"
                              >
                                Ver Auditoría
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
