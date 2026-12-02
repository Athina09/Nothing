import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';

interface TillLabelProps {
  position: [number, number, number];
  title: string;
  lines: readonly string[];
  color: string;
  onClick?: () => void;
}

const LABEL_WIDTH_PX = 256;
const LABEL_TITLE_PX = 40;
const LABEL_LINE_PX = 30;
const LABEL_PAD_PX = 14;
const LABEL_WORLD_WIDTH = 1.7; // metres

/** A status label drawn to a canvas texture. It creates no React roots (drei's <Html> drops labels under StrictMode). */
export const TillLabel: React.FC<TillLabelProps> = ({ position, title, lines, color, onClick }) => {
  const linesKey = lines.join('|');
  const { texture, aspect } = useMemo(() => {
    const dpr = 2;
    const height = LABEL_PAD_PX * 2 + LABEL_TITLE_PX + lines.length * LABEL_LINE_PX;
    const canvas = document.createElement('canvas');
    canvas.width = LABEL_WIDTH_PX * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(3, 3, LABEL_WIDTH_PX - 6, height - 6, 14);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 30px system-ui, sans-serif';
      ctx.fillText(title, LABEL_WIDTH_PX / 2, LABEL_PAD_PX + 30);
      lines.forEach((line, i) => {
        ctx.fillStyle = i === 1 ? '#0F172A' : '#475569';
        ctx.font = `${i === 1 ? 700 : 500} 24px system-ui, sans-serif`;
        ctx.fillText(line, LABEL_WIDTH_PX / 2, LABEL_PAD_PX + LABEL_TITLE_PX + (i + 1) * LABEL_LINE_PX - 6);
      });
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { texture: tex, aspect: height / LABEL_WIDTH_PX };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `linesKey` stands for `lines`
  }, [title, linesKey, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={position} scale={[LABEL_WORLD_WIDTH, LABEL_WORLD_WIDTH * aspect, 1]} onClick={onClick}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  );
};
