import * as THREE from 'three';

/** Shared materials: created once and reused by every fixture. Off-white fixtures, brushed metal, dark belts, no emissive or neon colours. */
const std = (color: string, roughness: number, metalness = 0): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

export const MAT = {
  offWhite: std('#EDEFF2', 0.65, 0.04),
  panel: std('#DADFE5', 0.7, 0.04),
  brushedMetal: std('#B6BCC4', 0.38, 0.75),
  belt: std('#24272C', 0.92),
  glass: std('#1D2831', 0.18, 0.3),
  terminal: std('#2E3338', 0.5, 0.2),
  chair: std('#3A3F46', 0.85),
  bag: std('#C9B79C', 0.9),
  wall: std('#F3F4F6', 0.9),
  barrierPost: std('#9AA2AC', 0.4, 0.7),
  barrierTape: std('#64748B', 0.8),
  shelfBoard: std('#E4E7EB', 0.7, 0.05),
  shelfFrame: std('#C8CED6', 0.5, 0.35),
  floorMark: std('#D4D9E0', 0.9),
} as const;

/** Restrained product palette (muted, no saturated colours). */
export const PRODUCT_COLORS = ['#D9CDB8', '#C5D3C2', '#CFC3D6', '#BFD0DC', '#E2C9C0', '#CBD2D9', '#DDD6BE'] as const;
