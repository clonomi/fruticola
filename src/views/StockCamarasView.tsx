import React, { useMemo, useState } from 'react';
import { useSgi } from '../context/SgiContext';
import { FifoPriority, FruitSpecies } from '../types/sgi';

const SPECIES_FILTERS: ('Todas' | FruitSpecies)[] = [
  'Todas',
  'Uvas',
  'Cerezas',
  'Manzanas',
  'Kiwis',
];

function formatDateDisplay(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function StockCamarasView() {
  const { chambers, lots, prioritizeLot, navigateTo } = useSgi();

  const [speciesFilter, setSpeciesFilter] = useState<'Todas' | FruitSpecies>('Todas');
  const [priorityFilter, setPriorityFilter] = useState<'Todos' | FifoPriority>('Todos');
  const [chamberFilter, setChamberFilter] = useState<string>('Todas');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const filteredLots = useMemo(() => {
    return lots
      .filter((lot) => {
        if (speciesFilter !== 'Todas' && lot.species !== speciesFilter) return false;
        if (priorityFilter !== 'Todos' && lot.priority !== priorityFilter) return false;
        if (chamberFilter !== 'Todas' && lot.chamberName !== chamberFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const cmp = a.harvestDate.localeCompare(b.harvestDate);
        return sortAsc ? cmp : -cmp;
      });
  }, [lots, speciesFilter, priorityFilter, chamberFilter, sortAsc]);

  const handlePrioritize = (lotId: string) => {
    prioritizeLot(lotId);
    setToastMessage(
      `Lote ${lotId} priorizado para salida inmediata a línea de packing.`
    );
  };

  const handleChamberCardClick = (chamberName: string) => {
    setChamberFilter((prev) => (prev === chamberName ? 'Todas' : chamberName));
  };

  return (
    <div className="p-gutter-lg flex flex-col gap-gutter-lg">
      {/* Banner superior: Alertas Preventivas (HU-09) */}
      <section aria-labelledby="alerts-heading" className="flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 id="alerts-heading" className="font-headline text-title-lg text-on-surface">
            Alertas Preventivas (HU-09)
          </h1>
          <span className="font-body text-body-sm text-on-surface-variant">
            3 lotes próximos a caducar o con prioridad inmediata
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          <button
            type="button"
            onClick={() => navigateTo('trazabilidad', undefined, 'LOT-2026-0412')}
            className="text-left bg-error-container border border-error/20 rounded-md p-gutter-md flex items-start gap-gutter-sm hover:brightness-95 transition-all"
          >
            <span
              className="material-symbols-outlined text-[20px] text-on-error-container shrink-0 mt-0.5"
              aria-hidden="true"
            >
              warning
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-md text-on-error-container">
                Crítico · LOT-2026-0412
              </span>
              <span className="font-body text-body-sm text-on-error-container">
                Cereza Santina (1.100 kg) · Prioridad inmediata a Línea 1.
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('trazabilidad', undefined, 'LOT-2026-0428')}
            className="text-left bg-warning-container border border-warning/20 rounded-md p-gutter-md flex items-start gap-gutter-sm hover:brightness-95 transition-all"
          >
            <span
              className="material-symbols-outlined text-[20px] text-on-warning-container shrink-0 mt-0.5"
              aria-hidden="true"
            >
              schedule
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-md text-on-warning-container">
                Prioridad FIFO · LOT-2026-0428
              </span>
              <span className="font-body text-body-sm text-on-warning-container">
                Uva Thompson (1.450 kg) en Cámara 03 · Programar salida hoy.
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setChamberFilter('Cámara 01');
              setSpeciesFilter('Manzanas');
            }}
            className="text-left bg-warning-container border border-warning/20 rounded-md p-gutter-md flex items-start gap-gutter-sm hover:brightness-95 transition-all"
          >
            <span
              className="material-symbols-outlined text-[20px] text-on-warning-container shrink-0 mt-0.5"
              aria-hidden="true"
            >
              thermostat
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-md text-on-warning-container">
                Alerta · LOT-2026-0435
              </span>
              <span className="font-body text-body-sm text-on-warning-container">
                Manzana Gala (920 kg) en Cámara 01 · Firmeza media.
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* Bloque: Control de Cámaras de Frío (HU-06) */}
      <section aria-labelledby="chambers-heading" className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <h2 id="chambers-heading" className="font-headline text-title-lg text-on-surface">
            Control de Cámaras de Frío (HU-06)
          </h2>
          {chamberFilter !== 'Todas' && (
            <button
              type="button"
              onClick={() => setChamberFilter('Todas')}
              className="font-label text-label-md text-primary hover:underline"
            >
              Mostrar todas las cámaras
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
          {chambers.map((ch) => {
            const isSelected = chamberFilter === ch.name;
            const isWarning = ch.alertState === 'warning' || ch.occupancyPct >= 88;
            const barColor = isWarning
              ? 'bg-warning'
              : ch.id === 'cam-01'
                ? 'bg-primary'
                : 'bg-success';

            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => handleChamberCardClick(ch.name)}
                className={`text-left bg-surface-container-lowest rounded-md p-gutter-md flex flex-col justify-between gap-gutter-md shadow-sm h-full transition-colors duration-state-change border ${
                  isSelected
                    ? 'border-primary ring-2 ring-primary-container'
                    : 'border-outline-variant hover:border-primary/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div>
                    <h3 className="font-title text-title-md text-on-surface">{ch.name}</h3>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {ch.speciesLabel}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-mono-md tabular-nums font-semibold ${
                      isWarning ? 'text-warning' : 'text-success'
                    }`}
                  >
                    {ch.temperatureC.toFixed(1).replace('.', ',')} °C
                  </span>
                </div>

                <div className="flex flex-col gap-1.5 w-full">
                  <div className="flex items-center justify-between font-label text-label-md">
                    <span className="text-on-surface-variant">Ocupación</span>
                    <span
                      className={`tabular-nums ${
                        isWarning ? 'text-warning' : 'text-on-surface'
                      }`}
                    >
                      {ch.occupancyPct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-surface-container-high rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${barColor}`}
                      style={{ width: `${ch.occupancyPct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tabla central: Stock Disponible y Cola de Rotación FIFO (HU-04, HU-08) */}
      <section
        id="fifo-table-section"
        aria-labelledby="fifo-heading"
        className="flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <h2 id="fifo-heading" className="font-headline text-title-lg text-on-surface">
            Stock Disponible y Cola de Rotación FIFO (HU-04, HU-08)
          </h2>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-1 bg-surface-container-lowest p-1 rounded border border-outline-variant">
              {SPECIES_FILTERS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeciesFilter(sp)}
                  className={`px-3 py-1.5 rounded font-label text-label-md transition-colors duration-state-change ${
                    speciesFilter === sp
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>

            <select
              aria-label="Filtrar por estado de conservación"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'Todos' | FifoPriority)}
              className="min-h-10 px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-sm text-on-surface"
            >
              <option value="Todos">Estado: Todos</option>
              <option value="Prioridad Alta">Prioridad Alta</option>
              <option value="Media">Media</option>
              <option value="Normal">Normal</option>
            </select>

            <select
              aria-label="Filtrar por cámara"
              value={chamberFilter}
              onChange={(e) => setChamberFilter(e.target.value)}
              className="min-h-10 px-3 py-1.5 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-sm text-on-surface"
            >
              <option value="Todas">Cámara: Todas</option>
              {chambers.map((ch) => (
                <option key={ch.id} value={ch.name}>
                  {ch.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {toastMessage && (
          <div
            role="status"
            className="p-gutter-md rounded bg-success-container text-on-success-container flex items-center justify-between gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                check_circle
              </span>
              <span className="font-label text-label-md">{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-on-success-container hover:opacity-75"
              aria-label="Cerrar aviso"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        <div className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low border-b border-outline-variant">
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    ID Lote
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Especie / Variedad
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Peso
                  </th>
                  <th
                    scope="col"
                    aria-sort={sortAsc ? 'ascending' : 'descending'}
                    className="px-3 py-3 font-label text-label-md text-primary"
                  >
                    <button
                      type="button"
                      onClick={() => setSortAsc((prev) => !prev)}
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      <span>Cosecha</span>
                      <span className="material-symbols-outlined text-[16px]">
                        {sortAsc ? 'arrow_upward' : 'arrow_downward'}
                      </span>
                    </button>
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Calidad
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Ubicación
                  </th>
                  <th scope="col" className="px-3 py-3 font-label text-label-md text-on-surface-variant">
                    Prioridad FIFO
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
                {filteredLots.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center font-body text-body-md text-on-surface-variant"
                    >
                      No hay lotes que coincidan con los filtros seleccionados.{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setSpeciesFilter('Todas');
                          setPriorityFilter('Todos');
                          setChamberFilter('Todas');
                        }}
                        className="text-primary font-label underline ml-1"
                      >
                        Restablecer filtros
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredLots.map((lot) => {
                    const shortRack = lot.rack.replace('Rack ', '');
                    const isHigh = lot.priority === 'Prioridad Alta';
                    const isMed = lot.priority === 'Media';

                    return (
                      <tr
                        key={lot.id}
                        className="hover:bg-surface-container-low transition-colors duration-state-change"
                      >
                        <td className="px-3 py-3 font-mono text-mono-sm text-on-surface tabular-nums">
                          <button
                            type="button"
                            onClick={() => navigateTo('trazabilidad', undefined, lot.id)}
                            className="hover:text-primary hover:underline font-medium"
                            title="Ver trazabilidad completa del lote"
                          >
                            {lot.id}
                          </button>
                        </td>
                        <td className="px-3 py-3 font-body text-body-md text-on-surface">
                          {lot.species} · {lot.variety}
                        </td>
                        <td className="px-3 py-3 font-mono text-mono-sm text-on-surface tabular-nums">
                          {lot.weightKg.toLocaleString('es-CL')} kg
                        </td>
                        <td className="px-3 py-3 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                          {formatDateDisplay(lot.harvestDate)}
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm text-on-surface">
                          {lot.quality}
                        </td>
                        <td className="px-3 py-3 font-body text-body-sm text-on-surface-variant">
                          {lot.chamberName} · {shortRack}
                        </td>
                        <td className="px-3 py-3">
                          {isHigh ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-md shrink-0">
                              <span
                                className="material-symbols-outlined text-[15px]"
                                aria-hidden="true"
                              >
                                warning
                              </span>
                              <span>Prioridad Alta</span>
                            </span>
                          ) : isMed ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-md shrink-0">
                              <span
                                className="material-symbols-outlined text-[15px]"
                                aria-hidden="true"
                              >
                                schedule
                              </span>
                              <span>Media</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md shrink-0">
                              <span
                                className="material-symbols-outlined text-[15px]"
                                aria-hidden="true"
                              >
                                check_circle
                              </span>
                              <span>Normal</span>
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handlePrioritize(lot.id)}
                            className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded font-label text-label-md transition-colors duration-state-change ${
                              isHigh
                                ? 'bg-primary text-on-primary hover:bg-secondary'
                                : 'bg-surface-container-lowest text-primary border border-outline-variant hover:bg-secondary-container'
                            }`}
                          >
                            {lot.status === 'Priorizado a Packing'
                              ? 'Priorizado'
                              : 'Priorizar a Packing'}
                          </button>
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
