import React, { useEffect, useMemo, useState } from 'react';
import { useSgi } from '../context/SgiContext';

function formatDateDisplay(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function TrazabilidadView() {
  const { lots, auditLogs, selectedLotId, setSelectedLotId } = useSgi();

  const [query, setQuery] = useState(selectedLotId || 'LOT-2026-0482');
  const [notFoundQuery, setNotFoundQuery] = useState<string | null>(null);
  const [showAllAudit, setShowAllAudit] = useState(false);

  useEffect(() => {
    setQuery(selectedLotId);
    setNotFoundQuery(null);
  }, [selectedLotId]);

  const activeLot = useMemo(
    () => lots.find((l) => l.id === selectedLotId) || lots[0],
    [lots, selectedLotId]
  );

  const lotAuditLogs = useMemo(() => {
    if (showAllAudit) return auditLogs;
    return auditLogs.filter((entry) => entry.lotId === activeLot.id);
  }, [auditLogs, activeLot.id, showAllAudit]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim().toUpperCase();
    if (!cleaned) return;

    const match = lots.find(
      (l) =>
        l.id.toUpperCase() === cleaned ||
        (l.containerId && l.containerId.toUpperCase() === cleaned) ||
        l.rfid.toUpperCase() === cleaned ||
        l.id.toUpperCase().includes(cleaned)
    );

    if (match) {
      setSelectedLotId(match.id);
      setNotFoundQuery(null);
    } else {
      setNotFoundQuery(query.trim());
    }
  };

  const getLotStatusHeadline = () => {
    if (activeLot.containerId) {
      return `Estado actual: Cargado en Contenedor ${activeLot.containerId}`;
    }
    return `Estado actual: ${activeLot.status} · ${activeLot.chamberName} (${activeLot.rack})`;
  };

  return (
    <div className="p-gutter-lg flex flex-col gap-gutter-lg">
      {/* Buscador superior prominente */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
        <form
          className="flex flex-col sm:flex-row items-stretch sm:items-end gap-gutter-md"
          onSubmit={handleSearch}
        >
          <label className="flex-1 flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              Buscar por ID de Lote o Contenedor de Exportación
            </span>
            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined text-[20px] text-on-surface-variant absolute left-3 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ej. LOT-2026-0482 o EXP-8841"
                className="w-full min-h-12 pl-10 pr-gutter-md py-2.5 bg-surface-container-lowest border border-outline-variant rounded font-mono text-mono-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
              />
            </div>
          </label>
          <button
            type="submit"
            className="min-h-12 inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary px-gutter-lg py-2.5 rounded font-label text-label-lg hover:bg-secondary transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              manage_search
            </span>
            <span>Consultar Lote</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="font-body text-body-sm text-on-surface-variant">
            Lotes disponibles:
          </span>
          {lots.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => {
                setSelectedLotId(l.id);
                setQuery(l.id);
                setNotFoundQuery(null);
              }}
              className={`px-2.5 py-1 rounded font-mono text-mono-sm transition-colors ${
                activeLot.id === l.id
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              {l.id}
            </button>
          ))}
        </div>

        {notFoundQuery && (
          <div
            role="status"
            className="p-gutter-sm rounded bg-warning-container text-on-warning-container font-body text-body-sm flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">info</span>
            <span>
              No se encontró ningún lote o contenedor coincidente con &ldquo;{notFoundQuery}&rdquo;.
              Mostrando {activeLot.id}.
            </span>
          </div>
        )}
      </section>

      {/* Tarjeta de resumen del lote */}
      <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline-variant">
          <div className="flex items-center gap-gutter-md">
            <div className="w-12 h-12 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                inventory_2
              </span>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <h2 className="font-headline text-headline-md text-on-surface font-mono tabular-nums">
                  {activeLot.id}
                </h2>
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    verified
                  </span>
                  <span>Trazabilidad 100% Verificada</span>
                </span>
              </div>
              <p className="font-body text-body-md text-on-surface-variant">
                {getLotStatusHeadline()}
              </p>
            </div>
          </div>
        </header>

        <dl className="grid grid-cols-2 md:grid-cols-4 gap-gutter-md">
          <div className="flex flex-col gap-1">
            <dt className="font-label text-label-md text-on-surface-variant">Variedad</dt>
            <dd className="font-title text-title-md text-on-surface">
              {activeLot.species.replace(/s$/, '')} {activeLot.variety}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-label text-label-md text-on-surface-variant">Productor</dt>
            <dd className="font-title text-title-md text-on-surface">{activeLot.producer}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-label text-label-md text-on-surface-variant">Peso neto</dt>
            <dd className="font-title text-title-md text-on-surface font-mono tabular-nums">
              {activeLot.weightKg.toLocaleString('es-CL')} kg
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-label text-label-md text-on-surface-variant">
              Fecha de cosecha
            </dt>
            <dd className="font-title text-title-md text-on-surface font-mono tabular-nums">
              {formatDateDisplay(activeLot.harvestDate)}
            </dd>
          </div>
        </dl>
      </article>

      {/* Línea de tiempo visual horizontal paso a paso (5 etapas) */}
      <section
        aria-labelledby="timeline-heading"
        className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg shadow-sm"
      >
        <h2 id="timeline-heading" className="font-headline text-title-lg text-on-surface">
          Recorrido Completo del Lote
        </h2>

        <ol className="grid grid-cols-1 md:grid-cols-5 gap-gutter-md">
          {activeLot.timeline.map((stage) => {
            const isHighlighted = stage.isCurrent;
            return (
              <li
                key={stage.step}
                className={`flex flex-col gap-gutter-sm p-gutter-md rounded border ${
                  isHighlighted
                    ? 'bg-primary-container border-primary/30'
                    : stage.completed
                      ? 'bg-surface-container-low border-outline-variant'
                      : 'bg-surface-container-lowest border-outline-variant opacity-75'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center font-label text-label-md tabular-nums">
                    {stage.step}
                  </span>
                  <span
                    className={`material-symbols-outlined text-[20px] ${
                      isHighlighted
                        ? 'text-primary'
                        : stage.completed
                          ? 'text-success'
                          : 'text-outline'
                    }`}
                    aria-hidden="true"
                  >
                    {stage.step === 5 && stage.completed
                      ? 'local_shipping'
                      : stage.completed
                        ? 'check_circle'
                        : 'radio_button_unchecked'}
                  </span>
                </div>
                <h3
                  className={`font-label text-label-lg ${
                    isHighlighted ? 'text-on-primary-container' : 'text-on-surface'
                  }`}
                >
                  {stage.title}
                </h3>
                <p
                  className={`font-body text-body-sm ${
                    isHighlighted ? 'text-on-primary-container' : 'text-on-surface-variant'
                  }`}
                >
                  {stage.detail}
                </p>
                <span
                  className={`font-mono text-mono-sm tabular-nums ${
                    isHighlighted ? 'text-on-primary-container' : 'text-on-surface-variant'
                  }`}
                >
                  {stage.timestamp}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Tabla inferior: Historial Inalterable de Auditoría y Sincronización */}
      <section id="audit-heading" aria-labelledby="audit-title" className="flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="audit-title" className="font-headline text-title-lg text-on-surface">
            Historial Inalterable de Auditoría y Sincronización
          </h2>
          <button
            type="button"
            onClick={() => setShowAllAudit((prev) => !prev)}
            className="px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest font-label text-label-md text-primary hover:bg-secondary-container transition-colors"
          >
            {showAllAudit ? `Filtrar solo ${activeLot.id}` : 'Ver log global de planta'}
          </button>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant">
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Fecha / Hora
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Usuario
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Rol
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Acción realizada
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Sincronización Externa
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {lotAuditLogs.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-surface-container-low transition-colors duration-state-change"
                  >
                    <td className="px-3 py-3 font-mono text-mono-sm text-on-surface tabular-nums">
                      {entry.timestamp}
                    </td>
                    <td className="px-3 py-3 font-body text-body-md text-on-surface">
                      {entry.userName}
                    </td>
                    <td className="px-3 py-3 font-body text-body-sm text-on-surface-variant">
                      {entry.userRole}
                    </td>
                    <td className="px-3 py-3 font-body text-body-md text-on-surface">
                      {showAllAudit && (
                        <span className="font-mono text-mono-sm text-primary mr-2">
                          [{entry.lotId}]
                        </span>
                      )}
                      {entry.action}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-md ${
                          entry.pendingSync
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-success-container text-on-success-container'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          {entry.pendingSync ? 'schedule' : 'sync'}
                        </span>
                        <span>{entry.syncStatus}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
