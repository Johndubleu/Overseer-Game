# Overseer — Master Handoff & Specification Document

Last Updated: December 27, 2026

---

## 1. Project Overview & Tech Stack
- **Title:** Overseer
- **Genre:** Stylized 3D sci-fi/industrial colony-management survival & automation game.
- **Stack:** Vite + TypeScript + Three.js, Tailwind CSS CDN, procedural canvas textures, and Web Audio synth SFX (zero external assets).
- **Simultaneous Zones (all loaded):**
  1. **Frontier (Surface):** Main colony build area, resource nodes, colonizers, Beacon, day/solar cycle.
  2. **Robot's Mind (`M`):** Diegetic control hub & Tech Tree chamber with 3 alcoves (Research, Blueprints, Armor).
  3. **Quantum Cube Interior (`E`):** `9×9×6` pocket-dimension workshop/automation room.
- **Game Modes:**
  - **Survival:** Resource costs, upkeep, power/era gating, Quantum Cube locked behind Era 3 / Mission 10 thresholds.
  - **Sandbox:** Free building, gate bypass enabled.

---

## 2. Locked Contracts & Core Mechanics
Do not break these invariants without explicitly updating this file:
- **Grid:** `GRID_SIZE = 4`.
- **Shelter Merging (Top-Down snap):**
  - `1×2` adjacent Shelters → **Duplex** (`5` pop capacity).
  - `2×2` block (4 Shelters or 2 parallel Duplexes) → **Manor** (`12` pop capacity, upkeep discount).
- **Quantum Cube Progression Gate (Survival):** Requires Mission 10 completion plus Solar panel/power and Steel/Frame thresholds.
- **Primary Terminology:** Human workers are called **colonizers**.
- **Build Verification Contract:** Always finish multi-file work with:
  ```bash
  npx tsc --noEmit && npm run build

- **Dashboard (Pass B):** Implemented dynamic tabbed interface (Overview, Inventory, Research, Colony, Robot View).
- **Tech Tree (Pass B):** Added strict prerequisite gating (mission-based) to research nodes.
- **Robot Exterior (Pass B):** Added gated robot telemetry visualization upon Mission 10 completion.
- **Pass 1 Fixes:** 
  - Increased building scale for better readability.
  - Enabled Mind Palace navigation (WASD/Drag look) within chamber boundaries.
  - Restricted tree regrowth to Forester Lodge + forester activity.
  - Implemented building scaffolding and builder colonizer task logic.
  - Improved recruit feedback and modal layering for harvesting.


- [x] Building scale preserved in updateVisuals().
- [x] Mind Palace navigation (WASD/Mouse-look) enabled with boundary clamping.
- [x] Forester/Tree regrowth gated; stone/iron regrowth decoupled.
- [x] Inventory tab displays resource icons and live data.
- [x] Research Tree grouped by arcs A-D with visual hierarchy and gating.
- [x] Recruit button UI updated with `getRecruitStatus()` in `renderHud()`.
- [x] Crosshair/Harvest UI improved; Dashboard z-index fix implemented.

---

## 3. Playtest Updates & Changes (Pass A)
- **Zone Isolation:** Frontier/Mind/Cube groups now properly toggle visibility to prevent distance clipping/bleeding.
- **Visuals:** Buildings scaled up and given unique procedural silhouettes.
- **HUD:** 
  - Added centered crosshair for FP Frontier exploration.
  - Added contextual resource harvest prompt ("[F] Harvest ...").
  - Recruit button now provides dynamic feedback on blocks (Shelter cap, Resource costs).
- **Pass A Fixes (Dec 27, 2026):**
  - **Colonizer Job Fix:** Replaced inline `onchange` handlers with robust DOM listeners to ensure `c.job` updates properly in state.
  - **Shelter Pop Cap:** Triggered `recomputeShelterMerges()` upon completion and added build progress indicators to UI.
  - **Building Proportions:** Reset footprints to 1.0; increased vertical height for better visual hierarchy and readability.

## 4. Visual Polish (Task B)
- **Frontier:** Added procedural horizon ring. Softened lighting/shadows. Refined ground texture (warmer, dirt variation).
- **Buildings:** Added emissive windows and structural trim.

## 5. Playtest Fixes (Task C - Dec 27, 2026)
- **Colonizer Job Fix:** Replaced inline `onchange` listeners with delegated event handling in the HUD to prevent UI clobbering and ensure consistent state updates.
- **Building Height:** Increased vertical scale multiplier to 1.75 to improve building presence while preserving structural detailing.

- **Dropdown Persistence:** Fixed colony management dropdowns by detaching inline reconstruction during re-render, ensuring selection focus is preserved.
- **Building Proportions:** Standardized building vertical scale to 1.75x across creation and simulation updates.

- **Building Height Tuning:** Reduced vertical scale from 2.2 to 1.45.
- **Quantum Cube Entry:** Restricted entry to proximity (<= 8m) of a completed Quantum Cube building.
- **Research Tree:** Hidden "Requires Mission X" labels for unlocked tech; nodes now correctly highlight green when requirements met.

## 6. Active Defects
- **Building Height Tuning:** Increased `baseHeight` from 1.75 to 2.2 for standard buildings.
- **Eye Level:** Lowered `EYE_HEIGHT` from 2.0 to 1.7.

- None.

---

---

