import React, { useEffect, useMemo } from 'react';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { DIM, type SceneScale } from './units';
import { MAT } from './materials';

const TILE_METRES = 0.6;
const WALL_THICKNESS = 0.2;
const SIDE_WALL_SHARE = 0.55; // side walls cover only the rear part of the perimeter, the front stays open

function tileTexture(width: number, depth: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const tones = ['#ECEEF1', '#E6E9ED'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = tones[(i + Math.floor(i / 2)) % 2];
      ctx.fillRect((i % 2) * 64, Math.floor(i / 2) * 64, 64, 64);
    }
    ctx.strokeStyle = 'rgba(148,163,184,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, 63, 63);
    ctx.strokeRect(64.5, 0.5, 63, 63);
    ctx.strokeRect(0.5, 64.5, 63, 63);
    ctx.strokeRect(64.5, 64.5, 63, 63);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(width / (TILE_METRES * 2), depth / (TILE_METRES * 2));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

interface StoreShellProps {
  scale: SceneScale;
  /** Where soft contact shadows are focused (the checkout area). */
  focus: [number, number];
  full: boolean;
}

/** Tiled floor, partial perimeter walls and soft overhead lighting. No emissive floors or neon. */
export const StoreShell: React.FC<StoreShellProps> = ({ scale, focus, full }) => {
  const width = scale.mapWidth * scale.metersPerUnit;
  const depth = scale.mapHeight * scale.metersPerUnit;
  const texture = useMemo(() => tileTexture(width, depth), [width, depth]);
  useEffect(() => () => texture.dispose(), [texture]);
  const sideLength = depth * SIDE_WALL_SHARE;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial map={texture} roughness={0.78} metalness={0.02} />
      </mesh>
      <mesh position={[0, DIM.wallHeight / 2, -depth / 2 - WALL_THICKNESS / 2]} material={MAT.wall} receiveShadow>
        <boxGeometry args={[width + WALL_THICKNESS * 2, DIM.wallHeight, WALL_THICKNESS]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (width / 2 + WALL_THICKNESS / 2), DIM.wallHeight / 2, -depth / 2 + sideLength / 2]} material={MAT.wall} receiveShadow>
          <boxGeometry args={[WALL_THICKNESS, DIM.wallHeight, sideLength]} />
        </mesh>
      ))}

      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#FFFFFF', '#CFD6DF', 0.55]} />
      <directionalLight
        position={[12, 20, 10]}
        intensity={0.85}
        castShadow={full}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={38}
        shadow-camera-bottom={-38}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0004}
        shadow-radius={3}
      />
      {full && <ContactShadows position={[focus[0], 0.012, focus[1]]} scale={44} blur={2.6} far={3.2} opacity={0.32} resolution={512} />}
    </group>
  );
};
