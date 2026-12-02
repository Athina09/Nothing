import React, { useEffect, useRef, useState } from 'react';
import type { StoreMapData, MapSection } from '../../../services/customer/types';
import { drawnRect, fullLabel, isRack, shelfRect, shortCode, type MapLocation } from './floorPlan';
import type { MapViewport } from './useMapViewport';

export interface LayerStyle { fill: string; ink: string }

interface MapView2DProps {
  map: StoreMapData;
  locations: ReadonlyMap<string, MapLocation>;
  selectedId: string | null;
  hoverId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  viewport: MapViewport;
  styleOf: (id: string) => LayerStyle;
  metricOf: (id: string) => string;
  /** Short badge drawn on a location (the waiting count on a queue zone). */
  badgeOf: (id: string) => string | null;
}

const SELECTED = '#2563EB';
const HOVER = '#475569';
const EDGE = '#CBD5E1';
const MIN_LABEL_PX = { w: 44, h: 24 }; // a short label only appears when the fixture is at least this big on screen
const MIN_DETAIL_PX = 72; // the longer name needs a wider fixture
const MIN_METRIC_PX = 110;
const CHAR_WIDTH_RATIO = 0.55; // average glyph width / font size
const MIN_METRIC_ZOOM = 2.2;
const FONT_PX = 12;

const keyActivate = (fn: () => void) => (e: React.KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); }
};

export const MapView2D: React.FC<MapView2DProps> = ({ map, locations, selectedId, hoverId, onHover, onSelect, viewport, styleOf, metricOf, badgeOf }) => {
  const wrapRef = viewport.containerRef;
  const [widthPx, setWidthPx] = useState(900);
  const roRef = useRef<ResizeObserver | null>(null);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    roRef.current = new ResizeObserver(([entry]) => setWidthPx(Math.max(entry.contentRect.width, 1)));
    roRef.current.observe(el);
    return () => roRef.current?.disconnect();
  }, [wrapRef]);

  const { view } = viewport;
  const unitsPerPx = view.w / widthPx;
  const font = FONT_PX * unitsPerPx;
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  const racks = new Map(map.sections.filter(isRack).map((r) => [r.id, r]));
  const selectedLocation = selectedId ? locations.get(selectedId) : undefined;
  const click = (id: string) => () => { if (!viewport.consumeDrag()) onSelect(id); };

  const renderSection = (s: MapSection): React.ReactNode => {
    const loc = locations.get(s.id);
    if (!loc) return null;
    const r = drawnRect(s);
    const active = selectedId === s.id || selectedLocation?.zoneId === s.id;
    const hover = hoverId === s.id;
    const { fill, ink } = styleOf(s.id);
    const pxW = r.width / unitsPerPx;
    const pxH = r.height / unitsPerPx;
    const showCode = pxW >= MIN_LABEL_PX.w && pxH >= MIN_LABEL_PX.h;
    const showDetail = showCode && pxW >= MIN_DETAIL_PX;
    const maxChars = Math.max(4, Math.floor((pxW - 16) / (FONT_PX * 0.9 * CHAR_WIDTH_RATIO)));
    const name = fullLabel(s.name);
    const shownName = name.length > maxChars ? `${name.slice(0, Math.max(1, maxChars - 1))}…` : name;
    const metric = metricOf(s.id);
    const showMetric = showCode && metric !== '' && pxW >= MIN_METRIC_PX && (viewport.zoom >= MIN_METRIC_ZOOM || selectedId === s.id);
    const badge = badgeOf(s.id);
    const rack = isRack(s);
    const entryExit = s.type === 'entrance' || s.type === 'exit';
    const isCounter = s.type === 'checkout';
    return (
      <g
        key={s.id}
        role="button"
        tabIndex={0}
        aria-label={`${loc.label}, ${loc.detail}${metric ? `, ${metric}` : ''}`}
        aria-pressed={selectedId === s.id}
        className="cursor-pointer outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
        onClick={click(s.id)}
        onKeyDown={keyActivate(() => onSelect(s.id))}
        onPointerEnter={() => onHover(s.id)}
        onPointerLeave={() => onHover(null)}
      >
        {isCounter && (
          <rect x={r.x} y={r.y + r.height + 20} width={r.width} height={62} rx={5} fill={fill} stroke={active ? SELECTED : EDGE} strokeWidth={active ? 3 : 1} opacity={0.9} />
        )}
        <rect
          x={r.x} y={r.y} width={r.width} height={r.height} rx={rack ? 3 : 6}
          fill={entryExit ? (s.type === 'entrance' ? '#DCFCE7' : '#E2E8F0') : fill}
          stroke={active ? SELECTED : hover ? HOVER : isCounter ? '#A855F7' : EDGE}
          strokeWidth={(active ? 3 : hover ? 2 : 1) * Math.max(1, unitsPerPx)}
          strokeDasharray={isCounter ? `${5 * unitsPerPx} ${4 * unitsPerPx}` : undefined}
          style={{ transition: 'fill 160ms ease' }}
        />
        {entryExit && (
          <path d={s.type === 'entrance' ? `M${r.x + 14},${r.y + r.height - 6} v-18 m-6,6 l6,-8 l6,8` : `M${r.x + r.width - 14},${r.y + 6} v18 m-6,-6 l6,8 l6,-8`} fill="none" stroke="#0F172A" strokeWidth={2 * Math.max(1, unitsPerPx)} />
        )}
        {showCode && (
          <text x={rack ? r.x + r.width / 2 : r.x + 8 * Math.max(1, unitsPerPx)} y={rack ? r.y - 6 * unitsPerPx - 2 : r.y + font + 4 * unitsPerPx} textAnchor={rack ? 'middle' : 'start'}
            fontSize={font} fontWeight={700} fill={rack ? '#0F172A' : ink} pointerEvents="none">
            {entryExit ? (s.type === 'entrance' ? 'ENTRANCE' : 'EXIT') : isCounter ? `POS${loc.label.slice(3)} · ${shortCode(s.name)}` : shortCode(s.name)}
          </text>
        )}
        {showCode && rack && (
          <text x={r.x + r.width / 2} y={r.y - 6 * unitsPerPx - 2 - font * 1.05} textAnchor="middle" fontSize={font * 0.88} fill="#475569" pointerEvents="none">
            Aisle {s.aisleNumber}
          </text>
        )}
        {showDetail && !rack && !entryExit && (
          <text x={r.x + 8 * Math.max(1, unitsPerPx)} y={r.y + font * 2.3 + 4 * unitsPerPx} fontSize={font * 0.9} fill={ink} opacity={0.85} pointerEvents="none">
            {shownName}
          </text>
        )}
        {showMetric && !rack && (
          <text x={r.x + 8 * Math.max(1, unitsPerPx)} y={r.y + font * 3.6 + 4 * unitsPerPx} fontSize={font * 0.9} fontWeight={600} fill={ink} pointerEvents="none">
            {metric}
          </text>
        )}
        {badge && isCounter && (
          <g pointerEvents="none">
            <circle cx={r.x + r.width / 2} cy={r.y + r.height / 2} r={Math.min(r.width, r.height) * 0.22} fill="#FFFFFF" stroke="#A855F7" strokeWidth={2 * Math.max(1, unitsPerPx)} />
            <text x={r.x + r.width / 2} y={r.y + r.height / 2 + font * 0.45} textAnchor="middle" fontSize={font * 1.5} fontWeight={700} fill="#6B21A8">{badge}</text>
          </g>
        )}
      </g>
    );
  };

  return (
    <div ref={wrapRef} className="relative w-full">
      <svg
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        className={`block h-auto max-h-[68vh] w-full select-none ${viewport.dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{ touchAction: 'pan-y pinch-zoom' }}
        role="group"
        aria-label="Store floor plan"
        {...viewport.svgHandlers}
      >
        <rect x={0} y={0} width={map.layout.width} height={map.layout.height} rx={4} fill="#FAFBFC" stroke="#64748B" strokeWidth={4 * Math.max(1, unitsPerPx)} />
        {/* Walkways come from the persisted walkway graph, so they always match the shelves and counters. */}
        <g stroke="#E8ECF1" strokeWidth={14} strokeLinecap="round" fill="none" pointerEvents="none">
          {map.edges.map((e, i) => {
            const a = nodes.get(e.source);
            const b = nodes.get(e.target);
            return a && b ? <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} /> : null;
          })}
        </g>
        {map.sections.map(renderSection)}
        {map.shelves.map((sh) => {
          const rack = sh.zoneId ? racks.get(sh.zoneId) : undefined;
          if (!rack) return null;
          const r = shelfRect(sh, rack);
          const active = selectedId === sh.shelfId;
          const hover = hoverId === sh.shelfId;
          const st = styleOf(sh.shelfId);
          return (
            <rect
              key={sh.shelfId} x={r.x} y={r.y} width={r.width} height={r.height} fill={st.fill} stroke={active ? SELECTED : hover ? HOVER : '#94A3B8'}
              strokeWidth={(active ? 3 : hover ? 2 : 0.7) * Math.max(1, unitsPerPx * (active || hover ? 1 : 0.5))} className="cursor-pointer"
              onClick={click(sh.shelfId)} onPointerEnter={() => onHover(sh.shelfId)} onPointerLeave={() => onHover(null)}
            >
              <title>{sh.shelfCode}</title>
            </rect>
          );
        })}
        {selectedLocation?.kind === 'shelf' && !racks.has(selectedLocation.zoneId) && (
          <rect x={selectedLocation.rect.x} y={selectedLocation.rect.y} width={selectedLocation.rect.width} height={selectedLocation.rect.height} fill="none" stroke={SELECTED} strokeWidth={3 * Math.max(1, unitsPerPx)} pointerEvents="none" />
        )}
      </svg>
    </div>
  );
};
