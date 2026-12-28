# Tech Context

## Technologies
- **Language**: TypeScript
- **Bundler**: Vite
- **Engine**: Three.js
- **Dependencies**: Native browser APIs, Three.js

## Integration
- Save files are stored in `localStorage` under a key defined in `src/data/defs.ts` (currently `SAVE_KEY`).
- Simulation is decoupled from rendering but shares the same `GameState` object.