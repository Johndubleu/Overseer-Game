import './style.css';

import * as THREE from 'three';
import { TechTreeUI } from './ui/TechTree';
import { TECH_TREE_NODES } from './data/defs';
import { initScene, updateGhostPreview, updateVisuals, type SceneContext } from './render/scene';
import { stepSimulation } from './sim/simulation';
import { SFX } from './audio/sfx';
import { MindConsoles } from './ui/MindConsoles';
import { PriorityMatrix } from './ui/PriorityMatrix';
import {
  applySaveData,
  canAffordCost,
  createInitialState,
  getMechanicalPower,
  getShelterCapacity,
  getSolarPanelCount,
  gridToWorld,
  isQuantumGateMet,
  loadGameState,
  recomputeShelterMerges,
  saveGameState,
  snapToGrid,
  spendCost,
  type Building,
  type ColonizerJob,
  type GameState,
} from './state/gameState';
import {
  type ResourceKey,
  type BuildingKind,
  BUILDING_DEFS,
  GRID_SIZE,
  MISSION_DEFS,
  QUANTUM_CUBE_GATE,
} from './data/defs';

const EYE_HEIGHT = 1.7;
const GRAVITY = 28;
const JUMP_SPEED = 9.5;

const RESOURCE_ICONS: Record<ResourceKey, string> = {
  wood: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 2l4 6H9.5l3 5H3.5l3-5H4l4-6z"/><path d="M8 13v2.5"/></svg>',
  stone: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 12l2-7 5-2 3 4-1 5H3z"/></svg>',
  iron: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="10" height="8" rx="1.5"/><path d="M6 4v8M10 4v8"/></svg>',
  steel: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 1.5l5.5 3.2v6.6L8 14.5l-5.5-3.2V4.7L8 1.5z"/></svg>',
  planks: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 5h12M2 8.5h12M2 12h12"/></svg>',
  frames: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="2.5" width="11" height="11"/><path d="M2.5 2.5l11 11M13.5 2.5l-11 11"/></svg>',
  grain: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 14V3M8 6l3-2M8 9l-3-2M8 11l3-2"/></svg>',
  flour: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 13c0-4 2-7 4-9 2 2 4 5 4 9H4z"/></svg>',
  bread: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2.5 10c0-3.2 2.4-5 5.5-5s5.5 1.8 5.5 5v2.5h-11V10z"/></svg>',
  water: '<svg viewBox="0 0 16 16" class="w-3.5 h-3.5 inline shrink-0" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 2c3 4 5 6.4 5 8.8a5 5 0 01-10 0C3 8.4 5 6 8 2z"/></svg>',
};

const MISSION_HOWTO: Record<number, string> = {
  1: 'Assign woodcutter/miner or harvest trees, stone, and iron until 15+ total are deposited at the Beacon.',
  2: 'Press V for Top-Down, place 2 Storage Crates, and ensure 2+ Colonizers are active.',
  3: 'Build a Forester Lodge in Top-Down mode and keep 8+ Timber Trees un-depleted.',
  4: 'In Top-Down (V), snap 2 Shelters horizontally or vertically to form a Duplex (5 pop).',
  5: 'Arrange 4 Shelters (or 2 parallel Duplexes) in a 2×2 grid to merge into a Manor (12 pop).',
  6: 'Place 12 Sidewalk tiles and 4 Colony Lanterns connecting your core structures.',
  7: 'Build Farm, Well, Mill, and Bakery; assign farmer/miller/baker until Bread hits 15+.',
  8: 'Unlock Steel/Frames, then build 3 Solar Arrays for daytime power.',
  9: 'Assign a smelter colonizer (or craft alloy) until Steel reaches 8+.',
  10: 'Bank 8+ Steel and 6+ Frames to satisfy the Quantum Cube gate.',
  11: 'With the gate open, place the Quantum Cube and keep Solar power at 24W+.',
  12: 'Enter the Cube (E) and complete 20 automated QC cycles.',
  13: 'Hold 10+ Steel and 10+ Planks while keeping Bread and Water above 0.',
  14: 'After Mission 10, open Robot’s Mind (M) to resonate with all 3 alcoves.',
  15: 'Reach 12+ Colonizers, 1+ Manor, 3+ Solar Arrays, 16+ shelter cap, and 0 depleted nodes.',
};

function showFatalError(err: unknown): void {
  const msg = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
  let overlay = document.getElementById('overseer-fatal-error');
  if (!overlay) {
    overlay = document.createElement('pre');
    overlay.id = 'overseer-fatal-error';
    overlay.style.cssText =
      'position:fixed;inset:16px;z-index:9999;background:#1f0a0d;color:#fecaca;border:1px solid #ef4444;padding:16px;border-radius:8px;overflow:auto;font:12px/1.4 monospace;white-space:pre-wrap;';
    document.body.appendChild(overlay);
  }
  overlay.textContent = `Overseer Runtime Error:\n\n${msg}`;
}

function previewShelterMerge(
  state: GameState,
  kind: BuildingKind,
  gx: number,
  gz: number
): 'none' | 'duplex' | 'manor' {
  if (kind !== 'shelter') return 'none';
  const previewBuildings: Building[] = [
    ...state.buildings,
    {
      id: 'preview',
      kind: 'shelter',
      x: gridToWorld(gx),
      z: gridToWorld(gz),
      gx,
      gz,
      rotationY: 0,
      progress: 1,
      complete: true,
    },
  ];
  const sim: GameState = {
    ...state,
    buildings: previewBuildings,
    mergedGroups: [],
  };
  recomputeShelterMerges(sim);
  const hit = sim.mergedGroups.find((g) => g.cells.some((c) => c.gx === gx && c.gz === gz));
  return hit?.tier ?? 'none';
}

function canPlaceBuildingAt(state: GameState, kind: BuildingKind, gx: number, gz: number): boolean {
  const def = BUILDING_DEFS[kind];
  if (state.mode === 'survival') {
    if (def.requiresQuantumGate && !isQuantumGateMet(state)) return false;
    if (def.minSolarPanels && getSolarPanelCount(state) < def.minSolarPanels) return false;
    if (!canAffordCost(state, def.cost)) return false;
  }
  const occupied = state.buildings.some((b) => b.gx === gx && b.gz === gz);
  if (occupied) return false;
  const distFromBeacon = Math.hypot(gridToWorld(gx), gridToWorld(gz));
  return distFromBeacon >= 3.2;
}

export function bootOverseer(): void {
  const viewport = document.getElementById('viewport') ?? document.body;
  const ctx: SceneContext = initScene(viewport);
  let state: GameState = loadGameState('survival');
  state.camera.y = EYE_HEIGHT;
  state.camera.topDown = false;

  let verticalVel = 0;
  let selectedBuildingId: string | null = null;
  let decorationMode: 'none' | 'sidewalk' | 'lantern' = 'none';
  let hoverCell = { gx: 0, gz: 2, valid: true, mergeHint: 'none' as 'none' | 'duplex' | 'manor' };

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const keysHeld = new Set<string>();

  const el = (id: string) => document.getElementById(id);
  const mindConsoles = el('mind-console-modal') ? new MindConsoles(el('mind-console-modal')!) : null;
  const priorityMatrix = el('roster-list')
    ? new PriorityMatrix(el('roster-list')!, state, () => { saveGameState(state); SFX.quick(); })
    : null;

  function isModalOpen(): boolean {
    const startHidden = el('start-overlay')?.classList.contains('hidden') ?? true;
    const dashHidden = el('dashboard-modal')?.classList.contains('hidden') ?? true;
    const consoleHidden = el('mind-console-modal')?.classList.contains('hidden') ?? true;
    return !startHidden || !dashHidden || !consoleHidden;
  }

  function syncBuildPaletteVisibility(): void {
    const palette = el('build-palette');
    if (!palette) return;
    const show = state.zone === 'frontier' && state.camera.topDown;
    palette.classList.toggle('hidden', !show);
    if (!show) {
      state.selectedBuildTool = null;
      updateGhostPreview(ctx, null, hoverCell.gx, hoverCell.gz, 'none', false);
    }
  }

  function renderBuildPalette(): void {
    const palette = el('build-palette');
    if (!palette) return;
    syncBuildPaletteVisibility();
    const gateOpen = isQuantumGateMet(state);
    palette.innerHTML = '';

    (Object.keys(BUILDING_DEFS) as BuildingKind[]).forEach((kind) => {
      const def = BUILDING_DEFS[kind];
      const locked = state.mode === 'survival' && Boolean(def.requiresQuantumGate) && !gateOpen;
      const active = state.selectedBuildTool === kind;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = locked;
      btn.className = `px-2.5 py-1.5 rounded text-xs border transition ${
        active
          ? 'bg-cyan-500/30 border-cyan-300 text-white'
          : locked
            ? 'bg-slate-900/60 border-slate-700 text-slate-500 cursor-not-allowed'
            : 'bg-slate-800/80 border-slate-600 text-slate-100 hover:border-cyan-400'
      }`;
      btn.textContent = locked ? `${def.label} (Gate)` : def.label;
      btn.addEventListener('click', () => {
        state.selectedBuildTool = state.selectedBuildTool === kind ? null : kind;
        renderBuildPalette();
      });
      palette.appendChild(btn);
    });
  }

  function renderHud(): void {
    const inv = state.inventory;
    const hudInv = el('hud-inventory');
    if (hudInv) {
      const cols: Array<[string, ResourceKey, string]> = [
        ['WD', 'wood', 'text-emerald-300'],
        ['ST', 'stone', 'text-stone-300'],
        ['IR', 'iron', 'text-slate-200'],
        ['SL', 'steel', 'text-sky-300'],
        ['PL', 'planks', 'text-amber-300'],
        ['FR', 'frames', 'text-indigo-300'],
        ['BR', 'bread', 'text-yellow-300'],
        ['WA', 'water', 'text-cyan-300'],
      ];
      hudInv.innerHTML = `<table class="border-collapse text-[11px] leading-tight">
        <thead>
          <tr class="text-slate-400">
            ${cols.map(([code, key, cls]) => `<th class="px-1.5 py-0.5 font-medium ${cls}" title="${key}">${RESOURCE_ICONS[key]}<span class="ml-0.5">${code}</span></th>`).join('')}
          </tr>
        </thead>
        <tbody>
          <tr class="text-slate-100 font-semibold tabular-nums">
            ${cols.map(([, key]) => `<td class="px-1.5 py-0.5 text-center border-t border-slate-800">${Math.floor(inv[key])}</td>`).join('')}
          </tr>
        </tbody>
      </table>`;
    }

    const hudMeta = el('hud-meta');
    if (hudMeta) {
      const cap = getShelterCapacity(state);
      const solarCount = getSolarPanelCount(state);
      const gateText = isQuantumGateMet(state)
        ? 'QC OPEN'
        : `QC M10 + ${solarCount}/${QUANTUM_CUBE_GATE.minSolarPanels} S`;
      const decoText = decorationMode !== 'none' ? ` | Dec: ${decorationMode.toUpperCase()}` : '';
      const fullText = `${state.mode.toUpperCase()} | ${state.zone.toUpperCase()} | Pop ${state.colonizers.length}/${cap} | ${state.solarPower}W Sol · ${getMechanicalPower(state)}W Mech | ${gateText}${decoText}`;
      hudMeta.textContent = fullText;
      hudMeta.title = fullText;
    }

    const ghostBanner = el('ghost-preview-banner');
    if (ghostBanner) {
      if (state.selectedBuildTool && state.camera.topDown) {
        const def = BUILDING_DEFS[state.selectedBuildTool];
        const mergeLabel =
          hoverCell.mergeHint === 'manor'
            ? ' • Will merge: 2×2 Manor (12 Pop)'
            : hoverCell.mergeHint === 'duplex'
              ? ' • Will merge: Duplex (5 Pop)'
              : '';
        ghostBanner.textContent = `${def.label} @ (${hoverCell.gx}, ${hoverCell.gz}) — ${hoverCell.valid ? 'Ready' : 'Blocked'}${mergeLabel}`;
        ghostBanner.classList.remove('hidden');
      } else {
        ghostBanner.classList.add('hidden');
      }
    }

    const roster = el('roster-list');
    if (roster) {
      const activeEl = document.activeElement as HTMLElement | null;
      const isEditingRoster = !!(activeEl && roster.contains(activeEl) && activeEl.tagName === 'SELECT');

      if (!isEditingRoster) {
        roster.innerHTML = '';
        state.colonizers.forEach((c) => {
          const select = document.createElement('select');
          select.className = 'job-select bg-slate-800 text-cyan-300 rounded px-1';
          select.dataset.id = c.id;
          JOB_OPTIONS.forEach((job) => {
            const opt = document.createElement('option');
            opt.value = job;
            opt.textContent = job;
            opt.selected = c.job === job;
            select.appendChild(opt);
          });
          
          select.addEventListener('change', (e) => {
            const target = e.target as HTMLSelectElement;
            (window as unknown as Record<string, Function>).__overseerAssignJob(target.dataset.id!, target.value);
          });
          
          const wrapper = document.createElement('div');
          wrapper.className = 'flex items-center justify-between text-xs py-1 border-b border-slate-800';
          wrapper.innerHTML = `<span><b>${c.name}</b></span>`;
          wrapper.appendChild(select);
          roster.appendChild(wrapper);
        });
      }
    }

    // Tech Tree Tab
    if (techTree) {
      techTree.render(state.unlockedTechs, state.completedMissions);
    }


    // Overview tab stats
    const overviewStats = el('overview-stats');
    if (overviewStats) {
        overviewStats.innerHTML = `
           <div>Colonizers: ${state.colonizers.length} / ${getShelterCapacity(state)}</div>
           <div>Solar Power: ${state.solarPower}W</div>
           <div>Mech Power: ${getMechanicalPower(state)}W</div>
           <div>Active Structures: ${state.buildings.length}</div>
        `;
    }

    // Inventory tab breakdown
    const invList = el('inventory-list');
    if (invList) {
        invList.innerHTML = (Object.keys(state.inventory) as ResourceKey[]).map(k => `
           <div class="flex justify-between border-b border-slate-800 py-1">
             <span class="capitalize text-slate-400">${k}</span>
             <span class="text-cyan-300 font-mono">${Math.floor(state.inventory[k])}</span>
           </div>
        `).join('');
    }

    // Dashboard Robot Tab
    const robotViewStatus = el('robot-view-status');
    const robotPortrait = el('robot-portrait');
    if (robotViewStatus && robotPortrait) {
        if (state.completedMissions.includes(10)) {
            robotViewStatus.textContent = 'Overseer Chassis: Online & Resonating';
            robotPortrait.classList.remove('hidden');
        } else {
            robotViewStatus.textContent = 'Locked (Requires Mission 10)';
            robotPortrait.classList.add('hidden');
        }
    }


    const missions = el('missions-list');
    if (missions) {
      const done = new Set(state.completedMissions);
      missions.innerHTML = MISSION_DEFS.map((m) => {
        const ok = done.has(m.id);
        const howTo = MISSION_HOWTO[m.id] ?? m.description;
        return `<div class="text-xs p-2.5 rounded-lg border border-slate-800 bg-slate-950/40 mb-2">
          <div class="${ok ? 'text-emerald-300' : 'text-slate-200'} font-semibold mb-1">
            ${ok ? '✓' : '○'} ${m.code} — ${m.title}
          </div>
          <div class="text-[11px] text-slate-400 mb-1.5">${m.description}</div>
          <div class="text-[11px] text-cyan-200/80 italic">How to: ${howTo}</div>
        </div>`;
      }).join('');
    }

    const inspectCard = el('inspect-card');
    if (inspectCard) {
      if (!selectedBuildingId) {
        inspectCard.classList.add('hidden');
      } else {
        const b = state.buildings.find((item) => item.id === selectedBuildingId);
        if (!b) {
          inspectCard.classList.add('hidden');
        } else {
          const grp = state.mergedGroups.find((g) => g.buildingIds.includes(b.id));
          const def = BUILDING_DEFS[b.kind];
          inspectCard.classList.remove('hidden');
          
          const rotate = () => {
             b.rotationY += Math.PI / 2;
             saveGameState(state);
             renderHud();
          };
          const demolish = () => {
            if (confirm('Demolish this structure?')) {
               state.buildings = state.buildings.filter(x => x.id !== b.id);
               recomputeShelterMerges(state);
               saveGameState(state);
               selectedBuildingId = null;
               renderHud();
            }
          };

          const eraDef = def.eraOverbuild;
          const alreadyOverbuilt = (b.eraLevel ?? 1) > 1;
          const eraUnlocked = eraDef ? state.unlockedTechs.includes(eraDef.requiredTechId) : false;
          const overbuildAfforded = eraDef ? canAffordCost(state, eraDef.cost) : false;
          const canOverbuild = Boolean(eraDef && !alreadyOverbuilt && eraUnlocked && b.complete && overbuildAfforded);
          const overbuildStatus = alreadyOverbuilt
            ? `${b.overbuiltLabel ?? eraDef?.label ?? def.label} installed`
            : eraDef
              ? `Era ${eraDef.era}: ${eraDef.label} - ${Object.entries(eraDef.cost).map(([k, v]) => `${v} ${k}`).join(', ')}`
              : 'No Era upgrade';

          inspectCard.innerHTML = `<div class="text-xs space-y-1.5">
            <div class="font-semibold text-cyan-300">${b.overbuiltLabel ?? def.label}</div>
            <div class="text-[11px] text-slate-400">Pos: (${b.gx}, ${b.gz}) • ${b.complete ? 'Ready' : `${Math.round(b.progress * 100)}%`}</div>
            <div class="text-[11px] text-slate-400">Merge: ${grp ? `${grp.tier.toUpperCase()} (${grp.capacity} pop)` : 'Standalone'}</div>
            <div class="text-[11px] text-slate-400">Pwr: ${b.powerDeltaOverride ?? def.powerDelta}W</div>
            <div class="text-[10px] text-slate-400">${overbuildStatus}</div>
            <div class="flex flex-wrap gap-2 pt-1">
              ${eraDef && !alreadyOverbuilt ? `<button id="btn-overbuild" class="px-2 py-0.5 bg-cyan-800/70 hover:bg-cyan-700 rounded disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500" ${canOverbuild ? '' : 'disabled'}>Overbuild</button>` : ''}
              <button id="btn-rotate" class="px-2 py-0.5 bg-slate-700 hover:bg-slate-600 rounded">Rotate</button>
              <button id="btn-demolish" class="px-2 py-0.5 bg-red-900/60 hover:bg-red-800 rounded">Demolish</button>
            </div>
          </div>`;

          el('btn-overbuild')?.addEventListener('click', () => {
            if (!eraDef || alreadyOverbuilt || !eraUnlocked || !spendCost(state, eraDef.cost)) return;
            b.eraLevel = eraDef.era;
            b.overbuiltLabel = eraDef.label;
            b.powerDeltaOverride = eraDef.powerDelta;
            saveGameState(state);
            SFX.place();
            renderHud();
          });
          el('btn-rotate')?.addEventListener('click', rotate);
          el('btn-demolish')?.addEventListener('click', demolish);
        }
      }
    }
  }

  function placeHoveredBuilding(): void {
    const tool = state.selectedBuildTool;
    if (!tool || state.zone !== 'frontier') return;
    const { gx, gz, valid } = hoverCell;
    if (!valid) return;
    const def = BUILDING_DEFS[tool];
    if (state.mode === 'survival' && !spendCost(state, def.cost)) return;

  // Add buildTime property
  const b: Building = {
    id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind: tool,
    gx,
    gz,
    x: gridToWorld(gx),
    z: gridToWorld(gz),
    rotationY: 0,
    progress: state.mode === 'sandbox' ? 1 : 0,
    buildTime: state.mode === 'sandbox' ? 0 : (def.buildTimeSec ?? 10),
    complete: state.mode === 'sandbox',
  };
    state.buildings.push(b);
    recomputeShelterMerges(state);
    saveGameState(state);
    renderBuildPalette();
    renderHud();
  }

  function updateRayFromPointer(clientX: number, clientY: number): void {
    const rect = ctx.renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, ctx.camera);

    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(groundPlane, hit)) return;
    const gx = snapToGrid(hit.x);
    const gz = snapToGrid(hit.z);
    const tool = state.selectedBuildTool;
    const valid = tool ? canPlaceBuildingAt(state, tool, gx, gz) : true;
    const mergeHint = tool ? previewShelterMerge(state, tool, gx, gz) : 'none';
    hoverCell = { gx, gz, valid, mergeHint };
    updateGhostPreview(ctx, tool, gx, gz, mergeHint, valid);
  }

  // Pointer lock mouse look in first-person + raycast in Top-Down
  window.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === ctx.renderer.domElement && !state.camera.topDown && (state.zone === 'frontier' || state.zone === 'mind')) {
      const sensitivity = 0.0024;
      state.camera.yaw += e.movementX * sensitivity;
      state.camera.pitch = Math.max(
        -Math.PI / 2 + 0.08,
        Math.min(Math.PI / 2 - 0.08, state.camera.pitch - e.movementY * sensitivity)
      );
    }
  });

  ctx.renderer.domElement.addEventListener('pointermove', (e) => {
    if (state.zone === 'frontier' && state.camera.topDown) {
      updateRayFromPointer(e.clientX, e.clientY);
      renderHud();
    }
  });

  ctx.renderer.domElement.addEventListener('click', (e) => {
    if (isModalOpen()) return;
    if (state.zone !== 'frontier') return;

    if (state.camera.topDown) {
      updateRayFromPointer(e.clientX, e.clientY);
      if (state.selectedBuildTool) {
        placeHoveredBuilding();
        SFX.place();
        return;
      }
      const wx = gridToWorld(hoverCell.gx);
      const wz = gridToWorld(hoverCell.gz);
      const found = state.buildings.find((b) => Math.hypot(b.x - wx, b.z - wz) <= GRID_SIZE * 0.65);
      selectedBuildingId = found ? found.id : null;
      renderHud();
      return;
    }

    if (document.pointerLockElement !== ctx.renderer.domElement) {
      ctx.renderer.domElement.requestPointerLock?.();
      SFX.init();
    } else {
      // Manual Harvest logic + Crosshair
      const node = state.resourceNodes.find(n => n.remaining > 0 && Math.hypot(n.x - state.camera.x, n.z - state.camera.z) <= 6);
      
      const crosshair = el('crosshair');
      const harvestPrompt = el('harvest-prompt');
      if (crosshair && harvestPrompt) {
        // Clear on click if not a valid target?
        // Actually, the prompt should be updated constantly based on view, not just on click.
        // Let's ensure it stays clean.
      }

      if (node) {
        const yieldAmt = Math.min(4, node.remaining);
        node.remaining -= yieldAmt;
        if (node.remaining <= 0) node.depletedAt = state.simTime;
        state.inventory[node.kind === 'tree' ? 'wood' : node.kind] = (state.inventory[node.kind === 'tree' ? 'wood' : node.kind] ?? 0) + yieldAmt;
        state.totalHarvestedCore += yieldAmt;
        SFX.chop();
        renderHud();
      } else {
        SFX.clink();
      }
    }
  });

  // Dedicated function to update harvest UI to avoid stale state
  function updateHarvestUI() {
    const crosshair = el('crosshair');
    const harvestPrompt = el('harvest-prompt');
    if (!crosshair || !harvestPrompt) return;

    if (state.zone === 'frontier' && !state.camera.topDown && !isModalOpen()) {
        const node = state.resourceNodes.find(n => n.remaining > 0 && Math.hypot(n.x - state.camera.x, n.z - state.camera.z) <= 6);
        crosshair.classList.remove('hidden');
        if (node) {
            harvestPrompt.classList.remove('hidden');
            harvestPrompt.textContent = `[F] Harvest ${node.kind.charAt(0).toUpperCase() + node.kind.slice(1)}`;
            crosshair.classList.add('text-cyan-400');
        } else {
            harvestPrompt.classList.add('hidden');
            crosshair.classList.remove('text-cyan-400');
        }
    } else {
        crosshair.classList.add('hidden');
        harvestPrompt.classList.add('hidden');
    }
  }

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    keysHeld.add(code);

    if (code === 'KeyF' && document.pointerLockElement === ctx.renderer.domElement && !state.camera.topDown) {
       const node = state.resourceNodes.find(n => n.remaining > 0 && Math.hypot(n.x - state.camera.x, n.z - state.camera.z) <= 6);
       if (node) {
        const yieldAmt = Math.min(4, node.remaining);
        node.remaining -= yieldAmt;
        if (node.remaining <= 0) node.depletedAt = state.simTime;
        state.inventory[node.kind === 'tree' ? 'wood' : node.kind] = (state.inventory[node.kind === 'tree' ? 'wood' : node.kind] ?? 0) + yieldAmt;
        state.totalHarvestedCore += yieldAmt;
        SFX.chop();
        renderHud();
      } else {
        SFX.clink();
      }
    }

    if (code === 'Space' && !isModalOpen() && state.zone === 'frontier' && !state.camera.topDown) {
      e.preventDefault();
      if (state.camera.y <= EYE_HEIGHT + 0.05 && verticalVel <= 0) {
        verticalVel = JUMP_SPEED;
      }
    } else if (code === 'KeyV' && state.zone === 'frontier') {
      state.camera.topDown = !state.camera.topDown;
      if (state.camera.topDown) {
        document.exitPointerLock?.();
        state.camera.y = 42;
      } else {
        state.camera.y = EYE_HEIGHT;
        verticalVel = 0;
        state.selectedBuildTool = null;
      }
      renderBuildPalette();
      renderHud();
    } else if (code === 'KeyC' && state.zone === 'mind') {
      document.exitPointerLock?.();
      mindConsoles?.open(state, () => mindConsoles.close(), () => {
        saveGameState(state);
        renderHud();
        SFX.ding();
      });
      SFX.quick();
    } else if (code === 'KeyM') {
      document.exitPointerLock?.();
      state.zone = state.zone === 'mind' ? 'frontier' : 'mind';
      SFX.shuttle();
      if (state.zone === 'mind') {
        state.visitedMindAlcoves.research = true;
        state.visitedMindAlcoves.blueprints = true;
        state.visitedMindAlcoves.armor = true;
        SFX.updateQcHum(true);
      } else {
        SFX.updateQcHum(false);
      }
      renderBuildPalette();
      renderHud();
    } else if (code === 'KeyE') {
      const hasCube = state.buildings.some((b) => b.kind === 'quantum_cube' && b.complete);
      const distToCube = hasCube ? Math.hypot(
        state.buildings.find(b => b.kind === 'quantum_cube' && b.complete)!.x - state.camera.x,
        state.buildings.find(b => b.kind === 'quantum_cube' && b.complete)!.z - state.camera.z
      ) : Infinity;

      if (state.zone === 'cube') {
        state.zone = 'frontier';
        SFX.updateQcHum(false);
      } else if ((hasCube && distToCube <= 8) || state.mode === 'sandbox') {
        document.exitPointerLock?.();
        state.zone = 'cube';
        SFX.updateQcHum(true);
      }
      SFX.shuttle();
      renderBuildPalette();
      renderHud();
    } else if (code === 'Digit1') {
      decorationMode = decorationMode === 'sidewalk' ? 'none' : 'sidewalk';
      renderHud();
    } else if (code === 'Digit2') {
      decorationMode = decorationMode === 'lantern' ? 'none' : 'lantern';
      renderHud();
    } else if (code === 'KeyB' && decorationMode !== 'none' && document.pointerLockElement === ctx.renderer.domElement && !state.camera.topDown) {
      const dir = new THREE.Vector3(0, 0, -1);
      dir.applyQuaternion(ctx.camera.quaternion);
      const pos = new THREE.Vector3().copy(ctx.camera.position).add(dir.multiplyScalar(6));
      const gx = snapToGrid(pos.x);
      const gz = snapToGrid(pos.z);
      if (canPlaceBuildingAt(state, decorationMode, gx, gz)) {
        const def = BUILDING_DEFS[decorationMode];
        if (state.mode === 'sandbox' || spendCost(state, def.cost)) {
          state.buildings.push({
            id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: decorationMode,
            gx, gz, x: gridToWorld(gx), z: gridToWorld(gz),
            rotationY: 0, progress: 1, complete: true,
          });
          SFX.place();
          saveGameState(state);
          renderHud();
        }
      }
    } else if (code === 'Tab') {
      if (el('start-overlay')?.classList.contains('hidden')) {
        e.preventDefault();
        document.exitPointerLock?.();
        el('dashboard-modal')?.classList.toggle('hidden');
        renderHud();
      }
    }
  });

  window.addEventListener('keyup', (e) => keysHeld.delete(e.code));

  function enterFrontier(mode: 'survival' | 'sandbox'): void {
    state = createInitialState(mode);
    state.camera.y = EYE_HEIGHT;
    state.camera.topDown = false;
    verticalVel = 0;
    el('start-overlay')?.classList.add('hidden');
    renderBuildPalette();
    renderHud();
    ctx.renderer.domElement.requestPointerLock?.();
  }

  el('start-survival')?.addEventListener('click', () => enterFrontier('survival'));
  el('start-sandbox')?.addEventListener('click', () => enterFrontier('sandbox'));

  el('export-save')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'overseer-save.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  el('import-save-input')?.addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const importError = el('import-error');
    try {
      const raw = JSON.parse(await file.text());
      applySaveData(state, raw);
      saveGameState(state);
      renderBuildPalette();
      renderHud();
      if (importError) importError.textContent = '';
      (e.target as HTMLInputElement).value = '';
    } catch {
      if (importError) importError.textContent = 'Invalid save file.';
    }
  });

  (window as unknown as Record<string, unknown>).__overseerAssignJob = (id: string, job: ColonizerJob) => {
    const c = state.colonizers.find((item) => item.id === id);
    if (c) {
      c.job = job;
      saveGameState(state);
      renderHud();
      SFX.quick();
    }
  };

  (window as unknown as Record<string, unknown>).__overseerUnlockTech = (id: string) => {
    const node = TECH_TREE_NODES.find(n => n.id === id);
    if (!node) return;
    
    // Verify prerequisite tech and mission completion
    const hasPrereqs = node.prereqs.every(p => state.unlockedTechs.includes(p));
    const hasMission = state.completedMissions.includes(node.missionId);
    const alreadyUnlocked = state.unlockedTechs.includes(id);
    
    if (hasPrereqs && hasMission && !alreadyUnlocked) {
      state.unlockedTechs.push(id);
      saveGameState(state);
      renderHud();
      SFX.ding();
    }
  };

  el('recruit-colonizer')?.addEventListener('click', () => {
    const status = getRecruitStatus();
    if (!status.disabled) {
      state.inventory.bread -= 5;
      state.inventory.water -= 5;
      state.colonizers.push({
        id: `c${Date.now()}`,
        name: 'Newcomer',
        job: 'hauler',
        priority: 3,
        x: 0,
        z: 0,
        carry: null,
        actionTimer: 0,
        status: 'Idle',
      });
      saveGameState(state);
      renderHud();
    }
    updateRecruitButtonUI();

  });

  function updateRecruitButtonUI() {
    const recruitBtn = el('recruit-colonizer') as HTMLButtonElement | null;
    if (recruitBtn) {
      const status = getRecruitStatus();
      recruitBtn.disabled = status.disabled;
      recruitBtn.textContent = status.message;
      recruitBtn.title = status.disabled ? status.message : 'Click to recruit a new colonizer';
    }
  }

  // Initial recruit button update
  (function initRecruitUI() {
    updateRecruitButtonUI();
  })();


  // Recruit feedback helper
  function getRecruitStatus(): { disabled: boolean; message: string } {
    const shelterCap = getShelterCapacity(state);
    const canAfford = state.inventory.bread >= 5 && state.inventory.water >= 5;
    if (state.colonizers.length >= shelterCap) {
      return { disabled: true, message: `Need Shelter Cap (${state.colonizers.length}/${shelterCap})` };
    }
    if (!canAfford) {
      return { disabled: true, message: 'Need 5 Bread & 5 Water' };
    }
    return { disabled: false, message: 'Recruit (+1 Pop)' };
  }

  // Tab logic
  const tabs = ['overview', 'inventory', 'tech', 'colony', 'robot'];
  tabs.forEach(t => {
    el(`tab-${t}`)?.addEventListener('click', () => {
      tabs.forEach(tab => {
        el(`content-${tab}`)?.classList.add('hidden');
        el(`tab-${tab}`)?.classList.remove('text-cyan-300', 'border-b-2', 'border-cyan-500');
        el(`tab-${tab}`)?.classList.add('text-slate-400');
      });
      el(`content-${t}`)?.classList.remove('hidden');
      el(`tab-${t}`)?.classList.remove('text-slate-400');
      el(`tab-${t}`)?.classList.add('text-cyan-300', 'border-b-2', 'border-cyan-500');
    });
  });
  // Initialize Tech Tree
  const techTreeContainer = el('content-tech');
  const techTree = techTreeContainer ? new TechTreeUI(techTreeContainer, (id) => {
      (window as unknown as Record<string, Function>).__overseerUnlockTech(id);
  }) : null;


  window.addEventListener('resize', () => {
    const w = Math.max(1, viewport.clientWidth);
    const h = Math.max(1, viewport.clientHeight);
    ctx.camera.aspect = w / h;
    ctx.camera.updateProjectionMatrix();
    ctx.renderer.setSize(w, h);
  });

  renderBuildPalette();
  renderHud();

  let lastTime = performance.now();
  let hudAccum = 0;

  function loop(now: number): void {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    const moveSpeed = (keysHeld.has('ShiftLeft') ? 18 : 10) * dt;
    const forward = (keysHeld.has('KeyW') ? 1 : 0) - (keysHeld.has('KeyS') ? 1 : 0);
    const strafe = (keysHeld.has('KeyD') ? 1 : 0) - (keysHeld.has('KeyA') ? 1 : 0);
    if (state.zone === 'frontier' || state.zone === 'mind') {
      if (forward !== 0 || strafe !== 0) {
        if (state.camera.topDown) {
          state.camera.x += strafe * moveSpeed * 1.6;
          state.camera.z -= forward * moveSpeed * 1.6;
        } else {
          const sinY = Math.sin(state.camera.yaw);
          const cosY = Math.cos(state.camera.yaw);
          state.camera.x += (sinY * forward + cosY * strafe) * moveSpeed;
          state.camera.z -= (cosY * forward - sinY * strafe) * moveSpeed;
          
          // Clamp Mind Palace movement
          if (state.zone === 'mind') {
             const radius = 17;
             const dist = Math.hypot(state.camera.x, state.camera.z);
             if (dist > radius) {
                const angle = Math.atan2(state.camera.z, state.camera.x);
                state.camera.x = Math.cos(angle) * radius;
                state.camera.z = Math.sin(angle) * radius;
             }
          }
        }
      }

      if (!state.camera.topDown) {
        verticalVel -= GRAVITY * dt;
        state.camera.y += verticalVel * dt;
        if (state.camera.y <= EYE_HEIGHT) {
          state.camera.y = EYE_HEIGHT;
          verticalVel = 0;
        }
      }
    }

    stepSimulation(state, dt);
    updateVisuals(ctx, state, dt);

    hudAccum += dt;
    if (hudAccum >= 0.25) {
      hudAccum = 0;
      renderHud();
      updateRecruitButtonUI();
      updateHarvestUI();
    }
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

window.addEventListener('error', (e) => showFatalError(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => showFatalError(e.reason));

try {
  bootOverseer();
} catch (err) {
  showFatalError(err);
}