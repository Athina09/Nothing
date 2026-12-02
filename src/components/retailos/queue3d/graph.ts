import type { StoreMapData } from '../../../services/customer/types';
import type { SceneScale } from './units';

/** The persisted walkway graph in scene metres, with shortest-path routing. Shoppers only ever walk along these edges, so they never cross shelves. */
export interface GraphNode { id: string; x: number; z: number; type: string; neighbours: Array<{ id: string; length: number }> }
export interface WalkGraph { nodes: ReadonlyMap<string, GraphNode> }

export function buildGraph(map: StoreMapData, scale: SceneScale): WalkGraph {
  const nodes = new Map<string, GraphNode>();
  for (const n of map.nodes) {
    nodes.set(n.id, { id: n.id, x: (n.x - scale.mapWidth / 2) * scale.metersPerUnit, z: (n.y - scale.mapHeight / 2) * scale.metersPerUnit, type: n.type, neighbours: [] });
  }
  for (const e of map.edges) {
    const a = nodes.get(e.source);
    const b = nodes.get(e.target);
    if (!a || !b) continue;
    const length = Math.hypot(a.x - b.x, a.z - b.z);
    a.neighbours.push({ id: b.id, length });
    b.neighbours.push({ id: a.id, length });
  }
  return { nodes };
}

export function nearestNode(graph: WalkGraph, x: number, z: number, accept: (n: GraphNode) => boolean = () => true): GraphNode | undefined {
  let best: GraphNode | undefined;
  let bestD = Infinity;
  for (const n of graph.nodes.values()) {
    if (!accept(n)) continue;
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

/** Dijkstra over the walkway graph; returns node ids from `from` to `to` (inclusive), or [] when unreachable. */
export function shortestPath(graph: WalkGraph, from: string, to: string): string[] {
  if (from === to) return [from];
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const open = new Set<string>([from]);
  while (open.size) {
    let current: string | null = null;
    let best = Infinity;
    for (const id of open) { const d = dist.get(id) ?? Infinity; if (d < best) { best = d; current = id; } }
    if (current === null) break;
    if (current === to) break;
    open.delete(current);
    for (const nb of graph.nodes.get(current)?.neighbours ?? []) {
      const d = best + nb.length;
      if (d < (dist.get(nb.id) ?? Infinity)) { dist.set(nb.id, d); prev.set(nb.id, current); open.add(nb.id); }
    }
  }
  if (!prev.has(to)) return [];
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0])!);
  return path;
}
