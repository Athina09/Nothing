import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { StoreMapData } from '../../../services/customer/types';
import type { ZoneMetrics } from '../../../types/retail';
import { buildGraph, nearestNode, shortestPath, type GraphNode, type WalkGraph } from './graph';
import { emptyRig, poseWalker, Walker, type Detail, type WalkerRig, OUTFITS } from './Shopper';
import { rectCentre, type SceneScale } from './units';

/**
 * Shoppers moving through the store. How many there are follows the live zone occupancy and where they stop follows the occupancy of each
 * zone; the routes are the persisted walkway graph, so nobody crosses a shelf. Positions are illustrative (the cameras give counts, not tracks).
 */
const MAX_FULL = 36;
const MAX_LIGHT = 12;
const SPEED_RANGE: readonly [number, number] = [1.0, 1.35]; // metres / second
const DWELL_RANGE: readonly [number, number] = [5, 12]; // seconds browsing at a shelf
const EXIT_CHANCE = 0.2;
const LATERAL = 0.28; // sideways offset so walkers do not stack on the centre line
const STRIDE = 4.2; // walk-cycle radians per metre
const TURN_RATE = 6;
const POSE_RATE = 8;
const BASKET_SHARE = 0.45;
const ARRIVE_DISTANCE = 0.12;

interface Destination { zoneId: string; node: GraphNode; centre: [number, number] }

interface Agent {
  rig: WalkerRig;
  x: number; z: number; yaw: number; phase: number; amount: number;
  coords: Array<[number, number]>; ids: string[]; idx: number;
  mode: 'walk' | 'dwell';
  dwell: number; face: [number, number] | null;
  speed: number; lateral: number; exiting: boolean; nodeId: string;
  outfit: number; basket: boolean; active: boolean;
}

const rand = (a: number, b: number): number => a + Math.random() * (b - a);
const angleLerp = (from: number, to: number, k: number): number => {
  let d = ((to - from + Math.PI) % (2 * Math.PI)) - Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return from + d * Math.min(1, k);
};

interface CrowdProps {
  map: StoreMapData;
  scale: SceneScale;
  zones: readonly ZoneMetrics[];
  detail: Detail;
  reduceMotion: boolean;
  /** Store-level shoppers in store; the zone readings only decide where they go. */
  occupancy?: number | null;
  onStats?: (shown: number, total: number) => void;
}

export const Crowd: React.FC<CrowdProps> = ({ map, scale, zones, detail, reduceMotion, occupancy: storeOccupancy = null, onStats }) => {
  const cap = detail === 'full' ? MAX_FULL : MAX_LIGHT;
  const graph: WalkGraph = useMemo(() => buildGraph(map, scale), [map, scale]);

  const world = useMemo(() => {
    const walkable = (n: GraphNode) => n.type !== 'entrance' && n.type !== 'exit';
    const destinations: Destination[] = [];
    for (const s of map.sections) {
      if (s.type !== 'aisle' && s.type !== 'department') continue;
      const [cx, cz] = rectCentre(s, scale);
      const node = nearestNode(graph, cx, cz, walkable);
      if (node) destinations.push({ zoneId: s.id, node, centre: [cx, cz] });
    }
    const entrance = [...graph.nodes.values()].find((n) => n.type === 'entrance');
    const exit = [...graph.nodes.values()].find((n) => n.type === 'exit');
    const spawnNodes = [...graph.nodes.values()].filter(walkable);
    return { destinations, entrance, exit, spawnNodes };
  }, [map, scale, graph]);

  const occupancy = useMemo(() => new Map(zones.map((z) => [z.zoneId, Math.max(0, z.currentOccupancy ?? 0)])), [zones]);
  const zoneTotal = useMemo(() => [...occupancy.values()].reduce((a, b) => a + b, 0), [occupancy]);
  const total = storeOccupancy ?? zoneTotal;
  const target = Math.min(cap, Math.round(total));
  const occupancyRef = useRef(occupancy);
  occupancyRef.current = occupancy;
  const targetRef = useRef(target);
  targetRef.current = target;

  const agents = useMemo<Agent[]>(() => Array.from({ length: cap }, (_, i) => ({
    rig: emptyRig(), x: 0, z: 0, yaw: 0, phase: Math.random() * 6, amount: 0, coords: [], ids: [], idx: 0, mode: 'dwell', dwell: rand(...DWELL_RANGE), face: null,
    speed: rand(...SPEED_RANGE), lateral: (Math.random() - 0.5) * 2 * LATERAL, exiting: false, nodeId: '', outfit: i * 7 + 2, basket: Math.random() < BASKET_SHARE, active: false,
  })), [cap]);

  const pickZone = (): Destination | undefined => {
    const weights = world.destinations.map((d) => (occupancyRef.current.get(d.zoneId) ?? 0) + 0.4);
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return world.destinations[i]; }
    return world.destinations[0];
  };

  const route = (a: Agent, toNode: GraphNode, face: [number, number] | null, exiting: boolean): void => {
    const ids = shortestPath(graph, a.nodeId, toNode.id);
    a.ids = ids;
    a.coords = ids.map((id) => [graph.nodes.get(id)!.x, graph.nodes.get(id)!.z]);
    a.idx = 0;
    a.face = face;
    a.exiting = exiting;
    a.mode = ids.length > 1 ? 'walk' : 'dwell';
    if (a.mode === 'dwell') a.dwell = rand(...DWELL_RANGE);
  };

  const spawn = (a: Agent, atEntrance: boolean, snapToDestination = false): void => {
    const start = atEntrance && world.entrance ? world.entrance : world.spawnNodes[Math.floor(Math.random() * world.spawnNodes.length)];
    if (!start) return;
    a.nodeId = start.id; a.x = start.x; a.z = start.z; a.amount = 0;
    const dest = pickZone();
    if (!dest) return;
    route(a, dest.node, dest.centre, false);
    if (snapToDestination) { a.x = dest.node.x; a.z = dest.node.z; a.nodeId = dest.node.id; a.mode = 'dwell'; a.coords = []; a.ids = []; }
  };

  // Newly needed shoppers walk in through the entrance; the first fill starts spread across the floor.
  const started = useRef(false);
  useEffect(() => {
    agents.forEach((a, i) => {
      const shouldBeActive = i < target;
      if (shouldBeActive && !a.active) spawn(a, started.current, reduceMotion);
      a.active = shouldBeActive;
    });
    started.current = true;
    onStats?.(target, Math.round(total));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- spawn depends only on the world and agents already listed
  }, [target, agents, world, reduceMotion]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    for (const a of agents) {
      const root = a.rig.root;
      if (!root) continue;
      root.visible = a.active;
      if (!a.active) continue;

      if (a.mode === 'walk' && !reduceMotion) {
        const next = a.coords[a.idx + 1];
        if (!next) { a.mode = 'dwell'; a.dwell = rand(...DWELL_RANGE); }
        else {
          const dx = next[0] - a.x;
          const dz = next[1] - a.z;
          const dist = Math.hypot(dx, dz);
          const step = a.speed * dt;
          if (dist <= Math.max(step, ARRIVE_DISTANCE)) {
            a.x = next[0]; a.z = next[1]; a.idx += 1; a.nodeId = a.ids[a.idx] ?? a.nodeId;
            if (a.idx >= a.coords.length - 1) {
              if (a.exiting) spawn(a, true); // left the store; a new shopper comes in
              else { a.mode = 'dwell'; a.dwell = rand(...DWELL_RANGE); }
            }
          } else {
            a.x += (dx / dist) * step; a.z += (dz / dist) * step;
            a.yaw = angleLerp(a.yaw, Math.atan2(dx, dz), dt * TURN_RATE);
            a.phase += step * STRIDE;
          }
        }
      } else if (a.mode === 'dwell') {
        if (a.face) a.yaw = angleLerp(a.yaw, Math.atan2(a.face[0] - a.x, a.face[1] - a.z), dt * TURN_RATE);
        a.dwell -= dt;
        if (a.dwell <= 0 && !reduceMotion) {
          if (Math.random() < EXIT_CHANCE && world.exit) route(a, world.exit, null, true);
          else { const d = pickZone(); if (d) route(a, d.node, d.centre, false); }
        }
      }

      const walking = a.mode === 'walk' && !reduceMotion;
      a.amount += ((walking ? 1 : 0) - a.amount) * Math.min(1, dt * POSE_RATE);
      poseWalker(a.rig, a.phase, a.amount);
      // Lateral offset perpendicular to the heading keeps walkers off the exact centre line.
      root.position.set(a.x + Math.cos(a.yaw) * a.lateral, 0, a.z - Math.sin(a.yaw) * a.lateral);
      root.rotation.y = a.yaw;
    }
  });

  return (
    <group>
      {agents.map((a, i) => (
        <Walker key={i} rig={a.rig} outfit={OUTFITS.length ? a.outfit : 0} detail={detail} basket={a.basket} />
      ))}
    </group>
  );
};
