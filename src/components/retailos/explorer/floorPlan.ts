import type { MapSection, MapShelf, StoreMapData } from '../../../services/customer/types';

/**
 * One floor-plan model for the 2D map, the 3D store and the search list. Everything here is derived from the persisted store map
 * (sections, shelf placements, walkway graph); nothing is drawn from a second, hard-coded plan.
 */
export interface Rect { x: number; y: number; width: number; height: number }

export type LocationKind = 'department' | 'rack' | 'counter' | 'shelf' | 'entrance' | 'exit' | 'service';

export interface MapLocation {
  /** Section id for zones / racks / counters, shelf id for shelves. */
  id: string;
  kind: LocationKind;
  /** Short label shown on the map ("D01", "R02", "POS02"). */
  label: string;
  /** Longer description shown in search results and details ("Dairy", "Aisle 2 · Biscuits & Instant Food"). */
  detail: string;
  /** The section this location belongs to (itself for non-shelves). */
  zoneId: string;
  rect: Rect;
  searchText: string;
}

/** A rack's drawn body sits inside its aisle zone. Shared by the 2D map and the 3D shelving. */
export const RACK_BODY_WIDTH = 62;
export const RACK_INSET_TOP = 35;
export const RACK_INSET_BOTTOM = 30;

export const isRack = (s: MapSection): boolean => s.type === 'aisle';
export const isCounterZone = (s: MapSection): boolean => s.type === 'checkout';

export function rackBody(s: MapSection): Rect {
  return { x: s.x + (s.width - RACK_BODY_WIDTH) / 2, y: s.y + RACK_INSET_TOP, width: RACK_BODY_WIDTH, height: s.height - RACK_INSET_TOP - RACK_INSET_BOTTOM };
}

/** The rectangle actually drawn for a section (the rack body for aisles, the zone otherwise). */
export const drawnRect = (s: MapSection): Rect => (isRack(s) ? rackBody(s) : { x: s.x, y: s.y, width: s.width, height: s.height });

const stripZeros = (s: string | undefined): string | null => s?.replace(/^0+/, '') ?? null;
export const queueNumber = (name: string): string | null => stripZeros(/^Q(\d+)/.exec(name)?.[1]);
export const counterNumber = (counterName: string): string | null => stripZeros(/(\d+)\s*$/.exec(counterName)?.[1]);
export const counterLabel = (zone: MapSection): string => `POS${(queueNumber(zone.name) ?? '').padStart(2, '0')}`;
export const shortCode = (name: string): string => name.split(' - ')[0];
export const fullLabel = (name: string): string => name.split(' - ').slice(1).join(' - ') || name;

/** Rack-face shelves fill half of the rack body; other shelves keep their placement. */
export function shelfRect(shelf: MapShelf, rack: MapSection | undefined): Rect {
  if (!rack) return { x: shelf.x, y: shelf.y, width: shelf.width, height: shelf.height };
  const body = rackBody(rack);
  const half = body.width / 2;
  return { x: shelf.face === 'left' ? body.x : body.x + half, y: shelf.y, width: half, height: shelf.height };
}

export function buildLocations(map: StoreMapData): MapLocation[] {
  const racks = new Map(map.sections.filter(isRack).map((r) => [r.id, r]));
  const out: MapLocation[] = [];
  for (const s of map.sections) {
    const code = shortCode(s.name);
    const kind: LocationKind =
      s.type === 'aisle' ? 'rack' : s.type === 'checkout' ? 'counter' : s.type === 'entrance' ? 'entrance' : s.type === 'exit' ? 'exit'
      : s.type === 'help_desk' || s.type === 'trolley' || s.type === 'stockroom' ? 'service' : 'department';
    const label = kind === 'counter' ? counterLabel(s) : kind === 'entrance' ? 'Entrance' : kind === 'exit' ? 'Exit' : code;
    const detail =
      kind === 'rack' ? `Aisle ${s.aisleNumber ?? ''} · ${s.category ?? fullLabel(s.name)}`.trim()
      : kind === 'counter' ? `Checkout ${counterLabel(s).replace('POS', 'counter ')} (queue ${code})`
      : fullLabel(s.name);
    out.push({
      id: s.id, kind, label, detail, zoneId: s.id, rect: drawnRect(s),
      searchText: `${s.name} ${label} ${detail} ${s.aisleNumber != null ? `aisle ${s.aisleNumber}` : ''} ${kind === 'counter' ? `counter ${stripZeros(counterLabel(s).slice(3))} till checkout queue` : ''}`.toLowerCase(),
    });
  }
  for (const sh of map.shelves) {
    const zone = map.sections.find((s) => s.id === sh.zoneId);
    out.push({
      id: sh.shelfId, kind: 'shelf', label: sh.shelfCode, detail: `${sh.section ?? ''}${zone ? ` · ${shortCode(zone.name)}` : ''}`.replace(/^ · /, ''),
      zoneId: sh.zoneId ?? '', rect: shelfRect(sh, sh.zoneId ? racks.get(sh.zoneId) : undefined),
      searchText: `${sh.shelfCode} ${sh.section ?? ''} ${sh.aisleLabel ?? ''} ${sh.zoneName ?? ''} shelf`.toLowerCase(),
    });
  }
  return out;
}

export interface FloorPlanIssue {
  severity: 'error' | 'warning';
  code: 'missing_geometry' | 'duplicate_id' | 'out_of_bounds' | 'overlap' | 'disconnected' | 'backend';
  message: string;
  ids: string[];
}

const finite = (n: number): boolean => Number.isFinite(n);
const validRect = (r: Rect): boolean => finite(r.x) && finite(r.y) && finite(r.width) && finite(r.height) && r.width > 0 && r.height > 0;
const OVERLAP_TOLERANCE = 1; // map units^2
const BOUNDS_TOLERANCE = 1;

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function duplicates(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const id of ids) (seen.has(id) ? dup : seen).add(id);
  return [...dup];
}

/** Checks the persisted plan for missing geometry, duplicate ids, out-of-bounds or overlapping fixtures and disconnected walkways. */
export function validateFloorPlan(map: StoreMapData): FloorPlanIssue[] {
  const issues: FloorPlanIssue[] = [];
  const { width: W, height: H } = map.layout;

  const badGeometry = [...map.sections.filter((s) => !validRect(s)).map((s) => s.id), ...map.shelves.filter((s) => !validRect(s)).map((s) => s.shelfId),
    ...map.nodes.filter((n) => !finite(n.x) || !finite(n.y)).map((n) => n.id)];
  if (badGeometry.length) issues.push({ severity: 'error', code: 'missing_geometry', message: `${badGeometry.length} item(s) have missing or invalid geometry`, ids: badGeometry });

  for (const [what, ids] of [['sections', map.sections.map((s) => s.id)], ['shelves', map.shelves.map((s) => s.shelfId)], ['walkway nodes', map.nodes.map((n) => n.id)]] as const) {
    const dup = duplicates(ids);
    if (dup.length) issues.push({ severity: 'error', code: 'duplicate_id', message: `Duplicate ${what} ids: ${dup.slice(0, 5).join(', ')}`, ids: dup });
  }

  const drawn = map.sections.filter((s) => validRect(s)).map((s) => ({ id: s.id, rect: drawnRect(s), type: s.type }));
  const outside = drawn.filter(({ rect: r }) => r.x < -BOUNDS_TOLERANCE || r.y < -BOUNDS_TOLERANCE || r.x + r.width > W + BOUNDS_TOLERANCE || r.y + r.height > H + BOUNDS_TOLERANCE).map((d) => d.id);
  const shelvesOutside = map.shelves.filter((s) => validRect(s) && (s.x < -BOUNDS_TOLERANCE || s.y < -BOUNDS_TOLERANCE || s.x + s.width > W + BOUNDS_TOLERANCE || s.y + s.height > H + BOUNDS_TOLERANCE)).map((s) => s.shelfId);
  if (outside.length || shelvesOutside.length) issues.push({ severity: 'error', code: 'out_of_bounds', message: `${outside.length + shelvesOutside.length} fixture(s) extend outside the floor plan`, ids: [...outside, ...shelvesOutside] });

  const overlapping: string[] = [];
  for (let i = 0; i < drawn.length; i++) {
    for (let j = i + 1; j < drawn.length; j++) {
      if (overlapArea(drawn[i].rect, drawn[j].rect) > OVERLAP_TOLERANCE) overlapping.push(`${drawn[i].id} / ${drawn[j].id}`);
    }
  }
  if (overlapping.length) issues.push({ severity: 'warning', code: 'overlap', message: `Overlapping fixtures: ${overlapping.slice(0, 4).join('; ')}`, ids: overlapping });

  const entrance = map.nodes.find((n) => n.type === 'entrance') ?? map.nodes[0];
  if (entrance) {
    const adjacency = new Map<string, string[]>();
    for (const e of map.edges) {
      adjacency.set(e.source, [...(adjacency.get(e.source) ?? []), e.target]);
      adjacency.set(e.target, [...(adjacency.get(e.target) ?? []), e.source]);
    }
    const seen = new Set<string>([entrance.id]);
    const queue = [entrance.id];
    for (let head = 0; head < queue.length; head++) {
      for (const next of adjacency.get(queue[head]) ?? []) if (!seen.has(next)) { seen.add(next); queue.push(next); }
    }
    const cut = map.nodes.filter((n) => !seen.has(n.id)).map((n) => n.id);
    if (cut.length) issues.push({ severity: 'error', code: 'disconnected', message: `${cut.length} walkway point(s) cannot be reached from the entrance`, ids: cut });
  }

  for (const problem of map.validation.problems) issues.push({ severity: 'warning', code: 'backend', message: problem, ids: [] });
  return issues;
}

export const centreOf = (r: Rect): [number, number] => [r.x + r.width / 2, r.y + r.height / 2];
