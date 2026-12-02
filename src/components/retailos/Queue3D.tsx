import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { MapSection, StoreMapData } from '../../services/customer/types';
import { useStoreMap } from './useStoreMap';
import { usePrefersReducedMotion } from './explorer/usePrefersReducedMotion';
import type { ShelfDetail, ZoneMetrics } from '../../types/retail';
import { ActivityFeed } from './queue3d/ActivityFeed';
import { Crowd } from './queue3d/Crowd';
import { Pulse } from './queue3d/Pulse';
import { useChangeFeed, type FeedEvent } from './queue3d/useChangeFeed';
import { rackBody, shelfRect } from './explorer/floorPlan';
import { CameraRig, type CameraMode, type CameraRequest, type OrbitHandle } from './queue3d/CameraRig';
import { Lane, laneGeometry, trimZeros } from './queue3d/Lane';
import { DepartmentFixtures, Shelving } from './queue3d/Shelving';
import type { Detail } from './queue3d/Shopper';
import { SectionSigns } from './queue3d/Signs';
import { StoreShell } from './queue3d/StoreShell';
import { CLOSED_COLOR, CONGESTION_COLOR, type Queue3DCounter } from './queue3d/types';
import { rectCentre, sceneScale } from './queue3d/units';

export type { Queue3DCounter } from './queue3d/types';

interface Queue3DProps {
  storeId: string;
  counters: readonly Queue3DCounter[];
  /** ISO time of the newest queue observation (from the backend, never "now"). */
  observedAt?: string | null;
  /** Whether the live event feed is connected. */
  connected?: boolean;
  /** Selected queue zone id (controlled). Selection made here is reported through `onSelectZone`. */
  selectedZoneId?: string | null;
  onSelectZone?: (zoneId: string) => void;
  /** Changes whenever the selected counter should be brought into view (e.g. after a search). */
  focusNonce?: number;
  /** Changes whenever the view should return to the whole store. */
  resetNonce?: number;
  /** Live zone occupancy: sets how many shoppers walk the floor and which zones they visit. */
  zones?: readonly ZoneMetrics[];
  /** Shoppers in the store right now (store-level reading); falls back to the zone total. */
  occupancy?: number | null;
  /** Live shelf conditions. */
  shelves?: readonly ShelfDetail[];
  /** Render without its own card chrome (inside the map explorer). */
  embedded?: boolean;
}

type Quality = 'full' | 'light';
type DragMode = 'rotate' | 'pan';

const FRESH_SECONDS = 30;
const LOW_CORE_COUNT = 2;
const OVERVIEW_MARGIN = 2.5; // metres around the queue zones
const OVERVIEW_HEIGHT = 3.4;
const STORE_HEIGHT = 3;
const OVERHEAD_POLAR = 0.02;
const counterIndex = (name: string): string | null => trimZeros(/(\d+)\s*$/.exec(name)?.[1]);
const laneNumber = (z: MapSection): number => Number(/^Q(\d+)/.exec(z.name)?.[1] ?? 0);

interface StoreSceneProps {
  map: StoreMapData;
  counters: readonly Queue3DCounter[];
  quality: Quality;
  selectedZone: string | null;
  onSelectLane: (zoneId: string) => void;
  request: CameraRequest;
  controls: React.RefObject<OrbitHandle | null>;
  reduceMotion: boolean;
  zones: readonly ZoneMetrics[];
  shelves: readonly ShelfDetail[];
  occupancy: number | null;
  pulse: FeedEvent | null;
  onCrowdStats: (shown: number, total: number) => void;
}

const StoreScene: React.FC<StoreSceneProps> = ({ map, counters, quality, selectedZone, onSelectLane, request, controls, reduceMotion, zones, shelves, occupancy, pulse, onCrowdStats }) => {
  const scale = useMemo(() => sceneScale(map.layout), [map.layout]);
  const detail: Detail = quality === 'full' ? 'full' : 'light';
  const byIndex = useMemo(() => new Map(counters.map((c) => [counterIndex(c.counterName) ?? c.counterName, c])), [counters]);
  const racks = useMemo(() => map.sections.filter((s) => s.type === 'aisle'), [map.sections]);
  const lanes = useMemo<MapSection[]>(() => map.sections.filter((s) => s.type === 'checkout').sort((a, b) => laneNumber(a) - laneNumber(b)), [map.sections]);

  const { checkouts, store, focus } = useMemo(() => {
    const box = new THREE.Box3();
    for (const zone of lanes) {
      const g = laneGeometry(zone, scale);
      box.expandByPoint(new THREE.Vector3(g.cx - g.width / 2 - OVERVIEW_MARGIN, 0, g.cz - g.depth / 2 - OVERVIEW_MARGIN));
      box.expandByPoint(new THREE.Vector3(g.cx + g.width / 2 + OVERVIEW_MARGIN, OVERVIEW_HEIGHT, g.cz + g.depth / 2 + OVERVIEW_MARGIN));
    }
    if (box.isEmpty()) box.set(new THREE.Vector3(-8, 0, -8), new THREE.Vector3(8, OVERVIEW_HEIGHT, 8));
    const centre = box.getCenter(new THREE.Vector3());
    const w = scale.mapWidth * scale.metersPerUnit;
    const d = scale.mapHeight * scale.metersPerUnit;
    return {
      checkouts: { centre, size: box.getSize(new THREE.Vector3()) },
      store: { centre: new THREE.Vector3(0, 0, 0), size: new THREE.Vector3(w, STORE_HEIGHT, d) },
      focus: [centre.x, centre.z] as [number, number],
    };
  }, [lanes, scale]);

  const selectedStation = useMemo(() => {
    const zone = lanes.find((l) => l.id === selectedZone);
    if (!zone) return null;
    const g = laneGeometry(zone, scale);
    return new THREE.Vector3(g.cx, 0, g.tillZ);
  }, [selectedZone, lanes, scale]);

  // Where the latest change happened, so the scene can pulse there.
  const pulseAt = useMemo(() => {
    if (!pulse) return null;
    const t = pulse.target;
    if (t.kind === 'counter') {
      const zone = lanes.find((l) => (/^Q(\d+)/.exec(l.name)?.[1] ?? '').replace(/^0+/, '') === (/(\d+)\s*$/.exec(t.name)?.[1] ?? '').replace(/^0+/, ''));
      if (!zone) return null;
      const g = laneGeometry(zone, scale);
      return { x: g.cx, z: g.cz, radius: Math.max(g.width, g.depth) * 0.45 };
    }
    if (t.kind === 'shelf') {
      const sh = map.shelves.find((s) => s.shelfId === t.id);
      if (!sh) return null;
      const rack = map.sections.find((s) => s.id === sh.zoneId && s.type === 'aisle');
      const r = shelfRect(sh, rack);
      const [x, z] = rectCentre(r, scale);
      return { x, z, radius: 1.4 };
    }
    const zone = map.sections.find((s) => s.id === t.id);
    if (!zone) return null;
    const [x, z] = rectCentre(zone.type === 'aisle' ? { ...rackBody(zone) } : zone, scale);
    return { x, z, radius: Math.max(zone.width, zone.height) * scale.metersPerUnit * 0.45 };
  }, [pulse, lanes, map, scale]);

  const half = { x: (scale.mapWidth * scale.metersPerUnit) / 2, z: (scale.mapHeight * scale.metersPerUnit) / 2 };

  return (
    <group>
      <StoreShell scale={scale} focus={focus} full={quality === 'full'} />
      <Shelving racks={racks} scale={scale} detail={detail} placements={map.shelves} shelves={shelves} />
      <DepartmentFixtures sections={map.sections} scale={scale} />
      <SectionSigns sections={map.sections} scale={scale} />
      {pulse && pulseAt && <Pulse x={pulseAt.x} z={pulseAt.z} radius={pulseAt.radius} tone={pulse.tone} nonce={pulse.id} reduceMotion={reduceMotion} />}
      <Crowd map={map} scale={scale} zones={zones} detail={detail} reduceMotion={reduceMotion} occupancy={occupancy} onStats={onCrowdStats} />
      {lanes.map((zone, i) => (
        <Lane
          key={zone.id}
          zone={zone}
          laneIndex={i}
          counter={byIndex.get(trimZeros(/^Q(\d+)/.exec(zone.name)?.[1]) ?? '')}
          scale={scale}
          selected={selectedZone === zone.id}
          detail={detail}
          reduceMotion={reduceMotion}
          onSelect={() => onSelectLane(zone.id)}
        />
      ))}
      <CameraRig store={store} checkouts={checkouts} selected={selectedStation} request={request} controls={controls} half={half} reduceMotion={reduceMotion} />
    </group>
  );
};

interface ObservationBadgeProps {
  observedAt?: string | null;
  connected: boolean;
}

/** Freshness comes from the backend observation time and the feed connection - never from the counts changing. */
const ObservationBadge: React.FC<ObservationBadgeProps> = ({ observedAt, connected }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const parsed = observedAt ? Date.parse(observedAt) : NaN;
  const age = Number.isFinite(parsed) ? Math.max(0, Math.floor((now - parsed) / 1000)) : null;
  const fresh = connected && age !== null && age <= FRESH_SECONDS;
  const label = !connected ? 'Disconnected' : age === null ? 'Awaiting observations' : fresh ? `Live · ${age}s ago` : `Stale · ${age}s ago`;
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${fresh ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`} data-testid="queue-3d-freshness">
      {label}
    </span>
  );
};

interface SceneBoundaryProps {
  onLighter: () => void;
  children: React.ReactNode;
}

/** Catches WebGL / scene errors so the rest of the page keeps working; offers the lighter renderer. */
class SceneBoundary extends React.Component<SceneBoundaryProps, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  render(): React.ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-sm text-slate-600" role="alert">
        <p>The 3D scene could not be drawn on this device. Queue counts are unaffected.</p>
        <button
          type="button"
          className="min-h-11 rounded-lg bg-slate-900 px-3 text-sm font-medium text-white"
          onClick={() => {
            this.props.onLighter();
            this.setState({ failed: false });
          }}
        >
          Try lighter rendering
        </button>
      </div>
    );
  }
}

const buttonClass = (disabled = false): string =>
  `min-h-11 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium sm:min-h-9 ${disabled ? 'text-slate-300' : 'text-slate-700 hover:bg-slate-50'}`;

export const Queue3D: React.FC<Queue3DProps> = ({ storeId, counters, observedAt = null, connected = false, selectedZoneId, onSelectZone, focusNonce = 0, resetNonce = 0, zones = [], shelves = [], occupancy = null, embedded = false }) => {
  const { map, failed } = useStoreMap(storeId);
  const reduceMotion = usePrefersReducedMotion();
  const controlsRef = useRef<OrbitHandle>(null);
  const [quality, setQuality] = useState<Quality>(() => (typeof navigator !== 'undefined' && navigator.hardwareConcurrency <= LOW_CORE_COUNT ? 'light' : 'full'));
  const [request, setRequest] = useState<CameraRequest>({ mode: 'store', nonce: 0 });
  const [internalZone, setInternalZone] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragMode>('rotate');
  const [overhead, setOverhead] = useState(false);
  const [zoomKey, setZoomKey] = useState(false);
  const feed = useChangeFeed(counters, shelves, zones);
  const [crowd, setCrowd] = useState<{ shown: number; total: number }>({ shown: 0, total: 0 });
  const selectedZone = selectedZoneId !== undefined ? selectedZoneId : internalZone;
  const hasSelectedCounter = useMemo(() => !!map?.sections.some((s) => s.type === 'checkout' && s.id === selectedZone), [map, selectedZone]);
  const coarsePointer = useMemo(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches, []);

  const ask = (mode: CameraMode, factor?: number) => setRequest((r) => ({ mode, factor, nonce: r.nonce + 1 }));
  const selectLane = (zoneId: string) => {
    setInternalZone(zoneId);
    onSelectZone?.(zoneId);
  };

  // Bring the selected counter into view when the explorer asks for it (e.g. after a search).
  useEffect(() => {
    if (focusNonce > 0 && hasSelectedCounter) setRequest((r) => ({ mode: 'selected', nonce: r.nonce + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new focus request should move the camera
  }, [focusNonce]);

  useEffect(() => {
    if (resetNonce > 0) {
      setOverhead(false);
      setRequest((r) => ({ mode: 'store', nonce: r.nonce + 1 }));
    }
  }, [resetNonce]);

  // Mouse-wheel zoom is opt-in (hold Ctrl / Cmd) so scrolling the page never zooms the scene by accident.
  useEffect(() => {
    const set = (e: KeyboardEvent) => setZoomKey(e.ctrlKey || e.metaKey);
    const clear = () => setZoomKey(false);
    window.addEventListener('keydown', set);
    window.addEventListener('keyup', set);
    window.addEventListener('blur', clear);
    return () => { window.removeEventListener('keydown', set); window.removeEventListener('keyup', set); window.removeEventListener('blur', clear); };
  }, []);

  const toggleOverhead = (on: boolean) => {
    setOverhead(on);
    ask(on ? 'overhead' : 'store');
  };

  return (
    <section className={embedded ? '' : 'rounded-xl border border-slate-200 bg-white p-4 shadow-sm'} data-testid="queue-3d">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {!embedded && <h2 className="text-sm font-semibold tracking-tight text-slate-900">Queue Intelligence · 3D view</h2>}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
          {Object.entries(CONGESTION_COLOR).map(([k, c]) => (
            <span key={k} className="inline-flex items-center gap-1 capitalize"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{k}</span>
          ))}
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CLOSED_COLOR }} />Closed</span>
          <ObservationBadge observedAt={observedAt} connected={connected} />
        </div>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2" role="toolbar" aria-label="3D view controls">
        <button type="button" className={buttonClass()} onClick={() => ask('store')}>Fit to store</button>
        <button type="button" className={buttonClass()} onClick={() => ask('checkouts')}>Checkouts</button>
        <button type="button" className={buttonClass(!hasSelectedCounter)} disabled={!hasSelectedCounter} onClick={() => ask('selected')}>Selected counter</button>
        <button type="button" className={buttonClass()} onClick={() => ask('zoom', 0.7)} aria-label="Zoom in">Zoom in</button>
        <button type="button" className={buttonClass()} onClick={() => ask('zoom', 1 / 0.7)} aria-label="Zoom out">Zoom out</button>
        <button type="button" className={buttonClass()} onClick={() => { setOverhead(false); ask('store'); }}>Reset view</button>
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600">
        <fieldset className="inline-flex items-center gap-2" disabled={overhead}>
          <legend className="sr-only">Mouse drag action</legend>
          <span className="font-medium">Drag to:</span>
          {(['rotate', 'pan'] as const).map((mode) => (
            <label key={mode} className="inline-flex min-h-11 items-center gap-1 capitalize sm:min-h-0">
              <input type="radio" name="queue3d-drag" checked={(overhead ? 'pan' : drag) === mode} onChange={() => setDrag(mode)} />
              {mode}
            </label>
          ))}
        </fieldset>
        <label className="inline-flex min-h-11 items-center gap-1.5 sm:min-h-0"><input type="checkbox" checked={overhead} onChange={(e) => toggleOverhead(e.target.checked)} />Overhead view (locked)</label>
        <label className="inline-flex min-h-11 items-center gap-1.5 sm:min-h-0"><input type="checkbox" checked={quality === 'light'} onChange={(e) => setQuality(e.target.checked ? 'light' : 'full')} />Lighter rendering</label>
        <span className="text-slate-400">Hold Ctrl / ⌘ and scroll to zoom</span>
      </div>

      <div className="relative h-[420px] w-full overflow-hidden rounded-lg bg-gradient-to-b from-slate-100 to-slate-200 sm:h-[480px]">
        {map && !failed && <ActivityFeed events={feed} />}
        {failed ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-600" role="alert">
            The store map could not be loaded, so the 3D view is unavailable.
          </div>
        ) : !map ? (
          <div className="h-full animate-pulse" aria-label="Loading store map" />
        ) : (
          <SceneBoundary onLighter={() => setQuality('light')}>
            <Canvas key={quality} shadows={quality === 'full'} dpr={quality === 'full' ? [1, 1.75] : 1} camera={{ position: [0, 40, 60], fov: 40, near: 0.1, far: 400 }}>
              <StoreScene map={map} counters={counters} quality={quality} selectedZone={selectedZone ?? null} onSelectLane={selectLane} request={request} controls={controlsRef} reduceMotion={reduceMotion} zones={zones} shelves={shelves} occupancy={occupancy} pulse={feed[0] ?? null} onCrowdStats={(shown, total) => setCrowd({ shown, total })} />
              <OrbitControls
                ref={controlsRef}
                makeDefault
                enablePan
                enableRotate={!overhead}
                enableZoom={zoomKey || coarsePointer}
                screenSpacePanning={overhead}
                enableDamping={!reduceMotion}
                dampingFactor={0.08}
                minDistance={2.5}
                maxDistance={90}
                minPolarAngle={overhead ? 0 : 0.25}
                maxPolarAngle={overhead ? OVERHEAD_POLAR : 1.38}
                mouseButtons={{ LEFT: overhead || drag === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
                touches={{ ONE: overhead || drag === 'pan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
              />
            </Canvas>
          </SceneBoundary>
        )}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        {crowd.total > 0 ? `Showing ${crowd.shown} of ${crowd.total} shoppers in store. ` : ''}Shopper positions are illustrative; counts come from the cameras. Lane counts come from queue observations.
        {map ? ` Scale: 1 map unit = ${map.layout.metersPerUnit} m; fixtures are drawn at real-world size.` : ''}
      </p>
    </section>
  );
};
