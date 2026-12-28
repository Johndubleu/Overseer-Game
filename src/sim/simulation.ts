import {
  BASE_HARVEST_DURATION,
  BUILDING_DEFS,
  FORESTER_REGROW_SECONDS,
  MISSION_DEFS,
  PASSIVE_REGROW_SECONDS,
  ROBOT_UPGRADE_DEFS,
  RECIPES,
  TECH_TREE_NODES,
  UPKEEP_CYCLE_SECONDS,
  type ResourceKey,
} from '../data/defs';
import {
  getMechanicalPower,
  getShelterCapacity,
  getSolarPanelCount,
  recomputeShelterMerges,
  type Colonizer,
  type GameState,
  type ResourceNode,
} from '../state/gameState';

export function moveToward(
  entity: { x: number; z: number },
  tx: number,
  tz: number,
  speed: number,
  dt: number
): boolean {
  const dx = tx - entity.x;
  const dz = tz - entity.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= 0.65) {
    entity.x = tx;
    entity.z = tz;
    return true;
  }
  const step = Math.min(dist, speed * dt);
  entity.x += (dx / dist) * step;
  entity.z += (dz / dist) * step;
  return false;
}

function depositCarry(state: GameState, c: Colonizer): void {
  if (!c.carry) return;
  const { kind, amount } = c.carry;
  state.inventory[kind] = (state.inventory[kind] ?? 0) + amount;
  if (kind === 'wood' || kind === 'stone' || kind === 'iron') {
    state.totalHarvestedCore += amount;
  }
  c.carry = null;
}

function findNearestNode(
  state: GameState,
  kind: ResourceNode['kind'],
  x: number,
  z: number
): ResourceNode | null {
  let best: ResourceNode | null = null;
  let bestDist = Infinity;
  for (const n of state.resourceNodes) {
    if (n.kind !== kind || n.remaining <= 0) continue;
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

function updateTreeAndNodeRegrowth(state: GameState, dt: number): void {
  // Forester-driven regrowth: only regrow if Lodge exists AND has forester
  const hasForesterLodge = state.buildings.some((b) => b.kind === 'forester_lodge' && b.complete);
  const hasForesterWorker = state.colonizers.some((c) => c.job === 'forester');
  
  // Decoupled regrowth for stone/iron (passive)
  const isTree = (n: ResourceNode) => n.kind === 'tree';

  for (const n of state.resourceNodes) {
    if (n.remaining > 0) {
      n.regrowProgress = 1;
      continue;
    }
    
    // Check if it should regrow based on gate
    if (isTree(n) && (!hasForesterLodge || !hasForesterWorker)) {
        continue;
    }
    
    const baseSec = n.kind === 'tree' ? PASSIVE_REGROW_SECONDS : FORESTER_REGROW_SECONDS * 2.5;
    const rateMultiplier = 2.6;
    n.regrowProgress = Math.min(1, n.regrowProgress + (dt * rateMultiplier) / baseSec);
    if (n.regrowProgress >= 1) {
      n.remaining = n.maxRemaining;
      n.depletedAt = null;
    }
  }
}

function getRobotMultiplier(state: GameState, key: 'miningSpeed' | 'movementSpeed' | 'carryCapacity' | 'batteryEfficiency'): number {
  const level = Math.min(3, Math.max(0, Number(state.robotUpgrades?.[key] ?? 0) || 0));
  if (level === 0) return 1;
  const def = ROBOT_UPGRADE_DEFS.find((upgrade) => upgrade.key === key);
  return def?.tiers[level - 1]?.multiplier ?? 1;
}

export function selectHighestPriorityRole(
  colonist: Colonizer,
  available: Record<'Mine' | 'Farm' | 'Haul' | 'Build' | 'Craft', boolean>
): 'Mine' | 'Farm' | 'Haul' | 'Build' | 'Craft' | null {
  const priorities = colonist.jobPriorities;
  for (const priority of [1, 2, 3, 4] as const) {
    for (const role of ['Mine', 'Farm', 'Haul', 'Build', 'Craft'] as const) {
      if (priorities?.[role] === priority && available[role]) return role;
    }
  }
  return null;
}

function runColonizerAI(state: GameState, c: Colonizer, dt: number): void {
  const speed = 6.2 * getRobotMultiplier(state, 'movementSpeed');

  const pending = state.buildings.find((b) => !b.complete);
  const mineNode = findNearestNode(state, 'tree', c.x, c.z)
    ?? findNearestNode(state, 'stone', c.x, c.z)
    ?? findNearestNode(state, 'iron', c.x, c.z);
  const role = selectHighestPriorityRole(c, {
    Mine: Boolean(mineNode),
    Farm: true,
    Haul: false,
    Build: Boolean(pending) && c.job === 'builder',
    Craft: c.job === 'smelter' || c.job === 'miller' || c.job === 'baker',
  });
  if (role === 'Build' && pending) {
    if (moveToward(c, pending.x, pending.z, speed, dt)) {
      // Build progression: dt / total build time
      const buildTime = pending.buildTime ?? 10;
      pending.progress = Math.min(1, pending.progress + dt / buildTime);
      c.status = `Building ${BUILDING_DEFS[pending.kind].label} (${Math.round(pending.progress * 100)}%)`;
      if (pending.progress >= 1) {
        pending.progress = 1;

        pending.complete = true;
        recomputeShelterMerges(state);
      }
    }
    return;
  }

  if (c.carry) {
    if (moveToward(c, 0, 0, speed, dt)) {
      depositCarry(state, c);
      c.status = 'Deposited at Beacon';
    } else {
      c.status = `Hauling ${c.carry.kind}`;
    }
    return;
  }

  c.actionTimer += dt;
  if (role === 'Mine') {
    const kind = c.job === 'woodcutter' ? 'tree' : 'stone';
    const node = findNearestNode(state, kind, c.x, c.z) ?? findNearestNode(state, 'iron', c.x, c.z);
    if (!node) {
      c.status = 'Waiting for regrowth';
      return;
    }
    if (moveToward(c, node.x, node.z, speed, dt)) {
      c.status = `Harvesting ${node.kind}`;
      if (c.actionTimer >= BASE_HARVEST_DURATION / getRobotMultiplier(state, 'miningSpeed')) {
        c.actionTimer = 0;
        const yieldAmt = Math.min(
          4 * getRobotMultiplier(state, 'carryCapacity'),
          node.remaining
        );
        node.remaining -= yieldAmt;
        if (node.remaining <= 0) node.depletedAt = state.simTime;
        const carryKind: ResourceKey = node.kind === 'tree' ? 'wood' : node.kind;
        c.carry = { kind: carryKind, amount: yieldAmt };
      }
    }
    return;
  }

  if (role === 'Craft' && c.job === 'smelter') {
    const alloy = RECIPES.steel_alloy;
    if (c.actionTimer >= alloy.durationSec) {
      c.actionTimer = 0;
      const canAlloy =
        state.mode === 'sandbox' ||
        ((state.inventory.iron ?? 0) >= (alloy.inputs.iron ?? 0) &&
          (state.inventory.wood ?? 0) >= (alloy.inputs.wood ?? 0));
      if (canAlloy) {
        if (state.mode !== 'sandbox') {
          state.inventory.iron -= alloy.inputs.iron ?? 0;
          state.inventory.wood -= alloy.inputs.wood ?? 0;
        }
        state.inventory.steel = (state.inventory.steel ?? 0) + (alloy.outputs.steel ?? 1);
        c.status = 'Smelted Steel';
      } else {
        c.status = 'Need Iron + Wood';
      }
    }
    return;
  }

  if (role === 'Farm' && c.job === 'farmer') {
    if (c.actionTimer >= 4) {
      c.actionTimer = 0;
      state.inventory.grain += 2;
      state.inventory.water += 1;
      c.status = 'Tending crops';
    }
    return;
  }

  if (role === 'Craft' && (c.job === 'miller' || c.job === 'baker')) {
    if (c.actionTimer >= 5) {
      c.actionTimer = 0;
      if (c.job === 'miller' && state.inventory.grain >= 2) {
        state.inventory.grain -= 2;
        state.inventory.flour += 2;
        c.status = 'Milling grain';
      } else if (c.job === 'baker' && state.inventory.flour >= 2 && state.inventory.water >= 1) {
        state.inventory.flour -= 2;
        state.inventory.water -= 1;
        state.inventory.bread += 2;
        c.status = 'Baking bread';
      }
    }
    return;
  }

  c.status = 'Patrolling logistics';
}

function runSolarAndPowerTick(state: GameState, dt: number): void {
  const dayPhase = 0.5 + 0.5 * Math.sin((state.simTime / 60) * Math.PI * 2);
  const outputFactor = 0.35 + 0.65 * dayPhase;
  state.solarPower = state.buildings
    .filter((b) => b.kind === 'solar_panel' && b.complete)
    .reduce((sum, b) => {
      const maxOutput = b.powerDeltaOverride ?? BUILDING_DEFS.solar_panel.powerDelta;
      return sum + Math.round(maxOutput * outputFactor);
    }, 0);
  state.mechanicalPower = getMechanicalPower(state);

  const netLoad = state.solarPower + state.mechanicalPower;
  const batteryEfficiency = getRobotMultiplier(state, 'batteryEfficiency');
  const chargeDelta = netLoad >= 0
    ? dt * 2.2 * batteryEfficiency
    : -dt * 1.4 / batteryEfficiency;
  state.batteryCharge = Math.min(100, Math.max(0, state.batteryCharge + chargeDelta));
}

function runUpkeepTick(state: GameState, dt: number): void {
  state.upkeepTimer += dt;
  if (state.upkeepTimer < UPKEEP_CYCLE_SECONDS) return;
  state.upkeepTimer -= UPKEEP_CYCLE_SECONDS;
  state.upkeepCyclesCompleted += 1;

  if (state.mode === 'sandbox') return;

  const discount = state.mergedGroups.reduce((acc, g) => Math.max(acc, g.upkeepDiscount), 0);
  const baseNeed = Math.max(1, Math.ceil(state.colonizers.length * 0.5 * (1 - discount)));
  state.inventory.bread = Math.max(0, state.inventory.bread - baseNeed);
  state.inventory.water = Math.max(0, state.inventory.water - baseNeed);
}

function evaluateMissions(state: GameState): void {
  const done = new Set(state.completedMissions);
  const hasPrereqs = (id: number) => {
    const def = MISSION_DEFS.find((m) => m.id === id);
    return def ? def.prereqIds.every((p) => done.has(p)) : true;
  };

  const countKind = (kind: string) => state.buildings.filter((b) => b.kind === kind && b.complete).length;
  const healthyTrees = state.resourceNodes.filter((n) => n.kind === 'tree' && n.remaining > 0).length;
  const depletedNodes = state.resourceNodes.filter((n) => n.remaining <= 0).length;
  const hasDuplexOrManor = state.mergedGroups.some((g) => g.tier === 'duplex' || g.tier === 'manor');
  const hasManor = state.mergedGroups.some((g) => g.tier === 'manor');
  const allAlcoves =
    state.visitedMindAlcoves.research &&
    state.visitedMindAlcoves.blueprints &&
    state.visitedMindAlcoves.armor;

  const checks: Array<[number, boolean]> = [
    [1, state.totalHarvestedCore >= 15],
    [2, countKind('storage') >= 2 && state.colonizers.length >= 2],
    [3, countKind('forester_lodge') >= 1 && healthyTrees >= 8],
    [4, hasDuplexOrManor],
    [5, hasManor],
    [6, countKind('sidewalk') >= 12 && countKind('lantern') >= 4],
    [
      7,
      countKind('farm') >= 1 &&
        countKind('well') >= 1 &&
        countKind('mill') >= 1 &&
        countKind('bakery') >= 1 &&
        state.inventory.bread >= 15,
    ],
    [8, getSolarPanelCount(state) >= 3],
    [9, state.inventory.steel >= 8],
    [10, state.inventory.steel >= 8 && state.inventory.frames >= 6],
    [11, countKind('quantum_cube') >= 1 && state.solarPower >= 24],
    [12, state.qcCyclesCompleted >= 20],
    [
      13,
      state.inventory.steel >= 10 &&
        state.inventory.planks >= 10 &&
        state.inventory.bread > 0 &&
        state.inventory.water > 0,
    ],
    [14, done.has(10) && allAlcoves],
    [
      15,
      state.colonizers.length >= 12 &&
        hasManor &&
        getSolarPanelCount(state) >= 3 &&
        depletedNodes === 0 &&
        getShelterCapacity(state) >= 16,
    ],
  ];

  for (const [id, ok] of checks) {
    if (ok && !done.has(id) && hasPrereqs(id)) {
      done.add(id);
      // Automatically unlock tech associated with this mission if any
      const tech = TECH_TREE_NODES.find((t: any) => t.missionId === id);
      if (tech && !state.unlockedTechs.includes(tech.id)) {
        state.unlockedTechs.push(tech.id);
      }
    }
  }
  state.completedMissions = Array.from(done).sort((a, b) => a - b);
}

export function stepSimulation(state: GameState, dt: number): void {
  const clampedDt = Math.min(0.25, Math.max(0, dt));
  state.simTime += clampedDt;

  updateTreeAndNodeRegrowth(state, clampedDt);
  runSolarAndPowerTick(state, clampedDt);

  for (const c of state.colonizers) {
    runColonizerAI(state, c, clampedDt);
  }

  runUpkeepTick(state, clampedDt);
  evaluateMissions(state);
}