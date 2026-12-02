/**
 * Units and real-world dimensions for the 3D checkout scene.
 *
 * Scene unit = 1 metre, Y up, the map's x axis = scene x, the map's y axis = scene z.
 * Map units -> metres uses the persisted layout's `metersPerUnit` (0.05 m per map unit for the Retail OS plan), so a
 *   rack zone 110 map units wide = 5.5 m, the 1090 x 900 plan = 54.5 m x 45 m.
 * Positions and footprints always come from the persisted map. Fixtures (checkout stations, shelving gondolas, shoppers)
 * are modelled at real-world size and centred on those positions; where the persisted footprint is larger than the
 * fixture (the plan is a design, not a surveyed drawing) the extra space shows as floor.
 */
export const DEFAULT_METERS_PER_UNIT = 0.05;

export interface SceneScale {
  metersPerUnit: number;
  mapWidth: number;
  mapHeight: number;
}

export interface MapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function sceneScale(layout: { metersPerUnit: number; width: number; height: number }): SceneScale {
  return {
    metersPerUnit: layout.metersPerUnit > 0 ? layout.metersPerUnit : DEFAULT_METERS_PER_UNIT,
    mapWidth: layout.width,
    mapHeight: layout.height,
  };
}

/** Centre of a map rectangle in scene metres, as [x, z]. */
export function rectCentre(rect: MapRect, scale: SceneScale): [number, number] {
  return [
    (rect.x + rect.width / 2 - scale.mapWidth / 2) * scale.metersPerUnit,
    (rect.y + rect.height / 2 - scale.mapHeight / 2) * scale.metersPerUnit,
  ];
}

export const metres = (mapUnits: number, scale: SceneScale): number => mapUnits * scale.metersPerUnit;

/** Real-world dimensions in metres. */
export const DIM = {
  personHeight: 1.7,
  queueSpacing: 0.8, // front-to-back distance between standing shoppers
  corridorWidth: 1.4, // between queue barriers
  counterHeight: 0.88,
  counterWidth: 0.82,
  counterLength: 2.35,
  beltWidth: 0.6,
  beltLength: 2.1,
  gondolaWidth: 1.0,
  gondolaHeight: 1.8,
  bayLength: 1.2,
  shelfDepth: 0.42,
  wallHeight: 3.2,
  signHeight: 3.1,
} as const;
