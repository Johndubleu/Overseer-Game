import * as THREE from 'three';
import { BUILDING_DEFS, GRID_SIZE, type BuildingKind, type ResourceKey } from '../data/defs';
import {
  getMechanicalPower,
  getShelterCapacity,
  type Building,
  type GameState,
} from '../state/gameState';
import type { SceneContext } from './scene';

export type DiagnosticOverlayMode = 'none' | 'power' | 'storage' | 'morale';

export const OVERLAY_MODES: readonly DiagnosticOverlayMode[] = ['none', 'power', 'storage', 'morale'] as const;

export interface PowerNodeDiagnostic {
  id: string;
  label: string;
  x: number;
  z: number;
  footprintW: number;
  footprintD: number;
  role: 'generator' | 'consumer' | 'passive' | 'construction';
  watts: number;
  powered: boolean;
}

export interface OverlayLink {
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  healthy: boolean;
}

export interface PowerDiagnostics {
  solarOutput: number;
  baseMechOutput: number;
  totalGeneration: number;
  totalDraw: number;
  netPower: number;
  batteryCharge: number;
  status: 'surplus' | 'balanced' | 'deficit';
  nodes: PowerNodeDiagnostic[];
  links: OverlayLink[];
}

export interface StorageNodeDiagnostic {
  id: string;
  label: string;
  x: number;
  z: number;
  footprintW: number;
  footprintD: number;
  role: 'hub' | 'storage' | 'producer' | 'other';
}

export interface StorageDiagnostics {
  storageCrates: number;
  totalStored: number;
  capacity: number;
  utilization: number;
  status: 'healthy' | 'high' | 'full';
  activeHaulers: number;
  bread: number;
  water: number;
  nodes: StorageNodeDiagnostic[];
  links: OverlayLink[];
}

export type MoraleTier = 'high' | 'moderate' | 'critical';

export interface ColonistMoraleDiagnostic {
  id: string;
  name: string;
  x: number;
  z: number;
  score: number;
  tier: MoraleTier;
  nearComfort: boolean;
}

export interface ComfortZoneDiagnostic {
  id: string;
  x: number;
  z: number;
  radius: number;
  tier: 'shelter' | 'duplex' | 'manor' | 'lantern';
}

export interface MoraleDiagnostics {
  averageMorale: number;
  tier: MoraleTier;
  population: number;
  shelterCapacity: number;
  housingStatus: 'adequate' | 'tight' | 'overcrowded';
  upkeepStatus: 'abundant' | 'low' | 'critical';
  civicStructures: number;
  highCount: number;
  moderateCount: number;
  criticalCount: number;
  colonists: ColonistMoraleDiagnostic[];
  comfortZones: ComfortZoneDiagnostic[];
}

const PRODUCER_KINDS = new Set<BuildingKind>([
  'forester_lodge',
  'farm',
  'well',
  'mill',
  'bakery',
  'smelter',
  'quantum_cube',
]);

const BASE_MECHANICAL_OUTPUT = 12;
const BEACON_STORAGE_CAPACITY = 200;
const CRATE_STORAGE_CAPACITY = 150;

export function getNextOverlayMode(current: DiagnosticOverlayMode): DiagnosticOverlayMode {
  const idx = OVERLAY_MODES.indexOf(current);
  return OVERLAY_MODES[(idx + 1) % OVERLAY_MODES.length];
}

export function computePowerDiagnostics(state: GameState): PowerDiagnostics {
  const mechNet = getMechanicalPower(state);
  const totalDraw = Math.max(0, BASE_MECHANICAL_OUTPUT - mechNet);
  const totalGeneration = BASE_MECHANICAL_OUTPUT + state.solarPower;
  const netPower = totalGeneration - totalDraw;
  const batteryCharge = Math.round(Math.min(100, Math.max(0, state.batteryCharge)));
  const gridPowered = netPower >= 0 || state.batteryCharge > 0;
  const status: PowerDiagnostics['status'] =
    netPower > 0 ? 'surplus' : netPower === 0 ? 'balanced' : 'deficit';

  const nodes: PowerNodeDiagnostic[] = [
    {
      id: 'beacon',
      label: 'Colony Beacon',
      x: 0,
      z: 0,
      footprintW: 1.4,
      footprintD: 1.4,
      role: 'generator',
      watts: BASE_MECHANICAL_OUTPUT,
      powered: true,
    },
  ];

  const generators: Array<{ x: number; z: number }> = [{ x: 0, z: 0 }];
  const consumers: PowerNodeDiagnostic[] = [];

  for (const b of state.buildings) {
    const def = BUILDING_DEFS[b.kind];
    const delta = b.powerDeltaOverride ?? def.powerDelta;
    if (!b.complete) {
      nodes.push({
        id: b.id,
        label: b.overbuiltLabel ?? def.label,
        x: b.x,
        z: b.z,
        footprintW: def.footprint.w,
        footprintD: def.footprint.d,
        role: 'construction',
        watts: 0,
        powered: false,
      });
      continue;
    }

    if (delta > 0) {
      nodes.push({
        id: b.id,
        label: b.overbuiltLabel ?? def.label,
        x: b.x,
        z: b.z,
        footprintW: def.footprint.w,
        footprintD: def.footprint.d,
        role: 'generator',
        watts: delta,
        powered: true,
      });
      generators.push({ x: b.x, z: b.z });
    } else if (delta < 0) {
      const consumerNode: PowerNodeDiagnostic = {
        id: b.id,
        label: b.overbuiltLabel ?? def.label,
        x: b.x,
        z: b.z,
        footprintW: def.footprint.w,
        footprintD: def.footprint.d,
        role: 'consumer',
        watts: delta,
        powered: gridPowered,
      };
      nodes.push(consumerNode);
      consumers.push(consumerNode);
    } else {
      nodes.push({
        id: b.id,
        label: b.overbuiltLabel ?? def.label,
        x: b.x,
        z: b.z,
        footprintW: def.footprint.w,
        footprintD: def.footprint.d,
        role: 'passive',
        watts: 0,
        powered: true,
      });
    }
  }

  const links: OverlayLink[] = [];
  // Connect auxiliary generators (solar arrays) back to the central Beacon
  for (const node of nodes) {
    if (node.id !== 'beacon' && node.role === 'generator') {
      links.push({ fromX: node.x, fromZ: node.z, toX: 0, toZ: 0, healthy: true });
    }
  }
  // Connect each consumer to its nearest power generator
  for (const consumer of consumers) {
    let nearest = generators[0];
    let bestDist = Infinity;
    for (const gen of generators) {
      const dist = Math.hypot(consumer.x - gen.x, consumer.z - gen.z);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = gen;
      }
    }
    links.push({
      fromX: nearest.x,
      fromZ: nearest.z,
      toX: consumer.x,
      toZ: consumer.z,
      healthy: consumer.powered,
    });
  }

  return {
    solarOutput: state.solarPower,
    baseMechOutput: BASE_MECHANICAL_OUTPUT,
    totalGeneration,
    totalDraw,
    netPower,
    batteryCharge,
    status,
    nodes,
    links,
  };
}

export function computeStorageDiagnostics(state: GameState): StorageDiagnostics {
  const storageCrates = state.buildings.filter((b) => b.kind === 'storage' && b.complete).length;
  const capacity = BEACON_STORAGE_CAPACITY + storageCrates * CRATE_STORAGE_CAPACITY;
  const totalStored = Math.round(
    (Object.keys(state.inventory) as ResourceKey[]).reduce(
      (sum, key) => sum + Math.max(0, state.inventory[key] ?? 0),
      0
    )
  );
  const utilization = Math.min(1, totalStored / Math.max(1, capacity));
  const status: StorageDiagnostics['status'] =
    utilization >= 0.9 ? 'full' : utilization >= 0.7 ? 'high' : 'healthy';

  const activeHaulers = state.colonizers.filter((c) => Boolean(c.carry)).length;
  const hubs: Array<{ x: number; z: number }> = [{ x: 0, z: 0 }];
  const nodes: StorageNodeDiagnostic[] = [
    {
      id: 'beacon',
      label: 'Beacon Hub',
      x: 0,
      z: 0,
      footprintW: 1.4,
      footprintD: 1.4,
      role: 'hub',
    },
  ];
  const producers: StorageNodeDiagnostic[] = [];
  const links: OverlayLink[] = [];

  for (const b of state.buildings) {
    if (!b.complete) continue;
    const def = BUILDING_DEFS[b.kind];
    if (b.kind === 'storage') {
      nodes.push({
        id: b.id,
        label: b.overbuiltLabel ?? def.label,
        x: b.x,
        z: b.z,
        footprintW: def.footprint.w,
        footprintD: def.footprint.d,
        role: 'storage',
      });
      hubs.push({ x: b.x, z: b.z });
      links.push({ fromX: b.x, fromZ: b.z, toX: 0, toZ: 0, healthy: status !== 'full' });
    } else if (PRODUCER_KINDS.has(b.kind)) {
      const producerNode: StorageNodeDiagnostic = {
        id: b.id,
        label: b.overbuiltLabel ?? def.label,
        x: b.x,
        z: b.z,
        footprintW: def.footprint.w,
        footprintD: def.footprint.d,
        role: 'producer',
      };
      nodes.push(producerNode);
      producers.push(producerNode);
    } else {
      nodes.push({
        id: b.id,
        label: b.overbuiltLabel ?? def.label,
        x: b.x,
        z: b.z,
        footprintW: def.footprint.w,
        footprintD: def.footprint.d,
        role: 'other',
      });
    }
  }

  for (const prod of producers) {
    let nearest = hubs[0];
    let bestDist = Infinity;
    for (const hub of hubs) {
      const dist = Math.hypot(prod.x - hub.x, prod.z - hub.z);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = hub;
      }
    }
    links.push({
      fromX: prod.x,
      fromZ: prod.z,
      toX: nearest.x,
      toZ: nearest.z,
      healthy: status !== 'full',
    });
  }

  return {
    storageCrates,
    totalStored,
    capacity,
    utilization,
    status,
    activeHaulers,
    bread: Math.floor(state.inventory.bread ?? 0),
    water: Math.floor(state.inventory.water ?? 0),
    nodes,
    links,
  };
}

function classifyMoraleTier(score: number): MoraleTier {
  if (score >= 70) return 'high';
  if (score >= 40) return 'moderate';
  return 'critical';
}

export function computeMoraleDiagnostics(state: GameState): MoraleDiagnostics {
  const population = state.colonizers.length;
  const shelterCapacity = getShelterCapacity(state);
  const popRatio = population / Math.max(1, shelterCapacity);

  const housingStatus: MoraleDiagnostics['housingStatus'] =
    popRatio > 1 ? 'overcrowded' : popRatio >= 0.85 ? 'tight' : 'adequate';
  const housingDelta = housingStatus === 'overcrowded' ? -22 : housingStatus === 'tight' ? 4 : 12;

  const bread = state.inventory.bread ?? 0;
  const water = state.inventory.water ?? 0;
  const breadPerCapita = bread / Math.max(1, population);
  const waterPerCapita = water / Math.max(1, population);

  let upkeepStatus: MoraleDiagnostics['upkeepStatus'] = 'abundant';
  let upkeepDelta = 14;
  if (bread <= 0 || water <= 0) {
    upkeepStatus = 'critical';
    upkeepDelta = -28;
  } else if (breadPerCapita < 2 || waterPerCapita < 2) {
    upkeepStatus = 'low';
    upkeepDelta = -6;
  }

  const lanternCount = state.buildings.filter((b) => b.kind === 'lantern' && b.complete).length;
  const sidewalkCount = state.buildings.filter((b) => b.kind === 'sidewalk' && b.complete).length;
  const civicStructures = lanternCount + sidewalkCount;
  const civicDelta = Math.min(12, lanternCount * 2 + Math.floor(sidewalkCount / 3));

  const mergedHousingBonus = state.mergedGroups.reduce(
    (bonus, g) => bonus + (g.tier === 'manor' ? 10 : 5),
    0
  );
  const powerNet = state.solarPower + getMechanicalPower(state);
  const powerDelta = powerNet < 0 && state.batteryCharge <= 0 ? -10 : powerNet >= 0 ? 4 : -2;

  const comfortZones: ComfortZoneDiagnostic[] = [];
  const mergedBuildingIds = new Set(state.mergedGroups.flatMap((g) => g.buildingIds));
  const buildingsById = new Map<string, Building>(state.buildings.map((b) => [b.id, b]));

  for (const grp of state.mergedGroups) {
    const members = grp.buildingIds
      .map((id) => buildingsById.get(id))
      .filter((b): b is Building => Boolean(b));
    if (members.length === 0) continue;
    const avgX = members.reduce((sum, b) => sum + b.x, 0) / members.length;
    const avgZ = members.reduce((sum, b) => sum + b.z, 0) / members.length;
    comfortZones.push({
      id: grp.id,
      x: avgX,
      z: avgZ,
      radius: grp.tier === 'manor' ? 14 : 10,
      tier: grp.tier,
    });
  }

  for (const b of state.buildings) {
    if (!b.complete) continue;
    if (b.kind === 'shelter' && !mergedBuildingIds.has(b.id)) {
      comfortZones.push({
        id: b.id,
        x: b.x,
        z: b.z,
        radius: 7.5,
        tier: 'shelter',
      });
    } else if (b.kind === 'lantern') {
      comfortZones.push({
        id: b.id,
        x: b.x,
        z: b.z,
        radius: 6.5,
        tier: 'lantern',
      });
    }
  }

  const baseMorale = 55 + housingDelta + upkeepDelta + civicDelta + Math.min(15, mergedHousingBonus) + powerDelta;

  let highCount = 0;
  let moderateCount = 0;
  let criticalCount = 0;

  const colonists: ColonistMoraleDiagnostic[] = state.colonizers.map((c) => {
    const nearComfort = comfortZones.some(
      (zone) => Math.hypot(c.x - zone.x, c.z - zone.z) <= zone.radius
    );
    const localBonus = nearComfort ? 8 : 0;
    const busyPenalty = c.status.startsWith('Need ') || c.status.startsWith('Waiting') ? -6 : 0;
    const score = Math.round(Math.min(100, Math.max(0, baseMorale + localBonus + busyPenalty)));
    const tier = classifyMoraleTier(score);
    if (tier === 'high') highCount++;
    else if (tier === 'moderate') moderateCount++;
    else criticalCount++;

    return {
      id: c.id,
      name: c.name,
      x: c.x,
      z: c.z,
      score,
      tier,
      nearComfort,
    };
  });

  const averageMorale =
    colonists.length > 0
      ? Math.round(colonists.reduce((sum, c) => sum + c.score, 0) / colonists.length)
      : Math.round(Math.min(100, Math.max(0, baseMorale)));

  return {
    averageMorale,
    tier: classifyMoraleTier(averageMorale),
    population,
    shelterCapacity,
    housingStatus,
    upkeepStatus,
    civicStructures,
    highCount,
    moderateCount,
    criticalCount,
    colonists,
    comfortZones,
  };
}

const OVERLAY_ICONS: Record<DiagnosticOverlayMode, string> = {
  none: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="5.5"/><path d="M4.2 4.2l7.6 7.6"/></svg>',
  power: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9.5 1.5L4 9h4l-1.5 5.5L12 7H8l1.5-5.5z"/></svg>',
  storage: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="3.5" width="11" height="9" rx="1.2"/><path d="M2.5 7h11M6.5 7v5.5"/></svg>',
  morale: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="6"/><path d="M5.5 9.5c.7 1.2 1.6 1.8 2.5 1.8s1.8-.6 2.5-1.8"/><circle cx="6" cy="6.5" r="0.7" fill="currentColor"/><circle cx="10" cy="6.5" r="0.7" fill="currentColor"/></svg>',
};

const OVERLAY_LABELS: Record<DiagnosticOverlayMode, string> = {
  none: 'Normal',
  power: 'Power',
  storage: 'Storage',
  morale: 'Morale',
};

const OVERLAY_SHORTCUTS: Record<DiagnosticOverlayMode, string> = {
  none: '0',
  power: '3',
  storage: '4',
  morale: '5',
};

function disposeObjectTree(group: THREE.Group): void {
  const toRemove = [...group.children];
  for (const child of toRemove) {
    group.remove(child);
    child.traverse((obj) => {
      const renderable = obj as THREE.Mesh | THREE.Line;
      if (renderable.geometry) {
        renderable.geometry.dispose();
      }
      if (renderable.material) {
        if (Array.isArray(renderable.material)) {
          renderable.material.forEach((m) => m.dispose());
        } else {
          renderable.material.dispose();
        }
      }
    });
  }
}

export class DiagnosticOverlays {
  private readonly ctx: SceneContext;
  private readonly dock: HTMLElement | null;
  private readonly onModeChange?: (mode: DiagnosticOverlayMode) => void;

  private readonly rootGroup: THREE.Group;
  private readonly staticGroup: THREE.Group;
  private readonly dynamicGroup: THREE.Group;
  private readonly veilMesh: THREE.Mesh;

  private mode: DiagnosticOverlayMode = 'none';
  private lastVisualSignature = '';
  private lastHudSignature = '';
  private colonistMarkers = new Map<string, THREE.Group>();
  private pulseTime = 0;

  constructor(
    ctx: SceneContext,
    dock: HTMLElement | null,
    onModeChange?: (mode: DiagnosticOverlayMode) => void
  ) {
    this.ctx = ctx;
    this.dock = dock;
    this.onModeChange = onModeChange;

    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'diagnosticOverlayRoot';
    this.rootGroup.visible = false;

    this.veilMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshBasicMaterial({
        color: 0x020617,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    this.veilMesh.rotation.x = -Math.PI / 2;
    this.veilMesh.position.y = 0.06;
    this.rootGroup.add(this.veilMesh);

    this.staticGroup = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.rootGroup.add(this.staticGroup);
    this.rootGroup.add(this.dynamicGroup);

    this.ctx.frontierGroup.add(this.rootGroup);
    this.initDockStructure();
  }

  getMode(): DiagnosticOverlayMode {
    return this.mode;
  }

  setMode(next: DiagnosticOverlayMode): void {
    const resolved = next === this.mode && next !== 'none' ? 'none' : next;
    if (resolved === this.mode) return;
    this.mode = resolved;
    this.lastVisualSignature = '';
    this.lastHudSignature = '';
    if (this.mode === 'none') {
      this.clear3D();
    }
    this.onModeChange?.(this.mode);
  }

  cycleMode(): void {
    this.mode = getNextOverlayMode(this.mode);
    this.lastVisualSignature = '';
    this.lastHudSignature = '';
    if (this.mode === 'none') {
      this.clear3D();
    }
    this.onModeChange?.(this.mode);
  }

  update3D(state: GameState, dt: number): void {
    const visible = state.zone === 'frontier' && this.mode !== 'none';
    this.rootGroup.visible = visible;
    if (!visible) return;

    this.pulseTime += dt;
    const signature = this.buildVisualSignature(state);
    if (signature !== this.lastVisualSignature) {
      this.lastVisualSignature = signature;
      this.rebuild3D(state);
    }

    // Smoothly track moving colonizers without rebuilding geometries
    this.updateDynamicMarkers(state);
  }

  syncHud(state: GameState): void {
    if (!this.dock) return;
    const showDock = state.zone === 'frontier';
    this.dock.classList.toggle('hidden', !showDock);
    if (!showDock) return;

    const sig = this.buildHudSignature(state);
    if (sig === this.lastHudSignature) return;
    this.lastHudSignature = sig;

    const buttons = this.dock.querySelectorAll<HTMLButtonElement>('button[data-overlay-mode]');
    for (const btn of buttons) {
      const btnMode = btn.dataset.overlayMode as DiagnosticOverlayMode;
      const active = btnMode === this.mode;
      btn.className = this.getButtonClass(btnMode, active);
      btn.setAttribute('aria-pressed', String(active));
    }

    const legend = this.dock.querySelector<HTMLElement>('[data-overlay-legend]');
    if (!legend) return;

    if (this.mode === 'none') {
      legend.classList.add('hidden');
      legend.innerHTML = '';
      return;
    }

    legend.classList.remove('hidden');
    if (this.mode === 'power') {
      legend.innerHTML = this.renderPowerLegendHtml(computePowerDiagnostics(state));
    } else if (this.mode === 'storage') {
      legend.innerHTML = this.renderStorageLegendHtml(computeStorageDiagnostics(state));
    } else if (this.mode === 'morale') {
      legend.innerHTML = this.renderMoraleLegendHtml(computeMoraleDiagnostics(state));
    }
  }

  private initDockStructure(): void {
    if (!this.dock) return;
    this.dock.innerHTML = '';

    const bar = document.createElement('div');
    bar.className = 'flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/85 p-1 backdrop-blur shadow-lg pointer-events-auto';

    for (const mode of OVERLAY_MODES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.overlayMode = mode;
      btn.title = `${OVERLAY_LABELS[mode]} Overlay [${OVERLAY_SHORTCUTS[mode]}]`;
      btn.className = this.getButtonClass(mode, mode === this.mode);
      btn.innerHTML = `${OVERLAY_ICONS[mode]}<span>${OVERLAY_LABELS[mode]}</span>`;
      btn.addEventListener('click', () => {
        if (mode === 'none') {
          this.setMode('none');
        } else {
          this.setMode(mode);
        }
      });
      bar.appendChild(btn);
    }

    const legend = document.createElement('div');
    legend.dataset.overlayLegend = 'true';
    legend.className = 'hidden mt-1.5 w-60 rounded-lg border border-slate-700/80 bg-slate-950/90 p-2.5 text-[11px] text-slate-200 backdrop-blur shadow-xl pointer-events-auto';

    this.dock.appendChild(bar);
    this.dock.appendChild(legend);
  }

  private getButtonClass(mode: DiagnosticOverlayMode, active: boolean): string {
    const base = 'inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition cursor-pointer';
    if (!active) {
      return `${base} border-transparent bg-slate-900/60 text-slate-300 hover:border-slate-600 hover:text-white`;
    }
    if (mode === 'power') {
      return `${base} border-emerald-400/80 bg-emerald-500/25 text-emerald-200`;
    }
    if (mode === 'storage') {
      return `${base} border-amber-400/80 bg-amber-500/25 text-amber-200`;
    }
    if (mode === 'morale') {
      return `${base} border-cyan-400/80 bg-cyan-500/25 text-cyan-200`;
    }
    return `${base} border-slate-500 bg-slate-800 text-white`;
  }

  private clear3D(): void {
    disposeObjectTree(this.staticGroup);
    disposeObjectTree(this.dynamicGroup);
    this.colonistMarkers.clear();
  }

  private buildVisualSignature(state: GameState): string {
    const bSig = state.buildings
      .map((b) => `${b.id}:${b.kind}:${b.gx},${b.gz}:${b.complete ? 1 : 0}:${b.powerDeltaOverride ?? ''}`)
      .join('|');
    const gSig = state.mergedGroups.map((g) => `${g.id}:${g.tier}`).join('|');

    if (this.mode === 'power') {
      const diag = computePowerDiagnostics(state);
      return `p:${diag.status}:${diag.batteryCharge > 0 ? 1 : 0}:${bSig}`;
    }
    if (this.mode === 'storage') {
      const diag = computeStorageDiagnostics(state);
      const haulSig = state.colonizers.map((c) => `${c.id}:${c.carry ? 1 : 0}`).join('|');
      return `s:${diag.status}:${Math.round(diag.utilization * 20)}:${bSig}:${haulSig}`;
    }
    if (this.mode === 'morale') {
      const diag = computeMoraleDiagnostics(state);
      const cSig = diag.colonists.map((c) => `${c.id}:${c.tier}`).join('|');
      return `m:${bSig}:${gSig}:${cSig}`;
    }
    return 'none';
  }

  private buildHudSignature(state: GameState): string {
    if (this.mode === 'none') return 'none';
    if (this.mode === 'power') {
      const d = computePowerDiagnostics(state);
      return `p:${d.solarOutput}:${d.totalDraw}:${d.netPower}:${d.batteryCharge}:${d.status}`;
    }
    if (this.mode === 'storage') {
      const d = computeStorageDiagnostics(state);
      return `s:${d.storageCrates}:${d.totalStored}:${d.capacity}:${d.activeHaulers}:${d.bread}:${d.water}`;
    }
    const d = computeMoraleDiagnostics(state);
    return `m:${d.averageMorale}:${d.population}:${d.shelterCapacity}:${d.housingStatus}:${d.upkeepStatus}:${d.civicStructures}:${d.highCount}:${d.moderateCount}:${d.criticalCount}`;
  }

  private rebuild3D(state: GameState): void {
    this.clear3D();

    if (this.mode === 'power') {
      this.buildPowerScene(computePowerDiagnostics(state));
    } else if (this.mode === 'storage') {
      this.buildStorageScene(computeStorageDiagnostics(state), state);
    } else if (this.mode === 'morale') {
      this.buildMoraleScene(computeMoraleDiagnostics(state));
    }
  }

  private addFootprintPad(
    x: number,
    z: number,
    w: number,
    d: number,
    color: number,
    opacity: number,
    elevation = 0.14
  ): void {
    const padW = w * GRID_SIZE * 0.96;
    const padD = d * GRID_SIZE * 0.96;
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(padW, padD),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, elevation, z);
    this.staticGroup.add(pad);

    // Crisp outline border
    const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(padW, 0.04, padD));
    const border = new THREE.LineSegments(
      borderGeo,
      new THREE.LineBasicMaterial({ color })
    );
    border.position.set(x, elevation + 0.04, z);
    this.staticGroup.add(border);
  }

  private addBeaconColumn(x: number, z: number, height: number, color: number): void {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.34, height, 8),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    pillar.position.set(x, height / 2 + 0.2, z);
    this.staticGroup.add(pillar);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.15, 24),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(x, 0.22, z);
    this.staticGroup.add(halo);
  }

  private addConduitLink(link: OverlayLink, color: number, y = 0.65): void {
    const points = [
      new THREE.Vector3(link.fromX, y, link.fromZ),
      new THREE.Vector3(link.toX, y, link.toZ),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.staticGroup.add(line);
  }

  private buildPowerScene(diag: PowerDiagnostics): void {
    for (const node of diag.nodes) {
      if (node.role === 'generator') {
        this.addFootprintPad(node.x, node.z, node.footprintW, node.footprintD, 0x10b981, 0.52);
        this.addBeaconColumn(node.x, node.z, 6.2, 0x34d399);
      } else if (node.role === 'consumer') {
        const color = node.powered ? 0x38bdf8 : 0xef4444;
        this.addFootprintPad(node.x, node.z, node.footprintW, node.footprintD, color, 0.52);
        this.addBeaconColumn(node.x, node.z, node.powered ? 4.4 : 6.4, color);
      } else if (node.role === 'construction') {
        this.addFootprintPad(node.x, node.z, node.footprintW, node.footprintD, 0xf59e0b, 0.3);
      } else {
        this.addFootprintPad(node.x, node.z, node.footprintW, node.footprintD, 0x475569, 0.22);
      }
    }

    for (const link of diag.links) {
      this.addConduitLink(link, link.healthy ? 0x22d3ee : 0xef4444, 0.7);
    }
  }

  private buildStorageScene(diag: StorageDiagnostics, state: GameState): void {
    const hubColor = diag.status === 'full' ? 0xef4444 : diag.status === 'high' ? 0xf59e0b : 0x14b8a6;

    for (const node of diag.nodes) {
      if (node.role === 'hub' || node.role === 'storage') {
        this.addFootprintPad(node.x, node.z, node.footprintW, node.footprintD, hubColor, 0.55);
        const fillHeight = Math.max(1.2, diag.utilization * 6.5);
        this.addBeaconColumn(node.x, node.z, fillHeight, hubColor);
      } else if (node.role === 'producer') {
        this.addFootprintPad(node.x, node.z, node.footprintW, node.footprintD, 0xf59e0b, 0.42);
      } else {
        this.addFootprintPad(node.x, node.z, node.footprintW, node.footprintD, 0x475569, 0.2);
      }
    }

    for (const link of diag.links) {
      this.addConduitLink(link, link.healthy ? 0x2dd4bf : 0xf97316, 0.55);
    }

    // Create dynamic markers for active haulers
    for (const c of state.colonizers) {
      if (!c.carry) continue;
      const marker = this.createColonistRingMarker(0xfbbf24, 1.05, 3.4);
      marker.position.set(c.x, 0, c.z);
      this.colonistMarkers.set(c.id, marker);
      this.dynamicGroup.add(marker);
    }
  }

  private buildMoraleScene(diag: MoraleDiagnostics): void {
    for (const zone of diag.comfortZones) {
      const color =
        zone.tier === 'manor'
          ? 0xf59e0b
          : zone.tier === 'duplex'
            ? 0x38bdf8
            : zone.tier === 'lantern'
              ? 0xfef08a
              : 0x2dd4bf;

      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(zone.radius, 32),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        })
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(zone.x, 0.12, zone.z);
      this.staticGroup.add(disc);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(zone.radius - 0.16, zone.radius, 36),
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(zone.x, 0.14, zone.z);
      this.staticGroup.add(ring);
    }

    for (const c of diag.colonists) {
      const color = c.tier === 'high' ? 0x22c55e : c.tier === 'moderate' ? 0xf59e0b : 0xef4444;
      const marker = this.createColonistRingMarker(color, 1.15, 3.8);
      marker.position.set(c.x, 0, c.z);
      this.colonistMarkers.set(c.id, marker);
      this.dynamicGroup.add(marker);
    }
  }

  private createColonistRingMarker(color: number, radius: number, beaconY: number): THREE.Group {
    const group = new THREE.Group();

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.72, radius, 24),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.24;
    group.add(ring);

    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshBasicMaterial({ color })
    );
    orb.position.y = beaconY;
    orb.name = 'beaconOrb';
    group.add(orb);

    return group;
  }

  private updateDynamicMarkers(state: GameState): void {
    const bob = Math.sin(this.pulseTime * 3.2) * 0.22;
    for (const c of state.colonizers) {
      const marker = this.colonistMarkers.get(c.id);
      if (!marker) continue;
      marker.position.set(c.x, 0, c.z);
      const orb = marker.getObjectByName('beaconOrb');
      if (orb) {
        orb.rotation.y = this.pulseTime * 1.8;
        orb.position.y = (this.mode === 'morale' ? 3.8 : 3.4) + bob;
      }
    }
  }

  private renderPowerLegendHtml(diag: PowerDiagnostics): string {
    const netSign = diag.netPower > 0 ? '+' : '';
    const netClass =
      diag.status === 'surplus'
        ? 'text-emerald-300'
        : diag.status === 'balanced'
          ? 'text-cyan-300'
          : 'text-red-400';

    return `
      <div class="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2">
        <span class="font-semibold text-emerald-300 uppercase tracking-wider text-[10px]">Power Grid Overlay</span>
        <span class="font-mono font-semibold tabular-nums ${netClass}">${netSign}${diag.netPower}W Net</span>
      </div>
      <div class="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] mb-2 tabular-nums">
        <div class="text-slate-400">Generation</div>
        <div class="text-right text-slate-100">${diag.totalGeneration}W (${diag.solarOutput}W Sol)</div>
        <div class="text-slate-400">Demand</div>
        <div class="text-right text-slate-100">-${diag.totalDraw}W</div>
        <div class="text-slate-400">Battery</div>
        <div class="text-right text-cyan-300">${diag.batteryCharge}%</div>
      </div>
      <div class="h-1.5 w-full rounded bg-slate-800 overflow-hidden mb-2.5">
        <div class="h-full bg-cyan-400 transition-all" style="width:${diag.batteryCharge}%"></div>
      </div>
      <div class="grid grid-cols-2 gap-1 text-[10px] text-slate-300">
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span>Generator</div>
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-sky-400"></span>Powered Load</div>
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-red-500"></span>Power Deficit</div>
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-slate-500"></span>Passive</div>
      </div>`;
  }

  private renderStorageLegendHtml(diag: StorageDiagnostics): string {
    const pct = Math.round(diag.utilization * 100);
    const barClass =
      diag.status === 'full' ? 'bg-red-500' : diag.status === 'high' ? 'bg-amber-400' : 'bg-teal-400';

    return `
      <div class="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2">
        <span class="font-semibold text-amber-300 uppercase tracking-wider text-[10px]">Storage &amp; Logistics</span>
        <span class="font-mono font-semibold tabular-nums text-slate-100">${pct}% Used</span>
      </div>
      <div class="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] mb-2 tabular-nums">
        <div class="text-slate-400">Stockpile</div>
        <div class="text-right text-slate-100">${diag.totalStored} / ${diag.capacity}</div>
        <div class="text-slate-400">Storage Crates</div>
        <div class="text-right text-slate-100">${diag.storageCrates}</div>
        <div class="text-slate-400">Active Haulers</div>
        <div class="text-right text-amber-300">${diag.activeHaulers}</div>
        <div class="text-slate-400">Upkeep Reserve</div>
        <div class="text-right text-cyan-200">${diag.bread} Br / ${diag.water} Wa</div>
      </div>
      <div class="h-1.5 w-full rounded bg-slate-800 overflow-hidden mb-2.5">
        <div class="h-full ${barClass} transition-all" style="width:${pct}%"></div>
      </div>
      <div class="grid grid-cols-2 gap-1 text-[10px] text-slate-300">
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-teal-500"></span>Storage Hub</div>
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-amber-500"></span>Producer</div>
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-yellow-400"></span>Active Hauler</div>
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-red-500"></span>Near Cap</div>
      </div>`;
  }

  private renderMoraleLegendHtml(diag: MoraleDiagnostics): string {
    const scoreClass =
      diag.tier === 'high'
        ? 'text-emerald-300'
        : diag.tier === 'moderate'
          ? 'text-amber-300'
          : 'text-red-400';

    return `
      <div class="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2">
        <span class="font-semibold text-cyan-300 uppercase tracking-wider text-[10px]">Colonist Morale</span>
        <span class="font-mono font-semibold tabular-nums ${scoreClass}">${diag.averageMorale}% Avg</span>
      </div>
      <div class="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] mb-2 tabular-nums">
        <div class="text-slate-400">Housing</div>
        <div class="text-right text-slate-100">${diag.population}/${diag.shelterCapacity} (${diag.housingStatus})</div>
        <div class="text-slate-400">Food &amp; Water</div>
        <div class="text-right text-slate-100 capitalize">${diag.upkeepStatus}</div>
        <div class="text-slate-400">Civic Comfort</div>
        <div class="text-right text-slate-100">${diag.civicStructures} units</div>
        <div class="text-slate-400">Breakdown</div>
        <div class="text-right text-slate-100">${diag.highCount}H / ${diag.moderateCount}M / ${diag.criticalCount}C</div>
      </div>
      <div class="grid grid-cols-2 gap-1 text-[10px] text-slate-300">
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span>High (70%+)</div>
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-amber-500"></span>Moderate</div>
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-red-500"></span>Critical (&lt;40%)</div>
        <div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-teal-400"></span>Comfort Aura</div>
      </div>`;
  }
}
