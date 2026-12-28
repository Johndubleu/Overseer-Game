import { type GameState, gridToWorld, snapToGrid } from '../state/gameState';

interface PathNode {
  gx: number;
  gz: number;
  g: number;
  h: number;
  f: number;
  parent: PathNode | null;
}

export function findPath(
  state: GameState,
  startX: number,
  startZ: number,
  targetX: number,
  targetZ: number
): { x: number; z: number }[] | null {
  const startGx = snapToGrid(startX);
  const startGz = snapToGrid(startZ);
  const targetGx = snapToGrid(targetX);
  const targetGz = snapToGrid(targetZ);

  // Simple heuristic for now: blocked tiles are buildings
  const isBlocked = (gx: number, gz: number) => {
    return state.buildings.some((b) => b.complete && b.gx === gx && b.gz === gz);
  };

  const openSet: PathNode[] = [];
  const closedSet = new Set<string>();

  const startNode: PathNode = {
    gx: startGx,
    gz: startGz,
    g: 0,
    h: Math.abs(startGx - targetGx) + Math.abs(startGz - targetGz),
    f: 0,
    parent: null,
  };
  startNode.f = startNode.g + startNode.h;
  openSet.push(startNode);

  let iterations = 0;
  while (openSet.length > 0 && iterations < 500) {
    iterations++;
    openSet.sort((a, b) => a.f - b.f);
    const current = openSet.shift()!;

    if (current.gx === targetGx && current.gz === targetGz) {
      const path: { x: number; z: number }[] = [];
      let temp: PathNode | null = current;
      while (temp) {
        path.unshift({ x: gridToWorld(temp.gx), z: gridToWorld(temp.gz) });
        temp = temp.parent;
      }
      return path;
    }

    closedSet.add(`${current.gx},${current.gz}`);

    const neighbors = [
      { gx: current.gx + 1, gz: current.gz },
      { gx: current.gx - 1, gz: current.gz },
      { gx: current.gx, gz: current.gz + 1 },
      { gx: current.gx, gz: current.gz - 1 },
    ];

    for (const n of neighbors) {
      if (closedSet.has(`${n.gx},${n.gz}`)) continue;
      if (isBlocked(n.gx, n.gz)) continue;

      const g = current.g + 1;
      const h = Math.abs(n.gx - targetGx) + Math.abs(n.gz - targetGz);
      const f = g + h;

      const existing = openSet.find((node) => node.gx === n.gx && node.gz === n.gz);
      if (!existing || g < existing.g) {
        if (existing) {
          existing.g = g;
          existing.f = f;
          existing.parent = current;
        } else {
          openSet.push({ gx: n.gx, gz: n.gz, g, h, f, parent: current });
        }
      }
    }
  }

  return null;
}
