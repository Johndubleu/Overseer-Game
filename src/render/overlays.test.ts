import { describe, expect, it } from 'vitest';
import { createInitialState, recomputeShelterMerges, type Building } from '../state/gameState';
import {
  computeMoraleDiagnostics,
  computePowerDiagnostics,
  computeStorageDiagnostics,
  getNextOverlayMode,
} from './overlays';

function makeBuilding(overrides: Partial<Building> & Pick<Building, 'id' | 'kind'>): Building {
  const gx = overrides.gx ?? 2;
  const gz = overrides.gz ?? 2;
  return {
    x: overrides.x ?? gx * 4,
    z: overrides.z ?? gz * 4,
    gx,
    gz,
    rotationY: 0,
    progress: 1,
    complete: true,
    ...overrides,
  };
}

describe('diagnostic overlay mode cycling', () => {
  it('cycles cleanly through none -> power -> storage -> morale -> none', () => {
    expect(getNextOverlayMode('none')).toBe('power');
    expect(getNextOverlayMode('power')).toBe('storage');
    expect(getNextOverlayMode('storage')).toBe('morale');
    expect(getNextOverlayMode('morale')).toBe('none');
  });
});

describe('computePowerDiagnostics', () => {
  it('reports surplus with baseline Beacon power and links consumers to nearest generator', () => {
    const state = createInitialState('survival');
    state.solarPower = 12;
    state.buildings.push(
      makeBuilding({ id: 'sol1', kind: 'solar_panel', gx: 5, gz: 0 }),
      makeBuilding({ id: 'sm1', kind: 'smelter', gx: 6, gz: 0 })
    );

    const diag = computePowerDiagnostics(state);
    expect(diag.totalGeneration).toBe(24);
    expect(diag.totalDraw).toBe(6);
    expect(diag.netPower).toBe(18);
    expect(diag.status).toBe('surplus');
    expect(diag.links).toContainEqual({
      fromX: 20,
      fromZ: 0,
      toX: 24,
      toZ: 0,
      healthy: true,
    });
  });

  it('flags consumers as unpowered during a net deficit with empty battery', () => {
    const state = createInitialState('survival');
    state.solarPower = 0;
    state.batteryCharge = 0;
    state.buildings.push(makeBuilding({ id: 'qc1', kind: 'quantum_cube', gx: 3, gz: 3 }));

    const diag = computePowerDiagnostics(state);
    expect(diag.netPower).toBe(-13);
    expect(diag.status).toBe('deficit');
    const qcNode = diag.nodes.find((n) => n.id === 'qc1');
    expect(qcNode?.powered).toBe(false);
  });
});

describe('computeStorageDiagnostics', () => {
  it('scales storage capacity with completed crates and tracks active haulers', () => {
    const state = createInitialState('survival');
    state.buildings.push(
      makeBuilding({ id: 'st1', kind: 'storage', gx: 2, gz: 0 }),
      makeBuilding({ id: 'fm1', kind: 'farm', gx: 3, gz: 0 })
    );
    state.colonizers[0].carry = { kind: 'wood', amount: 4 };

    const diag = computeStorageDiagnostics(state);
    expect(diag.storageCrates).toBe(1);
    expect(diag.capacity).toBe(350);
    expect(diag.activeHaulers).toBe(1);
    expect(diag.status).toBe('healthy');
    expect(diag.links.some((l) => l.fromX === 12 && l.toX === 8)).toBe(true);
  });

  it('flags storage as full at >= 90% utilization', () => {
    const state = createInitialState('survival');
    state.inventory.wood = 200;

    const diag = computeStorageDiagnostics(state);
    expect(diag.status).toBe('full');
    expect(diag.utilization).toBe(1);
  });
});

describe('computeMoraleDiagnostics', () => {
  it('detects comfort zones around shelters and reports high morale when well-supplied', () => {
    const state = createInitialState('survival');
    state.buildings.push(
      makeBuilding({ id: 'sh1', kind: 'shelter', gx: 1, gz: 1 }),
      makeBuilding({ id: 'sh2', kind: 'shelter', gx: 2, gz: 1 }),
      makeBuilding({ id: 'lt1', kind: 'lantern', gx: 1, gz: 2 })
    );
    recomputeShelterMerges(state);
    state.colonizers[0].x = 4;
    state.colonizers[0].z = 4;

    const diag = computeMoraleDiagnostics(state);
    expect(diag.housingStatus).toBe('adequate');
    expect(diag.upkeepStatus).toBe('abundant');
    expect(diag.averageMorale).toBeGreaterThanOrEqual(70);
    expect(diag.colonists[0].nearComfort).toBe(true);
  });

  it('drops to critical morale when overcrowded and out of bread/water', () => {
    const state = createInitialState('survival');
    state.inventory.bread = 0;
    state.inventory.water = 0;
    state.solarPower = 0;
    state.batteryCharge = 0;
    state.buildings.push(makeBuilding({ id: 'qc1', kind: 'quantum_cube', gx: 3, gz: 3 }));
    // Add extra colonizers beyond base shelter cap of 4
    state.colonizers.push({
      ...state.colonizers[0],
      id: 'c5',
      name: 'Soren',
    });

    const diag = computeMoraleDiagnostics(state);
    expect(diag.housingStatus).toBe('overcrowded');
    expect(diag.upkeepStatus).toBe('critical');
    expect(diag.tier).toBe('critical');
    expect(diag.criticalCount).toBe(state.colonizers.length);
  });
});
