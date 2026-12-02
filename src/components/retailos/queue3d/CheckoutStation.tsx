import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DIM } from './units';
import { MAT } from './materials';
import { Shopper, type Detail } from './Shopper';

/**
 * One checkout station at real-world size. Local origin = floor point at the scanner end; the conveyor runs toward -z (into the queue
 * lane), shoppers stand on the -x side, the cashier sits at the +z end facing the belt.
 */
const GEO = {
  counter: new THREE.BoxGeometry(DIM.counterWidth, DIM.counterHeight - 0.02, DIM.counterLength),
  belt: new THREE.BoxGeometry(DIM.beltWidth, 0.03, DIM.beltLength),
  rail: new THREE.BoxGeometry(0.02, 0.04, DIM.beltLength),
  scannerFrame: new THREE.BoxGeometry(0.5, 0.02, 0.34),
  scannerGlass: new THREE.BoxGeometry(0.3, 0.012, 0.2),
  standPole: new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8),
  terminal: new THREE.BoxGeometry(0.12, 0.02, 0.18),
  tableTop: new THREE.BoxGeometry(0.55, 0.04, 0.5),
  tableSide: new THREE.BoxGeometry(0.03, 0.78, 0.45),
  bag: new THREE.BoxGeometry(0.2, 0.3, 0.14),
  seat: new THREE.BoxGeometry(0.42, 0.05, 0.42),
  seatBack: new THREE.BoxGeometry(0.42, 0.4, 0.05),
  chairPole: new THREE.CylinderGeometry(0.025, 0.025, 0.46, 8),
  chairBase: new THREE.CylinderGeometry(0.26, 0.26, 0.03, 16),
  signPanel: new THREE.BoxGeometry(0.9, 0.5, 0.06),
  signRod: new THREE.CylinderGeometry(0.01, 0.01, 1.1, 6),
  closedSign: new THREE.BoxGeometry(0.32, 0.2, 0.02),
};

const signTextures = new Map<string, THREE.CanvasTexture>();
function signTexture(label: string): THREE.CanvasTexture {
  let tex = signTextures.get(label);
  if (!tex) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 142;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 0, 256, 142);
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 110px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 128, 76);
    }
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    signTextures.set(label, tex);
  }
  return tex;
}

interface CheckoutStationProps {
  /** Counter number shown on the overhead sign ("1" for POS01). */
  counterNumber: string;
  closed: boolean;
  cashierOutfit: number;
  detail: Detail;
  /** Someone is being served: the belt runs and groceries sit on it. */
  busy?: boolean;
  /** How many grocery piles to show on the belt (0-3). */
  items?: number;
  reduceMotion?: boolean;
  onClick?: () => void;
}

const BELT_SPEED = 0.22; // texture units per second
const beltBase = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#24272C';
    ctx.fillRect(0, 0, 32, 64);
    ctx.fillStyle = '#33373D';
    ctx.fillRect(0, 0, 32, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, DIM.beltLength / 0.25);
  return tex;
})();
const GROCERY = new THREE.BoxGeometry(0.2, 0.16, 0.2);
const GROCERY_COLORS = ['#C9B79C', '#9DB7A6', '#C7A8A8'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));

export const CheckoutStation: React.FC<CheckoutStationProps> = ({ counterNumber, closed, cashierOutfit, detail, busy = false, items = 0, reduceMotion = false, onClick }) => {
  const sign = useMemo(() => signTexture(counterNumber), [counterNumber]);
  // Each belt has its own texture offset so only busy lanes move.
  const beltTexture = useMemo(() => beltBase.clone(), []);
  useEffect(() => { beltTexture.needsUpdate = true; return () => beltTexture.dispose(); }, [beltTexture]);
  const beltMaterial = useMemo(() => new THREE.MeshStandardMaterial({ map: beltTexture, roughness: 0.92 }), [beltTexture]);
  useEffect(() => () => beltMaterial.dispose(), [beltMaterial]);
  useFrame((_, dt) => { if (busy && !closed && !reduceMotion) beltTexture.offset.y -= dt * BELT_SPEED; });
  const full = detail === 'full';
  return (
    <group onClick={(e) => { e.stopPropagation(); onClick?.(); }}>
      <mesh geometry={GEO.counter} material={MAT.offWhite} position={[0, 0.43, -1.25]} castShadow receiveShadow />
      <mesh geometry={GEO.belt} material={beltMaterial} position={[0, DIM.counterHeight - 0.005, -1.3]} receiveShadow />
      {busy && !closed && Array.from({ length: Math.min(3, items) }, (_, i) => (
        <mesh key={i} geometry={GROCERY} material={GROCERY_COLORS[i % GROCERY_COLORS.length]} position={[(i % 2 ? 0.08 : -0.08), DIM.counterHeight + 0.09, -1.9 + i * 0.32]} rotation={[0, i * 0.5, 0]} castShadow />
      ))}
      <mesh geometry={GEO.rail} material={MAT.brushedMetal} position={[-0.31, DIM.counterHeight + 0.01, -1.3]} />
      <mesh geometry={GEO.rail} material={MAT.brushedMetal} position={[0.31, DIM.counterHeight + 0.01, -1.3]} />
      <mesh geometry={GEO.scannerFrame} material={MAT.brushedMetal} position={[0, DIM.counterHeight + 0.005, -0.25]} />
      <mesh geometry={GEO.scannerGlass} material={MAT.glass} position={[0, DIM.counterHeight + 0.02, -0.25]} />

      {full && (
        <>
          {/* payment terminal on a stand, angled toward the shopper side */}
          <mesh geometry={GEO.standPole} material={MAT.brushedMetal} position={[-0.55, DIM.counterHeight + 0.1, -0.5]} />
          <mesh geometry={GEO.terminal} material={MAT.terminal} position={[-0.55, DIM.counterHeight + 0.23, -0.5]} rotation={[0, 0, 0.45]} />
          {/* bagging area */}
          <mesh geometry={GEO.tableTop} material={MAT.offWhite} position={[-0.7, 0.8, 0.45]} castShadow />
          <mesh geometry={GEO.tableSide} material={MAT.panel} position={[-0.95, 0.39, 0.45]} />
          <mesh geometry={GEO.tableSide} material={MAT.panel} position={[-0.45, 0.39, 0.45]} />
          <mesh geometry={GEO.bag} material={MAT.bag} position={[-0.78, 0.97, 0.45]} castShadow />
          <mesh geometry={GEO.bag} material={MAT.bag} position={[-0.58, 0.97, 0.5]} rotation={[0, 0.3, 0]} castShadow />
          {/* overhead counter-number sign */}
          <mesh geometry={GEO.signRod} material={MAT.brushedMetal} position={[0, DIM.signHeight + 0.55, -1.2]} />
          <mesh geometry={GEO.signPanel} material={MAT.offWhite} position={[0, DIM.signHeight, -1.2]} castShadow />
          <mesh position={[0, DIM.signHeight, -1.2 + 0.032]}>
            <planeGeometry args={[0.84, 0.46]} />
            <meshBasicMaterial map={sign} />
          </mesh>
          <mesh position={[0, DIM.signHeight, -1.2 - 0.032]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[0.84, 0.46]} />
            <meshBasicMaterial map={sign} />
          </mesh>
        </>
      )}

      {/* cashier chair (a closed lane keeps the chair, empty) */}
      <mesh geometry={GEO.seat} material={MAT.chair} position={[0.15, 0.5, 0.5]} castShadow />
      <mesh geometry={GEO.seatBack} material={MAT.chair} position={[0.15, 0.75, 0.71]} castShadow />
      <mesh geometry={GEO.chairPole} material={MAT.brushedMetal} position={[0.15, 0.25, 0.5]} />
      <mesh geometry={GEO.chairBase} material={MAT.chair} position={[0.15, 0.02, 0.5]} />

      {closed ? (
        <mesh geometry={GEO.closedSign} material={MAT.brushedMetal} position={[0, DIM.counterHeight + 0.12, -1.2]} rotation={[-0.4, 0, 0]} />
      ) : (
        <group position={[0.15, 0, 0.5]} rotation={[0, Math.PI, 0]}>
          <Shopper outfit={cashierOutfit} pose="seated" detail={detail} />
        </group>
      )}
    </group>
  );
};
