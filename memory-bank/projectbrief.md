# Project Brief

Overseer is a top-down/first-person hybrid colonization game built with TypeScript, Three.js, and Vite. Players manage a colony on a resource-rich frontier, balancing survival, technology research, and automated production. The project includes a robust state management system using localStorage for save/load, a simulation engine for AI and resource management, and a rendering engine powered by Three.js.

The game features survival and sandbox modes, where players build structures, assign jobs to colonizers, and aim to open a "Quantum Cube" gate to progress further in the game.

## Target Features
1. **Advanced AI Colonizer Pathfinding**: Currently using a simplified moveToward logic. Needs an A* or similar pathfinding to avoid obstacles.
2. **Dynamic Weather System**: Introduce weather events that affect solar power and colonizer harvest rates.
3. **Tech Tree Expansion**: Add deeper branching tiers to the current tech tree (data/defs.ts structure).
4. **Enhanced Save Data Persistence**: Improve save file robustness to handle game updates without breaking existing save states (schema migration/versioning).

## Art & HUD Direction
- **Visual Progression**: 
  - **Early Game (Era 1)**: Warm, scrappy survival visuals (weathered lander, orange/tan tents, wood framing, dirt paths).
  - **Mid-to-Late Game (Era 3–4)**: Clean white/metallic domes, glass greenhouses, paved roads, wind/solar farms, orbital launchpad.
- **HUD Requirements**:
  - Top: Resource bar.
  - Top-Right: Objectives.
  - Bottom-Left: Minimap.
  - Bottom-Center: Build bar.
  - Bottom-Right: Unit inspector.
  - Style: Clean, emoji-free.