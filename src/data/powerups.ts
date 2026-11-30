/** Power-ups: one per icon in the Wood pack's "Power Ups" folder. `id` is the frame name. */
export interface PowerUp {
  id: string;
  name: string;
  desc: string;
  max: number; // max stacks
  weight: number;
}

export const POWERUPS: PowerUp[] = [
  { id: 'max_health_points', name: 'Big Heart', desc: '+2 max HP and heal 2', max: 5, weight: 10 },
  { id: 'max_armor', name: 'Thick Helmet', desc: '+2 max armor', max: 4, weight: 10 },
  { id: 'get_more_energy', name: 'Battery Pack', desc: '+60 max energy', max: 3, weight: 8 },
  { id: 'energy_cells_get_more_energy', name: 'Crystal Tuner', desc: 'Energy pickups give 30% more', max: 3, weight: 6 },
  { id: 'incresate_the_speed', name: 'Swift Boots', desc: 'Move 12% faster', max: 3, weight: 8 },
  { id: 'less_time_to_reload_the_shot', name: 'Quick Hands', desc: 'Fire 15% faster', max: 4, weight: 9 },
  { id: 'increase_acuraci_and_critical', name: 'Eagle Eye', desc: 'Tighter aim, +8% crit', max: 4, weight: 9 },
  { id: 'your_bullets_get_more_speed', name: 'Hot Lead', desc: 'Your bullets fly 20% faster', max: 3, weight: 6 },
  { id: 'bullets_can_pierce', name: 'Piercing Rounds', desc: 'Bullets pierce 1 more enemy', max: 3, weight: 7 },
  { id: 'bullets_can_bounche', name: 'Rubber Rounds', desc: 'Bullets bounce off walls once', max: 3, weight: 7 },
  { id: 'laser_can_bounche', name: 'Mirror Lens', desc: 'Lasers bounce twice more', max: 2, weight: 4 },
  { id: 'laser_weapons_more_demange', name: 'Focus Crystal', desc: 'Lasers deal 40% more damage', max: 3, weight: 4 },
  { id: 'melee_weapons_make_more_demange', name: 'Whetstone', desc: 'Melee deals 40% more damage', max: 3, weight: 5 },
  { id: 'more_bullets_for_shotguns', name: 'Buckshot', desc: 'Shotguns fire 2 more pellets', max: 3, weight: 5 },
  { id: 'enemy_bullets_more_slower', name: 'Time Warp', desc: 'Enemy bullets 20% slower', max: 2, weight: 6 },
  { id: 'gat_more_money', name: 'Lucky Coin', desc: '+25% coins and bigger magnet', max: 3, weight: 7 },
  { id: 'medikit_get_more_hp', name: 'Field Medic', desc: 'Medkits heal 1 more', max: 2, weight: 5 },
  { id: 'helmet_of_ressurection', name: 'Phoenix Helmet', desc: 'Revive once with half HP', max: 1, weight: 3 },
  { id: 'if_get_hit_can_teleport', name: 'Blink Charm', desc: '30% chance to blink away when hit', max: 1, weight: 4 },
  { id: 'energy_barrier_when_armor_get_broke', name: 'Bubble Shield', desc: 'Shield for 3s when armor breaks', max: 1, weight: 5 },
  { id: 'fire_bullets_when_armor_get_broke', name: 'Flame Nova', desc: 'Fire ring when armor breaks', max: 1, weight: 4 },
  { id: 'frost_bullets_when_armor_get_broke', name: 'Frost Nova', desc: 'Frost ring when armor breaks', max: 1, weight: 4 },
  { id: 'poison_bullets_when_armor_get_broke', name: 'Toxic Nova', desc: 'Poison ring when armor breaks', max: 1, weight: 4 },
  { id: 'water_bullets_when_armor_get_broke', name: 'Tidal Nova', desc: 'Water ring when armor breaks', max: 1, weight: 4 },
  { id: 'fire_chance_for_fire_bullets', name: 'Ember Rounds', desc: '20% of shots burn', max: 1, weight: 5 },
  { id: 'frost_chance_for_frost_bullets', name: 'Chill Rounds', desc: '20% of shots freeze', max: 1, weight: 5 },
  { id: 'poison_chance_for_poison_bullets', name: 'Venom Rounds', desc: '20% of shots poison', max: 1, weight: 5 },
  { id: 'water_chance_for_water_bullets', name: 'Splash Rounds', desc: '20% of shots soak', max: 1, weight: 5 },
  { id: 'fire_immunity', name: 'Fireproof', desc: 'Immune to fire, lava and burns', max: 1, weight: 3 },
  { id: 'frost_immunity', name: 'Warm Coat', desc: 'Immune to frost zones and chill shots', max: 1, weight: 3 },
  { id: 'poison_immunity', name: 'Antidote', desc: 'Immune to poison', max: 1, weight: 3 },
  { id: 'water_immunity', name: 'Flippers', desc: 'Wet shots no longer slow you', max: 1, weight: 3 },
  { id: 'protected_by_traps', name: 'Trap Sense', desc: 'Traps and barrels cannot hurt you', max: 1, weight: 4 },
  { id: 'extra_weapons', name: 'Holster', desc: 'Carry a third weapon', max: 1, weight: 4 },
];

export const powerupById = new Map(POWERUPS.map((p) => [p.id, p]));

export function count(list: string[], id: string) {
  let n = 0;
  for (const x of list) if (x === id) n++;
  return n;
}

/** Pick `n` distinct power-ups the player can still take, weighted. */
export function rollPowerups(owned: string[], n: number, rnd: () => number): string[] {
  const pool = POWERUPS.filter((p) => count(owned, p.id) < p.max);
  const out: string[] = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((a, p) => a + p.weight, 0);
    let r = rnd() * total;
    const i = pool.findIndex((p) => (r -= p.weight) < 0);
    out.push(pool[i < 0 ? 0 : i].id);
    pool.splice(i < 0 ? 0 : i, 1);
  }
  return out;
}
