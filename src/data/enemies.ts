export type AI = 'chaser' | 'charger' | 'roller' | 'shooter' | 'turret' | 'ambusher' | 'flyer';
export type Pattern = 'single' | 'burst' | 'spread' | 'ring' | 'spiral' | 'aimedRing';

export interface ShotDef {
  frame: string; // strip base (index 2 used) or single frame
  pack?: string; // atlas holding the frame (defaults to the enemy's pack)
  strip: boolean;
  speed: number;
  dmg: number;
  pattern: Pattern;
  count: number; // bullets per volley (burst length / spread count / ring size)
  arc?: number; // spread arc degrees
  cooldown: number; // s between volleys
  telegraph: number; // s of warning before firing
  burstGap?: number;
  poison?: boolean;
}

export interface EnemyDef {
  id: string;
  name: string;
  pack: string;
  idle: string; // anim key (without pack prefix)
  move: string;
  attack?: string; // anim key
  buried?: string;
  dead: string; // frame
  hp: number;
  speed: number;
  radius: number; // hit radius px
  height: number; // visual height for hit center / health bar
  contact: number; // contact damage (0 = none)
  ai: AI;
  shot?: ShotDef;
  weapon?: string; // held weapon frame (drawn + aimed)
  charge?: { speed: number; windup: number; dur: number; cooldown: number };
  coins: [number, number];
  weight: number; // spawn weight
  cost: number; // wave budget cost
  minDepth: number; // first room index it can appear in
  scale?: number;
  flying?: boolean;
}

const E = 'enemies';

const WOOD: EnemyDef[] = [
  {
    id: 'wood.boar', name: 'Boar', pack: 'wood', idle: `${E}/enemy_1/enemy_1_idle`, move: `${E}/enemy_1/enemy_1_run`, dead: `${E}/enemy_1/enemy_1_dead`,
    hp: 10, speed: 42, radius: 7, height: 16, contact: 1, ai: 'charger',
    charge: { speed: 170, windup: 0.55, dur: 0.6, cooldown: 2.2 }, coins: [1, 3], weight: 5, cost: 2, minDepth: 0,
  },
  {
    id: 'wood.rider', name: 'Goblin Rider', pack: 'wood', idle: `${E}/enemy_2/enemy_2_idle`, move: `${E}/enemy_2/enemy_2_run`, dead: `${E}/enemy_2/enemy_2_dead`,
    hp: 14, speed: 62, radius: 7, height: 20, contact: 1, ai: 'chaser', coins: [2, 4], weight: 3, cost: 3, minDepth: 1,
  },
  {
    id: 'wood.shroom', name: 'Shroomer', pack: 'wood', idle: `${E}/enemy_3/enemy_3_idle`, move: `${E}/enemy_3/enemy_3_walk`, dead: `${E}/enemy_3/enemy_3_dead`,
    hp: 8, speed: 26, radius: 6, height: 16, contact: 0, ai: 'shooter',
    shot: { frame: `${E}/enemy_3/bullet`, strip: true, speed: 95, dmg: 1, pattern: 'single', count: 1, cooldown: 1.8, telegraph: 0.35 },
    coins: [1, 2], weight: 5, cost: 2, minDepth: 0,
  },
  {
    id: 'wood.bug', name: 'Zapfly', pack: 'wood', idle: `${E}/enemy_4/enemy_4`, move: `${E}/enemy_4/enemy_4`, attack: `${E}/enemy_4/enemy_4_attack`, dead: `${E}/enemy_4/enemy_4_dead`,
    hp: 6, speed: 52, radius: 6, height: 20, contact: 0, ai: 'flyer', flying: true,
    shot: { frame: `${E}/enemy_6/bullet`, strip: true, speed: 120, dmg: 1, pattern: 'burst', count: 3, burstGap: 0.12, cooldown: 2.4, telegraph: 0.4 },
    coins: [1, 2], weight: 3, cost: 2, minDepth: 1,
  },
  {
    id: 'wood.venus', name: 'Snapjaw', pack: 'wood', idle: `${E}/enemy_5/enemy_5_idle`, move: `${E}/enemy_5/enemy_5_run_mouth_open`, attack: `${E}/enemy_5/enemy_5_bite`, buried: `${E}/enemy_5/enemy_5_buried`, dead: `${E}/enemy_5/enemy_5_dead_1`,
    hp: 16, speed: 58, radius: 7, height: 20, contact: 1, ai: 'ambusher', coins: [2, 4], weight: 3, cost: 3, minDepth: 1,
  },
  {
    id: 'wood.flower', name: 'Spore Bloom', pack: 'wood', idle: `${E}/enemy_6/enemy_idle`, move: `${E}/enemy_6/enemy_active`, attack: `${E}/enemy_6/enemy_attack`, dead: `${E}/enemy_6/enemy_dead`,
    hp: 18, speed: 0, radius: 8, height: 14, contact: 0, ai: 'turret',
    shot: { frame: `${E}/enemy_6/bullet`, strip: true, speed: 70, dmg: 1, pattern: 'ring', count: 8, cooldown: 2.6, telegraph: 0.5 },
    coins: [2, 3], weight: 3, cost: 3, minDepth: 0,
  },
  {
    id: 'wood.bigboar', name: 'Tusker', pack: 'wood', idle: `${E}/enemy_7/enemy_7_idle`, move: `${E}/enemy_7/enemy_7_walk`, dead: `${E}/enemy_7/enemy_7_dead`,
    hp: 46, speed: 34, radius: 11, height: 24, contact: 2, ai: 'charger',
    charge: { speed: 200, windup: 0.75, dur: 0.75, cooldown: 2.6 }, coins: [5, 8], weight: 1, cost: 7, minDepth: 2,
  },
  {
    id: 'wood.turtle', name: 'Shellback', pack: 'wood', idle: `${E}/enemy_8/enemy_8_idle`, move: `${E}/enemy_8/enemy_8_run`, attack: `${E}/enemy_8/enemy_8_attack`, dead: `${E}/enemy_8/enemy_8_dead`,
    hp: 34, speed: 26, radius: 10, height: 20, contact: 2, ai: 'roller',
    charge: { speed: 190, windup: 0.6, dur: 1.6, cooldown: 2.8 }, coins: [4, 6], weight: 1, cost: 6, minDepth: 2,
  },
  {
    id: 'wood.archer', name: 'Goblin Archer', pack: 'wood', idle: `${E}/enemy_9/enemy_9_idle`, move: `${E}/enemy_9/enemy_9_walk`, dead: `${E}/enemy_9/enemy_9_dead_`,
    hp: 9, speed: 34, radius: 6, height: 16, contact: 0, ai: 'shooter', weapon: `${E}/enemy_9/bow`,
    shot: { frame: `${E}/enemy_9/arrow`, strip: false, speed: 150, dmg: 1, pattern: 'single', count: 1, cooldown: 1.9, telegraph: 0.5 },
    coins: [1, 3], weight: 4, cost: 2, minDepth: 0,
  },
  {
    id: 'wood.blowpipe', name: 'Goblin Shaman', pack: 'wood', idle: `${E}/enemy_10/enemy_10_idle`, move: `${E}/enemy_10/enemy_10_walk`, dead: `${E}/enemy_10/enemy_10_dead`,
    hp: 10, speed: 32, radius: 6, height: 16, contact: 0, ai: 'shooter', weapon: `${E}/enemy_10/blowpipe`,
    shot: { frame: `${E}/enemy_10/poison_bullet`, strip: true, speed: 85, dmg: 1, pattern: 'spread', count: 3, arc: 30, cooldown: 2.2, telegraph: 0.45, poison: true },
    coins: [2, 3], weight: 3, cost: 3, minDepth: 1,
  },
  {
    id: 'wood.gunner', name: 'Goblin Gunner', pack: 'wood', idle: `${E}/enemy_11/enemy_11_idle`, move: `${E}/enemy_11/enemy_11_walk`, dead: `${E}/enemy_11/enemy_11_dead`,
    hp: 11, speed: 36, radius: 6, height: 16, contact: 0, ai: 'shooter', weapon: `${E}/enemy_11/smg`,
    shot: { frame: `${E}/enemy_11/bullet`, strip: true, speed: 130, dmg: 1, pattern: 'burst', count: 4, burstGap: 0.09, cooldown: 2.3, telegraph: 0.4 },
    coins: [2, 4], weight: 3, cost: 3, minDepth: 2,
  },
];

import gen from './enemies.gen.json';

/** Wood is hand-tuned; every other biome is generated from its art by tools/gen_enemies.ts. */
export const ENEMIES: EnemyDef[] = [...WOOD, ...((gen as unknown as { enemies: EnemyDef[] }).enemies)];
export const enemyById = new Map(ENEMIES.map((e) => [e.id, e]));
