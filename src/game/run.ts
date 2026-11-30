import { STARTER, WEAPONS, weaponById } from '../data/weapons';
import { BIOME_NAMES } from '../data/worlds';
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
  suit: number; // 0 none, 1 Super, 2 Ultra (power suit art from the Mountain pack)
  suitHp: number;
  keys: number; // golden keys (open vaults)
  daily?: string; // date key when this is a Daily Run
  dailyMod?: string;
  potion: string | null; // carried potion id (one slot)
  // run stats for the end screen
  dmg: number; // damage dealt
  bestCombo: number;
  wkills: Record<string, number>; // kills per weapon id
  potionsUsed: number;
  secrets: number; // secret stashes opened
}

/** Power suits: a second health bar that soaks hits first; the ranger wears it until it breaks. */
export const SUITS = [
  null,
  { name: 'Super Suit', hp: 4, dmg: 1.1, speed: 1, noKnock: false, bar: 'hud/super_health_bar', stem: 'player/super_stem', icon: 'hud/super_stem' },
  { name: 'Ultra Suit', hp: 8, dmg: 1.2, speed: 0.92, noKnock: true, bar: 'hud/ultra_health_bar', stem: 'player/ultra_stem', icon: 'hud/ultra_stem' },
] as const;

/** Animation key for the ranger's current look. */
export function lookAnim(s: { ranger: string; suit: number }, kind: 'idle' | 'walk') {
  return s.suit === 2 ? `mountain:player/ultra/${s.ranger}/${kind}` : s.suit === 1 ? `mountain:player/super/${s.ranger}/${kind}` : `wood:players/${s.ranger}/${kind}`;
}

/** Biomes in a full run, by mode. */
export const RUN_LENGTH = { expedition: 6, grand: 16 } as const;

export type RoomType = 'combat' | 'treasure' | 'shop' | 'alchemist' | 'boss';

export function biomePlan(biomesCleared: number): RoomType[] {
  // the mid-biome rest stop rotates: treasure, shop, alchemist
  const rest: RoomType = (['treasure', 'shop', 'alchemist'] as const)[biomesCleared % 3];
  return ['combat', 'combat', rest, 'combat', 'boss'];
}

export function newRun(ranger = Save.profile.lastClass, mode: RunState['mode'] = 'expedition', tier = 0, seed = (Math.random() * 1e9) | 0): RunState {
  const c = classById.get(ranger) ?? classById.get('blu')!;
  const lab = Save.profile.lab;
  const L = (id: string) => lab[id] ?? 0;
  const hp = c.hp + L('vitality'), armor = c.armor + L('plating'), energy = c.energy + L('capacitor') * 30;
  const weapons = [...c.start];
  if (L('armory')) {
    const pool = WEAPONS.filter((w) => w.rarity === 1 && w.cat !== 'melee');
    const pick = pool[Math.floor(Math.random() * pool.length)].id;
    if (weapons.length < 2) weapons.push(pick); else weapons[1] = pick; // an extra gun, never at the cost of the starter
  }
  const r: RunState = {
    seed, depth: 0, hp, maxHp: hp, armor, maxArmor: armor, energy, maxEnergy: energy,
    coins: L('wallet') * 15, crystals: 0, weapons: weapons.length ? weapons : [STARTER], cur: 0, kills: 0, time: 0, ranger: c.id, powerups: [],
    biome: 'wood', biomesCleared: 0, roomIdx: 0, plan: biomePlan(0), upgrades: {}, revived: false,
    mode, tier, skillCd: 0, banked: false, atMap: true, route: [],
    // rangers who mastered a run can start suited (chosen in the bedroom)
    suit: Math.min(Save.profile.suitPref?.[c.id] ?? 0, suitUnlocked(c.id)), suitHp: 0, keys: 0,
    potion: null, dmg: 0, bestCombo: 0, wkills: {}, potionsUsed: 0, secrets: 0,
  };
  r.suitHp = SUITS[r.suit]?.hp ?? 0;
  return r;
}

/** Highest suit a ranger may start in: Super after clearing an Expedition with them, Ultra after a Grand Tour. */
export function suitUnlocked(ranger: string) {
  const cc = Save.profile.classClears;
  return cc.includes(`${ranger}:grand`) ? 2 : cc.includes(`${ranger}:expedition`) ? 1 : 0;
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

/** Load the saved run, repairing missing fields; returns null (and clears it) if it can't be used. */
export function loadSavedRun(): RunState | null {
  const r = Save.loadRun() as Partial<RunState> | null;
  if (!r || typeof r !== 'object' || Array.isArray(r)) { if (r) Save.clearRun(); return null; }
  try {
    const d = newRun(r.ranger && classById.has(r.ranger) ? r.ranger : 'blu', r.mode === 'grand' ? 'grand' : 'expedition', r.tier ?? 0, r.seed ?? 1);
    const s = { ...d, ...r } as RunState;
    s.weapons = (s.weapons ?? []).filter((w) => weaponById.has(w));
    if (!s.weapons.length) s.weapons = [STARTER];
    s.cur = Math.min(Math.max(0, s.cur | 0), s.weapons.length - 1);
    if (!BIOME_NAMES[s.biome]) { s.biome = 'wood'; s.atMap = true; }
    if (!Array.isArray(s.plan) || !s.plan.length) s.plan = biomePlan(s.biomesCleared);
    s.roomIdx = Math.min(Math.max(0, s.roomIdx | 0), s.plan.length - 1);
    if (!Array.isArray(s.route)) s.route = [];
    if (!(s.hp > 0)) { Save.clearRun(); return null; }
    return s;
  } catch {
    Save.clearRun();
    return null;
  }
}

/** Short human description of a saved run, e.g. "Grand Tour, biome 3". */
export const runLabel = (r: RunState) => `${r.mode === 'grand' ? 'Grand Tour' : 'Expedition'}, biome ${r.biomesCleared + 1}`;

/** Daily Run: the same seed, ranger, tier and rule for everyone on a given (local) date. */
export const DAILY_MODS = [
  { id: 'glass', name: 'Glass Cannon', desc: 'Half HP, +50% damage' },
  { id: 'swarm', name: 'Swarm', desc: '30% more enemies' },
  { id: 'rich', name: 'Rich Start', desc: 'Start with 120 coins' },
  { id: 'armory', name: 'Armory', desc: 'Start with a rare weapon' },
] as const;

export function dailyInfo(date = new Date()) {
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  let h = 2166136261;
  for (const ch of key) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h >>>= 0;
  const rangers = ['red', 'blu', 'green', 'yellow', 'purple', 'grey'];
  return { key, seed: h % 1e9, ranger: rangers[h % 6], tier: (h >> 3) % 4, mod: DAILY_MODS[(h >> 7) % DAILY_MODS.length] };
}

export function newDailyRun(): RunState {
  const d = dailyInfo();
  const r = newRun(d.ranger, 'expedition', d.tier, d.seed);
  r.daily = d.key; r.dailyMod = d.mod.id;
  r.suit = 0; r.suitHp = 0; // everyone starts equal
  if (d.mod.id === 'glass') { r.maxHp = Math.ceil(r.maxHp / 2); r.hp = r.maxHp; }
  if (d.mod.id === 'rich') r.coins = 120;
  if (d.mod.id === 'armory') {
    const pool = WEAPONS.filter((w) => w.rarity === 2 && w.cat !== 'melee');
    const pick = pool[d.seed % pool.length].id;
    if (r.weapons.length < 2) r.weapons.push(pick); else r.weapons[1] = pick;
  }
  return r;
}
