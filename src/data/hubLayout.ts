/**
 * Tiny House floors. Furniture `f` indexes hub.json's furniture list for that floor
 * (rects in house_sheet.png). Positions are bottom-center in room pixels.
 */
export type Station =
  | `class:${string}` | 'expedition' | 'grand' | 'records' | 'lab' | 'armory' | 'bestiary' | 'settings' | 'ladder' | 'training';

export interface Furniture { f: number; x: number; y: number; r?: number; station?: Station; label?: string; flip?: boolean }
export interface Floor { name: string; music: string; items: Furniture[] }

export const FLOORS: Floor[] = [
  {
    name: 'Bedroom', music: 'shop',
    items: [
      { f: 2, x: 84, y: 92, r: 22 }, // desk
      { f: 3, x: 116, y: 94, r: 6 }, // stool
      { f: 0, x: 200, y: 96, r: 14 }, // wardrobe
      { f: 1, x: 162, y: 92, r: 12 }, // telescope
      { f: 5, x: 58, y: 128, r: 11, station: 'class:red', label: 'Red bed' },
      { f: 6, x: 58, y: 168, r: 11, station: 'class:blu', label: 'Blue bed' },
      { f: 8, x: 198, y: 128, r: 11, station: 'class:green', label: 'Green bed' },
      { f: 7, x: 198, y: 168, r: 11, station: 'class:yellow', label: 'Yellow bed' },
      { f: 9, x: 102, y: 194, r: 11, station: 'class:purple', label: 'Purple bed' },
      { f: 10, x: 154, y: 194, r: 11, station: 'class:grey', label: 'Grey bed' },
    ],
  },
  {
    name: 'Kitchen', music: 'shop',
    items: [
      { f: 5, x: 144, y: 84, r: 0, station: 'expedition', label: 'Expedition map' },
      { f: 4, x: 226, y: 112, r: 14, station: 'grand', label: 'Grand Tour board' },
      { f: 0, x: 66, y: 116, r: 18, station: 'records', label: 'Records' },
      { f: 1, x: 92, y: 214, r: 24 }, // dining table
      { f: 3, x: 252, y: 172, r: 12 }, // fridge
      { f: 9, x: 44, y: 172, r: 8 }, // plant
      { f: 8, x: 250, y: 214, r: 6 }, // water cooler
      { f: 19, x: 178, y: 218, r: 7 }, // poufs
      { f: 20, x: 200, y: 222, r: 7 },
      { f: 12, x: 40, y: 140, r: 6 }, // flower pot
    ],
  },
  {
    name: 'Lab', music: 'shop',
    items: [
      { f: 5, x: 66, y: 96, r: 12, station: 'lab', label: 'Upgrade pod' },
      { f: 5, x: 158, y: 96, r: 12, station: 'lab', label: 'Upgrade pod' },
      { f: 3, x: 112, y: 84, r: 14 }, // server
      { f: 4, x: 58, y: 152, r: 18 }, // lab table
      { f: 6, x: 168, y: 152, r: 18 },
      { f: 7, x: 196, y: 120, r: 9 },
    ],
  },
  {
    name: 'Workshop', music: 'shop',
    items: [
      { f: 0, x: 62, y: 92, r: 14, station: 'armory', label: 'Weapon rack' },
      { f: 2, x: 112, y: 82, r: 12, station: 'bestiary', label: 'Bestiary terminal' },
      { f: 1, x: 168, y: 96, r: 20 }, // workbench
      { f: 4, x: 172, y: 150, r: 14 }, // vise
      { f: 5, x: 50, y: 142, r: 6 }, // barrel
      { f: 6, x: 66, y: 150, r: 6 },
      { f: 7, x: 196, y: 128, r: 5 }, // gas tank
      { f: 3, x: 142, y: 84, r: 6 },
    ],
  },
  {
    name: 'Training room', music: 'shop',
    items: [
      { f: 0, x: 62, y: 100, r: 14, station: 'settings', label: 'Settings locker' },
      { f: 3, x: 196, y: 92, r: 22 }, // crates
      { f: 1, x: 176, y: 140, r: 7, station: 'training', label: 'Training dummy' },
      { f: 2, x: 92, y: 170, r: 7, station: 'training', label: 'Training dummy' },
      { f: 1, x: 168, y: 184, r: 7, station: 'training', label: 'Training dummy', flip: true },
    ],
  },
];
