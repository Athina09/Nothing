import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const DURATION = 4; // seconds
const RING = new THREE.RingGeometry(0.9, 1, 48);
const TONE: Record<'critical' | 'warning' | 'info', string> = { critical: '#EF4444', warning: '#F59E0B', info: '#2563EB' };

interface PulseProps {
  /** Scene position (metres) on the floor. */
  x: number;
  z: number;
  radius: number;
  tone: 'critical' | 'warning' | 'info';
  /** Re-triggers the animation. */
  nonce: number;
  reduceMotion: boolean;
}

/** A thin ring that expands from the spot where something just changed, then fades. Static under reduced motion. */
export const Pulse: React.FC<PulseProps> = ({ x, z, radius, tone, nonce, reduceMotion }) => {
  const ref = useRef<THREE.Mesh>(null);
  const start = useRef({ nonce, t: -1 });
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    if (start.current.nonce !== nonce || start.current.t < 0) start.current = { nonce, t: clock.elapsedTime };
    const age = clock.elapsedTime - start.current.t;
    const k = Math.min(1, age / DURATION);
    const grow = reduceMotion ? 1 : 0.35 + 0.65 * (1 - Math.pow(1 - k, 3));
    m.scale.setScalar(radius * grow);
    (m.material as THREE.MeshBasicMaterial).opacity = k >= 1 ? 0 : reduceMotion ? 0.7 : 0.85 * (1 - k);
    m.visible = k < 1;
  });
  return (
    <mesh ref={ref} geometry={RING} position={[x, 0.03, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <meshBasicMaterial color={TONE[tone]} transparent depthWrite={false} />
    </mesh>
  );
};
