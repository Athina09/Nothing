import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Rect } from './floorPlan';

export interface ViewBox { x: number; y: number; w: number; h: number }

const MAX_ZOOM = 8; // relative to the fitted store
const ZOOM_STEP = 1.45;
const ANIMATION_MS = 380;
const DRAG_THRESHOLD_PX = 4;
const FOCUS_FILL = 0.38; // a focused location fills about this share of the view
const PAN_STEP = 0.18; // share of the view moved by an arrow key

const sameBox = (a: ViewBox, b: ViewBox): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
const ease = (t: number): number => 1 - Math.pow(1 - t, 3);

export interface MapViewport {
  view: ViewBox;
  /** 1 = the whole store fitted; larger = zoomed in. */
  zoom: number;
  isFitted: boolean;
  dragging: boolean;
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  focus: (rect: Rect) => void;
  panByShare: (dx: number, dy: number) => void;
  /** True when the pointer gesture that just ended was a drag, so the click that follows must be ignored. */
  consumeDrag: () => boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  svgHandlers: {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => void;
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => void;
    onPointerUp: (e: React.PointerEvent<SVGSVGElement>) => void;
    onPointerCancel: (e: React.PointerEvent<SVGSVGElement>) => void;
  };
}

/** Pan / zoom state for the 2D map. Drag pans, buttons / keys zoom, the wheel zooms only with Ctrl or Cmd so page scrolling never zooms by accident. */
export function useMapViewport(fitBox: ViewBox | null, reducedMotion: boolean): MapViewport {
  const [view, setView] = useState<ViewBox>(fitBox ?? { x: 0, y: 0, w: 1, h: 1 });
  const [dragging, setDragging] = useState(false);
  const viewRef = useRef(view);
  const frame = useRef<number | null>(null);
  const drag = useRef<{ x: number; y: number; view: ViewBox; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  viewRef.current = view;

  const fitKey = fitBox ? `${fitBox.x},${fitBox.y},${fitBox.w},${fitBox.h}` : '';
  const fitRef = useRef(fitBox);
  fitRef.current = fitBox;

  const clamp = useCallback((v: ViewBox): ViewBox => {
    const f = fitRef.current;
    if (!f) return v;
    const w = Math.min(f.w, Math.max(f.w / MAX_ZOOM, v.w));
    const h = (w / f.w) * f.h;
    const x = Math.min(f.x + f.w - w * 0.25, Math.max(f.x - w * 0.75, v.x));
    const y = Math.min(f.y + f.h - h * 0.25, Math.max(f.y - h * 0.75, v.y));
    return { x, y, w, h };
  }, []);

  const animateTo = useCallback((target: ViewBox) => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    const goal = clamp(target);
    if (reducedMotion || sameBox(goal, viewRef.current)) {
      setView(goal);
      return;
    }
    const from = viewRef.current;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ANIMATION_MS);
      const k = ease(t);
      setView({ x: from.x + (goal.x - from.x) * k, y: from.y + (goal.y - from.y) * k, w: from.w + (goal.w - from.w) * k, h: from.h + (goal.h - from.h) * k });
      frame.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    frame.current = requestAnimationFrame(step);
  }, [clamp, reducedMotion]);

  // The whole store is fitted whenever the plan (or its bounds) changes.
  useEffect(() => {
    if (fitRef.current) setView(fitRef.current);
  }, [fitKey]);
  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); }, []);

  const zoomAbout = useCallback((factor: number, ax?: number, ay?: number) => {
    const v = viewRef.current;
    const f = fitRef.current;
    if (!f) return;
    const w = Math.min(f.w, Math.max(f.w / MAX_ZOOM, v.w / factor));
    const h = (w / f.w) * f.h;
    const cx = ax ?? v.x + v.w / 2;
    const cy = ay ?? v.y + v.h / 2;
    const rx = (cx - v.x) / v.w;
    const ry = (cy - v.y) / v.h;
    animateTo({ x: cx - rx * w, y: cy - ry * h, w, h });
  }, [animateTo]);

  const fit = useCallback(() => { if (fitRef.current) animateTo(fitRef.current); }, [animateTo]);
  const focus = useCallback((rect: Rect) => {
    const f = fitRef.current;
    if (!f) return;
    const w = Math.min(f.w, Math.max(f.w / MAX_ZOOM, Math.max(rect.width / FOCUS_FILL, (rect.height / FOCUS_FILL) * (f.w / f.h), f.w / 4)));
    const h = (w / f.w) * f.h;
    animateTo({ x: rect.x + rect.width / 2 - w / 2, y: rect.y + rect.height / 2 - h / 2, w, h });
  }, [animateTo]);
  const panByShare = useCallback((dx: number, dy: number) => {
    const v = viewRef.current;
    animateTo({ ...v, x: v.x + dx * v.w * PAN_STEP, y: v.y + dy * v.h * PAN_STEP });
  }, [animateTo]);

  const scaleOf = (el: SVGSVGElement, v: ViewBox): number => {
    const r = el.getBoundingClientRect();
    return Math.max(v.w / Math.max(r.width, 1), v.h / Math.max(r.height, 1));
  };

  const svgHandlers = useMemo(() => ({
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button !== 0) return;
      dragged.current = false;
      drag.current = { x: e.clientX, y: e.clientY, view: viewRef.current, moved: false };
    },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => {
      const d = drag.current;
      if (!d) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      if (!d.moved) { d.moved = true; setDragging(true); e.currentTarget.setPointerCapture(e.pointerId); }
      const s = scaleOf(e.currentTarget, d.view);
      if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null; }
      setView(clamp({ ...d.view, x: d.view.x - dx * s, y: d.view.y - dy * s }));
    },
    onPointerUp: (e: React.PointerEvent<SVGSVGElement>) => {
      if (drag.current?.moved) {
        dragged.current = true;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      }
      drag.current = null;
      setDragging(false);
    },
    onPointerCancel: () => { drag.current = null; setDragging(false); },
  }), [clamp]);

  // Wheel zooms only with Ctrl / Cmd (a trackpad pinch sets ctrlKey too); a plain wheel scrolls the page.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const svg = el.querySelector('svg');
      if (!svg) return;
      const r = svg.getBoundingClientRect();
      const v = viewRef.current;
      const s = Math.max(v.w / Math.max(r.width, 1), v.h / Math.max(r.height, 1));
      zoomAbout(e.deltaY < 0 ? 1.2 : 1 / 1.2, v.x + (e.clientX - r.left) * s, v.y + (e.clientY - r.top) * s);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAbout]);

  const zoom = fitBox ? fitBox.w / view.w : 1;
  return {
    view, zoom, isFitted: zoom < 1.02, dragging,
    zoomIn: () => zoomAbout(ZOOM_STEP), zoomOut: () => zoomAbout(1 / ZOOM_STEP), fit, focus, panByShare,
    consumeDrag: () => { const was = dragged.current; dragged.current = false; return was; },
    containerRef, svgHandlers,
  };
}
