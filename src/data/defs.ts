export type ResourceKey =
  | 'wood'
  | 'stone'
  | 'iron'
  | 'steel'
  | 'planks'
  | 'frames'
  | 'grain'
  | 'flour'
  | 'bread'
  | 'water';

export type BuildingKind =
  | 'shelter'
  | 'storage'
  | 'forester_lodge'
  | 'farm'
  | 'well'
  | 'mill'
  | 'bakery'
  | 'smelter'
  | 'solar_panel'
  | 'sidewalk'
  | 'lantern'
  | 'quantum_cube';

export type ResourceCost = Partial<Record<ResourceKey, number>>;

export interface EraOverbuildDef {
  label: string;
  era: number;
  requiredTechId: string;
  cost: ResourceCost;
  powerDelta?: number;
}

export interface BuildingDef {
  kind: BuildingKind;
  label: string;
  cost: ResourceCost;
  powerDelta: number; // positive = generates, negative = draws
  minSolarPanels?: number;
  requiresQuantumGate?: boolean;
  footprint: { w: number; d: number };
  buildTimeSec?: number;
  eraOverbuild?: EraOverbuildDef;

}

export type RobotUpgradeKey =
  | 'miningSpeed'
  | 'movementSpeed'
  | 'carryCapacity'
  | 'batteryEfficiency';

export interface RobotUpgradeTierDef {
  level: number;
  label: string;
  cost: ResourceCost;
  multiplier: number;
}

export interface RobotUpgradeDef {
  key: RobotUpgradeKey;
  label: string;
  description: string;
  tiers: RobotUpgradeTierDef[];
}

export interface RecipeDef {
  id: string;
  label: string;
  inputs: ResourceCost;
  outputs: ResourceCost;
  durationSec: number;
}

export interface MissionDef {
  id: number;
  code: string;
  title: string;
  arc: 'A' | 'B' | 'C' | 'D';
  description: string;
  prereqIds: number[];
}

export interface TechNodeDef {
  id: string;
  title: string;
  arc: 'A' | 'B' | 'C' | 'D';
  description: string;
  missionId: number;
  prereqs: string[];
  era: number;
  col: number;
  row: number;

}

export const GRID_SIZE = 4;
export const BASE_HARVEST_DURATION = 2.4;
export const UPKEEP_CYCLE_SECONDS = 45;
export const FORESTER_REGROW_SECONDS = 18;
export const PASSIVE_REGROW_SECONDS = 48;
export const HAUL_SPEED = 6.2;
export const SAVE_KEY = 'overseer_save_v1';
export const SAVE_VERSION = 3;

export const QUANTUM_CUBE_GATE = {
  requiredMissionId: 10,
  minSolarPanels: 3,
  minSolarPower: 30,
  minSteel: 8,
  minFrames: 6,
  minBread: 10,
};
export const BUILDING_DEFS: Record<BuildingKind, BuildingDef> = {
  shelter: {
    kind: 'shelter',
    label: 'Shelter',
    cost: { wood: 8, stone: 4 },
    powerDelta: 0,
    buildTimeSec: 10,
    footprint: { w: 1, d: 1 },
    eraOverbuild: {
      label: 'Reinforced Shelter',
      era: 2,
      requiredTechId: 'tech_b1',
      cost: { wood: 10, stone: 8, planks: 4 },
      powerDelta: 0,
    },
  },
  storage: {
    kind: 'storage',
    label: 'Storage Crate',
    cost: { wood: 6, planks: 2 },
    powerDelta: 0,
    buildTimeSec: 5,
    footprint: { w: 1, d: 1 },
  },
  forester_lodge: {
    kind: 'forester_lodge',
    label: 'Forester Lodge',
    cost: { wood: 10, planks: 4 },
    powerDelta: 0,
    buildTimeSec: 15,
    footprint: { w: 1, d: 1 },
  },
  farm: {
    kind: 'farm',
    label: 'Farm Plot',
    cost: { wood: 6 },
    powerDelta: 0,
    buildTimeSec: 8,
    footprint: { w: 1, d: 1 },
  },
  well: {
    kind: 'well',
    label: 'Water Well',
    cost: { stone: 10 },
    powerDelta: 0,
    buildTimeSec: 6,
    footprint: { w: 1, d: 1 },
  },
  mill: {
    kind: 'mill',
    label: 'Grain Mill',
    cost: { wood: 10, stone: 6, planks: 4 },
    powerDelta: -4,
    buildTimeSec: 20,
    footprint: { w: 1, d: 1 },
  },
  bakery: {
    kind: 'bakery',
    label: 'Bakery',
    cost: { stone: 12, iron: 4 },
    powerDelta: -4,
    buildTimeSec: 18,
    footprint: { w: 1, d: 1 },
  },
  smelter: {
    kind: 'smelter',
    label: 'Smelter',
    cost: { stone: 14, iron: 6 },
    powerDelta: -6,
    buildTimeSec: 25,
    footprint: { w: 1, d: 1 },
  },
  solar_panel: {
    kind: 'solar_panel',
    label: 'Solar Array',
    cost: { iron: 10, steel: 4, frames: 2 },
    powerDelta: 12,
    buildTimeSec: 30,
    footprint: { w: 1, d: 1 },
    eraOverbuild: {
      label: 'Helio Array',
      era: 4,
      requiredTechId: 'tech_c4',
      cost: { iron: 8, steel: 8, frames: 4 },
      powerDelta: 18,
    },
  },
  sidewalk: {
    kind: 'sidewalk',
    label: 'Sidewalk Tile',
    cost: { stone: 2 },
    powerDelta: 0,
    buildTimeSec: 1,
    footprint: { w: 1, d: 1 },
  },
  lantern: {
    kind: 'lantern',
    label: 'Colony Lantern',
    cost: { iron: 2, wood: 1 },
    powerDelta: -1,
    buildTimeSec: 2,
    footprint: { w: 1, d: 1 },
  },
  quantum_cube: {
    kind: 'quantum_cube',
    label: 'Quantum Cube',
    cost: { steel: 16, frames: 12, iron: 20, stone: 24 },
    powerDelta: -25,
    minSolarPanels: QUANTUM_CUBE_GATE.minSolarPanels,
    requiresQuantumGate: true,
    buildTimeSec: 60,
    footprint: { w: 2, d: 2 },
  },
};

export const ROBOT_UPGRADE_DEFS: RobotUpgradeDef[] = [
  {
    key: 'miningSpeed',
    label: 'Mining Speed',
    description: 'Accelerates automated resource harvesting cycles.',
    tiers: [
      { level: 1, label: 'Servo Edge', cost: { iron: 4, wood: 4 }, multiplier: 1.15 },
      { level: 2, label: 'Torque Drive', cost: { iron: 8, steel: 2 }, multiplier: 1.30 },
      { level: 3, label: 'Pulsed Extraction', cost: { steel: 6, frames: 3 }, multiplier: 1.50 },
    ],
  },
  {
    key: 'movementSpeed',
    label: 'Movement Speed',
    description: 'Increases colonizer and robot traversal speed.',
    tiers: [
      { level: 1, label: 'Light Struts', cost: { iron: 4, planks: 2 }, multiplier: 1.10 },
      { level: 2, label: 'Mag-Lock Joints', cost: { iron: 8, frames: 2 }, multiplier: 1.25 },
      { level: 3, label: 'Vector Actuators', cost: { steel: 6, frames: 4 }, multiplier: 1.45 },
    ],
  },
  {
    key: 'carryCapacity',
    label: 'Carry Capacity',
    description: 'Raises the amount carried before a colonizer returns to the Beacon.',
    tiers: [
      { level: 1, label: 'Reinforced Racks', cost: { wood: 6, iron: 3 }, multiplier: 1.25 },
      { level: 2, label: 'Stack Frame', cost: { planks: 6, iron: 6 }, multiplier: 1.50 },
      { level: 3, label: 'Bulk Harness', cost: { frames: 4, steel: 5 }, multiplier: 2.00 },
    ],
  },
  {
    key: 'batteryEfficiency',
    label: 'Battery Efficiency',
    description: 'Reduces battery discharge and improves charge retention.',
    tiers: [
      { level: 1, label: 'Cell Isolation', cost: { stone: 6, iron: 4 }, multiplier: 1.15 },
      { level: 2, label: 'Pulse Regulation', cost: { iron: 8, steel: 3 }, multiplier: 1.30 },
      { level: 3, label: 'Quantum Buffer', cost: { steel: 8, frames: 5 }, multiplier: 1.50 },
    ],
  },
];

export const RECIPES: Record<string, RecipeDef> = {
  planks: {
    id: 'planks',
    label: 'Timber Planks',
    inputs: { wood: 2 },
    outputs: { planks: 2 },
    durationSec: 3,
  },
  frames: {
    id: 'frames',
    label: 'Structural Frames',
    inputs: { planks: 2, iron: 2 },
    outputs: { frames: 1 },
    durationSec: 5,
  },
  iron_ingot: {
    id: 'iron_ingot',
    label: 'Smelt Iron',
    inputs: { iron: 2, wood: 1 },
    outputs: { iron: 2 },
    durationSec: 4,
  },
  steel_alloy: {
    id: 'steel_alloy',
    label: 'Steel Alloy',
    inputs: { iron: 2, wood: 1 },
    outputs: { steel: 1 },
    durationSec: 7,
  },
};

export const QC_RECIPES: Record<string, RecipeDef> = {
  qc_planks: {
    id: 'qc_planks',
    label: 'QC Planks',
    inputs: { wood: 1 },
    outputs: { planks: 3 },
    durationSec: 2,
  },
  qc_frames: {
    id: 'qc_frames',
    label: 'QC Frames',
    inputs: { planks: 2, iron: 1 },
    outputs: { frames: 2 },
    durationSec: 3.5,
  },
  qc_steel: {
    id: 'qc_steel',
    label: 'QC Quantum Steel',
    inputs: { iron: 2, frames: 1 },
    outputs: { steel: 2 },
    durationSec: 5,
  },
};

export const COLONIZER_NAMES = [
  'Vesper', 'Kael', 'Orin', 'Lyra', 'Soren', 'Talia',
  'Marek', 'Nadia', 'Cyrus', 'Elena', 'Bram', 'Zara',
];

export const JOB_OPTIONS = [
  'hauler',
  'woodcutter',
  'miner',
  'forester',
  'farmer',
  'miller',
  'baker',
  'smelter',
  'builder',
  'qc_worker',
] as const;

export const MISSION_DEFS: MissionDef[] = [
  { id: 1, code: 'A1', arc: 'A', title: 'Radio & First Cartography', description: 'Harvest 15 combined Wood, Stone, and Iron.', prereqIds: [] },
  { id: 2, code: 'A2', arc: 'A', title: 'Storage Hub Network', description: 'Place 2 Storage Crates and keep 2+ Colonizers active.', prereqIds: [1] },
  { id: 3, code: 'A3', arc: 'A', title: 'Forester Canopy Loop', description: 'Build a Forester Lodge and sustain 8+ healthy Timber Trees.', prereqIds: [1] },
  { id: 4, code: 'B1', arc: 'B', title: 'Duplex Merge', description: 'Snap 2 Shelters side-by-side to form a Duplex (5 pop).', prereqIds: [2] },
  { id: 5, code: 'B2', arc: 'B', title: 'Manor Estate', description: 'Merge a 2×2 Shelter/Duplex block into a Colony Manor (12 pop).', prereqIds: [4] },
  { id: 6, code: 'B3', arc: 'B', title: 'Civic Promenade', description: 'Lay 12 Sidewalk tiles and 4 Colony Lanterns.', prereqIds: [4] },
  { id: 7, code: 'C1', arc: 'C', title: 'Grain-to-Hearth Chain', description: 'Build Farm, Well, Mill, and Bakery; bank 15 Bread.', prereqIds: [2] },
  { id: 8, code: 'C2', arc: 'C', title: 'Solar Array Grid', description: 'Build 3 Solar Arrays to establish daytime grid power.', prereqIds: [5, 7] },
  { id: 9, code: 'C3', arc: 'C', title: 'Smelter Alloy Line', description: 'Smelt and bank at least 8 Steel.', prereqIds: [7] },
  { id: 10, code: 'C4', arc: 'C', title: 'Steel Frame Foundry', description: 'Bank 8+ Steel and 6+ Frames to unlock the Quantum Cube gate.', prereqIds: [8, 9] },
  { id: 11, code: 'D1', arc: 'D', title: 'Quantum Cube Stabilization', description: 'Place the Quantum Cube with Solar + Mechanical power online.', prereqIds: [10] },
  { id: 12, code: 'D2', arc: 'D', title: 'QC Worker Automation', description: 'Complete 20 automated QC cycles inside the 9×9×6 chamber.', prereqIds: [11] },
  { id: 13, code: 'D3', arc: 'D', title: 'Twin-Alloy Logistics', description: 'Maintain 10+ Steel and 10+ Planks with positive Bread/Water.', prereqIds: [11] },
  { id: 14, code: 'D4', arc: 'D', title: 'Mind Sanctuary Resonance', description: 'Visit all 3 alcoves in Robot’s Mind after Era 3.', prereqIds: [11] },
  { id: 15, code: 'D5', arc: 'D', title: 'Self-Sustaining Charter', description: 'Reach 12+ Colonizers, 1 Manor, 3 Solar Arrays, 0 depleted nodes.', prereqIds: [12, 13, 14] },
];


export const TECH_TREE_NODES: TechNodeDef[] = [
  { id: 'tech_a1', title: 'Radio & First Cartography', arc: 'A', description: 'Establish baseline colony telemetry and basic harvesting.', missionId: 1, prereqs: [], era: 1, col: 0, row: 1 },
  { id: 'tech_a2', title: 'Storage Hub Logistics', arc: 'A', description: 'Enable multi-crate resource storage and hauler dispatch.', missionId: 2, prereqs: ['tech_a1'], era: 1, col: 1, row: 0 },
  { id: 'tech_a3', title: 'Forester Canopy Loop', arc: 'A', description: 'Unlock sustainable tree regrow and forester lodge ops.', missionId: 3, prereqs: ['tech_a1'], era: 1, col: 1, row: 2 },
  { id: 'tech_b1', title: 'Duplex Architecture', arc: 'B', description: 'Enable side-by-side shelter merging into 5-pop Duplexes.', missionId: 4, prereqs: ['tech_a2'], era: 2, col: 2, row: 0 },
  { id: 'tech_b2', title: 'Manor Estate Planning', arc: 'B', description: 'Enable 2×2 shelter merging into 12-pop Colony Manors.', missionId: 5, prereqs: ['tech_b1'], era: 2, col: 3, row: 0 },
  { id: 'tech_b3', title: 'Civic Promenade', arc: 'B', description: 'Unlock paved Sidewalks and Colony Lantern infrastructure.', missionId: 6, prereqs: ['tech_b1'], era: 2, col: 3, row: 1 },
  { id: 'tech_c1', title: 'Grain-to-Hearth Chain', arc: 'C', description: 'Unlock Farm Plot, Water Well, Mill, and Bakery production.', missionId: 7, prereqs: ['tech_a2'], era: 2, col: 2, row: 2 },
  { id: 'tech_c2', title: 'Solar Array Grid', arc: 'C', description: 'Harness daytime photovoltaic solar power generation.', missionId: 8, prereqs: ['tech_b2', 'tech_c1'], era: 3, col: 4, row: 1 },
  { id: 'tech_c3', title: 'Metallurgical Smelting', arc: 'C', description: 'Smelt raw iron and wood into high-strength Steel Alloys.', missionId: 9, prereqs: ['tech_c1'], era: 3, col: 3, row: 2 },
  { id: 'tech_c4', title: 'Steel Frame Foundry', arc: 'C', description: 'Produce Structural Frames for Quantum Cube stabilization.', missionId: 10, prereqs: ['tech_c2', 'tech_c3'], era: 3, col: 5, row: 1 },
  { id: 'tech_d1', title: 'Quantum Cube Stabilization', arc: 'D', description: 'Stabilize the 9×9×6 Quantum Cube sub-space workshop.', missionId: 11, prereqs: ['tech_c4'], era: 4, col: 6, row: 1 },
  { id: 'tech_d2', title: 'Sub-Space QC Automation', arc: 'D', description: 'Automate high-yield Quantum Cube recipe crafting.', missionId: 12, prereqs: ['tech_d1'], era: 4, col: 7, row: 0 },
  { id: 'tech_d3', title: 'Twin-Alloy Logistics', arc: 'D', description: 'Optimize dual steel-plank supply lines under active upkeep.', missionId: 13, prereqs: ['tech_d1'], era: 4, col: 7, row: 1 },
  { id: 'tech_d4', title: 'Mind Sanctuary Resonance', arc: 'D', description: 'Align all 3 alcoves in Robot’s Mind chamber.', missionId: 14, prereqs: ['tech_d1'], era: 4, col: 7, row: 2 },
  { id: 'tech_d5', title: 'Self-Sustaining Colony Charter', arc: 'D', description: 'Achieve fully autonomous long-term colony status.', missionId: 15, prereqs: ['tech_d2', 'tech_d3', 'tech_d4'], era: 4, col: 8, row: 1 },
];
