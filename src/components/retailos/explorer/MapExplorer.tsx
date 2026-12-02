import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ShelfDetail, ZoneMetrics } from '../../../types/retail';
import type { Queue3DCounter } from '../queue3d/types';
import { useStoreMap } from '../useStoreMap';
import { buildLocations, counterNumber, isCounterZone, queueNumber, validateFloorPlan, type MapLocation } from './floorPlan';
import { LAYERS, STOCK_FILL, STOCK_LABEL, STOCK_RANK, TABS, type ExplorerTab, type Layer, type LocationDetailModel, type StockLevel } from './explorerTypes';
import { LocationDetails } from './LocationDetails';
import { LocationList } from './LocationList';
import { LocationSearch } from './LocationSearch';
import { MapView2D, type LayerStyle } from './MapView2D';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';
import { useMapViewport, type ViewBox } from './useMapViewport';

// The 3D scene (three.js) is only fetched when the 3D tab is opened.
const Queue3D = lazy(() => import('../Queue3D').then((m) => ({ default: m.Queue3D })));

const Loading3D: React.FC = () => (
  <div className="flex h-[420px] flex-col items-center justify-center gap-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-500" role="status">
    <div className="h-1.5 w-48 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-1/3 animate-pulse rounded-full bg-blue-500" /></div>
    Loading 3D view…
  </div>
);

const NEUTRAL = '#F1F5F9';
const PLAN_PADDING = 12;
const QUEUE_FILL = { optimal: '#DCFCE7', moderate: '#FEF3C7', high: '#FFEDD5', critical: '#FEE2E2', closed: '#E2E8F0' } as const;
const DARK_INTENSITY = 0.7;
const intensityFill = (ratio: number): string => `hsl(215 85% ${96 - Math.min(Math.max(ratio, 0), 1) * 40}%)`;
const dash = '–';

const stockOf = (s: ShelfDetail | undefined): StockLevel =>
  !s ? 'unknown' : s.condition === 'out_of_stock' ? 'empty' : s.condition === 'low_stock' ? 'low' : s.condition === 'in_stock' ? 'healthy' : 'unknown';
const worst = (levels: readonly StockLevel[]): StockLevel => levels.reduce<StockLevel>((w, l) => (STOCK_RANK[l] > STOCK_RANK[w] ? l : w), 'unknown');

interface MapExplorerProps {
  storeId: string;
  zones: readonly ZoneMetrics[];
  shelves: readonly ShelfDetail[];
  counters: readonly Queue3DCounter[];
  connected: boolean;
  observedAt?: string | null;
  cameraPanel?: React.ReactNode;
  initialTab?: ExplorerTab;
  initialLayer?: Layer;
  /** Opens the existing counter details for a counter name such as "POS02". */
  onOpenCounter?: (counterName: string) => void;
  /** False when the store has no observations yet. */
  dataAvailable?: boolean;
  /** Reports the selected location (null when cleared) so the page can keep its own panels in sync. */
  onSelectionChange?: (selection: { id: string; kind: MapLocation['kind']; zoneId: string } | null) => void;
  /** A zone id selected elsewhere on the page (e.g. an insight card); highlighted without moving the view. */
  externalSelectedId?: string | null;
  /** Ask the map to focus a location (zone / shelf / counter id or "POS02"); a new nonce re-focuses even the same target. */
  focusRequest?: { target: string; nonce: number } | null;
  /** `side` puts the details panel beside the map (wide pages); `stacked` puts it underneath (narrow columns). */
  detailsLayout?: 'side' | 'stacked';
}

const pill = (active: boolean): string =>
  `min-h-11 rounded-md px-3 text-sm sm:min-h-9 ${active ? 'bg-white font-medium text-slate-900 ring-1 ring-slate-300' : 'text-slate-600 hover:text-slate-900'}`;
const toolButton = 'inline-flex min-h-11 items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-700 hover:bg-slate-50 sm:min-h-9';

export const MapExplorer: React.FC<MapExplorerProps> = ({ storeId, zones, shelves, counters, connected, observedAt = null, cameraPanel, initialTab = '2d', initialLayer = 'occupancy', onOpenCounter, dataAvailable = true, onSelectionChange, externalSelectedId, focusRequest, detailsLayout = 'side' }) => {
  const { map, failed } = useStoreMap(storeId);
  const reduceMotion = usePrefersReducedMotion();
  const [tab, setTab] = useState<ExplorerTab>(initialTab);
  const [layer, setLayer] = useState<Layer>(initialLayer);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [listMode, setListMode] = useState(false);
  const [query, setQuery] = useState('');
  const [focusNonce, setFocusNonce] = useState(0);
  const [resetNonce, setResetNonce] = useState(0);
  const [showIssues, setShowIssues] = useState(false);
  const [params, setParams] = useSearchParams();
  const handledFocus = useRef<string | null>(null);
  const tabs = cameraPanel ? TABS : TABS.filter((t) => t.id !== 'camera');

  const fitBox = useMemo<ViewBox | null>(() => (map ? { x: -PLAN_PADDING, y: -PLAN_PADDING, w: map.layout.width + PLAN_PADDING * 2, h: map.layout.height + PLAN_PADDING * 2 } : null), [map]);
  const viewport = useMapViewport(fitBox, reduceMotion);

  const locations = useMemo(() => (map ? buildLocations(map) : []), [map]);
  const byId = useMemo(() => new Map<string, MapLocation>(locations.map((l) => [l.id, l])), [locations]);
  const issues = useMemo(() => (map ? validateFloorPlan(map) : []), [map]);

  const zoneById = useMemo(() => new Map(zones.map((z) => [z.zoneId, z])), [zones]);
  const shelfById = useMemo(() => new Map(shelves.map((s) => [s.id, s])), [shelves]);
  const counterByNumber = useMemo(() => new Map(counters.map((c) => [counterNumber(c.counterName) ?? c.counterName, c])), [counters]);
  const shelvesByZone = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const sh of map?.shelves ?? []) if (sh.zoneId) out.set(sh.zoneId, [...(out.get(sh.zoneId) ?? []), sh.shelfId]);
    return out;
  }, [map]);
  const maxOccupancy = useMemo(() => Math.max(0.01, ...zones.map((z) => (z.currentOccupancy !== null && z.capacityLimit > 0 ? z.currentOccupancy / z.capacityLimit : 0))), [zones]);
  const maxDwell = useMemo(() => Math.max(1, ...zones.map((z) => z.avgDwellMinutes ?? 0)), [zones]);

  const zoneStock = useCallback((zoneId: string): StockLevel => worst((shelvesByZone.get(zoneId) ?? []).map((id) => stockOf(shelfById.get(id)))), [shelvesByZone, shelfById]);
  const counterOfLocation = useCallback((l: MapLocation): Queue3DCounter | undefined => {
    const zone = map?.sections.find((s) => s.id === l.zoneId);
    return zone && isCounterZone(zone) ? counterByNumber.get(queueNumber(zone.name) ?? '') : undefined;
  }, [map, counterByNumber]);
  const isClosed = (c: Queue3DCounter | undefined): boolean => !c || c.status === 'closed' || c.status === 'standby';

  const intensityOf = useCallback((l: MapLocation): number | null => {
    const z = zoneById.get(l.zoneId);
    if (!z || l.kind === 'shelf') return null;
    if (layer === 'occupancy') return z.currentOccupancy === null || z.capacityLimit <= 0 ? null : z.currentOccupancy / z.capacityLimit / maxOccupancy;
    if (layer === 'dwell') return z.avgDwellMinutes === null ? null : z.avgDwellMinutes / maxDwell;
    return null;
  }, [zoneById, layer, maxOccupancy, maxDwell]);

  const styleOf = useCallback((id: string): LayerStyle => {
    const l = byId.get(id);
    const plain: LayerStyle = { fill: NEUTRAL, ink: '#0F172A' };
    if (!l) return plain;
    if (layer === 'inventory') {
      if (l.kind === 'shelf') return { fill: STOCK_FILL[stockOf(shelfById.get(id))], ink: '#0F172A' };
      return (shelvesByZone.get(l.zoneId)?.length ?? 0) > 0 && l.kind !== 'counter' ? { fill: STOCK_FILL[zoneStock(l.zoneId)], ink: '#0F172A' } : plain;
    }
    if (layer === 'queues') {
      if (l.kind === 'shelf') return { fill: '#FFFFFF', ink: '#0F172A' };
      if (l.kind !== 'counter') return plain;
      const c = counterOfLocation(l);
      return { fill: isClosed(c) ? QUEUE_FILL.closed : QUEUE_FILL[c!.congestion], ink: '#0F172A' };
    }
    if (l.kind === 'shelf') return { fill: '#FFFFFF', ink: '#0F172A' };
    const i = intensityOf(l);
    return i === null ? plain : { fill: intensityFill(i), ink: i > DARK_INTENSITY ? '#FFFFFF' : '#0F172A' };
  }, [byId, layer, shelfById, shelvesByZone, zoneStock, counterOfLocation, intensityOf]);

  const metricOf = useCallback((id: string): string => {
    const l = byId.get(id);
    if (!l) return '';
    const z = zoneById.get(l.zoneId);
    if (layer === 'inventory') {
      if (l.kind === 'shelf') { const s = shelfById.get(id); return s?.availabilityPercentage != null ? `${Math.round(s.availabilityPercentage)}% stocked` : STOCK_LABEL.unknown; }
      return (shelvesByZone.get(l.zoneId)?.length ?? 0) > 0 ? STOCK_LABEL[zoneStock(l.zoneId)] : '';
    }
    if (layer === 'queues') {
      if (l.kind !== 'counter') return '';
      const c = counterOfLocation(l);
      return !c ? 'No data' : isClosed(c) ? 'Closed' : `${c.waiting ?? dash} waiting${c.waitMinutes != null ? ` · ${c.waitMinutes.toFixed(1)} min` : ''}`;
    }
    if (l.kind === 'shelf' || !z) return '';
    if (layer === 'occupancy') return z.currentOccupancy === null ? 'No reading' : `${z.currentOccupancy} shoppers`;
    return z.avgDwellMinutes === null ? 'No reading' : `${z.avgDwellMinutes.toFixed(1)} min`;
  }, [byId, zoneById, layer, shelfById, shelvesByZone, zoneStock, counterOfLocation]);

  const badgeOf = useCallback((id: string): string | null => {
    const l = byId.get(id);
    if (layer !== 'queues' || !l || l.kind !== 'counter') return null;
    const c = counterOfLocation(l);
    return isClosed(c) ? dash : String(c!.waiting ?? dash);
  }, [byId, layer, counterOfLocation]);

  const detail = useMemo<LocationDetailModel | null>(() => {
    const l = selectedId ? byId.get(selectedId) : undefined;
    if (!l) return null;
    const z = zoneById.get(l.zoneId);
    const shelvesHere = (shelvesByZone.get(l.zoneId) ?? []).map((id) => ({ id, code: byId.get(id)?.label ?? id, status: STOCK_LABEL[stockOf(shelfById.get(id))] }));
    if (l.kind === 'shelf') {
      const s = shelfById.get(l.id);
      return {
        id: l.id, title: l.label, subtitle: l.detail,
        rows: [
          { label: 'Category', value: s?.category ?? dash },
          { label: 'Stock', value: s?.availabilityPercentage != null ? `${Math.round(s.availabilityPercentage)}%` : dash },
          { label: 'Units visible', value: s ? `${s.detectedVisibleUnits ?? dash} of ${s.capacityUnits}` : dash },
          { label: 'Condition', value: STOCK_LABEL[stockOf(s)] },
          { label: 'Last observation', value: s?.lastObservation ?? dash },
        ],
        shelves: [],
      };
    }
    if (l.kind === 'counter') {
      const c = counterOfLocation(l);
      return {
        id: l.id, title: l.label, subtitle: l.detail, counterName: c?.counterName,
        rows: [
          { label: 'People waiting', value: c ? (isClosed(c) ? 'Lane closed' : String(c.waiting ?? dash)) : 'No data' },
          { label: 'Estimated wait', value: c?.waitMinutes != null && !isClosed(c) ? `${c.waitMinutes.toFixed(1)} min` : dash },
          { label: 'Status', value: c ? (isClosed(c) ? 'Closed' : 'Open') : dash },
          { label: 'Congestion', value: c && !isClosed(c) ? c.congestion : dash },
        ],
        shelves: [],
      };
    }
    if (l.kind === 'entrance' || l.kind === 'exit') return { id: l.id, title: l.label, subtitle: 'Store door', rows: [{ label: 'Type', value: l.kind === 'entrance' ? 'Entrance' : 'Exit' }], shelves: [] };
    return {
      id: l.id, title: l.label, subtitle: l.detail,
      rows: [
        { label: 'Visitors in period', value: z ? z.totalVisitors.toLocaleString() : dash },
        { label: 'Shoppers now', value: z?.currentOccupancy != null ? String(z.currentOccupancy) : dash },
        { label: 'Zone capacity', value: z ? String(z.capacityLimit) : dash },
        { label: 'Average dwell', value: z?.avgDwellMinutes != null ? `${z.avgDwellMinutes.toFixed(1)} min` : dash },
        { label: 'Peak hour', value: z?.peakHour ?? dash },
        { label: 'Cameras', value: z?.monitoredByCameras?.length ? z.monitoredByCameras.join(', ') : dash },
        { label: 'Shelf condition', value: shelvesHere.length ? STOCK_LABEL[zoneStock(l.zoneId)] : dash },
      ],
      shelves: shelvesHere,
    };
  }, [selectedId, byId, zoneById, shelvesByZone, shelfById, counterOfLocation, zoneStock]);

  // The deep link stays in the URL until the user interacts, so it survives the page remounting while data loads.
  const dropFocusParam = useCallback(() => {
    if (!params.has('focus')) return;
    const next = new URLSearchParams(params);
    next.delete('focus');
    setParams(next, { replace: true });
  }, [params, setParams]);

  /** Select a location; `focus` also centres it (2D) / brings it into view (3D) and offers "Back to store overview". */
  const pick = useCallback((id: string, focus: boolean, fromLink = false) => {
    const l = byId.get(id);
    if (!l) return;
    if (!fromLink) dropFocusParam();
    setSelectedId(id);
    if (!focus) return;
    setFocused(true);
    if (tab === 'camera') setTab('2d');
    setListMode(false);
    viewport.focus(l.rect);
    setFocusNonce((n) => n + 1);
    // On small screens the details open as a bottom sheet; keep the map's top part (and the focused location) on screen above it.
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      requestAnimationFrame(() => document.getElementById('explorer-panel')?.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' }));
    }
  }, [byId, tab, viewport, reduceMotion, dropFocusParam]);

  const clear = useCallback(() => { dropFocusParam(); setSelectedId(null); }, [dropFocusParam]);
  const backToOverview = useCallback(() => {
    viewport.fit();
    setFocused(false);
    setResetNonce((n) => n + 1);
  }, [viewport]);

  // Keep the page in sync: report the selection, and accept a selection made elsewhere on the page.
  const reported = useRef<string | null>(null);
  const reportedZone = useRef<string | null>(null);
  useEffect(() => {
    const l = selectedId ? byId.get(selectedId) : undefined;
    reported.current = l ? l.id : null;
    reportedZone.current = l ? l.zoneId : null;
    onSelectionChange?.(l ? { id: l.id, kind: l.kind, zoneId: l.zoneId } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- report only when the selection itself changes
  }, [selectedId, byId]);
  useEffect(() => {
    if (externalSelectedId !== undefined && externalSelectedId !== null && externalSelectedId !== reported.current && externalSelectedId !== reportedZone.current && byId.has(externalSelectedId)) setSelectedId(externalSelectedId);
  }, [externalSelectedId, byId]);

  const resolveTarget = useCallback((target: string): MapLocation | undefined => {
    if (!map) return undefined;
    const lower = target.toLowerCase();
    const counterMatch = /^(?:cnt-|pos)0*(\d+)$/.exec(lower);
    return (
      byId.get(target) ??
      (counterMatch ? locations.find((l) => l.kind === 'counter' && queueNumber(map.sections.find((z) => z.id === l.zoneId)?.name ?? '') === counterMatch[1]) : undefined) ??
      locations.find((l) => l.label.toLowerCase() === lower)
    );
  }, [map, byId, locations]);

  // Deep link: ?focus=<zone id | shelf id | counter id | POS02> takes the user straight to that location (used by alerts).
  useEffect(() => {
    const target = params.get('focus');
    if (!target || !map || handledFocus.current === target) return;
    handledFocus.current = target;
    const found = resolveTarget(target);
    if (found) pick(found.id, true, true);
  }, [params, map, resolveTarget, pick]);

  // Focus requested by the page (a row in a list, for example).
  const lastRequest = useRef(0);
  useEffect(() => {
    if (!focusRequest || !map || focusRequest.nonce === lastRequest.current) return;
    lastRequest.current = focusRequest.nonce;
    const found = resolveTarget(focusRequest.target);
    if (found) pick(found.id, true, true);
  }, [focusRequest, map, resolveTarget, pick]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { clear(); return; }
    if (tab !== '2d' || listMode) return;
    const t = e.target as HTMLElement;
    if (t.tagName === 'INPUT') return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); viewport.zoomIn(); }
    else if (e.key === '-') { e.preventDefault(); viewport.zoomOut(); }
    else if (e.key === '0') { e.preventDefault(); viewport.fit(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); viewport.panByShare(-1, 0); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); viewport.panByShare(1, 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); viewport.panByShare(0, -1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); viewport.panByShare(0, 1); }
  };

  const onTabKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === tab);
    if (e.key === 'ArrowRight') setTab(tabs[(i + 1) % tabs.length].id);
    if (e.key === 'ArrowLeft') setTab(tabs[(i + tabs.length - 1) % tabs.length].id);
  };

  const layerDisabled = (id: Layer): boolean => id === 'queues' && counters.length === 0;
  const selectedZone = selectedId ? byId.get(selectedId)?.zoneId ?? null : null;
  const selectedCounterZone = selectedZone && map?.sections.some((s) => s.id === selectedZone && isCounterZone(s)) ? selectedZone : null;

  return (
    <section className="rounded-lg border border-slate-200 bg-white" data-testid="map-explorer" onKeyDown={onKey}>
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2">
        <div role="tablist" aria-label="Store view" className="inline-flex gap-1 rounded-lg bg-slate-100 p-1" onKeyDown={onTabKey}>
          {tabs.map((t) => (
            <button key={t.id} id={`explorer-tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id} aria-controls="explorer-panel" tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)} className={pill(tab === t.id)}>{t.label}</button>
          ))}
        </div>
        <LocationSearch locations={locations} onPick={(id) => pick(id, true)} query={query} onQueryChange={setQuery} />
        <div role="group" aria-label="Map layer" className="inline-flex gap-1 rounded-lg bg-slate-100 p-1">
          {LAYERS.map((l) => (
            <button key={l.id} type="button" aria-pressed={layer === l.id} disabled={layerDisabled(l.id)} title={layerDisabled(l.id) ? 'No queue data on this page' : undefined} onClick={() => setLayer(l.id)} className={`${pill(layer === l.id)} disabled:opacity-40`}>{l.label}</button>
          ))}
        </div>
        {tab === '2d' && (
          <div role="group" aria-label="Map or list" className="inline-flex gap-1 rounded-lg bg-slate-100 p-1">
            <button type="button" aria-pressed={!listMode} onClick={() => setListMode(false)} className={pill(!listMode)}>Map</button>
            <button type="button" aria-pressed={listMode} onClick={() => setListMode(true)} className={pill(listMode)}>List</button>
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
          {map && issues.length > 0 && (
            <button type="button" onClick={() => setShowIssues((v) => !v)} className="font-medium text-amber-800 underline-offset-2 hover:underline" aria-expanded={showIssues}>
              Floor plan check: {issues.length} issue{issues.length > 1 ? 's' : ''}
            </button>
          )}
          <span className={connected ? '' : 'font-medium text-amber-800'}>{connected ? 'Live' : 'Disconnected'}</span>
        </div>
      </div>

      {showIssues && map && (
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700" data-testid="floor-plan-issues">
          {issues.length === 0 ? <p>No missing geometry, duplicate ids, out-of-bounds or overlapping fixtures, and every walkway point is reachable from the entrance.</p> : (
            <ul className="list-disc space-y-1 pl-4">{issues.map((i, n) => <li key={n}><span className="font-semibold uppercase">{i.severity}</span> · {i.message}</li>)}</ul>
          )}
        </div>
      )}

      {!connected && <p className="border-b border-slate-200 px-4 py-2 text-xs font-medium text-amber-800" role="status">Disconnected from the live feed - showing the last stored values.</p>}
      {!dataAvailable && <p className="border-b border-slate-200 px-4 py-2 text-xs text-slate-600" role="status">No observations are available yet for this store, so metric values show as unavailable.</p>}

      <div className={`grid grid-cols-1 ${detailsLayout === 'side' ? 'lg:grid-cols-[minmax(0,1fr)_300px]' : ''}`}>
        <div id="explorer-panel" role="tabpanel" aria-labelledby={`explorer-tab-${tab}`} className="p-3 sm:p-4">
          {failed ? (
            <div className="grid h-72 place-items-center px-6 text-center text-sm text-slate-600" role="alert">The store map could not be loaded, so the map views are unavailable.</div>
          ) : !map ? (
            <div className="h-72 animate-pulse rounded-lg bg-slate-100" aria-label="Loading store map" />
          ) : tab === '2d' ? (
            listMode ? (
              <LocationList locations={locations} query={query} metricOf={metricOf} selectedId={selectedId} onPick={(id) => pick(id, true)} />
            ) : (
              <>
                <div className="relative">
                <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-white p-1" role="toolbar" aria-label="Map view controls">
                  <button type="button" className={toolButton} onClick={viewport.zoomIn} aria-label="Zoom in">+ <span className="hidden sm:inline">Zoom in</span></button>
                  <button type="button" className={toolButton} onClick={viewport.zoomOut} aria-label="Zoom out">− <span className="hidden sm:inline">Zoom out</span></button>
                  <button type="button" className={toolButton} onClick={viewport.fit}>Fit to store</button>
                  <button type="button" className={toolButton} onClick={() => { viewport.fit(); setFocused(false); clear(); }}>Reset view</button>
                  <span className="px-1 text-xs text-slate-600" title="Drag to pan. Ctrl or ⌘ + scroll to zoom.">{Math.round(viewport.zoom * 100)}%</span>
                  {(focused || !viewport.isFitted) && (
                    <button type="button" onClick={backToOverview} className={`${toolButton} font-medium text-blue-700`}>← Back to store overview</button>
                  )}
                </div>
              <MapView2D map={map} locations={byId} selectedId={selectedId} hoverId={hoverId} onHover={setHoverId} onSelect={(id) => pick(id, false)} viewport={viewport} styleOf={styleOf} metricOf={metricOf} badgeOf={badgeOf} />
              </div>
              </>
            )
          ) : tab === '3d' ? (
            <Suspense fallback={<Loading3D />}>
              <Queue3D storeId={storeId} counters={counters} observedAt={observedAt} connected={connected} selectedZoneId={selectedCounterZone} onSelectZone={(zoneId) => pick(zoneId, false)} focusNonce={focusNonce} resetNonce={resetNonce} embedded />
            </Suspense>
          ) : (
            cameraPanel ?? <p className="p-6 text-sm text-slate-500">No camera view is available on this page.</p>
          )}

          {map && tab === '2d' && !listMode && (
            <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600" aria-label="Legend" data-testid="map-legend">
              {layer === 'inventory' && (['healthy', 'low', 'empty', 'unknown'] as const).map((l) => (
                <span key={l} className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-sm border border-slate-300" style={{ background: STOCK_FILL[l] }} />{STOCK_LABEL[l]}</span>
              ))}
              {layer === 'queues' && (['optimal', 'moderate', 'high', 'critical', 'closed'] as const).map((l) => (
                <span key={l} className="inline-flex items-center gap-1 capitalize"><span className="h-3 w-3 rounded-sm border border-slate-300" style={{ background: QUEUE_FILL[l] }} />{l}</span>
              ))}
              {layer === 'queues' && <span>Number = people waiting</span>}
              {(layer === 'occupancy' || layer === 'dwell') && (
                <><span>Lower {layer}</span><span className="h-2 w-28 rounded" style={{ background: 'linear-gradient(90deg, #EDF4FE, #2F7DE8)' }} /><span>Higher {layer}</span><span className="text-slate-400">(relative to the busiest zone)</span></>
              )}
            </div>
          )}
        </div>

        <LocationDetails stacked={detailsLayout === 'stacked'} detail={detail} onSelectShelf={(id) => pick(id, true)} onOpenCounter={onOpenCounter} onClear={clear} onBackToOverview={focused ? backToOverview : undefined} />
      </div>
    </section>
  );
};
