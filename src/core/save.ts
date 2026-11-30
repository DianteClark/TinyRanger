import type { RunState } from '../game/run';

/** Persistent profile (meta progression, unlocks, settings, records). */
export interface Profile {
  v: number;
  crystals: number;
  classes: string[]; // unlocked class ids
  lastClass: string;
  lab: Record<string, number>; // upgrade id -> level
  seenWeapons: string[];
  seenEnemies: string[];
  bosses: string[];
  tiers: Record<string, number>; // mode -> highest tier unlocked (0-based)
  clears: Record<string, number>; // `${mode}:${tier}` -> times cleared
  classClears: string[]; // `${class}:${mode}` cleared
  stats: { runs: number; kills: number; deaths: number; time: number; bestFloor: number; biomes: number; coins: number; bestCombo: number; bestDmg: number; potions: number; secrets: number };
  settings: { sfx: boolean; music: boolean; haptics: boolean; shake: boolean; lefty: boolean };
  tutorial: boolean; // control hints already shown
  suitPref: Record<string, number>; // ranger -> suit to start runs in (if unlocked)
  trophies: string[];
  daily: { date: string; best: number; tries: number } | null;
}

const PKEY = 'tinyranger.profile.v1';
const RKEY = 'tinyranger.run.v1';

export function defaultProfile(): Profile {
  return {
    v: 1, crystals: 0, classes: ['red', 'blu'], lastClass: 'blu', lab: {}, seenWeapons: [], seenEnemies: [], bosses: [],
    tiers: { expedition: 0, grand: 0 }, clears: {}, classClears: [],
    stats: { runs: 0, kills: 0, deaths: 0, time: 0, bestFloor: 0, biomes: 0, coins: 0, bestCombo: 0, bestDmg: 0, potions: 0, secrets: 0 },
    settings: { sfx: true, music: true, haptics: true, shake: true, lefty: false },
    tutorial: false,
    suitPref: {}, trophies: [], daily: null,
  };
}

function read<T>(key: string): T | null {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked */ }
}

export const Save = {
  profile: (() => {
    const p = read<Profile>(PKEY);
    const d = defaultProfile();
    if (!p) return d;
    // merge so new fields get defaults after updates
    return { ...d, ...p, stats: { ...d.stats, ...p.stats }, settings: { ...d.settings, ...p.settings }, tiers: { ...d.tiers, ...p.tiers } } as Profile;
  })(),

  saveProfile() {
    write(PKEY, this.profile);
  },

  loadRun(): RunState | null {
    return read<RunState>(RKEY);
  },

  saveRun(r: RunState) {
    write(RKEY, r);
  },

  clearRun() {
    try { localStorage.removeItem(RKEY); } catch { /* ignore */ }
  },

  hasRun() {
    return !!this.loadRun();
  },

  /** Record discoveries (collection / bestiary). */
  seeWeapon(id: string) {
    if (!this.profile.seenWeapons.includes(id)) { this.profile.seenWeapons.push(id); this.saveProfile(); }
  },
  seeEnemy(id: string) {
    if (!this.profile.seenEnemies.includes(id)) this.profile.seenEnemies.push(id);
  },

  resetAll() {
    try { localStorage.removeItem(PKEY); localStorage.removeItem(RKEY); } catch { /* ignore */ }
    this.profile = defaultProfile();
  },
};
