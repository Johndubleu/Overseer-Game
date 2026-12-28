# System Patterns

## Architecture
- **Language**: TypeScript
- **Framework**: Vite + Three.js
- **State Management**: Manual `GameState` object, persisted via `localStorage` (JSON serialization/deserialization).
- **Simulation**: Game loop in `main.ts` calls `stepSimulation` in `src/sim/simulation.ts` with a `dt` (delta time).
- **Rendering**: `src/render/scene.ts` manages the Three.js scene, camera, and visuals.

## Design Patterns
- **Component-based logic**: Entities (colonizers, buildings, nodes) are simple data objects modified by simulation functions.
- **Data-Driven**: Game definitions (buildings, recipes, missions) are imported from `src/data/defs.ts`.
- **Save Migration**: Currently uses a rudimentary `applySaveData` function that merges new data over old states.