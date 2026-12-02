import React from 'react';
import type { MapSection } from '../../../services/customer/types';
import { fullLabel, shortCode } from '../explorer/floorPlan';
import { rectCentre, type SceneScale } from './units';
import { TillLabel } from './TillLabel';


const SIGN_COLOR = '#64748B';
const HEIGHT = { rack: 2.5, department: 2.0, service: 2.9, door: 3.0 } as const;

interface SectionSignsProps {
  sections: readonly MapSection[];
  scale: SceneScale;
}

/** Aisle numbers, department codes, entrance and exit signs placed on the persisted section positions. */
export const SectionSigns: React.FC<SectionSignsProps> = ({ sections, scale }) => (
  <group>
    {sections.map((s) => {
      if (s.type === 'checkout') return null; // counters carry their own number sign and status label
      const [x, z] = rectCentre(s, scale);
      const code = shortCode(s.name);
      if (s.type === 'aisle') return <TillLabel key={s.id} position={[x, HEIGHT.rack, z]} title={code} lines={[`Aisle ${s.aisleNumber ?? ''}`]} color={SIGN_COLOR} />;
      if (s.type === 'entrance' || s.type === 'exit') return <TillLabel key={s.id} position={[x, HEIGHT.door, z]} title={s.type === 'entrance' ? 'ENTRANCE' : 'EXIT'} lines={[]} color={s.type === 'entrance' ? '#16A34A' : SIGN_COLOR} />;
      return <TillLabel key={s.id} position={[x, s.type === 'department' ? HEIGHT.department : HEIGHT.service, z]} title={code} lines={[fullLabel(s.name)]} color={SIGN_COLOR} />;
    })}
  </group>
);
