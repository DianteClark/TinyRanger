/**
 * Tiny House floors. Furniture `f` indexes hub.json's furniture list for that floor
 * (rects in house_sheet.png). Positions are bottom-center in room pixels.
 */
export type Station =
  | `class:${string}` | 'expedition' | 'grand' | 'records' | 'lab' | 'armory' | 'bestiary' | 'settings' | 'ladder' | 'training' | 'daily';

/**
 * `fp` = floor footprint [left, right, depth] relative to the bottom-centre: it blocks the player and
 * sets draw order (things whose footprint front is lower on screen draw on top). `wall` items hang on
 * the back wall: no footprint, always behind the player, used from the floor in front of them.
 * `sub` crops one piece out of a multi-object sprite: [y offset, height].
 */
export interface Furniture { f: number; x: number; y: number; r?: number; fp?: [number, number, number, number?]; wall?: boolean; sub?: [number, number]; station?: Station; label?: string; flip?: boolean }
export interface Floor { name: string; music: string; items: Furniture[] }

export const FLOORS: Floor[] = [
  {
    name: 'Bedroom', music: 'shop',
    items: [
      { f: 2, x: 84, y: 92, fp: [-17, 27, 22] }, // desk
      { f: 3, x: 116, y: 94, fp: [-6, 6, 6] }, // stool
      { f: 0, x: 200, y: 96, fp: [-17, 17, 14] }, // wardrobe
      { f: 1, x: 162, y: 92, fp: [-7, 8, 7] }, // telescope
      { f: 5, x: 58, y: 128, fp: [-11, 11, 15, 4], station: 'class:red', label: 'Red bed' },
      { f: 6, x: 58, y: 168, fp: [-11, 11, 15, 4], station: 'class:blu', label: 'Blue bed' },
      { f: 8, x: 198, y: 128, fp: [-11, 11, 15, 4], station: 'class:green', label: 'Green bed' },
      { f: 7, x: 198, y: 168, fp: [-11, 11, 15, 4], station: 'class:yellow', label: 'Yellow bed' },
      { f: 9, x: 102, y: 194, fp: [-11, 11, 15, 4], station: 'class:purple', label: 'Purple bed' },
      { f: 10, x: 154, y: 194, fp: [-11, 11, 15, 4], station: 'class:grey', label: 'Grey bed' },
    ],
  },
  {
    name: 'Kitchen', music: 'shop',
    items: [
      { f: 5, x: 144, y: 44, wall: true, station: 'expedition', label: 'Expedition map' },
      { f: 4, x: 226, y: 112, fp: [-15, 15, 8], station: 'grand', label: 'Grand Tour board' },
      { f: 0, x: 66, y: 116, fp: [-20, 22, 18], station: 'records', label: 'Records' },
      { f: 1, x: 92, y: 214, fp: [-30, 30, 30] }, // dining table
      { f: 3, x: 252, y: 172, fp: [-14, 14, 12], station: 'daily', label: 'Daily Run (fridge calendar)' }, // fridge
      { f: 9, x: 44, y: 172, fp: [-7, 7, 8] }, // plant
      { f: 8, x: 250, y: 214, fp: [-7, 7, 8] }, // water cooler
      { f: 19, x: 178, y: 186, sub: [0, 16], fp: [-11, 11, 16] }, // poufs: one sprite each so they sort, footprints touch so the cluster is solid
      { f: 19, x: 178, y: 202, sub: [16, 16], fp: [-11, 11, 16] },
      { f: 19, x: 178, y: 218, sub: [32, 16], fp: [-11, 11, 16] },
      { f: 20, x: 200, y: 190, sub: [0, 16], fp: [-11, 11, 16] },
      { f: 20, x: 200, y: 206, sub: [16, 16], fp: [-11, 11, 16] },
      { f: 20, x: 200, y: 222, sub: [32, 16], fp: [-11, 11, 16] },
      { f: 12, x: 40, y: 140, fp: [-7, 7, 8] }, // flower pot
    ],
  },
  {
    name: 'Lab', music: 'shop',
    items: [
      { f: 5, x: 66, y: 96, fp: [-13, 13, 12], station: 'lab', label: 'Upgrade pod' },
      { f: 5, x: 158, y: 96, fp: [-13, 13, 12], station: 'lab', label: 'Upgrade pod' },
      { f: 3, x: 112, y: 84, fp: [-17, 17, 14] }, // server
      { f: 4, x: 58, y: 152, fp: [-23, 23, 20] }, // lab table
      { f: 6, x: 168, y: 152, fp: [-21, 21, 18] },
      { f: 7, x: 196, y: 120, fp: [-12, 12, 12] },
    ],
  },
  {
    name: 'Workshop', music: 'shop',
    items: [
      { f: 0, x: 62, y: 92, fp: [-17, 17, 12], station: 'armory', label: 'Weapon rack' },
      { f: 2, x: 112, y: 82, fp: [-15, 15, 12], station: 'bestiary', label: 'Bestiary terminal' },
      { f: 1, x: 168, y: 96, fp: [-23, 23, 18] }, // workbench
      { f: 4, x: 172, y: 150, fp: [-16, 16, 10] }, // vise
      { f: 5, x: 50, y: 142, fp: [-6, 6, 6] }, // barrel
      { f: 6, x: 66, y: 150, fp: [-6, 6, 6] },
      { f: 7, x: 196, y: 128, fp: [-5, 5, 5] }, // gas tank
      { f: 3, x: 142, y: 84, fp: [-6, 6, 7] },
    ],
  },
  {
    name: 'Training room', music: 'shop',
    items: [
      { f: 0, x: 62, y: 100, fp: [-17, 17, 14], station: 'settings', label: 'Settings locker' },
      { f: 3, x: 196, y: 92, fp: [-23, 23, 12] }, // crates
      { f: 1, x: 176, y: 140, fp: [-6, 6, 6], station: 'training', label: 'Training dummy' },
      { f: 2, x: 92, y: 170, fp: [-6, 6, 6], station: 'training', label: 'Training dummy' },
      { f: 1, x: 168, y: 184, fp: [-6, 6, 6], station: 'training', label: 'Training dummy', flip: true },
    ],
  },
];
