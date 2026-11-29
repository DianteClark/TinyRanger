/** Difficulty tiers: each adds one modifier on top of all previous ones. */
export const TIERS: { name: string; mod: string; reward: number }[] = [
  { name: 'Ranger', mod: 'The standard adventure', reward: 1 },
  { name: 'Veteran', mod: 'More enemies in every wave', reward: 1.2 },
  { name: 'Elite', mod: 'Elite enemies can appear from the start', reward: 1.4 },
  { name: 'Hardened', mod: 'Enemy bullets fly 15% faster', reward: 1.6 },
  { name: 'Scarce', mod: 'Medkits drop half as often', reward: 1.8 },
  { name: 'Brutal', mod: 'Enemies have 30% more HP', reward: 2 },
  { name: 'Furious', mod: 'Bosses enrage at 70% HP', reward: 2.3 },
  { name: 'Greedy', mod: 'Shops and upgrades cost 25% more', reward: 2.6 },
  { name: 'Relentless', mod: 'Armor regenerates slower', reward: 3 },
  { name: 'Legend', mod: 'Elite packs everywhere. Good luck.', reward: 3.5 },
];

export const tierAtLeast = (tier: number, n: number) => tier >= n;
