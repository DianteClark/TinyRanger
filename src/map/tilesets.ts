import biomes from './biomes.json';
import decorData from './decor.json';

export type Rect = [number, number, number, number];
/** A terrain piece: a 16px tile [col,row], or a flat fill sampled from a tile's center pixel. */
export type Piece = [number, number] | { fill: [number, number] };

export interface TerrainSpec {
  key: string;
  file: string; // under public/assets/tilesets/
  wallTop: Piece;
  wallFace: Piece;
  floor: Piece;
  floorShadow: Piece; // floor directly under a wall face
  pitTop: Piece; // first pit row: lip of the floor dropping in
  pit: Piece;
  /** Exact corner pixels (classic sheets). Otherwise corners are darkened automatically. */
  px?: { wallCorner: [number, number]; floorCorner: [number, number] };
  decor: { wallBig: Rect[]; wallMid: Rect[]; wallSmall: Rect[]; floor: Rect[] };
}

type BiomeCfg = { file: string; top: Piece; face: Piece; shadow: Piece; floor: Piece; pitTop: Piece; pit: Piece; classic?: boolean };

export const TERRAIN: Record<string, TerrainSpec> = {};
for (const [key, raw] of Object.entries(biomes)) {
  if (key.startsWith('_')) continue;
  const b = raw as unknown as BiomeCfg;
  const d = (decorData as unknown as Record<string, TerrainSpec['decor']>)[key];
  TERRAIN[key] = {
    key, file: b.file,
    wallTop: b.top, wallFace: b.face, floor: b.floor, floorShadow: b.shadow, pitTop: b.pitTop, pit: b.pit,
    px: b.classic ? { wallCorner: [11 * 16 + 1, 9 * 16 + 1], floorCorner: [8 * 16 + 1, 13 * 16 + 1] } : undefined,
    decor: d ?? { wallBig: [], wallMid: [], wallSmall: [], floor: [] },
  };
}
