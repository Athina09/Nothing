import React from 'react';
import type { MapSection } from '../../../services/customer/types';
import { CheckoutStation } from './CheckoutStation';
import { SlotShopper, type Detail } from './Shopper';
import { TillLabel } from './TillLabel';
import { MAT } from './materials';
import { CLOSED_COLOR, CONGESTION_COLOR, SELECTED_COLOR, type Queue3DCounter } from './types';
import { DIM, metres, rectCentre, type SceneScale } from './units';
import * as THREE from 'three';

const STATION_MARGIN = 1.0; // station sits this far inside the bottom edge of the queue zone
const CORRIDOR_OFFSET_X = -0.95; // queue corridor centre relative to the station (shopper side)
const FIRST_SHOPPER_OFFSET = 1.3; // metres from the scanner end to the first shopper
const MAX_VISIBLE_SHOPPERS = 12;
const BARRIER_SPACING = 1.6;
const OUTLINE = 0.05;
const LABEL_HEIGHT = 3.85; // above the overhead number sign so it never covers the queue
const POST_GEOMETRY = new THREE.CylinderGeometry(0.025, 0.025, 0.95, 8);
const POST_BASE_GEOMETRY = new THREE.CylinderGeometry(0.12, 0.12, 0.02, 12);
const TAPE_GEOMETRY = new THREE.BoxGeometry(0.012, 0.04, 1);
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

export interface LaneGeometry {
  cx: number;
  cz: number;
  width: number;
  depth: number;
  tillZ: number;
  corridorX: number;
  firstZ: number;
  lastZ: number;
  capacity: number;
}

export const trimZeros = (s: string | undefined): string | null => s?.replace(/^0+/, '') ?? null;
export const zoneIndex = (name: string): string | null => trimZeros(/^Q(\d+)/.exec(name)?.[1]);

/** Lane layout in scene metres, derived from the persisted queue zone. Shared with the camera framing. */
export function laneGeometry(zone: MapSection, scale: SceneScale): LaneGeometry {
  const [cx, cz] = rectCentre(zone, scale);
  const width = metres(zone.width, scale);
  const depth = metres(zone.height, scale);
  const tillZ = cz + depth / 2 - STATION_MARGIN;
  const firstZ = tillZ - FIRST_SHOPPER_OFFSET;
  const lastZ = cz - depth / 2 + 0.6;
  const capacity = Math.max(1, Math.min(MAX_VISIBLE_SHOPPERS, Math.floor((firstZ - lastZ) / DIM.queueSpacing) + 1));
  return { cx, cz, width, depth, tillZ, corridorX: cx + CORRIDOR_OFFSET_X, firstZ, lastZ, capacity };
}

const OutlineRect: React.FC<{ cx: number; cz: number; width: number; depth: number; color: string; thickness?: number }> = ({ cx, cz, width, depth, color, thickness = OUTLINE }) => (
  <group position={[cx, 0.012, cz]}>
    <mesh geometry={UNIT_BOX} position={[0, 0, -depth / 2]} scale={[width, 0.01, thickness]}><meshBasicMaterial color={color} /></mesh>
    <mesh geometry={UNIT_BOX} position={[0, 0, depth / 2]} scale={[width, 0.01, thickness]}><meshBasicMaterial color={color} /></mesh>
    <mesh geometry={UNIT_BOX} position={[-width / 2, 0, 0]} scale={[thickness, 0.01, depth]}><meshBasicMaterial color={color} /></mesh>
    <mesh geometry={UNIT_BOX} position={[width / 2, 0, 0]} scale={[thickness, 0.01, depth]}><meshBasicMaterial color={color} /></mesh>
  </group>
);

interface QueueBarriersProps {
  x: number;
  fromZ: number; // near end (toward the till)
  toZ: number; // far end
}

/** Stanchion posts and tape on both sides of the queue corridor. */
const QueueBarriers: React.FC<QueueBarriersProps> = ({ x, fromZ, toZ }) => {
  const length = Math.max(0, fromZ - toZ);
  const posts = Math.max(2, Math.floor(length / BARRIER_SPACING) + 1);
  const step = length / (posts - 1);
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side} position={[x + side * (DIM.corridorWidth / 2), 0, 0]}>
          {Array.from({ length: posts }, (_, i) => (
            <group key={i} position={[0, 0, fromZ - i * step]}>
              <mesh geometry={POST_GEOMETRY} material={MAT.barrierPost} position={[0, 0.475, 0]} castShadow />
              <mesh geometry={POST_BASE_GEOMETRY} material={MAT.barrierPost} position={[0, 0.01, 0]} />
            </group>
          ))}
          <mesh geometry={TAPE_GEOMETRY} material={MAT.barrierTape} position={[0, 0.82, fromZ - length / 2]} scale={[1, 1, length]} />
        </group>
      ))}
    </group>
  );
};

interface LaneProps {
  zone: MapSection;
  laneIndex: number;
  counter: Queue3DCounter | undefined;
  scale: SceneScale;
  selected: boolean;
  detail: Detail;
  reduceMotion: boolean;
  onSelect: (laneIndex: number) => void;
}

/** One checkout lane: outline, station, queue barriers, shoppers and status label. */
export const Lane: React.FC<LaneProps> = ({ zone, laneIndex, counter, scale, selected, detail, reduceMotion, onSelect }) => {
  const g = laneGeometry(zone, scale);
  const closed = !counter || counter.status === 'closed' || counter.status === 'standby';
  const color = closed ? CLOSED_COLOR : CONGESTION_COLOR[counter.congestion];
  const posIndex = zoneIndex(zone.name) ?? '';
  const reportedWaiting = Math.max(0, Math.floor(counter?.waiting ?? 0));
  const waiting = closed ? 0 : Math.min(reportedWaiting, g.capacity);
  const overflow = closed ? 0 : Math.max(0, reportedWaiting - waiting);
  const select = () => {
    onSelect(laneIndex);
    counter?.onSelect?.();
  };

  return (
    <group>
      <OutlineRect cx={g.cx} cz={g.cz} width={g.width} depth={g.depth} color={color} />
      {selected && <OutlineRect cx={g.cx} cz={g.cz} width={g.width + 0.25} depth={g.depth + 0.25} color={SELECTED_COLOR} thickness={0.04} />}
      <mesh position={[g.cx, 0.02, g.cz]} rotation={[-Math.PI / 2, 0, 0]} onClick={(e) => { e.stopPropagation(); select(); }}>
        <planeGeometry args={[g.width, g.depth]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <group position={[g.cx, 0, g.tillZ]}>
        <CheckoutStation counterNumber={posIndex} closed={closed} cashierOutfit={laneIndex * 2 + 1} detail={detail} busy={reportedWaiting > 0} items={Math.ceil(reportedWaiting / 3)} reduceMotion={reduceMotion} onClick={select} />
      </group>
      {detail === 'full' && <QueueBarriers x={g.corridorX} fromZ={g.tillZ - 2.5} toZ={g.lastZ - 0.3} />}

      {Array.from({ length: g.capacity }, (_, i) => (
        <SlotShopper
          key={i}
          active={i < waiting}
          x={g.corridorX + (((i * 37) % 5) - 2) * 0.05}
          z={g.firstZ - i * DIM.queueSpacing}
          outfit={laneIndex * 5 + i * 7}
          detail={detail}
          reduceMotion={reduceMotion}
        />
      ))}

      <TillLabel
        position={[g.cx, LABEL_HEIGHT, g.tillZ - 1.2]}
        title={`POS${posIndex.padStart(2, '0')}`}
        color={color}
        onClick={select}
        lines={[
          closed ? (counter ? 'Closed' : 'No data') : `${reportedWaiting} waiting`,
          ...(!closed && counter?.waitMinutes != null ? [`${counter.waitMinutes.toFixed(1)} min`] : []),
          ...(overflow > 0 ? [`+${overflow} not shown`] : []),
        ]}
      />
    </group>
  );
};
