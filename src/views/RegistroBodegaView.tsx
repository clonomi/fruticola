import React, { useMemo, useState } from 'react';
import { MAX_SIMULTANEOUS_EXPORTS, useSgi } from '../context/SgiContext';
import { FruitSpecies } from '../types/sgi';
import { calculateRequiredTruckUnits, getActiveRoutesCount, getAvailableTrucks } from '../utils/logistics';

const SPECIES_LIST: FruitSpecies[] = ['Uvas', 'Cerezas', 'Manzanas', 'Kiwis'];

const VARIETY_DEFAULTS: Record<FruitSpecies, string> = {
  Uvas: 'Thompson',
  Cerezas: 'Lapins',
  Manzanas: 'Gala',
  Kiwis: 'Hayward',
};

export function RegistroBodegaView() {
  const {
    chambers,
    lots,
    alerts,
    trucks,
    routes,
    routeRequests,
    registerMovement,
    submitRouteRequest,
  } = useSgi();

  const [mode, setMode] = useState<'ingreso' | 'salida' | 'ruta'>('ingreso');
  const [lotId, setLotId] = useState('LOT-2026-0482');
  const [rfid, setRfid] = useState('RFID-FV-88492014');
  const [species, setSpecies] = useState<FruitSpecies>('Cerezas');
  const [variety, setVariety] = useState('Lapins');
  const [weightKg, setWeightKg] = useState<number>(1250);
  const [producer, setProducer] = useState('Agrícola Los Robles');
  const [harvestDate, setHarvestDate] = useState('2026-11-26');
  const [chamberId, setChamberId] = useState('cam-02');
  const [rack, setRack] = useState('Rack B4');
  const [targetLine, setTargetLine] = useState('Línea Packing 1');
  const [selectedTruckId, setSelectedTruckId] = useState<string>('TRK-02');
  const [externalDestination, setExternalDestination] = useState('');
  const [routeNotes, setRouteNotes] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [scanning, setScanning] = useState(false);

  const availableTrucks = useMemo(() => getAvailableTrucks(trucks), [trucks]);
  const activeExportsCount = useMemo(() => getActiveRoutesCount(routes), [routes]);
  const fleetFull =
    availableTrucks.length === 0 || activeExportsCount >= MAX_SIMULTANEOUS_EXPORTS;

  const effectiveTruckId = useMemo(() => {
    if (availableTrucks.some((t) => t.id === selectedTruckId)) {
      return selectedTruckId;
    }
    return availableTrucks[0]?.id || '';
  }, [availableTrucks, selectedTruckId]);

  const selectedChamber = useMemo(
    () => chambers.find((c) => c.id === chamberId) || chambers[1],
    [chambers, chamberId]
  );

  const availableLotsForExit = useMemo(
    () => lots.filter((l) => l.status !== 'Cargado en Contenedor'),
    [lots]
  );

  const loadLotIntoForm = (targetLotId: string) => {
    const found = lots.find((l) => l.id === targetLotId);
    if (!found) return;
    setLotId(found.id);
    setRfid(found.rfid);
    setSpecies(found.species);
    setVariety(found.variety);
    setWeightKg(found.weightKg);
    setProducer(found.producer);
    setHarvestDate(found.harvestDate);
    setChamberId(found.chamberId);
    setRack(found.rack);
  };

  const handleModeChange = (nextMode: 'ingreso' | 'salida' | 'ruta') => {
    setMode(nextMode);
    setFeedback(null);
    if ((nextMode === 'salida' || nextMode === 'ruta') && availableLotsForExit.length > 0) {
      const firstLot = availableLotsForExit[0];
      loadLotIntoForm(firstLot.id);
    } else if (nextMode === 'ingreso') {
      const nextNum = 483 + lots.length;
      setLotId(`LOT-2026-0${nextNum}`);
      setRfid(`RFID-FV-${88492000 + nextNum}`);
      setSpecies('Cerezas');
      setVariety('Lapins');
      setWeightKg(1250);
      setProducer('Agrícola Los Robles');
      setHarvestDate('2026-11-30');
      setChamberId('cam-02');
      setRack('Rack B4');
    }
  };

  const simulateScan = () => {
    setScanning(true);
    setFeedback(null);
    setTimeout(() => {
      if (mode === 'ingreso') {
        const nextNum = Math.floor(483 + Math.random() * 90);
        setRfid(`RFID-FV-${Math.floor(88492000 + Math.random() * 999)}`);
        setLotId(`LOT-2026-0${nextNum}`);
      } else if (availableLotsForExit.length > 0) {
        const currentIndex = availableLotsForExit.findIndex((l) => l.id === lotId);
        const nextLot =
          availableLotsForExit[(currentIndex + 1) % availableLotsForExit.length];
        loadLotIntoForm(nextLot.id);
      }
      setScanning(false);
    }, 180);
  };

  const handleChamberChange = (newChamberId: string) => {
    setChamberId(newChamberId);
    const ch = chambers.find((c) => c.id === newChamberId);
    if (ch && ch.racks.length > 0) {
      setRack(ch.racks[0]);
    }
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'ruta') {
      const trimmedDest = externalDestination.trim();
      if (!trimmedDest) {
        setFeedback({
          text: 'Ingresa un destino externo de exportación válido (puerto, aeropuerto o terminal).',
          isError: true,
        });
        return;
      }
      if (fleetFull || !effectiveTruckId) {
        setFeedback({
          text: 'Los 10 camiones ya están en exportación simultánea (10/10). Espera a que finalice una ruta activa.',
          isError: true,
        });
        return;
      }
      const msg = submitRouteRequest({
        lotId,
        rfid,
        species,
        variety,
        weightKg: Number(weightKg) || 1000,
        truckId: effectiveTruckId,
        chamberId,
        rack,
        destination: trimmedDest,
        notes: routeNotes,
      });
      setExternalDestination('');
      setRouteNotes('');
      setFeedback({ text: msg });
      return;
    }

    const res = registerMovement({
      mode,
      lotId,
      rfid,
      species,
      variety,
      weightKg: Number(weightKg) || 1000,
      producer,
      harvestDate,
      chamberId,
      rack,
      targetLineOrContainer: targetLine,
    });
    setFeedback({ text: res.message });
  };

  const handleSelectUrgentAlert = (alertLotId: string) => {
    setMode('salida');
    setFeedback(null);
    loadLotIntoForm(alertLotId);
    const el = document.getElementById('paso-1');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const estimatedRouteUnits = calculateRequiredTruckUnits(Number(weightKg) || 1000);

  return (
    <div className="p-gutter-lg grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
      {/* Flujo guiado en MÁXIMO 3 PASOS (8 columnas) */}
      <section className="xl:col-span-8 flex flex-col gap-gutter-lg">
        {/* Selector superior grande */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm bg-surface-container-lowest p-gutter-sm border border-outline-variant rounded-md">
          <button
            type="button"
            id="tab-ingreso"
            onClick={() => handleModeChange('ingreso')}
            className={`min-h-14 px-3 flex items-center justify-center gap-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change ${
              mode === 'ingreso'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              login
            </span>
            <span>Registrar Ingreso</span>
          </button>

          <button
            type="button"
            id="tab-salida"
            onClick={() => handleModeChange('salida')}
            className={`min-h-14 px-3 flex items-center justify-center gap-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change ${
              mode === 'salida'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              logout
            </span>
            <span>Registrar Salida</span>
          </button>

          <button
            type="button"
            id="tab-ruta"
            onClick={() => handleModeChange('ruta')}
            className={`min-h-14 px-3 flex items-center justify-center gap-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change ${
              mode === 'ruta'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              route
            </span>
            <span>Mandar Lote a Ruta</span>
          </button>
        </div>

        <form onSubmit={handleConfirm} className="flex flex-col gap-gutter-lg">
          {/* Paso 1: Escaneo y generación de ID */}
          <article
            id="paso-1"
            className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
          >
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary text-on-primary font-label text-label-lg tabular-nums">
                  1
                </span>
                <h1 className="font-title text-title-lg text-on-surface">
                  {mode === 'ruta'
                    ? 'Paso 1 · Seleccionar Lote y Lectura RFID para Ruta'
                    : 'Paso 1 · Escaneo Código de Barras / RFID'}
                </h1>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-mono text-mono-sm tabular-nums">
                Lote: <strong>{lotId}</strong>
              </span>
            </header>

            {(mode === 'salida' || mode === 'ruta') && availableLotsForExit.length > 0 && (
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  {mode === 'ruta'
                    ? 'Seleccionar lote en bodega para solicitar envío a ruta'
                    : 'Seleccionar lote en cámara para salida'}
                </span>
                <select
                  value={lotId}
                  onChange={(e) => loadLotIntoForm(e.target.value)}
                  className="w-full min-h-12 px-gutter-md py-2.5 bg-surface-container-low border border-outline-variant rounded font-mono text-mono-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container"
                >
                  {availableLotsForExit.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.id} · {l.species} {l.variety} ({l.weightKg.toLocaleString('es-CL')} kg ·{' '}
                      {l.chamberName} {l.rack})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end">
              <label className="md:col-span-8 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Código de Barras o Etiqueta RFID
                </span>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-[24px] text-primary absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  >
                    barcode_scanner
                  </span>
                  <input
                    id="rfid-input"
                    type="text"
                    value={rfid}
                    onChange={(e) => setRfid(e.target.value)}
                    placeholder="Escanee etiqueta del pallet"
                    className="w-full min-h-14 pl-12 pr-gutter-md py-3 bg-surface-container-lowest border border-outline-variant rounded font-mono text-mono-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                  />
                </div>
              </label>

              <div className="md:col-span-4">
                <button
                  type="button"
                  onClick={simulateScan}
                  disabled={scanning}
                  className="w-full min-h-14 inline-flex items-center justify-center gap-gutter-sm bg-secondary text-on-secondary px-gutter-md py-3 rounded font-label text-label-lg hover:bg-primary transition-colors duration-state-change disabled:opacity-70"
                >
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    sensors
                  </span>
                  <span>{scanning ? 'Leyendo...' : 'Escanear Ahora'}</span>
                </button>
              </div>
            </div>
          </article>

          {/* Paso 2: Botones/selectores táctiles grandes */}
          <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-gutter-sm">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary text-on-primary font-label text-label-lg tabular-nums">
                  2
                </span>
                <h2 className="font-title text-title-lg text-on-surface">
                  Paso 2 · Especie, Carga (kg) y Productor
                </h2>
              </div>
              {mode === 'ruta' && (
                <span className="px-2.5 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md tabular-nums">
                  Carga equivalente a {estimatedRouteUnits}{' '}
                  {estimatedRouteUnits === 1 ? 'ruta activa' : 'rutas activas'}
                </span>
              )}
            </header>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
              {SPECIES_LIST.map((sp) => (
                <label key={sp} className="cursor-pointer">
                  <input
                    type="radio"
                    name="species"
                    value={sp}
                    checked={species === sp}
                    onChange={() => {
                      setSpecies(sp);
                      setVariety(VARIETY_DEFAULTS[sp]);
                    }}
                    className="peer sr-only"
                  />
                  <div className="min-h-14 p-3 rounded border border-outline-variant bg-surface-container-low flex items-center justify-center font-label text-label-lg peer-checked:bg-primary peer-checked:text-on-primary peer-checked:border-primary transition-colors duration-state-change">
                    {sp}
                  </div>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  {mode === 'ruta' ? 'Carga a enviar (kg)' : 'Peso (kg)'}
                </span>
                <input
                  type="number"
                  min={1}
                  required
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="w-full min-h-14 px-gutter-md py-3 bg-surface-container-lowest border border-outline-variant rounded font-mono text-mono-md text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Productor</span>
                <input
                  type="text"
                  required
                  value={producer}
                  onChange={(e) => setProducer(e.target.value)}
                  className="w-full min-h-14 px-gutter-md py-3 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Fecha de cosecha
                </span>
                <input
                  type="date"
                  required
                  value={harvestDate}
                  onChange={(e) => setHarvestDate(e.target.value)}
                  className="w-full min-h-14 px-gutter-md py-3 bg-surface-container-lowest border border-outline-variant rounded font-mono text-mono-md text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                />
              </label>
            </div>
          </article>

          {/* Paso 3: Selector visual de Cámara / Camiones Disponibles y Destino */}
          <article
            id="paso-3"
            className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
          >
            <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary text-on-primary font-label text-label-lg tabular-nums">
                  3
                </span>
                <h2 className="font-title text-title-lg text-on-surface">
                  {mode === 'ingreso'
                    ? 'Paso 3 · Cámara de Frío y Posición'
                    : mode === 'ruta'
                      ? 'Paso 3 · Camiones Disponibles y Destino Externo de Exportación'
                      : 'Paso 3 · Origen en Cámara y Destino de Salida'}
                </h2>
              </div>
              {mode === 'ruta' && (
                <span
                  className={`px-3 py-1 rounded-full font-mono text-mono-sm tabular-nums ${
                    fleetFull
                      ? 'bg-error-container text-on-error-container'
                      : 'bg-primary-container text-on-primary-container'
                  }`}
                >
                  {availableTrucks.length}/{MAX_SIMULTANEOUS_EXPORTS} camiones disponibles ·{' '}
                  {activeExportsCount}/{MAX_SIMULTANEOUS_EXPORTS} en ruta
                </span>
              )}
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              {mode === 'ruta' ? (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">
                    Camiones Disponibles ({availableTrucks.length} de {MAX_SIMULTANEOUS_EXPORTS})
                  </span>
                  <select
                    id="truck-select"
                    value={effectiveTruckId}
                    onChange={(e) => setSelectedTruckId(e.target.value)}
                    disabled={fleetFull}
                    className="w-full min-h-14 px-gutter-md py-3 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none disabled:bg-surface-container-low disabled:text-on-surface-variant"
                  >
                    {fleetFull ? (
                      <option value="">
                        Sin camiones disponibles (10/10 exportaciones activas)
                      </option>
                    ) : (
                      availableTrucks.map((trk) => (
                        <option key={trk.id} value={trk.id}>
                          {trk.name} · {trk.plate} ({trk.driverName})
                        </option>
                      ))
                    )}
                  </select>
                </label>
              ) : (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">
                    {mode === 'ingreso' ? 'Cámara de Frío' : 'Cámara de Origen'}
                  </span>
                  <select
                    value={chamberId}
                    onChange={(e) => handleChamberChange(e.target.value)}
                    className="w-full min-h-14 px-gutter-md py-3 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                  >
                    {chambers.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.name} ({ch.temperatureC.toFixed(1).replace('.', ',')} °C ·{' '}
                        {ch.occupancyPct}%)
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {mode === 'ingreso' ? (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Posición exacta</span>
                  <select
                    value={rack}
                    onChange={(e) => setRack(e.target.value)}
                    className="w-full min-h-14 px-gutter-md py-3 bg-surface-container-lowest border border-outline-variant rounded font-mono text-mono-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                  >
                    {selectedChamber.racks.map((r) => (
                      <option key={r} value={r}>
                        {selectedChamber.name} · {r}
                      </option>
                    ))}
                  </select>
                </label>
              ) : mode === 'ruta' ? (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">
                    Destino Solicitado (Destino Externo de Exportación)
                  </span>
                  <input
                    id="external-destination-input"
                    type="text"
                    required
                    value={externalDestination}
                    onChange={(e) => setExternalDestination(e.target.value)}
                    placeholder="Ej. Puerto de Valparaíso · Terminal TPS, Puerto San Antonio, Aeropuerto SCL"
                    className="w-full min-h-14 px-gutter-md py-3 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                  />
                </label>
              ) : (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">
                    Destino en Planta / Despacho
                  </span>
                  <select
                    value={targetLine}
                    onChange={(e) => setTargetLine(e.target.value)}
                    className="w-full min-h-14 px-gutter-md py-3 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                  >
                    <option value="Línea Packing 1">Línea Packing 1</option>
                    <option value="Línea Packing 2">Línea Packing 2</option>
                    <option value="Contenedor EXP-8841">Contenedor EXP-8841</option>
                    <option value="Contenedor EXP-8854">Contenedor EXP-8854</option>
                  </select>
                </label>
              )}
            </div>

            {mode === 'ruta' && (
              <>
                <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-2">
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Retiro desde bodega: <strong>{selectedChamber.name} · {rack}</strong>
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    Máx. {MAX_SIMULTANEOUS_EXPORTS} exportaciones simultáneas
                  </span>
                </div>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">
                    Observación para Encargado de Trazabilidad (opcional)
                  </span>
                  <input
                    type="text"
                    value={routeNotes}
                    onChange={(e) => setRouteNotes(e.target.value)}
                    placeholder="Ej. Pallet sellado en andén refrigerado, documentación aduanera lista"
                    className="w-full min-h-12 px-gutter-md py-2.5 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none"
                  />
                </label>
              </>
            )}

            {feedback && (
              <div
                role="status"
                className={`p-gutter-md rounded flex items-center gap-gutter-sm ${
                  feedback.isError
                    ? 'bg-error-container text-on-error-container'
                    : 'bg-success-container text-on-success-container'
                }`}
              >
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  {feedback.isError ? 'error' : 'check_circle'}
                </span>
                <span className="font-label text-label-md">{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={mode === 'ruta' && fleetFull}
              className="w-full min-h-14 inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary px-gutter-lg py-4 rounded font-label text-label-lg hover:bg-secondary transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                {mode === 'ruta' ? 'local_shipping' : 'check_box'}
              </span>
              <span>
                {mode === 'ruta'
                  ? fleetFull
                    ? 'Flota Completa (10/10 Exportaciones Activas)'
                    : 'Enviar Solicitud de Ruta a Trazabilidad'
                  : 'Confirmar Movimiento'}
              </span>
            </button>
          </article>
        </form>
      </section>

      {/* Panel lateral derecho compacto: Alertas Urgentes + Solicitudes enviadas a Trazabilidad */}
      <aside id="alertas-bodega" className="xl:col-span-4 flex flex-col gap-gutter-md">
        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
          <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-outline-variant">
            <div>
              <h2 className="font-title text-title-md text-on-surface">
                Alertas Urgentes de Retiro
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Prioridad de movimiento (HU-09)
              </p>
            </div>
            <span className="material-symbols-outlined text-[22px] text-error" aria-hidden="true">
              notification_important
            </span>
          </header>

          <ul className="flex flex-col gap-gutter-sm">
            {alerts.map((alert) => {
              if (alert.severity === 'critical') {
                return (
                  <li key={alert.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectUrgentAlert(alert.lotId)}
                      className="w-full text-left p-gutter-md rounded bg-error-container border border-error/20 flex flex-col gap-1 hover:brightness-95 transition-all"
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="font-mono text-mono-sm text-on-error-container font-semibold tabular-nums">
                          {alert.lotId}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-error text-on-error font-label text-label-md">
                          {alert.badgeLabel}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-on-error-container font-semibold">
                        {alert.title}
                      </p>
                      <span className="font-body text-body-sm text-on-error-container">
                        {alert.subtitle}
                      </span>
                    </button>
                  </li>
                );
              }

              if (alert.severity === 'warning') {
                return (
                  <li key={alert.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectUrgentAlert(alert.lotId)}
                      className="w-full text-left p-gutter-md rounded bg-warning-container border border-warning/20 flex flex-col gap-1 hover:brightness-95 transition-all"
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="font-mono text-mono-sm text-on-warning-container font-semibold tabular-nums">
                          {alert.lotId}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-warning text-on-warning font-label text-label-md">
                          {alert.badgeLabel}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-on-warning-container font-semibold">
                        {alert.title}
                      </p>
                      <span className="font-body text-body-sm text-on-warning-container">
                        {alert.subtitle}
                      </span>
                    </button>
                  </li>
                );
              }

              return (
                <li
                  key={alert.id}
                  className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-mono-sm text-primary font-semibold tabular-nums">
                      {alert.lotId}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                      {alert.badgeLabel}
                    </span>
                  </div>
                  <p className="font-body text-body-md text-on-surface">{alert.title}</p>
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {alert.subtitle}
                  </span>
                </li>
              );
            })}
          </ul>
        </article>

        {/* Estado en tiempo real de Solicitudes enviadas al Encargado de Trazabilidad */}
        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
          <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-outline-variant">
            <div>
              <h2 className="font-title text-title-md text-on-surface">
                Solicitudes a Trazabilidad
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Respuesta en vivo de rutas solicitadas
              </p>
            </div>
            <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">
              route
            </span>
          </header>

          <ul className="flex flex-col gap-gutter-sm">
            {routeRequests.map((req) => (
              <li
                key={req.id}
                className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-mono-sm font-semibold text-on-surface tabular-nums">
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
                <p className="font-body text-body-sm text-on-surface font-medium">
                  {req.species} {req.variety} · {req.weightKg.toLocaleString('es-CL')} kg →{' '}
                  {req.destination}
                </p>
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {req.truckName} · {req.chamberName} · {req.rack} · {req.requestedAt}
                </span>
                {req.status === 'Rechazada' && req.rejectionReason && (
                  <span className="font-body text-body-sm text-error">
                    Motivo: {req.rejectionReason}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </article>
      </aside>
    </div>
  );
}
