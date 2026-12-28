import {
  BUILDING_DEFS,
  GRID_SIZE,
  MISSION_DEFS,
  QUANTUM_CUBE_GATE,
  SAVE_KEY,
  SAVE_VERSION,
  type BuildingKind,
  type ResourceCost,
  type ResourceKey,
} from '../data/defs';

export type GameMode = 'survival' | 'sandbox';
export type ZoneId = 'frontier' | 'mind' | 'cube';
export type BuildToolType = BuildingKind | null;
export type ColonizerJob =
  | 'hauler'
  | 'woodcutter'
  | 'miner'
  | 'forester'
  | 'farmer'
  | 'miller'
  | 'baker'
  | 'smelter'
  | 'builder'
  | 'qc_worker'
  | 'upgrade_mining'
  | 'upgrade_movement'
  | 'upgrade_capacity'
  | 'upgrade_battery';

export type ColonizerPriority = 0 | 1 | 2 | 3 | 4;
export type CoreJobRole = 'Mine' | 'Farm' | 'Haul' | 'Build' | 'Craft';
export type JobPriorityMap = Record<CoreJobRole, ColonizerPriority>;

export function createDefaultJobPriorities(job?: ColonizerJob): JobPriorityMap {
  const priorities: JobPriorityMap = { Mine: 0, Farm: 0, Haul: 0, Build: 0, Craft: 0 };
  if (job === 'miner' || job === 'woodcutter' || job === 'forester') priorities.Mine = 3;
  if (job === 'farmer') priorities.Farm = 3;
  if (job === 'hauler') priorities.Haul = 3;
  if (job === 'builder') priorities.Build = 3;
  if (job === 'smelter' || job === 'miller' || job === 'baker' || job === 'qc_worker') priorities.Craft = 3;
  return priorities;
}

export interface Colonizer {
  id: string;
  name: string;
  job: ColonizerJob;
  priority: number;
  jobPriorities: JobPriorityMap;
  x: number;
  z: number;
  carry: CarryItem | null;
  actionTimer: number;
  status: string;
  path?: { x: number; z: number }[];
  pathTarget?: { x: number; z: number };
}


export interface RobotUpgrades {
  miningSpeed: number;
  movementSpeed: number;
  carryCapacity: number;
  batteryEfficiency: number;
}

export interface GameState {
  version: number;
  mode: GameMode;
  zone: ZoneId;
  simTime: number;
  upkeepTimer: number;
  upkeepCyclesCompleted: number;
  robotUpgrades: RobotUpgrades;

  totalHarvestedCore: number;
  qcCyclesCompleted: number;
  sandboxGateBypass: boolean;
  inventory: Record<ResourceKey, number>;
  mechanicalPower: number;
  solarPower: number;
  batteryCharge: number; // 0..100
  selectedBuildTool: BuildToolType;
  visitedMindAlcoves: {
    research: boolean;
    blueprints: boolean;
    armor: boolean;
  };
  completedMissions: number[];
  unlockedTechs: string[];
  resourceNodes: ResourceNode[];
  buildings: Building[];
  mergedGroups: MergedShelterGroup[];
  colonizers: Colonizer[];
  camera: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    topDown: boolean;
  };
}

export function snapToGrid(worldCoord: number): number {
  return Math.round(worldCoord / GRID_SIZE);
}

export function gridToWorld(gridCoord: number): number {
  return gridCoord * GRID_SIZE;
}

export function createInitialInventory(): Record<ResourceKey, number> {
  return {
    wood: 24,
    stone: 18,
    iron: 10,
    steel: 0,
    planks: 4,
    frames: 0,
    grain: 8,
    flour: 4,
    bread: 12,
    water: 14,
  };
}

export function createInitialState(mode: GameMode = 'survival'): GameState {
  const isSandbox = mode === 'sandbox';
  const state: GameState = {
    version: SAVE_VERSION,
    mode,
    zone: 'frontier',
    simTime: 0,
    upkeepTimer: 0,
    upkeepCyclesCompleted: 0,
    totalHarvestedCore: 0,
    qcCyclesCompleted: 0,
    sandboxGateBypass: isSandbox,
    inventory: isSandbox
      ? {
          wood: 120,
          stone: 120,
          iron: 80,
          steel: 40,
          planks: 40,
          frames: 24,
          grain: 40,
          flour: 24,
          bread: 40,
          water: 50,
        }
      : createInitialInventory(),
    robotUpgrades: {
      miningSpeed: 0,
      movementSpeed: 0,
      carryCapacity: 0,
      batteryEfficiency: 0,
    },
    mechanicalPower: 12,
    solarPower: isSandbox ? 48 : 0,
    batteryCharge: isSandbox ? 100 : 20,
    selectedBuildTool: null,
    visitedMindAlcoves: { research: false, blueprints: false, armor: false },
    completedMissions: [],
    unlockedTechs: isSandbox ? ['tech_a1', 'tech_a2', 'tech_a3', 'tech_b1', 'tech_b2', 'tech_b3', 'tech_c1', 'tech_c2', 'tech_c3', 'tech_c4', 'tech_d1', 'tech_d2', 'tech_d3', 'tech_d4', 'tech_d5'] : [],
    resourceNodes: [],
    buildings: [],
    mergedGroups: [],
    colonizers: [
      { id: 'c1', name: 'Vesper', job: 'woodcutter', priority: 3, jobPriorities: createDefaultJobPriorities('woodcutter'), x: 6, z: 4, carry: null, actionTimer: 0, status: 'Idle' },
      { id: 'c2', name: 'Kael', job: 'miner', priority: 3, jobPriorities: createDefaultJobPriorities('miner'), x: -8, z: 6, carry: null, actionTimer: 0, status: 'Idle' },
      { id: 'c3', name: 'Orin', job: 'hauler', priority: 3, jobPriorities: createDefaultJobPriorities('hauler'), x: 2, z: -6, carry: null, actionTimer: 0, status: 'Idle' },
      { id: 'c4', name: 'Lyra', job: 'farmer', priority: 3, jobPriorities: createDefaultJobPriorities('farmer'), x: 10, z: -4, carry: null, actionTimer: 0, status: 'Idle' },
    ],
    camera: { x: 0, y: 5, z: 24, yaw: 0, pitch: -0.12, topDown: false },
  };

  let idx = 1;
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const r = 18 + (i % 3) * 6;
    state.resourceNodes.push({
      id: `tree_${idx++}`,
      kind: 'tree',
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
      remaining: 30,
      maxRemaining: 30,
      depletedAt: null,
      regrowProgress: 1,
    });
  }
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.4;
    const r = 22 + (i % 2) * 5;
    state.resourceNodes.push({
      id: `stone_${idx++}`,
      kind: 'stone',
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
      remaining: 40,
      maxRemaining: 40,
      depletedAt: null,
      regrowProgress: 1,
    });
  }
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.9;
    const r = 26 + (i % 2) * 4;
    state.resourceNodes.push({
      id: `iron_${idx++}`,
      kind: 'iron',
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
      remaining: 35,
      maxRemaining: 35,
      depletedAt: null,
      regrowProgress: 1,
    });
  }

  recomputeShelterMerges(state);
  return state;
}

export function recomputeShelterMerges(state: GameState): void {
  const shelters = state.buildings.filter((b) => b.kind === 'shelter' && b.complete);
  for (const b of shelters) b.mergeGroupId = undefined;

  const byCell = new Map<string, Building>();
  for (const b of shelters) {
    byCell.set(`${b.gx},${b.gz}`, b);
  }

  const visited = new Set<string>();
  const groups: MergedShelterGroup[] = [];
  let groupIdx = 1;

  // First pass: detect 2x2 Manor blocks (handles 4 shelters OR two parallel 1x2/2x1 Duplexes)
  for (const b of shelters) {
    const { gx, gz } = b;
    const coords = [
      { gx, gz },
      { gx: gx + 1, gz },
      { gx, gz: gz + 1 },
      { gx: gx + 1, gz: gz + 1 },
    ];
    const keys = coords.map((c) => `${c.gx},${c.gz}`);
    if (keys.every((k) => !visited.has(k) && byCell.has(k))) {
      const blockBuildings = keys.map((k) => byCell.get(k)!);
      const id = `manor_${groupIdx++}`;
      for (const k of keys) visited.add(k);
      for (const mb of blockBuildings) mb.mergeGroupId = id;
      groups.push({
        id,
        tier: 'manor',
        cells: coords,
        buildingIds: blockBuildings.map((mb) => mb.id),
        capacity: 12,
        upkeepDiscount: 0.25,
      });
    }
  }

  // Second pass: detect remaining 1x2 (horizontal or vertical) Duplex merges
  for (const b of shelters) {
    const k0 = `${b.gx},${b.gz}`;
    if (visited.has(k0)) continue;
    const neighbors = [
      { gx: b.gx + 1, gz: b.gz },
      { gx: b.gx, gz: b.gz + 1 },
    ];
    for (const n of neighbors) {
      const k1 = `${n.gx},${n.gz}`;
      if (!visited.has(k1) && byCell.has(k1)) {
        const b1 = byCell.get(k1)!;
        const id = `duplex_${groupIdx++}`;
        visited.add(k0);
        visited.add(k1);
        b.mergeGroupId = id;
        b1.mergeGroupId = id;
        groups.push({
          id,
          tier: 'duplex',
          cells: [
            { gx: b.gx, gz: b.gz },
            { gx: b1.gx, gz: b1.gz },
          ],
          buildingIds: [b.id, b1.id],
          capacity: 5,
          upkeepDiscount: 0.1,
        });
        break;
      }
    }
  }

  state.mergedGroups = groups;
}

export function getShelterCapacity(state: GameState): number {
  const groupedIds = new Set(state.mergedGroups.flatMap((g) => g.buildingIds));
  const mergedCap = state.mergedGroups.reduce((sum, g) => sum + g.capacity, 0);
  const soloShelters = state.buildings.filter(
    (b) => b.kind === 'shelter' && b.complete && !groupedIds.has(b.id)
  ).length;
  return 4 + soloShelters * 2 + mergedCap;
}

export function getSolarPanelCount(state: GameState): number {
  return state.buildings.filter((b) => b.kind === 'solar_panel' && b.complete).length;
}

export function getMechanicalPower(state: GameState): number {
  let pwr = 12;
  for (const b of state.buildings) {
    if (!b.complete) continue;
    const def = BUILDING_DEFS[b.kind];
    const delta = b.powerDeltaOverride ?? def.powerDelta;
    if (delta < 0) pwr += delta;
  }
  return pwr;
}

export function isQuantumGateMet(state: GameState): boolean {
  if (state.mode === 'sandbox' && state.sandboxGateBypass) return true;
  const missionDone = state.completedMissions.includes(QUANTUM_CUBE_GATE.requiredMissionId);
  const solarCount = getSolarPanelCount(state);
  return (
    missionDone &&
    solarCount >= QUANTUM_CUBE_GATE.minSolarPanels &&
    state.solarPower >= QUANTUM_CUBE_GATE.minSolarPower &&
    state.inventory.steel >= QUANTUM_CUBE_GATE.minSteel &&
    state.inventory.frames >= QUANTUM_CUBE_GATE.minFrames &&
    state.inventory.bread >= QUANTUM_CUBE_GATE.minBread
  );
}

export function canAffordCost(state: GameState, cost: ResourceCost): boolean {
  if (state.mode === 'sandbox') return true;
  for (const [k, amt] of Object.entries(cost) as Array<[ResourceKey, number]>) {
    if ((state.inventory[k] ?? 0) < amt) return false;
  }
  return true;
}

export function spendCost(state: GameState, cost: ResourceCost): boolean {
  if (state.mode === 'sandbox') return true;
  if (!canAffordCost(state, cost)) return false;
  for (const [k, amt] of Object.entries(cost) as Array<[ResourceKey, number]>) {
    state.inventory[k] = Math.max(0, (state.inventory[k] ?? 0) - amt);
  }
  return true;
}

export function applySaveData(state: GameState, raw: unknown): void {
  if (!raw || typeof raw !== 'object') return;
  const data = raw as Partial<GameState>;
  if (data.mode === 'survival' || data.mode === 'sandbox') state.mode = data.mode;
  if (data.zone === 'frontier' || data.zone === 'mind' || data.zone === 'cube') state.zone = data.zone;
  state.simTime = Math.max(0, Number(data.simTime ?? 0) || 0);
  state.upkeepTimer = Math.max(0, Number(data.upkeepTimer ?? 0) || 0);
  state.upkeepCyclesCompleted = Math.max(0, Number(data.upkeepCyclesCompleted ?? 0) || 0);
  state.totalHarvestedCore = Math.max(0, Number(data.totalHarvestedCore ?? 0) || 0);
  state.qcCyclesCompleted = Math.max(0, Number(data.qcCyclesCompleted ?? 0) || 0);
  state.sandboxGateBypass = Boolean(data.sandboxGateBypass ?? state.mode === 'sandbox');
  state.batteryCharge = Math.min(100, Math.max(0, Number(data.batteryCharge ?? 20) || 0));

  if (data.inventory && typeof data.inventory === 'object') {
    for (const k of Object.keys(state.inventory) as ResourceKey[]) {
      state.inventory[k] = Math.max(0, Number(data.inventory[k] ?? state.inventory[k]) || 0);
    }
  }
  if (data.robotUpgrades && typeof data.robotUpgrades === 'object') {
    const upgrades = data.robotUpgrades as Partial<RobotUpgrades>;
    for (const key of ['miningSpeed', 'movementSpeed', 'carryCapacity', 'batteryEfficiency'] as const) {
      state.robotUpgrades[key] = Math.min(3, Math.max(0, Number(upgrades[key] ?? 0) || 0));
    }
  }
  if (Array.isArray(data.completedMissions)) {
    const validIds = new Set(MISSION_DEFS.map((m) => m.id));
    state.completedMissions = Array.from(
      new Set(data.completedMissions.filter((id): id is number => typeof id === 'number' && validIds.has(id)))
    );
  }
  if (Array.isArray(data.unlockedTechs)) {
    state.unlockedTechs = Array.from(new Set(data.unlockedTechs.filter((t): t is string => typeof t === 'string')));
  }
  if (Array.isArray(data.buildings)) {
    state.buildings = data.buildings
      .filter((b): b is Building => Boolean(b && typeof b.kind === 'string' && b.kind in BUILDING_DEFS))
      .map((b) => {
        const gx = Number.isFinite(b.gx) ? Math.round(b.gx) : snapToGrid(Number(b.x) || 0);
        const gz = Number.isFinite(b.gz) ? Math.round(b.gz) : snapToGrid(Number(b.z) || 0);
        return {
          ...b,
          gx,
          gz,
          x: gridToWorld(gx),
          z: gridToWorld(gz),
          progress: Math.min(1, Math.max(0, Number(b.progress ?? 1) || 0)),
          complete: Boolean(b.complete),
        };
      });
  }
  if (Array.isArray(data.colonizers) && data.colonizers.length > 0) {
    state.colonizers = data.colonizers.slice(0, 32).map((raw) => {
      const c = raw as Colonizer & { jobPriorities?: Partial<JobPriorityMap> };
      const fallback = createDefaultJobPriorities(c.job);
      const normalized: JobPriorityMap = { Mine: 0, Farm: 0, Haul: 0, Build: 0, Craft: 0 };
      for (const role of ['Mine', 'Farm', 'Haul', 'Build', 'Craft'] as CoreJobRole[]) {
        const value = c.jobPriorities?.[role];
        normalized[role] = value === 0 || value === 0 || value === 1 || value === 2 || value === 3 || value === 4
          ? value
          : fallback[role];
      }
      return { ...c, jobPriorities: normalized, priority: Number(c.priority ?? 3) || 3 };
    });
  }
  recomputeShelterMerges(state);
}

export function migrateSave(data: unknown): GameState {
  if (typeof data !== 'object' || data === null) return data as GameState;
  
  const d = data as Record<string, unknown>;
  
  // Backfill legacy single-job priority and the RimWorld-style priority matrix.
  if (Array.isArray(d.colonizers)) {
    d.colonizers.forEach((raw) => {
      if (!raw || typeof raw !== 'object') return;
      const colonizer = raw as Record<string, unknown>;
      if (typeof colonizer.priority === 'undefined') colonizer.priority = 3;

      const fallback = createDefaultJobPriorities(colonizer.job as ColonizerJob);
      const existing = colonizer.jobPriorities && typeof colonizer.jobPriorities === 'object'
        ? colonizer.jobPriorities as Record<string, unknown>
        : {};
      const normalized: Record<CoreJobRole, ColonizerPriority> = { ...fallback };
      for (const role of ['Mine', 'Farm', 'Haul', 'Build', 'Craft'] as CoreJobRole[]) {
        const value = existing[role];
        normalized[role] = value === 0 || value === 1 || value === 2 || value === 3 || value === 4
          ? value
          : fallback[role];
      }
      colonizer.jobPriorities = normalized;
    });
  }

  // Example migration: if version is missing or old, perform updates
  let version = Number(d.version ?? 1);
  
  if (version < 3) {
    d.robotUpgrades = {
      miningSpeed: 0,
      movementSpeed: 0,
      carryCapacity: 0,
      batteryEfficiency: 0,
    };
    version = 3;
  } else if (d.robotUpgrades && typeof d.robotUpgrades === 'object') {
    const upgrades = d.robotUpgrades as Record<string, unknown>;
    for (const key of ['miningSpeed', 'movementSpeed', 'carryCapacity', 'batteryEfficiency']) {
      if (typeof upgrades[key] === 'undefined') upgrades[key] = 0;
      upgrades[key] = Math.min(3, Math.max(0, Number(upgrades[key]) || 0));
    }
  } else {
    d.robotUpgrades = {
      miningSpeed: 0,
      movementSpeed: 0,
      carryCapacity: 0,
      batteryEfficiency: 0,
    };
  }
  
  d.version = version;
  return d as unknown as GameState;
}

export function saveGameState(state: GameState): void {
  try {
    const payload = { ...state, version: SAVE_VERSION };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function loadGameState(mode: GameMode = 'survival'): GameState {
  const state = createInitialState(mode);
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const migrated = migrateSave(parsed);
      applySaveData(state, migrated);
    }
  } catch {
    // fall back to fresh state
  }
  return state;
}

export interface CarryItem {
  kind: ResourceKey;
  amount: number;
}

export interface ResourceNode {
  id: string;
  kind: 'tree' | 'stone' | 'iron';
  x: number;
  z: number;
  remaining: number;
  maxRemaining: number;
  depletedAt: number | null; // sim clock seconds
  regrowProgress: number; // 0..1
}

export interface Building {
  id: string;
  kind: BuildingKind;
  x: number;
  z: number;
  gx: number;
  gz: number;
  rotationY: number;
  progress: number; // 0..1
  complete: boolean;
  buildTime?: number;
  eraLevel?: number;
  overbuiltLabel?: string;
  powerDeltaOverride?: number;

  mergeGroupId?: string;
}

export interface MergedShelterGroup {
  id: string;
  tier: 'duplex' | 'manor';
  cells: Array<{ gx: number; gz: number }>;
  buildingIds: string[];
  capacity: number;
  upkeepDiscount: number; // e.g. 0.25 for 25% lower upkeep
}
