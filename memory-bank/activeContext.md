# Active Context

## Status
- Step 3B (Era Overbuilding & Robot Chassis Upgrades) completed.
- Step 4 (Vitest Setup & Colonizer Job Priority Matrix) completed.
- Phase B Item 1 (ONI-Style Diagnostic Overlays) completed.
- Repo-scoped `.agents/environment.json` merged into `main`.

## Recent Changes
- Added `src/render/overlays.ts` implementing toggleable Frontier map overlays for **Power**, **Storage**, and **Morale** with 3D footprint pads, conduit/logistics links, comfort aura rings, and moving colonist markers.
- Added an emoji-free Diagnostic Overlays dock and state-signature-cached legend readout to `index.html` with keyboard shortcuts (`O` to cycle, `0` normal, `3` power, `4` storage, `5` morale).
- Added unit tests in `src/render/overlays.test.ts` covering power grid diagnostics, storage capacity/utilization, and colonist morale scoring.
