import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Procedural person model (about 1.7 m tall, facing +z, origin between the feet). One set of geometries and one material set per outfit is
 * shared by every instance. A licensed GLB can replace `Shopper` later without touching the lane layout code.
 */
interface Outfit { shirt: string; pants: string; hair: string; skin: string }

export const OUTFITS: readonly Outfit[] = [
  { shirt: '#5B7083', pants: '#2F3A4A', hair: '#2B2321', skin: '#E0B896' },
  { shirt: '#9C6F5A', pants: '#3B3F46', hair: '#1F1A17', skin: '#C58F6B' },
  { shirt: '#6E8B74', pants: '#4A4F57', hair: '#6B4A32', skin: '#EBC6A5' },
  { shirt: '#B7A38B', pants: '#2D3547', hair: '#8A8F96', skin: '#D9A987' },
  { shirt: '#7C7A9B', pants: '#3A3A3A', hair: '#241C18', skin: '#A8714E' },
  { shirt: '#C9CDD2', pants: '#4B5563', hair: '#4A3426', skin: '#F0CDB0' },
];

const GEO = {
  head: new THREE.SphereGeometry(0.105, 18, 14),
  hair: new THREE.SphereGeometry(0.113, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
  neck: new THREE.CylinderGeometry(0.04, 0.045, 0.08, 10),
  torso: new THREE.CylinderGeometry(0.175, 0.155, 0.5, 14),
  pelvis: new THREE.CylinderGeometry(0.155, 0.16, 0.14, 14),
  leg: new THREE.CylinderGeometry(0.068, 0.058, 0.8, 10),
  foot: new THREE.BoxGeometry(0.09, 0.06, 0.2),
  arm: new THREE.CylinderGeometry(0.048, 0.042, 0.58, 10),
  hand: new THREE.SphereGeometry(0.045, 10, 8),
  nose: new THREE.BoxGeometry(0.03, 0.03, 0.035),
  body: new THREE.CapsuleGeometry(0.17, 1.0, 4, 10),
};

const SHOE = new THREE.MeshStandardMaterial({ color: '#2A2D31', roughness: 0.8 });
const outfitMaterials = new Map<number, Record<keyof Outfit, THREE.MeshStandardMaterial>>();

function materialsFor(index: number): Record<keyof Outfit, THREE.MeshStandardMaterial> {
  const key = index % OUTFITS.length;
  let m = outfitMaterials.get(key);
  if (!m) {
    const o = OUTFITS[key];
    m = {
      shirt: new THREE.MeshStandardMaterial({ color: o.shirt, roughness: 0.9 }),
      pants: new THREE.MeshStandardMaterial({ color: o.pants, roughness: 0.9 }),
      hair: new THREE.MeshStandardMaterial({ color: o.hair, roughness: 0.95 }),
      skin: new THREE.MeshStandardMaterial({ color: o.skin, roughness: 0.8 }),
    };
    outfitMaterials.set(key, m);
  }
  return m;
}

export type Pose = 'standing' | 'seated';
export type Detail = 'full' | 'light';

interface ShopperProps {
  outfit: number;
  pose?: Pose;
  detail?: Detail;
}

export const Shopper: React.FC<ShopperProps> = ({ outfit, pose = 'standing', detail = 'full' }) => {
  const m = materialsFor(outfit);
  if (detail === 'light') {
    return (
      <group>
        <mesh geometry={GEO.body} material={m.shirt} position={[0, 0.77, 0]} castShadow />
        <mesh geometry={GEO.head} material={m.skin} position={[0, 1.6, 0]} castShadow />
      </group>
    );
  }
  const seated = pose === 'seated';
  const upper = seated ? -0.45 : 0; // seated: the pelvis sits at seat height
  return (
    <group scale={0.96}>
      {seated ? (
        <>
          {[-0.09, 0.09].map((x) => (
            <group key={x}>
              <mesh geometry={GEO.leg} material={m.pants} position={[x, 0.52, 0.2]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.56, 1]} castShadow />
              <mesh geometry={GEO.leg} material={m.pants} position={[x, 0.27, 0.43]} scale={[1, 0.62, 1]} castShadow />
              <mesh geometry={GEO.foot} material={SHOE} position={[x, 0.03, 0.48]} castShadow />
            </group>
          ))}
        </>
      ) : (
        <>
          {[-0.09, 0.09].map((x) => (
            <group key={x}>
              <mesh geometry={GEO.leg} material={m.pants} position={[x, 0.48, 0]} castShadow />
              <mesh geometry={GEO.foot} material={SHOE} position={[x, 0.03, 0.04]} castShadow />
            </group>
          ))}
        </>
      )}
      <group position={[0, upper, 0]}>
        <mesh geometry={GEO.pelvis} material={m.pants} position={[0, 0.95, 0]} scale={[1, 1, 0.62]} castShadow />
        <mesh geometry={GEO.torso} material={m.shirt} position={[0, 1.27, 0]} scale={[1, 1, 0.62]} castShadow />
        <mesh geometry={GEO.neck} material={m.skin} position={[0, 1.55, 0]} />
        <mesh geometry={GEO.head} material={m.skin} position={[0, 1.66, 0]} castShadow />
        <mesh geometry={GEO.hair} material={m.hair} position={[0, 1.675, -0.005]} rotation={[-0.15, 0, 0]} />
        <mesh geometry={GEO.nose} material={m.skin} position={[0, 1.655, 0.105]} />
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.225, 1.47, 0]} rotation={[seated ? -0.7 : -0.06, 0, side * -0.07]}>
            <mesh geometry={GEO.arm} material={m.shirt} position={[0, -0.29, 0]} castShadow />
            <mesh geometry={GEO.hand} material={m.skin} position={[0, -0.6, 0]} />
          </group>
        ))}
      </group>
    </group>
  );
};

interface SlotShopperProps {
  active: boolean;
  x: number;
  z: number; // target position in the lane
  outfit: number;
  detail: Detail;
  /** Snap to the slot instead of easing (reduced-motion preference). */
  reduceMotion?: boolean;
}

const ENTER_OFFSET = 1.6; // metres behind the slot where a new shopper appears
const MOVE_RATE = 3;
const SCALE_RATE = 5;

/** A shopper that eases to its slot and fades in / out when the observed count changes; it is static otherwise. Always faces the checkout (+z). */
export const SlotShopper: React.FC<SlotShopperProps> = ({ active, x, z, outfit, detail, reduceMotion = false }) => {
  const ref = useRef<THREE.Group>(null);
  const scale = useRef(0);
  const current = useRef(z - ENTER_OFFSET);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    current.current = reduceMotion ? z : current.current + (z - current.current) * Math.min(1, dt * MOVE_RATE);
    scale.current = reduceMotion ? (active ? 1 : 0) : scale.current + ((active ? 1 : 0) - scale.current) * Math.min(1, dt * SCALE_RATE);
    g.position.set(x, 0, current.current);
    g.scale.setScalar(Math.max(0.001, scale.current));
    g.visible = scale.current > 0.02;
  });
  return (
    <group ref={ref}>
      <Shopper outfit={outfit} detail={detail} />
    </group>
  );
};

/* ------------------------------------------------------------------------------------------------ walking shopper */

/** Handles to the pivots the crowd simulation animates (hips and shoulders). */
export interface WalkerRig {
  root: THREE.Group | null;
  body: THREE.Group | null;
  legL: THREE.Group | null;
  legR: THREE.Group | null;
  armL: THREE.Group | null;
  armR: THREE.Group | null;
}

export const emptyRig = (): WalkerRig => ({ root: null, body: null, legL: null, legR: null, armL: null, armR: null });

const BASKET = new THREE.BoxGeometry(0.3, 0.16, 0.2);
const BASKET_MATERIAL = new THREE.MeshStandardMaterial({ color: '#2F6FB3', roughness: 0.6 });

interface WalkerProps {
  outfit: number;
  rig: WalkerRig;
  detail: Detail;
  /** Carries a shopping basket in the right hand. */
  basket?: boolean;
}

/** A shopper whose legs and arms hang from pivots, so a walk cycle can swing them. Faces +z like `Shopper`. */
export const Walker: React.FC<WalkerProps> = ({ outfit, rig, detail, basket = false }) => {
  const m = materialsFor(outfit);
  if (detail === 'light') {
    return (
      <group ref={(g) => { rig.root = g; }}>
        <mesh geometry={GEO.body} material={m.shirt} position={[0, 0.77, 0]} />
        <mesh geometry={GEO.head} material={m.skin} position={[0, 1.6, 0]} />
      </group>
    );
  }
  return (
    <group ref={(g) => { rig.root = g; }} scale={0.96}>
      <group ref={(g) => { rig.body = g; }}>
        {[-1, 1].map((side) => (
          <group key={`leg${side}`} ref={(g) => { if (side < 0) rig.legL = g; else rig.legR = g; }} position={[side * 0.09, 0.88, 0]}>
            <mesh geometry={GEO.leg} material={m.pants} position={[0, -0.4, 0]} castShadow />
            <mesh geometry={GEO.foot} material={SHOE} position={[0, -0.85, 0.04]} castShadow />
          </group>
        ))}
        <mesh geometry={GEO.pelvis} material={m.pants} position={[0, 0.95, 0]} scale={[1, 1, 0.62]} castShadow />
        <mesh geometry={GEO.torso} material={m.shirt} position={[0, 1.27, 0]} scale={[1, 1, 0.62]} castShadow />
        <mesh geometry={GEO.neck} material={m.skin} position={[0, 1.55, 0]} />
        <mesh geometry={GEO.head} material={m.skin} position={[0, 1.66, 0]} castShadow />
        <mesh geometry={GEO.hair} material={m.hair} position={[0, 1.675, -0.005]} rotation={[-0.15, 0, 0]} />
        <mesh geometry={GEO.nose} material={m.skin} position={[0, 1.655, 0.105]} />
        {[-1, 1].map((side) => (
          <group key={`arm${side}`} ref={(g) => { if (side < 0) rig.armL = g; else rig.armR = g; }} position={[side * 0.225, 1.47, 0]}>
            <mesh geometry={GEO.arm} material={m.shirt} position={[0, -0.29, 0]} castShadow />
            <mesh geometry={GEO.hand} material={m.skin} position={[0, -0.6, 0]} />
            {basket && side > 0 && <mesh geometry={BASKET} material={BASKET_MATERIAL} position={[0.06, -0.72, 0]} castShadow />}
          </group>
        ))}
      </group>
    </group>
  );
};

const SWING_LEG = 0.55;
const SWING_ARM = 0.45;
const BOB = 0.025;

/** Poses the rig: `amount` 0 = standing, 1 = full stride. Phase advances with distance walked. */
export function poseWalker(rig: WalkerRig, phase: number, amount: number): void {
  const s = Math.sin(phase) * amount;
  if (rig.legL) rig.legL.rotation.x = s * SWING_LEG;
  if (rig.legR) rig.legR.rotation.x = -s * SWING_LEG;
  if (rig.armL) rig.armL.rotation.x = -s * SWING_ARM;
  if (rig.armR) rig.armR.rotation.x = s * SWING_ARM * 0.5; // the basket arm swings less
  if (rig.body) rig.body.position.y = Math.abs(Math.cos(phase)) * BOB * amount;
}
