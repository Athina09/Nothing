import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { MapSection, MapShelf } from '../../../services/customer/types';
import type { ShelfDetail } from '../../../types/retail';
import { DIM, metres, rectCentre, type SceneScale } from './units';
import { MAT, PRODUCT_COLORS } from './materials';
import type { Detail } from './Shopper';
import { RACK_INSET_BOTTOM, RACK_INSET_TOP } from '../explorer/floorPlan';

const BOARD_HEIGHTS = [0.12, 0.5, 0.88, 1.26, 1.64] as const;
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const PRODUCT_MATERIAL = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.85 });
const FLAG_MATERIAL = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

/** Small deterministic generator so the product layout is stable between renders. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Placed {
  matrix: THREE.Matrix4;
  color?: THREE.Color;
}

const placed = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color?: THREE.Color): Placed => ({
  matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)),
  color,
});

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, items: readonly Placed[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
  mesh.count = items.length;
  items.forEach((item, i) => {
    mesh.setMatrixAt(i, item.matrix);
    if (item.color) mesh.setColorAt(i, item.color);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

interface ShelvingProps {
  racks: readonly MapSection[];
  scale: SceneScale;
  detail: Detail;
  /** Persisted shelf placements, and their live conditions: bays are stocked in proportion to the real stock level. */
  placements?: readonly MapShelf[];
  shelves?: readonly ShelfDetail[];
}

const UNKNOWN_FILL = 0.9; // no reading: drawn well stocked, not flagged
const LOW_FILL = 0.35;
const FLAG_COLORS = { empty: '#EF4444', low: '#F59E0B' } as const;
const fillOf = (s: ShelfDetail | undefined): number =>
  !s || s.detectedVisibleUnits == null || s.capacityUnits <= 0 ? UNKNOWN_FILL : Math.min(1, Math.max(0, s.detectedVisibleUnits / s.capacityUnits));

/** Shelving gondolas on the persisted rack footprints: instanced uprights, boards and a restrained assortment of box / can products. */
export const Shelving: React.FC<ShelvingProps> = ({ racks, scale, detail, placements = [], shelves = [] }) => {
  const meshes = useMemo(() => {
    const uprights: Placed[] = [];
    const boards: Placed[] = [];
    const boxes: Placed[] = [];
    const cans: Placed[] = [];
    const backs: Placed[] = [];
    const flags: Placed[] = [];
    const shelfById = new Map(shelves.map((s) => [s.id, s]));
    const full = detail === 'full';
    const itemsPerBay = full ? 5 : 3;
    const levels = full ? BOARD_HEIGHTS.length : 3;

    racks.forEach((rack, rackIndex) => {
      const bodyHeight = rack.height - RACK_INSET_TOP - RACK_INSET_BOTTOM;
      const [cx, cz] = rectCentre({ x: rack.x, y: rack.y + RACK_INSET_TOP, width: rack.width, height: bodyHeight }, scale);
      const length = metres(bodyHeight, scale);
      const bays = Math.max(1, Math.round(length / DIM.bayLength));
      const bayLength = length / bays;
      const random = rng(rackIndex * 7919 + 13);
      backs.push(placed(cx, 0.9, cz, 0.03, 1.75, length));

      for (let k = 0; k <= bays; k++) {
        const z = cz - length / 2 + k * bayLength;
        for (const face of [-1, 1]) uprights.push(placed(cx + face * 0.46, DIM.gondolaHeight / 2, z, 0.04, DIM.gondolaHeight, 0.04));
      }
      const faceOf = (face: number): string => (face < 0 ? 'left' : 'right');
      const segmentAt = (face: number, mapY: number): MapShelf | undefined =>
        placements.find((p) => p.zoneId === rack.id && p.face === faceOf(face) && mapY >= p.y && mapY <= p.y + p.height);
      const bodyTop = rack.y + RACK_INSET_TOP;
      for (const face of [-1, 1]) {
        // Floor strips along the front of empty / low bays (one per persisted shelf segment).
        for (const p of placements.filter((x) => x.zoneId === rack.id && x.face === faceOf(face))) {
          const detailRow = shelfById.get(p.shelfId);
          const ratio = fillOf(detailRow);
          const flag = detailRow?.condition === 'out_of_stock' || ratio === 0 ? FLAG_COLORS.empty : detailRow?.condition === 'low_stock' ? FLAG_COLORS.low : null;
          if (!flag) continue;
          const zc = cz + (((p.y + p.height / 2) - (bodyTop + bodyHeight / 2)) * scale.metersPerUnit);
          flags.push(placed(cx + face * 0.78, 0.014, zc, 0.16, 0.012, p.height * scale.metersPerUnit * 0.95, new THREE.Color(flag)));
        }
        for (let level = 0; level < levels; level++) {
          const y = BOARD_HEIGHTS[level];
          boards.push(placed(cx + face * (0.03 + DIM.shelfDepth / 2), y, cz, DIM.shelfDepth, 0.03, length));
          for (let bay = 0; bay < bays; bay++) {
            const bayStart = cz - length / 2 + bay * bayLength;
            const bayMapY = bodyTop + ((bay + 0.5) / bays) * bodyHeight;
            const segment = segmentAt(face, bayMapY);
            const stockFill = segment ? fillOf(shelfById.get(segment.shelfId)) : UNKNOWN_FILL;
            for (let i = 0; i < itemsPerBay; i++) {
              const w = 0.1 + random() * 0.14;
              const h = 0.16 + random() * 0.14;
              const d = 0.1 + random() * 0.12;
              const x = cx + face * (0.08 + d / 2 + random() * 0.1);
              const z = bayStart + ((i + 0.5) / itemsPerBay) * bayLength + (random() - 0.5) * 0.05;
              const color = new THREE.Color(PRODUCT_COLORS[Math.floor(random() * PRODUCT_COLORS.length)]);
              const isCan = random() < 0.4;
              const keep = random() < stockFill; // the same layout, thinned in proportion to the real stock level
              if (keep) (isCan ? cans : boxes).push(placed(x, y + 0.015 + h / 2, z, d, h, w, color));
            }
          }
        }
      }
    });

    return [
      instanced(UNIT_BOX, MAT.panel, backs),
      instanced(UNIT_BOX, MAT.shelfFrame, uprights),
      instanced(UNIT_BOX, MAT.shelfBoard, boards),
      instanced(UNIT_BOX, PRODUCT_MATERIAL, boxes),
      instanced(UNIT_CYLINDER, PRODUCT_MATERIAL, cans),
      instanced(UNIT_BOX, FLAG_MATERIAL, flags),
    ];
  }, [racks, scale, detail, placements, shelves]);

  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
    </group>
  );
};

interface DepartmentFixturesProps {
  sections: readonly MapSection[];
  scale: SceneScale;
}

const TROLLEY_BASKET = new THREE.BoxGeometry(0.55, 0.32, 0.9);
const TROLLEY_TRAY = new THREE.BoxGeometry(0.5, 0.04, 0.8);
const TROLLEY_HANDLE = new THREE.BoxGeometry(0.55, 0.04, 0.04);
const TROLLEY_COUNT = 5;
const BLOCK_INSET = 0.4; // metres

/** A row of parked trolleys in the trolley bay. */
const TrolleyRow: React.FC<{ width: number; depth: number }> = ({ width, depth }) => (
  <group>
    {Array.from({ length: TROLLEY_COUNT }, (_, i) => {
      const x = (i - (TROLLEY_COUNT - 1) / 2) * Math.min(0.75, (width - 0.6) / TROLLEY_COUNT);
      return (
        <group key={i} position={[x, 0, 0]} rotation={[0, 0, 0]}>
          <mesh geometry={TROLLEY_BASKET} material={MAT.brushedMetal} position={[0, 0.62, 0]} castShadow />
          <mesh geometry={TROLLEY_TRAY} material={MAT.brushedMetal} position={[0, 0.22, 0]} />
          <mesh geometry={TROLLEY_HANDLE} material={MAT.chair} position={[0, 1.0, -Math.min(depth / 2 - 0.1, 0.5)]} />
        </group>
      );
    })}
  </group>
);
const FIXTURE_HEIGHT: Record<string, number> = { department: 1.05, stockroom: 2.6, help_desk: 1.0, trolley: 0.02 };

/** Perimeter departments (dairy bank, produce, counters), the stockroom and the help desk as simple off-white fixtures on their persisted footprints. */
export const DepartmentFixtures: React.FC<DepartmentFixturesProps> = ({ sections, scale }) => (
  <group>
    {sections
      .filter((s) => s.type in FIXTURE_HEIGHT)
      .map((s) => {
        const [x, z] = rectCentre(s, scale);
        const w = Math.max(0.6, metres(s.width, scale) - BLOCK_INSET * 2);
        const d = Math.max(0.6, metres(s.height, scale) - BLOCK_INSET * 2);
        const h = s.id === 'zone-d01' ? 1.9 : FIXTURE_HEIGHT[s.type];
        const flat = s.type === 'trolley';
        return (
          <group key={s.id} position={[x, 0, z]}>
            <mesh position={[0, h / 2, 0]} castShadow receiveShadow material={flat ? MAT.floorMark : MAT.offWhite}>
              <boxGeometry args={[w, h, d]} />
            </mesh>
            {flat && <TrolleyRow width={w} depth={d} />}
            {!flat && (
              <mesh position={[0, h + 0.015, 0]} material={MAT.brushedMetal}>
                <boxGeometry args={[w + 0.04, 0.03, d + 0.04]} />
              </mesh>
            )}
          </group>
        );
      })}
  </group>
);
