import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateTrucksForExport,
  calculateRequiredTruckUnits,
  computeChamberAlertState,
  computeOptimalCorridor,
  getActiveRoutesCount,
  MAX_SIMULTANEOUS_EXPORTS,
  releaseTruckAndSyncRoutes,
} from './logistics';
import { INITIAL_ROUTES, INITIAL_TRUCKS } from '../data/initialData';

test('initial fleet has 10 trucks with 9 available and 1 active route', () => {
  assert.equal(INITIAL_TRUCKS.length, MAX_SIMULTANEOUS_EXPORTS);
  assert.equal(getActiveRoutesCount(INITIAL_ROUTES), 1);
});

test('calculateRequiredTruckUnits scales with weight and caps at 4 units', () => {
  assert.equal(calculateRequiredTruckUnits(1100), 1);
  assert.equal(calculateRequiredTruckUnits(1500), 1);
  assert.equal(calculateRequiredTruckUnits(1600), 2);
  assert.equal(calculateRequiredTruckUnits(4500), 3);
  assert.equal(calculateRequiredTruckUnits(9000), 4);
});

test('allocateTrucksForExport prioritizes Bodega chosen truck when available', () => {
  const res = allocateTrucksForExport(INITIAL_TRUCKS, 1, 1, 'TRK-05');
  assert.equal(res.allowed, true);
  assert.equal(res.allocated.length, 1);
  assert.equal(res.allocated[0].id, 'TRK-05');
});

test('allocateTrucksForExport enforces maximum 10 simultaneous export cap', () => {
  const fullFleet = INITIAL_TRUCKS.map((t) => ({ ...t, status: 'En Ruta' as const }));
  const blockedByFleet = allocateTrucksForExport(fullFleet, 10, 1, 'TRK-02');
  assert.equal(blockedByFleet.allowed, false);
  assert.equal(blockedByFleet.allocated.length, 0);

  const blockedByActiveRoutes = allocateTrucksForExport(INITIAL_TRUCKS, 10, 2, 'TRK-02');
  assert.equal(blockedByActiveRoutes.allowed, false);

  // When 9 routes are active, a 3000 kg (2-unit) request can only take 1 remaining slot
  const oneSlotLeft = allocateTrucksForExport(INITIAL_TRUCKS, 9, 2, 'TRK-03');
  assert.equal(oneSlotLeft.allowed, true);
  assert.equal(oneSlotLeft.allocated.length, 1);
  assert.equal(oneSlotLeft.allocated[0].id, 'TRK-03');
});

test('computeOptimalCorridor computes external export corridor with truck name', () => {
  const sanAntonio = computeOptimalCorridor(
    'Cámara 02',
    'Rack B4',
    'Puerto San Antonio · Terminal STI',
    'Camión 03'
  );
  assert.equal(sanAntonio.distanceMeters, 132);
  assert.equal(sanAntonio.estimatedMinutes, 105);
  assert.match(sanAntonio.corridorPath, /Camión 03/);
  assert.match(sanAntonio.corridorPath, /Puerto San Antonio/);
});

test('computeChamberAlertState flags high temperature or high occupancy', () => {
  assert.equal(computeChamberAlertState(0.5, 84), 'normal');
  assert.equal(computeChamberAlertState(1.2, 50), 'warning');
  assert.equal(computeChamberAlertState(0.0, 88), 'warning');
});

test('releaseTruckAndSyncRoutes frees busy truck and closes active routes on that truck', () => {
  const res = releaseTruckAndSyncRoutes(
    INITIAL_TRUCKS,
    INITIAL_ROUTES,
    'TRK-01',
    '30/11/2026 14:00'
  );
  const trk1 = res.trucks.find((t) => t.id === 'TRK-01');
  assert.equal(trk1?.status, 'Disponible');
  assert.equal(trk1?.currentLotId, undefined);
  assert.equal(getActiveRoutesCount(res.routes), 0);
});
