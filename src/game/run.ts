import { STARTER } from '../data/weapons';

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
}

export function newRun(seed = (Math.random() * 1e9) | 0): RunState {
  return {
    seed, depth: 0, hp: 6, maxHp: 6, armor: 4, maxArmor: 4, energy: 180, maxEnergy: 180,
    coins: 0, crystals: 0, weapons: [STARTER], cur: 0, kills: 0, time: 0, ranger: 'blu', powerups: [],
  };
}

export const Run: { s: RunState } = { s: newRun() };

/** Debug flags from the URL, e.g. ?god&w=wood.shotgun.5&depth=4 */
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
export const DEBUG = {
  god: q.has('god'),
  weapon: q.get('w'),
  depth: q.get('depth') ? Number(q.get('depth')) : 0,
};
