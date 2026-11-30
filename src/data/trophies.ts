import Phaser from 'phaser';
import { Save, type Profile } from '../core/save';
import { ENEMIES } from './enemies';
import { BOSSES } from './bosses';
import { LAB } from './lab';
import { CLASSES } from './classes';

/** Trophies: long-term goals that pay out crystals once. Checked against the profile, or awarded on the spot. */
export interface Trophy { id: string; name: string; desc: string; reward: number; check?: (p: Profile) => boolean }

const labLevels = (p: Profile) => Object.values(p.lab).reduce((a, b) => a + b, 0);
const cleared = (p: Profile, mode: string) => Object.keys(p.clears).some((k) => k.startsWith(mode + ':'));

export const TROPHIES: Trophy[] = [
  { id: 'first_steps', name: 'First Steps', desc: 'Start your first run', reward: 5, check: (p) => p.stats.runs >= 1 },
  { id: 'floor10', name: 'Room Raider', desc: 'Reach floor 10', reward: 10, check: (p) => p.stats.bestFloor >= 10 },
  { id: 'floor25', name: 'Deep Diver', desc: 'Reach floor 25', reward: 20, check: (p) => p.stats.bestFloor >= 25 },
  { id: 'boss1', name: 'Boss Slayer', desc: 'Defeat a boss', reward: 10, check: (p) => p.bosses.length >= 1 },
  { id: 'boss6', name: 'Boss Hunter', desc: 'Defeat 6 bosses', reward: 25, check: (p) => p.bosses.length >= 6 },
  { id: 'bossall', name: 'Boss Collector', desc: 'Defeat every boss', reward: 60, check: (p) => p.bosses.length >= Object.keys(BOSSES).length },
  { id: 'expedition', name: 'Explorer', desc: 'Clear an Expedition', reward: 25, check: (p) => cleared(p, 'expedition') },
  { id: 'grand', name: 'Grand Tourist', desc: 'Clear the Grand Tour', reward: 60, check: (p) => cleared(p, 'grand') },
  { id: 'tier3', name: 'Veteran', desc: 'Unlock Tier 3', reward: 15, check: (p) => (p.tiers.expedition ?? 0) >= 2 },
  { id: 'legend', name: 'Legend', desc: 'Clear Tier 10 Expedition', reward: 100, check: (p) => (p.clears['expedition:9'] ?? 0) > 0 },
  { id: 'kills500', name: 'Exterminator', desc: 'Defeat 500 enemies', reward: 15, check: (p) => p.stats.kills >= 500 },
  { id: 'kills5000', name: 'Army of One', desc: 'Defeat 5000 enemies', reward: 40, check: (p) => p.stats.kills >= 5000 },
  { id: 'coins2000', name: 'Deep Pockets', desc: 'Collect 2000 coins', reward: 15, check: (p) => p.stats.coins >= 2000 },
  { id: 'weapons50', name: 'Collector', desc: 'Find 50 weapons', reward: 15, check: (p) => p.seenWeapons.length >= 50 },
  { id: 'weapons200', name: 'Arsenal', desc: 'Find 200 weapons', reward: 40, check: (p) => p.seenWeapons.length >= 200 },
  { id: 'enemies50', name: 'Naturalist', desc: 'Meet 50 enemy kinds', reward: 15, check: (p) => p.seenEnemies.length >= 50 },
  { id: 'enemiesall', name: 'Bestiary Complete', desc: 'Meet every enemy kind', reward: 50, check: (p) => p.seenEnemies.length >= ENEMIES.length },
  { id: 'squad', name: 'Full Squad', desc: 'Unlock all six rangers', reward: 30, check: (p) => p.classes.length >= CLASSES.length },
  { id: 'lab10', name: 'Scientist', desc: 'Buy 10 Lab upgrades', reward: 20, check: (p) => labLevels(p) >= 10 },
  { id: 'labmax', name: 'Mad Scientist', desc: 'Max every Lab upgrade', reward: 50, check: (p) => LAB.every((u) => (p.lab[u.id] ?? 0) >= u.costs.length) },
  { id: 'masters', name: 'Master of All', desc: 'Clear with every ranger', reward: 60, check: (p) => CLASSES.every((c) => p.classClears.includes(`${c.id}:expedition`)) },
  // awarded on the spot
  { id: 'suit', name: 'Suit Up', desc: 'Wear a power suit', reward: 10 },
  { id: 'ultra', name: 'Mech Pilot', desc: 'Wear an Ultra suit', reward: 20 },
  { id: 'vault', name: 'Safecracker', desc: 'Open a locked vault', reward: 10 },
  { id: 'secret', name: 'Treasure Hunter', desc: 'Open a secret door', reward: 10 },
  { id: 'potion', name: 'Bottoms Up', desc: 'Drink a potion', reward: 5 },
  { id: 'combo15', name: 'Combo King', desc: 'Chain a 15-kill combo', reward: 20 },
  { id: 'ore', name: 'Prospector', desc: 'Break an ore rock', reward: 5 },
  { id: 'daily', name: 'Daily Ranger', desc: 'Finish a Daily Run', reward: 10 },
];

/** Trophy announcements wait here; the Toast scene drains it every frame and shows them over any scene. */
export const pendingToasts: Trophy[] = [];
/** Kept for tests / tools that want to hear about awards. */
export const TrophyBus = new Phaser.Events.EventEmitter();

/** Hand out a trophy (once): pays its crystals and announces it on screen. */
export function award(id: string) {
  const P = Save.profile, t = TROPHIES.find((x) => x.id === id);
  if (!t || P.trophies.includes(id)) return;
  P.trophies.push(id);
  P.crystals += t.reward;
  Save.saveProfile();
  pendingToasts.push(t);
  TrophyBus.emit('trophy', t);
}

/** Check every profile-based trophy. */
export function checkTrophies() {
  for (const t of TROPHIES) if (t.check && !Save.profile.trophies.includes(t.id) && t.check(Save.profile)) award(t.id);
}
