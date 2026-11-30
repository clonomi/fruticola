import React, { useEffect, useMemo, useState } from 'react';
import { useSgi } from '../context/SgiContext';
import { FifoPriority, LotStatus, UserRole } from '../types/sgi';
import { getActiveRoutesCount, MAX_SIMULTANEOUS_EXPORTS } from '../utils/logistics';

type ReportType = 'inventario' | 'despachos' | 'rendimiento';
type ControladorTab = 'bodega' | 'camaras' | 'rutas' | 'lotes';

export function ReportesKpisView() {
  const {
    lots,
    chambers,
    alerts,
    auditLogs,
    users,
    connectors,
    routes,
    routeRequests,
    trucks,
    isOnline,
    pendingSyncCount,
    activeAnchor,
    navigateTo,
    prioritizeLot,
    advanceRouteStage,
    recalculateFifoRoutes,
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
  } = useSgi();

  const [quickLotQuery, setQuickLotQuery] = useState('LOT-2026-0482');
  const [pdfPreviewReport, setPdfPreviewReport] = useState<ReportType | null>(null);
  const [rbacModalOpen, setRbacModalOpen] = useState(false);
  const [exportToast, setExportToast] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ControladorTab>('bodega');

  // Estado editable para Cámaras de Frío
  const [chamberEdits, setChamberEdits] = useState<
    Record<string, { temp: string; occ: string }>
  >({});

  useEffect(() => {
    const next: Record<string, { temp: string; occ: string }> = {};
    for (const c of chambers) {
      next[c.id] = {
        temp: String(c.temperatureC),
        occ: String(c.occupancyPct),
      };
    }
    setChamberEdits(next);
  }, [chambers]);

  // Estado editable para Corrección de Lotes
  const [editLotId, setEditLotId] = useState<string>(lots[0]?.id || 'LOT-2026-0482');
  const selectedEditLot = useMemo(
    () => lots.find((l) => l.id === editLotId) || lots[0],
    [lots, editLotId]
  );

  const [editChamberId, setEditChamberId] = useState<string>(
    selectedEditLot?.chamberId || chambers[0]?.id || 'cam-1'
  );
  const [editRack, setEditRack] = useState<string>(selectedEditLot?.rack || 'Rack A1');
  const [editWeightKg, setEditWeightKg] = useState<string>(
    String(selectedEditLot?.weightKg || 1200)
  );
  const [editPriority, setEditPriority] = useState<FifoPriority>(
    selectedEditLot?.priority || 'Normal'
  );
  const [editStatus, setEditStatus] = useState<LotStatus>(
    selectedEditLot?.status || 'En Cámara'
  );
  const [editContainerId, setEditContainerId] = useState<string>(
    selectedEditLot?.containerId || ''
  );

  useEffect(() => {
    if (!selectedEditLot) return;
    setEditChamberId(selectedEditLot.chamberId);
    setEditRack(selectedEditLot.rack);
    setEditWeightKg(String(selectedEditLot.weightKg));
    setEditPriority(selectedEditLot.priority);
    setEditStatus(selectedEditLot.status);
    setEditContainerId(selectedEditLot.containerId || '');
  }, [selectedEditLot]);

  const editChamberObj = useMemo(
    () => chambers.find((c) => c.id === editChamberId) || chambers[0],
    [chambers, editChamberId]
  );

  useEffect(() => {
    if (editChamberObj && !editChamberObj.racks.includes(editRack)) {
      setEditRack(editChamberObj.racks[0] || 'Rack A1');
    }
  }, [editChamberObj, editRack]);

  const activeRoutesCount = useMemo(() => getActiveRoutesCount(routes), [routes]);
  const availableTrucksCount = useMemo(
    () => trucks.filter((t) => t.status === 'Disponible').length,
    [trucks]
  );
  const pendingRequestsCount = useMemo(
    () => routeRequests.filter((r) => r.status === 'Pendiente').length,
    [routeRequests]
  );
  const highPriorityLotsCount = useMemo(
    () => lots.filter((l) => l.priority === 'Prioridad Alta').length,
    [lots]
  );

  useEffect(() => {
    if (activeAnchor === 'rbac-manage-trigger') {
      setRbacModalOpen(true);
    }
  }, [activeAnchor]);

  const previewLot = useMemo(() => {
    const cleaned = quickLotQuery.trim().toUpperCase();
    return (
      lots.find(
        (l) =>
          l.id.toUpperCase() === cleaned ||
          (l.containerId && l.containerId.toUpperCase() === cleaned)
      ) || lots.find((l) => l.id === 'LOT-2026-0482') || lots[0]
    );
  }, [lots, quickLotQuery]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickLotQuery.trim().toUpperCase();
    const match = lots.find(
      (l) =>
        l.id.toUpperCase() === cleaned ||
        (l.containerId && l.containerId.toUpperCase() === cleaned) ||
        l.id.toUpperCase().includes(cleaned)
    );
    navigateTo('trazabilidad', undefined, match ? match.id : quickLotQuery.trim());
  };

  const downloadExcelCsv = (reportType: ReportType) => {
    let filename = '';
    let headers: string[] = [];
    let rows: string[][] = [];

    if (reportType === 'inventario') {
      filename = 'SGI_Reporte_Inventario_2026.csv';
      headers = [
        'ID Lote',
        'RFID',
        'Especie',
        'Variedad',
        'Peso (kg)',
        'Productor',
        'Cosecha',
        'Calidad',
        'Camara',
        'Posicion',
        'Prioridad FIFO',
        'Estado',
      ];
      rows = lots.map((l) => [
        l.id,
        l.rfid,
        l.species,
        l.variety,
        String(l.weightKg),
        l.producer,
        l.harvestDate,
        l.quality,
        l.chamberName,
        l.rack,
        l.priority,
        l.status,
      ]);
    } else if (reportType === 'despachos') {
      filename = 'SGI_Reporte_Despachos_2026.csv';
      headers = [
        'ID Lote',
        'Especie',
        'Variedad',
        'Peso (kg)',
        'Contenedor',
        'Estado Actual',
        'Productor',
      ];
      rows = lots.map((l) => [
        l.id,
        l.species,
        l.variety,
        String(l.weightKg),
        l.containerId || 'Pendiente asignacion',
        l.status,
        l.producer,
      ]);
    } else {
      filename = 'SGI_Reporte_Rendimiento_2026.csv';
      headers = ['Camara', 'Especies', 'Temperatura (C)', 'Ocupacion (%)', 'Capacidad (kg)'];
      rows = chambers.map((c) => [
        c.name,
        c.speciesLabel,
        String(c.temperatureC),
        String(c.occupancyPct),
        String(c.capacityKg),
      ]);
    }

    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) =>
          row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')
        )
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportToast(`Archivo Excel (${filename}) generado y descargado correctamente.`);
  };

  const getReportTitle = (type: ReportType) => {
    switch (type) {
      case 'inventario':
        return 'Reporte de Inventario Vigente y Prioridad FIFO';
      case 'despachos':
        return 'Reporte de Despachos y Contenedores Asignados';
      case 'rendimiento':
        return 'Reporte de Rendimiento, Mermas y Cámaras de Frío';
    }
  };

  return (
    <div className="p-gutter-lg flex flex-col gap-gutter-lg">
      {/* Bloque 1: Fila superior de KPIs de Éxito del Negocio (RN-1, RN-2, RN-3) */}
      <section
        aria-labelledby="kpi-heading"
        className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch"
      >
        <h1 id="kpi-heading" className="sr-only">
          Indicadores clave de éxito del negocio
        </h1>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm shadow-sm h-full">
          <div className="flex items-start justify-between gap-2">
            <span className="font-label text-label-lg text-on-surface-variant">
              Reducción de Mermas en Frío
            </span>
            <span className="material-symbols-outlined text-[22px] text-success" aria-hidden="true">
              trending_down
            </span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="font-display text-display-lg text-on-surface tabular-nums">
              34,2%
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                check_circle
              </span>
              <span>Meta ≥30% cumplida</span>
            </span>
          </div>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm shadow-sm h-full">
          <div className="flex items-start justify-between gap-2">
            <span className="font-label text-label-lg text-on-surface-variant">
              Trazabilidad Exportada
            </span>
            <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
              verified
            </span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="font-display text-display-lg text-on-surface tabular-nums">100%</span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md">
              <span>Meta: 100%</span>
            </span>
          </div>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm shadow-sm h-full">
          <div className="flex items-start justify-between gap-2">
            <span className="font-label text-label-lg text-on-surface-variant">
              Precisión Físico vs. Sistema
            </span>
            <span className="material-symbols-outlined text-[22px] text-success" aria-hidden="true">
              fact_check
            </span>
          </div>
          <div className="flex flex-col items-start gap-2">
            <span className="font-display text-display-lg text-on-surface tabular-nums">
              98,6%
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
              <span>Meta ≥98% · +40% vs. manual</span>
            </span>
          </div>
        </article>
      </section>

      {exportToast && (
        <div
          role="status"
          className="p-gutter-md rounded bg-success-container text-on-success-container flex items-center justify-between gap-gutter-sm border border-success/20"
        >
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[20px]">check_circle</span>
            <span className="font-label text-label-md">{exportToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportToast(null)}
            className="text-on-success-container hover:opacity-75"
            aria-label="Cerrar notificación"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      )}

      {/* Controlador Total del Gerente / Administrador: conexión y corrección por interfaz */}
      <section
        id="controlador-total"
        aria-labelledby="controlador-heading"
        className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div className="flex items-start gap-gutter-sm">
            <div className="w-10 h-10 rounded bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                admin_panel_settings
              </span>
            </div>
            <div>
              <h2 id="controlador-heading" className="font-title text-title-lg text-on-surface">
                Controlador Total · Supervisión y Corrección por Interfaz
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Potestad administrativa directa sobre Bodega, Cámaras/FIFO, Rutas (10 camiones) y Lotes para resolver incidentes al instante.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => navigateTo('registro')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md hover:border-primary hover:text-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                qr_code_scanner
              </span>
              <span>Ir a Bodega</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('stock')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md hover:border-primary hover:text-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                ac_unit
              </span>
              <span>Ir a Cámaras/FIFO</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('rutas')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md hover:border-primary hover:text-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                route
              </span>
              <span>Ir a Rutas</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('trazabilidad', undefined, editLotId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant bg-surface-container-low text-on-surface font-label text-label-md hover:border-primary hover:text-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                timeline
              </span>
              <span>Ir a Trazabilidad</span>
            </button>
          </div>
        </div>

        {/* Resumen sincronizado de las 4 interfaces */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-sm">
          <div className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2">
            <div>
              <div className="font-label text-label-md text-on-surface-variant">
                Bodega y Solicitudes
              </div>
              <div className="font-headline text-title-lg text-on-surface tabular-nums">
                {pendingRequestsCount} pendientes · {alerts.length} alertas
              </div>
            </div>
            <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
              local_shipping
            </span>
          </div>

          <div className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2">
            <div>
              <div className="font-label text-label-md text-on-surface-variant">
                Cámaras y Rotación FIFO
              </div>
              <div className="font-headline text-title-lg text-on-surface tabular-nums">
                {chambers.length} cámaras · {highPriorityLotsCount} FIFO alta
              </div>
            </div>
            <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
              shelves
            </span>
          </div>

          <div className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2">
            <div>
              <div className="font-label text-label-md text-on-surface-variant">
                Flota Activa (Máx. 10)
              </div>
              <div className="font-headline text-title-lg text-on-surface tabular-nums">
                {activeRoutesCount} / {MAX_SIMULTANEOUS_EXPORTS} en ruta · {availableTrucksCount} disp.
              </div>
            </div>
            <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
              route
            </span>
          </div>

          <div className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2">
            <div>
              <div className="font-label text-label-md text-on-surface-variant">
                Lotes y Auditoría
              </div>
              <div className="font-headline text-title-lg text-on-surface tabular-nums">
                {lots.length} lotes · {auditLogs.length} eventos
              </div>
            </div>
            <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
              inventory_2
            </span>
          </div>
        </div>

        {/* Pestañas de intervención directa */}
        <div
          role="tablist"
          aria-label="Módulos de corrección del controlador total"
          className="flex flex-wrap gap-gutter-xs border-b border-outline-variant pb-gutter-sm"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bodega'}
            onClick={() => setActiveTab('bodega')}
            className={`px-4 py-2 rounded font-label text-label-md transition-colors ${
              activeTab === 'bodega'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
            }`}
          >
            Bodega y Solicitudes ({routeRequests.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'camaras'}
            onClick={() => setActiveTab('camaras')}
            className={`px-4 py-2 rounded font-label text-label-md transition-colors ${
              activeTab === 'camaras'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
            }`}
          >
            Cámaras y Stock FIFO ({chambers.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'rutas'}
            onClick={() => setActiveTab('rutas')}
            className={`px-4 py-2 rounded font-label text-label-md transition-colors ${
              activeTab === 'rutas'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
            }`}
          >
            Rutas y Flota ({activeRoutesCount}/{MAX_SIMULTANEOUS_EXPORTS})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'lotes'}
            onClick={() => setActiveTab('lotes')}
            className={`px-4 py-2 rounded font-label text-label-md transition-colors ${
              activeTab === 'lotes'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
            }`}
          >
            Corrección de Lotes ({lots.length})
          </button>
        </div>

        {/* Panel 1: Bodega y Solicitudes */}
        {activeTab === 'bodega' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
            <div className="lg:col-span-7 flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-md text-on-surface">
                  Solicitudes Bodega ↔ Trazabilidad
                </h3>
                <button
                  type="button"
                  onClick={() => navigateTo('registro')}
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Abrir Interfaz Bodega →
                </button>
              </div>
              <div className="flex flex-col gap-gutter-xs max-h-96 overflow-y-auto pr-1">
                {routeRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-mono-sm font-semibold text-on-surface">
                          {req.id} · {req.lotId}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-label text-label-md ${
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
                      <p className="font-body text-body-sm text-on-surface mt-0.5">
                        {req.truckName} → {req.destination} ({req.weightKg.toLocaleString('es-CL')} kg)
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Solicitó: {req.requestedBy} · {req.requestedAt}
                      </p>
                    </div>

                    <div className="flex items-center gap-gutter-xs shrink-0">
                      {req.status === 'Pendiente' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const msg = acceptRouteRequest(req.id);
                              if (msg) setExportToast(msg);
                            }}
                            className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-md hover:bg-secondary transition-colors"
                          >
                            Forzar Aceptar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const msg = rejectRouteRequest(
                                req.id,
                                'Rechazada por Gerencia desde Controlador Total'
                              );
                              if (msg) setExportToast(msg);
                            }}
                            className="px-3 py-1.5 rounded border border-error/40 text-error font-label text-label-md hover:bg-error-container transition-colors"
                          >
                            Rechazar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const msg = adminReopenRouteRequest(req.id);
                            if (msg) setExportToast(msg);
                          }}
                          className="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md hover:border-primary hover:text-primary transition-colors"
                        >
                          Reabrir a Pendiente
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-title text-title-md text-on-surface">
                  Alertas Activas en Planta y Bodega
                </h3>
              </div>
              <div className="flex flex-col gap-gutter-xs max-h-96 overflow-y-auto pr-1">
                {alerts.length === 0 ? (
                  <div className="p-gutter-md rounded bg-success-container/40 border border-success/20 font-body text-body-sm text-on-surface">
                    No existen alertas activas pendientes. Toda la planta opera en parámetros normales.
                  </div>
                ) : (
                  alerts.map((al) => (
                    <div
                      key={al.id}
                      className={`p-gutter-md rounded border flex items-start justify-between gap-gutter-sm ${
                        al.severity === 'critical'
                          ? 'bg-error-container/50 border-error/30'
                          : al.severity === 'warning'
                            ? 'bg-warning-container/50 border-warning/30'
                            : 'bg-surface-container-low border-outline-variant'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-mono-sm font-semibold text-on-surface">
                            {al.lotId}
                          </span>
                          <span className="font-label text-label-md text-primary">
                            {al.badgeLabel}
                          </span>
                        </div>
                        <p className="font-body text-body-sm font-medium text-on-surface">
                          {al.title}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {al.subtitle}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const msg = adminResolveAlert(al.id);
                          if (msg) setExportToast(msg);
                        }}
                        className="px-2.5 py-1.5 rounded bg-surface-container-lowest border border-outline-variant font-label text-label-md text-on-surface hover:border-primary hover:text-primary shrink-0"
                      >
                        Resolver
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Panel 2: Cámaras y Stock FIFO */}
        {activeTab === 'camaras' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <p className="font-body text-body-sm text-on-surface-variant">
                Corrija errores de telemetría o capacidad en cámaras de frío y recalcule la cola FIFO de toda la planta.
              </p>
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => {
                    recalculateFifoRoutes();
                    setExportToast('Cola FIFO y corredores óptimos recalculados para todas las cámaras.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-secondary text-on-secondary font-label text-label-md hover:bg-primary transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    autorenew
                  </span>
                  <span>Recalcular FIFO Global</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('stock')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-outline-variant text-on-surface font-label text-label-md hover:border-primary hover:text-primary transition-colors"
                >
                  <span>Abrir Stock y Cámaras →</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-gutter-sm">
              {chambers.map((cam) => {
                const edit = chamberEdits[cam.id] || {
                  temp: String(cam.temperatureC),
                  occ: String(cam.occupancyPct),
                };
                return (
                  <div
                    key={cam.id}
                    className={`p-gutter-md rounded border flex flex-col gap-gutter-sm ${
                      cam.alertState === 'warning'
                        ? 'bg-warning-container/40 border-warning/40'
                        : 'bg-surface-container-low border-outline-variant'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-title text-title-md text-on-surface">{cam.name}</h3>
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {cam.speciesLabel}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-label-md ${
                          cam.alertState === 'warning'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-success-container text-on-success-container'
                        }`}
                      >
                        {cam.alertState === 'warning' ? 'Alerta' : 'Óptima'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-gutter-xs">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md text-on-surface-variant">
                          Temp. (°C)
                        </span>
                        <input
                          type="number"
                          step="0.1"
                          value={edit.temp}
                          onChange={(e) =>
                            setChamberEdits((prev) => ({
                              ...prev,
                              [cam.id]: { ...edit, temp: e.target.value },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-label-md text-on-surface-variant">
                          Ocupación (%)
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={edit.occ}
                          onChange={(e) =>
                            setChamberEdits((prev) => ({
                              ...prev,
                              [cam.id]: { ...edit, occ: e.target.value },
                            }))
                          }
                          className="px-2.5 py-1.5 rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                        />
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const parsedTemp = Number(edit.temp);
                        const parsedOcc = Number(edit.occ);
                        if (!Number.isFinite(parsedTemp) || !Number.isFinite(parsedOcc)) return;
                        const msg = adminUpdateChamber(cam.id, parsedTemp, parsedOcc);
                        if (msg) setExportToast(msg);
                      }}
                      className="w-full py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-secondary transition-colors"
                    >
                      Aplicar Corrección
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-outline-variant pt-gutter-sm flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-on-surface">
                Priorización Rápida de Lotes en Cámara
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-xs">
                {lots
                  .filter((l) => l.status !== 'Cargado en Contenedor')
                  .slice(0, 6)
                  .map((lot) => (
                    <div
                      key={lot.id}
                      className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-mono-sm font-semibold text-on-surface truncate">
                          {lot.id}
                        </div>
                        <div className="font-body text-body-sm text-on-surface-variant truncate">
                          {lot.chamberName} · {lot.priority}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={lot.priority === 'Prioridad Alta'}
                        onClick={() => {
                          prioritizeLot(lot.id);
                          setExportToast(
                            `Lote ${lot.id} priorizado a FIFO Alta hacia Línea Packing 1.`
                          );
                        }}
                        className="px-2.5 py-1.5 rounded bg-primary text-on-primary font-label text-label-md disabled:opacity-40 shrink-0 hover:bg-secondary transition-colors"
                      >
                        {lot.priority === 'Prioridad Alta' ? 'Alta ✓' : 'Priorizar'}
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* Panel 3: Rutas y Flota (10 Camiones) */}
        {activeTab === 'rutas' && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div>
                <h3 className="font-title text-title-md text-on-surface">
                  Flota de Exportación ({activeRoutesCount} / {MAX_SIMULTANEOUS_EXPORTS} camiones en ruta)
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Libere camiones bloqueados o avance rutas detenidas para desatascar exportaciones simultáneas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('rutas')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-outline-variant text-on-surface font-label text-label-md hover:border-primary hover:text-primary transition-colors"
              >
                <span>Abrir Interfaz Trazabilidad →</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-xs">
              {trucks.map((trk) => (
                <div
                  key={trk.id}
                  className={`p-gutter-sm rounded border flex flex-col justify-between gap-2 ${
                    trk.status === 'En Ruta'
                      ? 'bg-warning-container/40 border-warning/40'
                      : 'bg-surface-container-low border-outline-variant'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-title text-title-md text-on-surface">{trk.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full font-label text-label-md ${
                          trk.status === 'En Ruta'
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-success-container text-on-success-container'
                        }`}
                      >
                        {trk.status}
                      </span>
                    </div>
                    <div className="font-mono text-mono-sm text-on-surface-variant">
                      {trk.plate} · {trk.driverName}
                    </div>
                    {trk.currentLotId && (
                      <div className="font-body text-body-sm text-on-surface mt-1 truncate">
                        {trk.currentLotId} → {trk.currentDestination}
                      </div>
                    )}
                  </div>

                  {trk.status === 'En Ruta' && (
                    <button
                      type="button"
                      onClick={() => {
                        const msg = adminReleaseTruck(trk.id);
                        if (msg) setExportToast(msg);
                      }}
                      className="w-full py-1.5 rounded bg-primary text-on-primary font-label text-label-md hover:bg-secondary transition-colors"
                    >
                      Liberar Camión
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="border-t border-outline-variant pt-gutter-sm flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-on-surface">
                Control Directo de Rutas Activas / Planificadas
              </h3>
              <div className="overflow-x-auto border border-outline-variant rounded">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant">
                      <th className="p-2.5 font-label text-label-md">Ruta / Lote</th>
                      <th className="p-2.5 font-label text-label-md">Camión</th>
                      <th className="p-2.5 font-label text-label-md">Destino Externo</th>
                      <th className="p-2.5 font-label text-label-md">Estado</th>
                      <th className="p-2.5 font-label text-label-md text-right">Intervención</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {routes.slice(0, 8).map((r) => (
                      <tr key={r.id}>
                        <td className="p-2.5 font-mono text-mono-sm">
                          {r.id} · {r.lotId}
                        </td>
                        <td className="p-2.5 font-body text-body-sm">{r.truckName}</td>
                        <td className="p-2.5 font-body text-body-sm">{r.destination}</td>
                        <td className="p-2.5 font-label text-label-md">{r.status}</td>
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            disabled={r.status === 'Despachada a Contenedor'}
                            onClick={() => {
                              const msg = advanceRouteStage(r.id);
                              if (msg) setExportToast(msg);
                            }}
                            className="px-3 py-1 rounded bg-primary text-on-primary font-label text-label-md disabled:opacity-40 hover:bg-secondary transition-colors"
                          >
                            {r.status === 'Despachada a Contenedor'
                              ? 'Completada'
                              : 'Avanzar Etapa'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Panel 4: Corrección de Lotes */}
        {activeTab === 'lotes' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!selectedEditLot) return;
              const msg = adminCorrectLot(selectedEditLot.id, {
                chamberId: editChamberId,
                rack: editRack,
                priority: editPriority,
                status: editStatus,
                weightKg: Number(editWeightKg) || selectedEditLot.weightKg,
                containerId: editContainerId,
              });
              if (msg) setExportToast(msg);
            }}
            className="flex flex-col gap-gutter-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <p className="font-body text-body-sm text-on-surface-variant">
                Modifique cámara, rack, peso, prioridad o contenedor ante errores de captura en Bodega o Packing.
              </p>
              <button
                type="button"
                onClick={() => navigateTo('trazabilidad', undefined, editLotId)}
                className="font-label text-label-md text-primary hover:underline"
              >
                Ver Trazabilidad de {editLotId} →
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">
                  Seleccionar Lote
                </span>
                <select
                  aria-label="Seleccionar Lote a corregir"
                  value={editLotId}
                  onChange={(e) => setEditLotId(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                >
                  {lots.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.id} · {l.species} ({l.variety})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">Cámara</span>
                <select
                  aria-label="Cámara del lote"
                  value={editChamberId}
                  onChange={(e) => setEditChamberId(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-body text-body-sm text-on-surface"
                >
                  {chambers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">Rack</span>
                <select
                  aria-label="Rack del lote"
                  value={editRack}
                  onChange={(e) => setEditRack(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-body text-body-sm text-on-surface"
                >
                  {(editChamberObj?.racks || ['Rack A1']).map((rk) => (
                    <option key={rk} value={rk}>
                      {rk}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">Peso (kg)</span>
                <input
                  type="number"
                  min="1"
                  aria-label="Peso corregido (kg)"
                  value={editWeightKg}
                  onChange={(e) => setEditWeightKg(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">
                  Prioridad FIFO
                </span>
                <select
                  aria-label="Prioridad FIFO del lote"
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value as FifoPriority)}
                  className="min-h-10 px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-body text-body-sm text-on-surface"
                >
                  <option value="Prioridad Alta">Prioridad Alta</option>
                  <option value="Media">Media</option>
                  <option value="Normal">Normal</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">
                  Estado Operativo
                </span>
                <select
                  aria-label="Estado operativo del lote"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as LotStatus)}
                  className="min-h-10 px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-body text-body-sm text-on-surface"
                >
                  <option value="En Cámara">En Cámara</option>
                  <option value="Priorizado a Packing">Priorizado a Packing</option>
                  <option value="En Línea de Packing">En Línea de Packing</option>
                  <option value="Cargado en Contenedor">Cargado en Contenedor</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-gutter-sm">
              <label className="flex flex-col gap-1 flex-1 min-w-56">
                <span className="font-label text-label-md text-on-surface-variant">
                  Contenedor Exportación (opcional)
                </span>
                <input
                  type="text"
                  placeholder="Ej: EXP-8854"
                  value={editContainerId}
                  onChange={(e) => setEditContainerId(e.target.value)}
                  className="min-h-10 px-3 py-2 rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-sm text-on-surface"
                />
              </label>

              <button
                type="submit"
                className="min-h-10 inline-flex items-center gap-2 px-5 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-secondary transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  save
                </span>
                <span>Guardar Corrección de Lote</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Bloques centrales: Trazabilidad Rápida + Reportes Exportables */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
        {/* Bloque central izquierdo: Trazabilidad Rápida y Auditoría (HU-07, RNF-02.2) */}
        <article className="lg:col-span-6 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm h-full">
          <div className="flex flex-col gap-gutter-md">
            <header className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-title text-title-lg text-on-surface">
                  Trazabilidad Rápida y Auditoría
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  HU-07 · RNF-02.2 · Registro inalterable
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                Verificada
              </span>
            </header>

            <form className="flex items-center gap-gutter-sm" onSubmit={handleQuickSearch}>
              <input
                type="search"
                value={quickLotQuery}
                onChange={(e) => setQuickLotQuery(e.target.value)}
                aria-label="Buscar ID de lote o contenedor"
                className="flex-1 min-h-11 px-3 py-2 bg-surface-container-lowest border border-outline-variant rounded font-mono text-mono-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-11 inline-flex items-center justify-center px-gutter-md py-2 rounded bg-secondary text-on-secondary font-label text-label-md hover:bg-primary transition-colors duration-state-change"
              >
                Buscar
              </button>
            </form>

            {/* Línea de tiempo resumida */}
            <ol className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
              <li className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex flex-col gap-0.5">
                <span className="font-label text-label-md text-primary">1. Productor</span>
                <span className="font-body text-body-sm text-on-surface truncate">
                  {previewLot.producer.replace('Agrícola ', '')}
                </span>
              </li>
              <li className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex flex-col gap-0.5">
                <span className="font-label text-label-md text-primary">2. Recepción</span>
                <span className="font-body text-body-sm text-on-surface">RFID Packing</span>
              </li>
              <li className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex flex-col gap-0.5">
                <span className="font-label text-label-md text-primary">3. Cámara</span>
                <span className="font-body text-body-sm text-on-surface truncate">
                  {previewLot.chamberName.replace('Cámara ', 'Cám. ')} ·{' '}
                  {previewLot.rack.replace('Rack ', '')}
                </span>
              </li>
              <li className="p-gutter-sm rounded bg-primary-container border border-primary/30 flex flex-col gap-0.5">
                <span className="font-label text-label-md text-on-primary-container">
                  4. Contenedor
                </span>
                <span className="font-mono text-mono-sm text-on-primary-container">
                  {previewLot.containerId || 'En Cámara'}
                </span>
              </li>
            </ol>
          </div>

          <footer className="pt-gutter-sm border-t border-outline-variant">
            <button
              type="button"
              onClick={() => navigateTo('trazabilidad', 'audit-heading', previewLot.id)}
              className="w-full min-h-11 inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary px-gutter-md py-2.5 rounded font-label text-label-md hover:bg-secondary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                history
              </span>
              <span>Ver Log Inalterable (Fecha/Hora/Usuario/Acción)</span>
            </button>
          </footer>
        </article>

        {/* Bloque central derecho: Generación de Reportes Exportables (HU-10, 11, 12) */}
        <article
          id="reports-heading"
          className="lg:col-span-6 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm h-full"
        >
          <header>
            <h2 className="font-title text-title-lg text-on-surface">
              Generación de Reportes Exportables
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              HU-10, HU-11, HU-12 · Descarga directa PDF y Excel
            </p>
          </header>

          <div className="flex flex-col gap-gutter-sm">
            <div className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-gutter-sm">
              <div>
                <h3 className="font-title text-title-md text-on-surface">Reporte de Inventario</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Stock vigente en cámaras y prioridad FIFO
                </p>
              </div>
              <div className="flex items-center gap-gutter-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setPdfPreviewReport('inventario')}
                  className="px-3 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-secondary transition-colors"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => downloadExcelCsv('inventario')}
                  className="px-3 py-2 rounded bg-surface-container-lowest text-primary border border-outline-variant font-label text-label-md hover:bg-secondary-container transition-colors"
                >
                  Excel
                </button>
              </div>
            </div>

            <div className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-gutter-sm">
              <div>
                <h3 className="font-title text-title-md text-on-surface">Reporte de Despachos</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Lotes embarcados y contenedores asignados
                </p>
              </div>
              <div className="flex items-center gap-gutter-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setPdfPreviewReport('despachos')}
                  className="px-3 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-secondary transition-colors"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => downloadExcelCsv('despachos')}
                  className="px-3 py-2 rounded bg-surface-container-lowest text-primary border border-outline-variant font-label text-label-md hover:bg-secondary-container transition-colors"
                >
                  Excel
                </button>
              </div>
            </div>

            <div className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-gutter-sm">
              <div>
                <h3 className="font-title text-title-md text-on-surface">
                  Reporte de Rendimiento
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Mermas en frío, precisión y cumplimiento
                </p>
              </div>
              <div className="flex items-center gap-gutter-xs shrink-0">
                <button
                  type="button"
                  onClick={() => setPdfPreviewReport('rendimiento')}
                  className="px-3 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-secondary transition-colors"
                >
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => downloadExcelCsv('rendimiento')}
                  className="px-3 py-2 rounded bg-surface-container-lowest text-primary border border-outline-variant font-label text-label-md hover:bg-secondary-container transition-colors"
                >
                  Excel
                </button>
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* Bloque inferior exclusivo de Administrador: Estado de Integraciones API y Control RBAC */}
      <section
        aria-labelledby="api-heading"
        className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
              hub
            </span>
            <div>
              <h2 id="api-heading" className="font-title text-title-md text-on-surface">
                Estado de Integraciones API y Control RBAC
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Conectores externos activos (RF-09) y administración de permisos
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => {
                const msg = adminForceSyncAll();
                if (msg) setExportToast(msg);
              }}
              className="min-h-10 inline-flex items-center gap-gutter-xs border border-outline-variant bg-surface-container-low text-on-surface px-gutter-md py-2 rounded font-label text-label-md hover:border-primary hover:text-primary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                sync
              </span>
              <span>
                {!isOnline || pendingSyncCount > 0
                  ? `Forzar Sincronización (${pendingSyncCount} en cola)`
                  : 'Forzar Sincronización Global'}
              </span>
            </button>

            <button
              id="rbac-manage-trigger"
              type="button"
              onClick={() => setRbacModalOpen(true)}
              className="min-h-10 inline-flex items-center gap-gutter-xs bg-primary text-on-primary px-gutter-md py-2 rounded font-label text-label-md hover:bg-secondary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                manage_accounts
              </span>
              <span>Gestionar Permisos de Usuarios</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          {connectors.map((conn) => (
            <button
              key={conn.id}
              type="button"
              onClick={() => {
                pingConnector(conn.id);
                setExportToast(
                  `Conector "${conn.name}" verificado (${conn.latencyMs} ms · Última sinc.: ${conn.lastSync}).`
                );
              }}
              title="Haga clic para verificar latencia y sincronización del conector"
              className="text-left p-gutter-md rounded bg-success-container/50 border border-success/20 flex items-center justify-between gap-2 hover:bg-success-container/80 transition-colors"
            >
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface">{conn.name}</span>
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {conn.latencyMs} ms · {conn.lastSync}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 font-label text-label-md text-on-success-container shrink-0">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  check_circle
                </span>
                <span>{conn.status}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Modal: Vista Previa Reporte PDF */}
      {pdfPreviewReport && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdf-modal-title"
        >
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md max-w-3xl w-full max-h-[85vh] flex flex-col shadow-xl">
            <header className="p-gutter-lg border-b border-outline-variant flex items-center justify-between gap-4">
              <div>
                <h3 id="pdf-modal-title" className="font-headline text-title-lg text-on-surface">
                  {getReportTitle(pdfPreviewReport)}
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  SGI · Frutícola del Valle Ltda. — Documento oficial temporada exportación 2026
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPdfPreviewReport(null)}
                className="w-9 h-9 rounded border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-primary"
                aria-label="Cerrar vista previa"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </header>

            <div className="p-gutter-lg overflow-y-auto flex-1 flex flex-col gap-gutter-md">
              {pdfPreviewReport === 'inventario' && (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant">
                      <th className="p-2 font-label text-label-md">Lote</th>
                      <th className="p-2 font-label text-label-md">Especie / Variedad</th>
                      <th className="p-2 font-label text-label-md">Peso</th>
                      <th className="p-2 font-label text-label-md">Ubicación</th>
                      <th className="p-2 font-label text-label-md">Prioridad</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {lots.map((l) => (
                      <tr key={l.id}>
                        <td className="p-2 font-mono text-mono-sm tabular-nums">{l.id}</td>
                        <td className="p-2 font-body text-body-sm">
                          {l.species} · {l.variety}
                        </td>
                        <td className="p-2 font-mono text-mono-sm tabular-nums">
                          {l.weightKg.toLocaleString('es-CL')} kg
                        </td>
                        <td className="p-2 font-body text-body-sm">
                          {l.chamberName} · {l.rack}
                        </td>
                        <td className="p-2 font-label text-label-md">{l.priority}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {pdfPreviewReport === 'despachos' && (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant">
                      <th className="p-2 font-label text-label-md">Lote</th>
                      <th className="p-2 font-label text-label-md">Productor</th>
                      <th className="p-2 font-label text-label-md">Peso</th>
                      <th className="p-2 font-label text-label-md">Contenedor / Destino</th>
                      <th className="p-2 font-label text-label-md">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {lots.map((l) => (
                      <tr key={l.id}>
                        <td className="p-2 font-mono text-mono-sm tabular-nums">{l.id}</td>
                        <td className="p-2 font-body text-body-sm">{l.producer}</td>
                        <td className="p-2 font-mono text-mono-sm tabular-nums">
                          {l.weightKg.toLocaleString('es-CL')} kg
                        </td>
                        <td className="p-2 font-mono text-mono-sm">
                          {l.containerId || 'Cola Packing'}
                        </td>
                        <td className="p-2 font-body text-body-sm">{l.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {pdfPreviewReport === 'rendimiento' && (
                <div className="flex flex-col gap-gutter-md">
                  <div className="grid grid-cols-3 gap-gutter-sm">
                    <div className="p-3 rounded bg-surface-container-low border border-outline-variant">
                      <div className="font-label text-label-md text-on-surface-variant">
                        Mermas en Frío
                      </div>
                      <div className="font-headline text-headline-md text-on-surface tabular-nums">
                        -34,2%
                      </div>
                    </div>
                    <div className="p-3 rounded bg-surface-container-low border border-outline-variant">
                      <div className="font-label text-label-md text-on-surface-variant">
                        Trazabilidad
                      </div>
                      <div className="font-headline text-headline-md text-on-surface tabular-nums">
                        100%
                      </div>
                    </div>
                    <div className="p-3 rounded bg-surface-container-low border border-outline-variant">
                      <div className="font-label text-label-md text-on-surface-variant">
                        Eventos Auditados
                      </div>
                      <div className="font-headline text-headline-md text-on-surface tabular-nums">
                        {auditLogs.length}
                      </div>
                    </div>
                  </div>
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-container-low border-b border-outline-variant">
                        <th className="p-2 font-label text-label-md">Cámara</th>
                        <th className="p-2 font-label text-label-md">Especies</th>
                        <th className="p-2 font-label text-label-md">Temperatura</th>
                        <th className="p-2 font-label text-label-md">Ocupación</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {chambers.map((c) => (
                        <tr key={c.id}>
                          <td className="p-2 font-body text-body-sm font-semibold">{c.name}</td>
                          <td className="p-2 font-body text-body-sm">{c.speciesLabel}</td>
                          <td className="p-2 font-mono text-mono-sm tabular-nums">
                            {c.temperatureC.toFixed(1).replace('.', ',')} °C
                          </td>
                          <td className="p-2 font-mono text-mono-sm tabular-nums">
                            {c.occupancyPct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <footer className="p-gutter-md border-t border-outline-variant flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setPdfPreviewReport(null)}
                className="px-4 py-2 rounded border border-outline-variant font-label text-label-md text-on-surface hover:bg-surface-container-low"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => {
                  window.print();
                  setExportToast(
                    `Reporte PDF (${getReportTitle(pdfPreviewReport)}) enviado a impresión/exportación.`
                  );
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-secondary"
              >
                <span className="material-symbols-outlined text-[18px]">print</span>
                <span>Imprimir / Guardar PDF</span>
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Modal: Gestión de Usuarios y Roles RBAC */}
      {rbacModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rbac-modal-title"
        >
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md max-w-3xl w-full max-h-[85vh] flex flex-col shadow-xl">
            <header className="p-gutter-lg border-b border-outline-variant flex items-center justify-between gap-4">
              <div>
                <h3 id="rbac-modal-title" className="font-headline text-title-lg text-on-surface">
                  Administración de Usuarios y Permisos RBAC
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Control de acceso por rol (RNF-02.1) · Frutícola del Valle Ltda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRbacModalOpen(false)}
                className="w-9 h-9 rounded border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-primary"
                aria-label="Cerrar administración RBAC"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </header>

            <div className="p-gutter-lg overflow-y-auto flex-1">
              <div className="overflow-x-auto border border-outline-variant rounded">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low border-b border-outline-variant">
                      <th className="p-3 font-label text-label-md text-on-surface-variant">
                        Usuario
                      </th>
                      <th className="p-3 font-label text-label-md text-on-surface-variant">
                        Rol RBAC Asignado
                      </th>
                      <th className="p-3 font-label text-label-md text-on-surface-variant">
                        Último Acceso
                      </th>
                      <th className="p-3 font-label text-label-md text-on-surface-variant text-right">
                        Estado
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="p-3">
                          <div className="font-body text-body-md text-on-surface font-medium">
                            {u.name}
                          </div>
                          <div className="font-mono text-mono-sm text-on-surface-variant">
                            {u.email}
                          </div>
                        </td>
                        <td className="p-3">
                          <select
                            aria-label={`Rol de ${u.name}`}
                            value={u.role}
                            onChange={(e) => updateUserRole(u.id, e.target.value as UserRole)}
                            className="px-2.5 py-1.5 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-sm text-on-surface"
                          >
                            <option value="bodega">Encargado de Bodega (3 módulos)</option>
                            <option value="supervisor">Supervisor de Packing (5 módulos)</option>
                            <option value="trazabilidad_rol">
                              Encargado de Trazabilidad (Rutas y Lotes)
                            </option>
                            <option value="gerente">Gerente / Administrador (10 módulos)</option>
                          </select>
                        </td>
                        <td className="p-3 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {u.lastAccess}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => toggleUserActive(u.id)}
                            className={`px-3 py-1 rounded-full font-label text-label-md ${
                              u.active
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-error-container text-on-error-container'
                            }`}
                          >
                            {u.active ? 'Activo' : 'Suspendido'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <footer className="p-gutter-md border-t border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  setExportToast('Datos de demostración restaurados al estado inicial.');
                  setRbacModalOpen(false);
                }}
                className="px-3 py-2 rounded border border-outline-variant font-label text-label-md text-on-surface-variant hover:bg-surface-container-low"
              >
                Restaurar datos iniciales
              </button>
              <button
                type="button"
                onClick={() => setRbacModalOpen(false)}
                className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-secondary"
              >
                Guardar y Cerrar
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
