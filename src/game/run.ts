import { STARTER, WEAPONS } from '../data/weapons';
import { classById } from '../data/classes';
import { Save } from '../core/save';

/** Everything about the current run. Plain data so it can be saved as JSON. */
export interface RunState {
  seed: number;
  depth: number; // rooms cleared this run
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  energy: number;
  maxEnergy: number;
  coins: number;
  crystals: number; // meta currency earned this run
  weapons: string[]; // up to 2
  cur: number;
  kills: number;
  time: number; // seconds played
  ranger: string; // color key
  powerups: string[];
  biome: string; // current biome key
  biomesCleared: number;
  roomIdx: number; // index into plan
  plan: RoomType[];
  upgrades: Record<string, number>; // weaponId -> level
  revived: boolean;
  mode: 'expedition' | 'grand';
  tier: number;
  skillCd: number;
  banked: boolean; // crystals already added to the profile
  atMap: boolean; // between biomes, on the overworld
  route: string[]; // biome chosen for each world so far
}

/** Biomes in a full run, by mode. */
export const RUN_LENGTH = { expedition: 6, grand: 16 } as const;

export type RoomType = 'combat' | 'treasure' | 'shop' | 'boss';

export function biomePlan(biomesCleared: number): RoomType[] {
  return ['combat', 'combat', biomesCleared % 2 === 0 ? 'treasure' : 'shop', 'combat', 'boss'];
}

export function newRun(ranger = Save.profile.lastClass, mode: RunState['mode'] = 'expedition', tier = 0, seed = (Math.random() * 1e9) | 0): RunState {
  const c = classById.get(ranger) ?? classById.get('blu')!;
  const lab = Save.profile.lab;
  const L = (id: string) => lab[id] ?? 0;
  const hp = c.hp + L('vitality'), armor = c.armor + L('plating'), energy = c.energy + L('capacitor') * 30;
  const weapons = [...c.start];
  if (L('armory')) {
    const pool = WEAPONS.filter((w) => w.rarity === 1 && w.cat !== 'melee');
    weapons[weapons.length > 1 ? 1 : 0] = pool[Math.floor(Math.random() * pool.length)].id;
  }
  return {
    seed, depth: 0, hp, maxHp: hp, armor, maxArmor: armor, energy, maxEnergy: energy,
    coins: L('wallet') * 15, crystals: 0, weapons: weapons.length ? weapons : [STARTER], cur: 0, kills: 0, time: 0, ranger: c.id, powerups: [],
    biome: 'wood', biomesCleared: 0, roomIdx: 0, plan: biomePlan(0), upgrades: {}, revived: false,
    mode, tier, skillCd: 0, banked: false, atMap: true, route: [],
  };
}

export const Run: { s: RunState } = { s: newRun('blu') };

/** Debug flags from the URL, e.g. ?god&w=wood.shotgun.5&depth=4 */
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
export const DEBUG = {
  god: q.has('god'),
  weapon: q.get('w'),
  depth: q.get('depth') ? Number(q.get('depth')) : 0,
  room: q.get('room') as RoomType | null,
  bot: q.has('bot'),
  play: q.has('play') || q.has('bot'),
  biome: q.get('biome'),
};
