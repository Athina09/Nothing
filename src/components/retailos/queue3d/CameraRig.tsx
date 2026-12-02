import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

export type OrbitHandle = React.ElementRef<typeof OrbitControls>;
export type CameraMode = 'store' | 'checkouts' | 'selected' | 'overhead' | 'zoom';

export interface CameraRequest {
  mode: CameraMode;
  /** Changes on every request so "Reset view" re-runs even when the mode is unchanged. */
  nonce: number;
  /** For `zoom`: distance multiplier (< 1 zooms in). */
  factor?: number;
}

interface Area { centre: THREE.Vector3; size: THREE.Vector3 }

interface CameraRigProps {
  /** The whole store and the checkout area, in metres. */
  store: Area;
  checkouts: Area;
  /** Floor position of the selected counter's station, or null. */
  selected: THREE.Vector3 | null;
  request: CameraRequest;
  controls: React.RefObject<OrbitHandle | null>;
  /** Half extents of the floor, used to keep the orbit target inside the store. */
  half: { x: number; z: number };
  reduceMotion: boolean;
}

const OVERVIEW_PADDING = 1.2;
const MIN_CAMERA_HEIGHT = 0.9; // never below the floor
const MAX_TARGET_HEIGHT = 2;
const EASE_RATE = 4;
const SETTLED_DISTANCE = 0.02;
const MIN_ZOOM_DISTANCE = 2.5;
const MAX_ZOOM_DISTANCE = 90;

interface Goal { position: THREE.Vector3; target: THREE.Vector3 }

function fitDistance(size: THREE.Vector3, fovDeg: number, aspect: number): number {
  const halfTan = Math.tan((fovDeg * Math.PI) / 360);
  return (Math.max(size.x / aspect, size.z * 1.2) / (2 * halfTan)) * OVERVIEW_PADDING;
}

function threeQuarter(area: Area, fovDeg: number, aspect: number): Goal {
  const d = fitDistance(area.size, fovDeg, aspect);
  return { target: area.centre.clone(), position: area.centre.clone().add(new THREE.Vector3(d * 0.3, d * 0.72, d * 0.62)) };
}

/** Straight down; a tiny z offset keeps the camera's up vector well defined. */
function overhead(area: Area, fovDeg: number, aspect: number): Goal {
  const d = fitDistance(area.size, fovDeg, aspect);
  return { target: area.centre.clone(), position: area.centre.clone().add(new THREE.Vector3(0, d * 1.05, d * 0.001)) };
}

function selectedGoal(station: THREE.Vector3): Goal {
  const target = station.clone().add(new THREE.Vector3(0, 1.7, -1.6)); // aims high enough to keep the status label in frame
  return { target, position: target.clone().add(new THREE.Vector3(3.4, 3.8, 7.4)) };
}

/** Eases the camera to the requested view (snaps under reduced motion), stops as soon as the user drags, and keeps the camera above the floor and the target inside the store. */
export const CameraRig: React.FC<CameraRigProps> = ({ store, checkouts, selected, request, controls, half, reduceMotion }) => {
  const { camera, size } = useThree();
  const goal = useRef<Goal | null>(null);
  const placedOnce = useRef(false);
  const fov = (camera as THREE.PerspectiveCamera).fov;

  useEffect(() => {
    const handle = controls.current;
    if (!handle) return;
    const aspect = size.width / Math.max(size.height, 1);
    let next: Goal;
    if (request.mode === 'zoom') {
      const offset = camera.position.clone().sub(handle.target);
      const length = THREE.MathUtils.clamp(offset.length() * (request.factor ?? 1), MIN_ZOOM_DISTANCE, MAX_ZOOM_DISTANCE);
      next = { target: handle.target.clone(), position: handle.target.clone().add(offset.setLength(length)) };
    } else if (request.mode === 'selected' && selected) next = selectedGoal(selected);
    else if (request.mode === 'checkouts') next = threeQuarter(checkouts, fov, aspect);
    else if (request.mode === 'overhead') next = overhead(store, fov, aspect);
    else next = threeQuarter(store, fov, aspect);

    if (reduceMotion || !placedOnce.current) {
      camera.position.copy(next.position);
      handle.target.copy(next.target);
      handle.update();
      placedOnce.current = true;
      goal.current = null;
      return;
    }
    goal.current = next;
  }, [request.mode, request.nonce, request.factor, store, checkouts, selected, size.width, size.height, fov, camera, controls, reduceMotion]);

  useEffect(() => {
    const handle = controls.current;
    if (!handle) return;
    const stop = () => { goal.current = null; };
    handle.addEventListener('start', stop);
    return () => handle.removeEventListener('start', stop);
  }, [controls]);

  useFrame((_, dt) => {
    const handle = controls.current;
    if (!handle) return;
    const g = goal.current;
    if (g) {
      const k = 1 - Math.exp(-dt * EASE_RATE);
      camera.position.lerp(g.position, k);
      handle.target.lerp(g.target, k);
      if (camera.position.distanceTo(g.position) < SETTLED_DISTANCE && handle.target.distanceTo(g.target) < SETTLED_DISTANCE) goal.current = null;
    }
    handle.target.x = THREE.MathUtils.clamp(handle.target.x, -half.x, half.x);
    handle.target.z = THREE.MathUtils.clamp(handle.target.z, -half.z, half.z);
    handle.target.y = THREE.MathUtils.clamp(handle.target.y, 0, MAX_TARGET_HEIGHT);
    if (camera.position.y < MIN_CAMERA_HEIGHT) camera.position.y = MIN_CAMERA_HEIGHT;
    handle.update();
  });

  return null;
};
