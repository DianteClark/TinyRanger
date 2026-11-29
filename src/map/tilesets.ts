/**
 * Where each terrain piece lives in a biome tileset sheet.
 * Tile coords are in 16px tiles; `px` entries are single source pixels that are
 * stretched to draw outlines/corners, so colors always come from the sheet itself.
 */
export interface TerrainSpec {
  file: string; // under public/assets/tilesets/
  wallTop: [number, number];
  wallFace: [number, number];
  floor: [number, number];
  floorShadow: [number, number]; // floor directly under a wall face
  pitTop: [number, number]; // first pit row: lip of the floor dropping in
  pit: [number, number];
  px: {
    outline: [number, number];
    wallCorner: [number, number]; // rounded outer corner pixels on walls
    floorCorner: [number, number]; // rounded outer corner pixels on floor (around pits)
  };
  /** decoration sprites: x,y,w,h in sheet pixels */
  decor: {
    wallBig: Rect[]; // ~3x3 tiles (trees)
    wallMid: Rect[]; // ~2x2 (small trees, big rocks, stumps)
    wallSmall: Rect[]; // fits in 1 tile
    floor: Rect[]; // ground decals
  };
}
export type Rect = [number, number, number, number];

/** Shared layout used by the 352x288 sheets (Wood, Forest, Foggy Forest, Cave). */
const classicTerrain = {
  wallTop: [2, 6],
  wallFace: [2, 7],
  floor: [5, 11],
  floorShadow: [2, 8],
  pitTop: [2, 12],
  pit: [2, 13],
  px: {
    outline: [2 * 16, 10 * 16],
    wallCorner: [11 * 16 + 1, 9 * 16 + 1],
    floorCorner: [8 * 16 + 1, 13 * 16 + 1],
  },
} as const;

export const TERRAIN: Record<string, TerrainSpec> = {
  wood: {
    file: 'wood__wood_tileset.png',
    ...(classicTerrain as unknown as Omit<TerrainSpec, 'file' | 'decor'>),
    decor: {
      wallBig: [[82, 0, 44, 46], [194, 0, 44, 46]],
      wallMid: [[129, 0, 30, 31], [161, 0, 30, 31], [32, 2, 30, 29], [1, 20, 30, 23], [149, 38, 23, 18], [83, 67, 26, 25]],
      wallSmall: [[64, 16, 16, 15], [49, 33, 14, 13], [65, 81, 14, 14], [54, 80, 9, 6], [39, 83, 9, 5], [19, 86, 9, 5], [49, 87, 9, 7], [33, 90, 8, 4]],
      floor: [[81, 161, 14, 9], [96, 160, 32, 16], [68, 33, 10, 8], [67, 42, 8, 5]],
    },
  },
};
