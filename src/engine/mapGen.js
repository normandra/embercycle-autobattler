import { createRng } from './rng.js';

/**
 * Generates a 15-floor, 3-lane Spire Map grouped into 3 Acts (5 floors each).
 * Floors 5, 10, 15 are Act Bosses.
 * Act 1 guarantees a Shop by Floor 3 and a Campfire on Floor 4.
 */
export function generateSpireMap(seed) {
  const rng = createRng(seed ^ 0x9E3779B9);
  const floors = [];

  for (let floor = 1; floor <= 15; floor += 1) {
    const act = floor <= 5 ? 1 : floor <= 10 ? 2 : 3;
    const isBossFloor = floor === 5 || floor === 10 || floor === 15;

    if (isBossFloor) {
      floors.push([
        {
          id: `f${floor}_boss`,
          floor,
          act,
          lane: 1,
          type: 'boss',
          next: [],
          visited: false,
        },
      ]);
      continue;
    }

    const nodes = [];
    for (let lane = 0; lane < 3; lane += 1) {
      let type = 'normal';
      if (floor === 1) {
        type = 'normal';
      } else if (floor === 3) {
        // Guarantee a Shop in Floor 3 center lane + varied side lanes
        type = lane === 1 ? 'shop' : rng.pick(['normal', 'event', 'elite']);
      } else if (floor === 4 || floor === 9 || floor === 14) {
        // Pre-boss Campfires on lane 0 & 2, Elite or Shop in center
        type = lane === 1 ? (floor === 4 ? 'normal' : 'shop') : 'campfire';
      } else if (floor === 8 || floor === 13) {
        type = lane === 1 ? 'shop' : rng.pick(['elite', 'event', 'normal']);
      } else {
        const roll = rng.next();
        if (roll < 0.44) type = 'normal';
        else if (roll < 0.66) type = 'event';
        else if (roll < 0.84) type = 'elite';
        else type = 'campfire';
      }

      nodes.push({
        id: `f${floor}_l${lane}`,
        floor,
        act,
        lane,
        type,
        next: [],
        visited: false,
      });
    }
    floors.push(nodes);
  }

  // Wire edges forward so every node has 1-2 forward connections and every node is reachable
  for (let f = 0; f < floors.length - 1; f += 1) {
    const currRow = floors[f];
    const nextRow = floors[f + 1];

    if (nextRow.length === 1) {
      for (const n of currRow) {
        n.next = [nextRow[0].id];
      }
      continue;
    }

    if (currRow.length === 1) {
      // Boss -> next Act Floor 1 (connects to all 3 lanes)
      currRow[0].next = nextRow.map((n) => n.id);
      continue;
    }

    const incoming = new Set();
    for (const node of currRow) {
      const candidates = [node.lane];
      if (node.lane > 0) candidates.push(node.lane - 1);
      if (node.lane < 2) candidates.push(node.lane + 1);

      const primary = node.lane;
      const secondary = candidates.filter((l) => l !== primary);
      const chosen = [nextRow[primary].id];
      incoming.add(nextRow[primary].id);

      if (secondary.length > 0 && rng.next() < 0.65) {
        const alt = rng.pick(secondary);
        if (!chosen.includes(nextRow[alt].id)) {
          chosen.push(nextRow[alt].id);
          incoming.add(nextRow[alt].id);
        }
      }
      node.next = chosen;
    }

    // Ensure every node in nextRow is reachable
    for (const nextNode of nextRow) {
      if (!incoming.has(nextNode.id)) {
        const parent = currRow[nextNode.lane];
        parent.next.push(nextNode.id);
      }
    }
  }

  return floors;
}

export function getReachableNodeIds(floors, currentNodeId) {
  if (!floors || floors.length === 0) return [];
  if (!currentNodeId) {
    return floors[0].map((n) => n.id);
  }
  for (const row of floors) {
    const found = row.find((n) => n.id === currentNodeId);
    if (found) return found.next.slice();
  }
  return [];
}
